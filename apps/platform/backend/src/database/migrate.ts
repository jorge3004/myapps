import { createConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise'
import {
  assertSetupTestConnection, setupTestConfiguration, setupTestConnectionFailure, setupTestTransportOptions,
} from '../identity/mysqlSetupTestSafety.js'
import {
  applyMigrations, assertCurrentSchema, loadMigrations, SchemaMigrationError, type SchemaConnection,
} from './migrations.js'
import { initializeMySqlSession } from './mysqlSession.js'

async function main(): Promise<void> {
  const command = process.argv[2]
  if (command !== 'check' && command !== 'apply') throw new SchemaMigrationError('Use schema:check or schema:migrate')
  if (command === 'apply' && process.env.SETUP_MYSQL_MIGRATIONS !== 'enabled') {
    throw new SchemaMigrationError('Schema writes require SETUP_MYSQL_MIGRATIONS=enabled in the private test configuration')
  }
  let configuration: ReturnType<typeof setupTestConfiguration>
  try {
    configuration = setupTestConfiguration(process.env)
  } catch (error) {
    if (error instanceof Error) throw new SchemaMigrationError(error.message)
    throw new SchemaMigrationError('Invalid private test configuration')
  }
  const { host, port, user, password, database } = configuration
  const migrations = await loadMigrations()
  const transportOptions = await setupTestTransportOptions(configuration)
  const connection = await createConnection({
    host, port, user, password, database, connectTimeout: 5_000,
    multipleStatements: command === 'apply', supportBigNumbers: true, bigNumberStrings: true,
    ...transportOptions,
  }).catch(error => {
    throw new SchemaMigrationError(setupTestConnectionFailure(error))
  })
  try {
    try {
      await initializeMySqlSession(connection)
      await assertSetupTestConnection(async sql => (await connection.query<RowDataPacket[]>(sql))[0], database)
    } catch {
      throw new SchemaMigrationError('Isolated database preflight failed; check the target, restricted grants, strict SQL mode, foreign keys and autocommit')
    }
    const sql: SchemaConnection = {
      read: async (statement, values) => (await connection.execute<RowDataPacket[]>(statement, values))[0],
      write: async (statement, values) => (await connection.execute<ResultSetHeader>(statement, values))[0].affectedRows,
      // Only repository-owned migration scripts use multiple statements, never user-supplied SQL.
      script: async statement => { await connection.query(statement) },
    }
    if (command === 'apply') await applyMigrations(sql, database, migrations)
    else await assertCurrentSchema(sql, migrations)
    console.log(`Schema is current: ${migrations.length} verified migrations. No application accounts or sessions were created.`)
  } finally {
    await connection.end()
  }
}

main().catch(error => {
  console.error(error instanceof SchemaMigrationError
    ? error.message
    : 'Schema command failed; connection/SQL details are withheld. Inspect configuration and database state before retrying.')
  process.exitCode = 1
})
