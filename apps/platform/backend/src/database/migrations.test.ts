import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { applyMigrations, assertCurrentSchema, inspectSchema, loadMigrations, type Migration, type SchemaConnection } from './migrations.js'
import { assertSetupTestConnection } from '../identity/mysqlSetupTestSafety.js'

type Row = Record<string, unknown>

class FixtureDatabase implements SchemaConnection {
  tables: Row[] = []
  history: Row[] = []
  scripts: string[] = []
  writes = 0
  busy = false
  locked = false
  fail: 'ddl' | 'record-start' | 'record-completion' | null = null

  constructor(private readonly migrations: readonly Migration[]) {}

  async read(sql: string): Promise<Row[]> {
    if (sql.includes('GET_LOCK')) {
      if (!this.busy) this.locked = true
      return [{ acquired: this.busy ? '0' : '1' }]
    }
    if (sql.includes('RELEASE_LOCK')) {
      assert.equal(this.locked, true)
      this.locked = false
      return [{ released: '1' }]
    }
    if (sql.includes('information_schema.TABLES')) return this.tables
    if (sql.includes('ORDER BY version')) return this.history
    throw new Error('Unexpected fixture read')
  }

  async write(sql: string, values: (string | number)[]): Promise<number> {
    assert.equal(this.locked, true)
    this.writes++
    if (sql.startsWith('INSERT')) {
      if (this.fail === 'record-start') throw new Error('Synthetic history write failure')
      this.history.push({
        version: String(values[0]), name: values[1], checksum: values[2],
        state: 'applying', started_at: String(values[3]), applied_at: null,
      })
    } else {
      if (this.fail === 'record-completion') throw new Error('Synthetic history confirmation failure')
      const row = this.history.find(entry => entry.version === String(values[1]))
      assert.ok(row)
      row.state = 'applied'
      row.applied_at = String(values[0])
    }
    return 1
  }

  async script(sql: string): Promise<void> {
    assert.equal(this.locked, true)
    this.scripts.push(sql)
    if (sql.startsWith('CREATE TABLE platform_schema_migrations')) {
      this.tables.push({ name: 'platform_schema_migrations', engine: 'InnoDB' })
      return
    }
    const migration = this.migrations.find(entry => entry.sql === sql)
    assert.ok(migration)
    assert.equal(this.history.at(-1)?.state, 'applying')
    for (const name of migration.tables) {
      this.tables.push({ name, engine: 'InnoDB' })
      if (this.fail === 'ddl') throw new Error('Synthetic partial DDL failure')
    }
  }
}

test('ordered repository migrations apply once; schema checks never create or change tables', async () => {
  const migrations = await loadMigrations()
  const db = new FixtureDatabase(migrations)
  await assert.rejects(assertCurrentSchema(db, migrations), /behind/)
  assert.equal(db.scripts.length, 0)
  assert.equal(db.writes, 0)
  await applyMigrations(db, 'platform_test', migrations)
  await assertCurrentSchema(db, migrations)
  assert.equal(db.history.length, migrations.length)
  assert.deepEqual(db.history.map(row => row.name), migrations.map(migration => migration.name))
  const before = { scripts: db.scripts.length, writes: db.writes }
  await applyMigrations(db, 'platform_test', migrations)
  assert.deepEqual({ scripts: db.scripts.length, writes: db.writes }, before)
  assert.equal(db.locked, false)
})

test('a later migration applies without rerunning the earlier SQL', async () => {
  const migrations = await loadMigrations()
  const db = new FixtureDatabase(migrations)
  await applyMigrations(db, 'platform_test', migrations.slice(0, 1))
  assert.equal((await inspectSchema(db, migrations)).pending[0]?.name, migrations[1]?.name)
  await assert.rejects(assertCurrentSchema(db, migrations), /behind/)
  await applyMigrations(db, 'platform_test', migrations)
  assert.deepEqual(db.scripts.slice(1), migrations.map(migration => migration.sql))
})

test('partial DDL or unconfirmed completion leaves a marker and blocks automatic replay', async () => {
  const migrations = await loadMigrations()
  for (const failure of ['ddl', 'record-completion'] as const) {
    const db = new FixtureDatabase(migrations)
    db.fail = failure
    await assert.rejects(applyMigrations(db, 'platform_test', migrations), /uncertain outcome/)
    assert.equal(db.history[0]?.state, 'applying')
    assert.equal(db.locked, false)
    const scripts = db.scripts.length
    db.fail = null
    await assert.rejects(applyMigrations(db, 'platform_test', migrations), /unfinished/)
    assert.equal(db.scripts.length, scripts)
    assert.equal(db.locked, false)
  }
})

test('failed start tracking prevents DDL, and a busy lock prevents all changes', async () => {
  const migrations = await loadMigrations()
  const db = new FixtureDatabase(migrations)
  db.fail = 'record-start'
  await assert.rejects(applyMigrations(db, 'platform_test', migrations), /uncertain outcome/)
  assert.equal(db.scripts.length, 1)
  assert.equal(db.history.length, 0)
  assert.equal(db.locked, false)
  db.fail = null
  db.busy = true
  const writes = db.writes
  await assert.rejects(applyMigrations(db, 'platform_test', migrations), /holds the database lock/)
  assert.equal(db.scripts.length, 1)
  assert.equal(db.writes, writes)
})

test('modified checksums, unknown versions and history gaps fail closed', async () => {
  const migrations = await loadMigrations()
  for (const corrupt of [
    (rows: Row[]) => { rows[0]!.checksum = '0'.repeat(64) },
    (rows: Row[]) => { rows[0]!.version = '999' },
    (rows: Row[]) => { rows.shift() },
  ]) {
    const db = new FixtureDatabase(migrations)
    await applyMigrations(db, 'platform_test', migrations)
    corrupt(db.history)
    const scripts = db.scripts.length
    await assert.rejects(applyMigrations(db, 'platform_test', migrations), /history/)
    assert.equal(db.scripts.length, scripts)
  }
})

test('untracked, extra, missing or non-InnoDB tables are never adopted or repaired', async () => {
  const migrations = await loadMigrations()
  const untracked = new FixtureDatabase(migrations)
  untracked.tables.push({ name: 'platform_identity_accounts', engine: 'InnoDB' })
  await assert.rejects(applyMigrations(untracked, 'platform_test', migrations), /no automatic adoption/)
  assert.equal(untracked.scripts.length, 0)
  for (const corrupt of [
    (rows: Row[]) => { rows.push({ name: 'unrelated', engine: 'InnoDB' }) },
    (rows: Row[]) => { rows.pop() },
    (rows: Row[]) => { rows[1]!.engine = 'MyISAM' },
  ]) {
    const db = new FixtureDatabase(migrations)
    await applyMigrations(db, 'platform_test', migrations)
    corrupt(db.tables)
    await assert.rejects(assertCurrentSchema(db, migrations), /no automatic adoption/)
  }
})

test('CLI rejects missing write approval and production mode before attempting connection', () => {
  const command = fileURLToPath(new URL('./migrate.js', import.meta.url))
  for (const [approval, expected] of [['disabled', /SETUP_MYSQL_MIGRATIONS/], ['enabled', /Requires test mode/]] as const) {
    const result = spawnSync(process.execPath, [command, 'apply'], {
      encoding: 'utf8',
      env: {
        ...process.env, NODE_ENV: 'production', SETUP_MYSQL_MIGRATIONS: approval,
        SETUP_MYSQL_DATABASE: 'platform_test', SETUP_MYSQL_CONFIRM: 'platform_test',
        SETUP_MYSQL_TEST: 'enabled', SETUP_MYSQL_PASSWORD: 'fictional-secret-not-for-output',
      },
    })

    assert.equal(result.status, 1)
    assert.match(result.stderr, expected)
    assert.doesNotMatch(result.stdout + result.stderr, /fictional-secret-not-for-output/)
  }
})

test('database preflight rejects a different selected target and disabled autocommit', async () => {
  const health = { db: 'platform_test', mode: 'STRICT_TRANS_TABLES', fk: '1', autocommit: '1', version: '5.7.44-48' }
  const read = async (sql: string) => sql.includes('SHOW GRANTS')
    ? [{ grant: 'GRANT ALL PRIVILEGES ON `platform\\_test`.* TO \'fixture\'@\'localhost\'' }]
    : [health]
  await assertSetupTestConnection(read, 'platform_test')
  await assert.rejects(assertSetupTestConnection(read, 'different_test'), /preflight failed/)
  health.autocommit = '0'
  await assert.rejects(assertSetupTestConnection(read, 'platform_test'), /preflight failed/)
})
