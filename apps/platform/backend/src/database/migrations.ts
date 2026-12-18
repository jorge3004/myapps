import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { setupDatabaseLockName } from '../identity/mysqlSetupTestSafety.js'

type Value = string | number
type Row = Readonly<Record<string, unknown>>

export interface SchemaConnection {
  read(sql: string, values: Value[]): Promise<readonly Row[]>
  write(sql: string, values: Value[]): Promise<number>
  script(sql: string): Promise<void>
}

export interface Migration {
  readonly version: number
  readonly name: string
  readonly sql: string
  readonly checksum: string
  readonly tables: readonly string[]
}

export class SchemaMigrationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SchemaMigrationError'
  }
}

const catalog = [
  { name: '001-identity-foundation.sql', tables: [
    'platform_identity_accounts', 'platform_identity_totp',
    'platform_identity_recovery', 'platform_identity_bootstrap',
  ] },
  { name: '002-setup-events.sql', tables: ['platform_identity_setup_events'] },
  { name: '003-owner-setup-codes.sql', tables: ['platform_identity_setup_owner_codes'] },
  { name: '004-email-verification.sql', tables: [
    'platform_identity_email_verification_state', 'platform_identity_email_verification_links',
    'platform_identity_initial_setup_permissions',
  ] },
  { name: '005-initial-password-setup.sql', tables: [
    'platform_identity_setup_restart_state', 'platform_identity_setup_restart_links',
  ] },
  { name: '006-authenticator-enrollment.sql', tables: [] },
  { name: '007-recovery-code-issuance.sql', tables: [] },
] as const

const historyTable = 'platform_schema_migrations'
const listTables = 'SELECT TABLE_NAME AS name, ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()'

export async function loadMigrations(): Promise<readonly Migration[]> {
  const directory = new URL('../../schema/', import.meta.url)
  const files = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()
  if (files.join(',') !== catalog.map(entry => entry.name).join(',')) {
    throw new SchemaMigrationError('SQL files and migration catalog differ; register each new numbered migration before running')
  }
  return Promise.all(catalog.map(async (entry, index) => {
    const sql = (await readFile(new URL(entry.name, directory), 'utf8')).replaceAll('\r\n', '\n')
    return { ...entry, version: index + 1, sql, checksum: createHash('sha256').update(sql).digest('hex') }
  }))
}

function assertTables(rows: readonly Row[], migrations: readonly Migration[], history: boolean): void {
  const expected = [...(history ? [historyTable] : []), ...migrations.flatMap(migration => migration.tables)]
  if (rows.length !== expected.length || rows.some(row =>
    typeof row.name !== 'string' || !expected.includes(row.name) || row.engine !== 'InnoDB')) {
    throw new SchemaMigrationError('Schema tables do not match tracked migrations; no automatic adoption or repair is allowed')
  }
}

export async function inspectSchema(connection: Pick<SchemaConnection, 'read'>, migrations: readonly Migration[]) {
  const tables = await connection.read(listTables, [])
  const historyExists = tables.some(row => row.name === historyTable)
  if (!historyExists) {
    assertTables(tables, [], false)
    return { historyExists, applied: 0, pending: migrations }
  }
  const rows = await connection.read(`SELECT version, name, checksum, state, started_at, applied_at
    FROM ${historyTable} ORDER BY version`, [])
  for (const [index, row] of rows.entries()) {
    const migration = migrations[index]
    if (!migration || String(row.version) !== String(migration.version) ||
        row.name !== migration.name || row.checksum !== migration.checksum) {
      throw new SchemaMigrationError('Migration history is unknown, out of order or has changed checksums; inspect before proceeding')
    }
    if (row.state !== 'applied' || !/^\d+$/.test(String(row.started_at)) ||
        !/^\d+$/.test(String(row.applied_at)) || BigInt(String(row.applied_at)) < BigInt(String(row.started_at))) {
      throw new SchemaMigrationError('Migration is unfinished or its outcome is uncertain; manual inspection is required before retrying')
    }
  }
  assertTables(tables, migrations.slice(0, rows.length), true)
  return { historyExists, applied: rows.length, pending: migrations.slice(rows.length) }
}

export async function assertCurrentSchema(
  connection: Pick<SchemaConnection, 'read'>, migrations: readonly Migration[],
): Promise<void> {
  const status = await inspectSchema(connection, migrations)
  if (!status.historyExists || status.pending.length) {
    throw new SchemaMigrationError('Database schema is behind this application; run the explicit guarded migration command first')
  }
}

export async function applyMigrations(connection: SchemaConnection, database: string, migrations: readonly Migration[]): Promise<void> {
  const lockName = setupDatabaseLockName(database)
  const lock = await connection.read('SELECT GET_LOCK(?, 0) AS acquired', [lockName])
  if (String(lock[0]?.acquired) !== '1') {
    throw new SchemaMigrationError('Another migration or setup integration run holds the database lock')
  }
  try {
    const status = await inspectSchema(connection, migrations)
    if (!status.historyExists) {
      await connection.script(`CREATE TABLE ${historyTable} (
        version SMALLINT UNSIGNED NOT NULL PRIMARY KEY,
        name VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        state ENUM('applying', 'applied') NOT NULL,
        started_at BIGINT UNSIGNED NOT NULL,
        applied_at BIGINT UNSIGNED NULL
      ) ENGINE=InnoDB ROW_FORMAT=DYNAMIC`)
    }
    for (const migration of status.pending) {
      // MySQL DDL commits implicitly: persist the unfinished marker before executing any migration SQL.
      try {
        const inserted = await connection.write(`INSERT INTO ${historyTable}
          (version, name, checksum, state, started_at) VALUES (?, ?, ?, 'applying', ?)`,
        [migration.version, migration.name, migration.checksum, Date.now()])
        if (inserted !== 1) throw new SchemaMigrationError('Unable to record migration start')
        await connection.script(migration.sql)
        assertTables(await connection.read(listTables, []), migrations.slice(0, migration.version), true)
        const updated = await connection.write(`UPDATE ${historyTable} SET state = 'applied', applied_at = ?
          WHERE version = ? AND checksum = ? AND state = 'applying'`,
        [Date.now(), migration.version, migration.checksum])
        if (updated !== 1) throw new SchemaMigrationError('Unable to confirm migration completion')
      } catch {
        throw new SchemaMigrationError(`Migration ${migration.name} failed or has an uncertain outcome; inspect SQL state and history before retrying`)
      }
    }
    await assertCurrentSchema(connection, migrations)
  } finally {
    const released = await connection.read('SELECT RELEASE_LOCK(?) AS released', [lockName])
    if (String(released[0]?.released) !== '1') {
      throw new SchemaMigrationError('Database lock release was not confirmed; inspect the database before retrying')
    }
  }
}
