import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { ConnectionOptions } from 'mysql2'

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]
  if (!value) throw new Error(`Missing ${name}; configure the private test environment file, not chat or source code`)
  return value
}

export function setupTestConfiguration(env: NodeJS.ProcessEnv) {
  const database = required(env, 'SETUP_MYSQL_DATABASE')
  if (env.NODE_ENV !== 'test' || env.SETUP_MYSQL_TEST !== 'enabled' ||
      env.SETUP_MYSQL_CONFIRM !== database || !/^[a-zA-Z0-9_]+_test$/.test(database) ||
      database.length > 64) {
    throw new Error('Requires test mode, explicit matching database confirmation and a database name ending in _test')
  }
  const port = Number(required(env, 'SETUP_MYSQL_PORT'))
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid SETUP_MYSQL_PORT')
  const transport = env.SETUP_MYSQL_TRANSPORT ?? 'verified-tls'
  if (transport !== 'verified-tls' && transport !== 'plaintext-test-only') {
    throw new Error('SETUP_MYSQL_TRANSPORT must be verified-tls or the explicitly accepted plaintext-test-only mode')
  }
  return {
    database, port, transport,
    host: required(env, 'SETUP_MYSQL_HOST'),
    user: required(env, 'SETUP_MYSQL_USER'),
    password: required(env, 'SETUP_MYSQL_PASSWORD'),
    caFile: env.SETUP_MYSQL_CA_FILE,
  }
}

export async function setupTestTransportOptions(
  configuration: ReturnType<typeof setupTestConfiguration>,
  warn: (message: string) => void = console.error,
): Promise<Pick<ConnectionOptions, 'ssl'>> {
  if (configuration.transport === 'plaintext-test-only') {
    warn('WARNING: explicitly selected unencrypted MySQL for a disposable test database only. Traffic and server identity are not protected by TLS. Any CA file is unused. Never use real data or production credentials.');
    return {}
  }
  return {
    ssl: {
      rejectUnauthorized: true,
      verifyIdentity: true,
      ...(configuration.caFile ? { ca: await readFile(configuration.caFile, 'utf8') } : {}),
    },
  }
}

export function setupTestConnectionFailure(error: unknown): string {
  const descriptions = new Map([
    ['HANDSHAKE_SSL_ERROR', 'TLS handshake or certificate verification failed; no automatic plaintext fallback.'],
    ['HANDSHAKE_NO_SSL_SUPPORT', 'The endpoint does not support the requested TLS connection.'],
    ['ER_ACCESS_DENIED_ERROR', 'Database authentication was denied; check the private credentials and permitted client host.'],
    ['ER_DBACCESS_DENIED_ERROR', 'The account cannot access the selected database.'],
    ['ER_BAD_DB_ERROR', 'The selected database was not found.'],
    ['ENOTFOUND', 'The database hostname could not be resolved.'],
    ['ETIMEDOUT', 'The database connection timed out.'],
    ['ECONNREFUSED', 'The database connection was refused.'],
    ['ECONNRESET', 'The database connection was reset.'],
    ['ERR_TLS_CERT_ALTNAME_INVALID', 'The server certificate does not match the hostname.'],
    ['CERT_HAS_EXPIRED', 'The server certificate has expired.'],
  ])
  const code = error !== null && typeof error === 'object' && 'code' in error ? error.code : undefined
  const description = typeof code === 'string' ? descriptions.get(code) : undefined
  return description ? `Test database connection failed (${code}): ${description}` :
    'Test database connection failed; raw driver details are withheld to protect private values.'
}

export function assertRestrictedSetupTestGrants(database: string, grants: readonly string[]): void {
  if (!/^[a-zA-Z0-9_]+_test$/.test(database)) throw new Error('Invalid isolated test database name')
  // Database-level grant names are LIKE patterns on MySQL 5.7; underscores must be escaped.
  const expectedPattern = database.replaceAll('_', '\\_')
  let databaseGrant = false
  for (const grant of grants) {
    if (/WITH GRANT OPTION/.test(grant)) throw new Error('Use credentials restricted to this test database')
    if (/^GRANT USAGE ON \*\.\* TO /.test(grant)) continue
    const match = /^GRANT .+ ON `([^`]+)`\.\* TO /.exec(grant)
    if (match?.[1] !== expectedPattern) {
      throw new Error('Use a literal test-database grant; global, wildcard, role and other-database grants are refused')
    }
    databaseGrant = true
  }
  if (!databaseGrant) throw new Error('No isolated database grant found')
}

export function setupDatabaseLockName(database: string): string {
  return `myapps-setup-test:${createHash('sha256').update(database).digest('hex').slice(0, 40)}`
}

export async function assertSetupTestConnection(
  read: (sql: string) => Promise<readonly Readonly<Record<string, unknown>>[]>, database: string,
): Promise<void> {
  const health = await read(`SELECT DATABASE() AS db,
    @@SESSION.sql_mode AS mode, @@SESSION.foreign_key_checks AS fk,
    @@SESSION.autocommit AS autocommit, VERSION() AS version`)
  const row = health[0]
  if (!row || row.db !== database || String(row.fk) !== '1' || String(row.autocommit) !== '1' ||
      typeof row.mode !== 'string' || !/\bSTRICT_(TRANS|ALL)_TABLES\b/.test(row.mode) ||
      typeof row.version !== 'string' || !/^(5\.7\.|8\.)/.test(row.version)) {
    throw new Error('Database identity, strict mode, foreign keys, autocommit or MySQL-compatible version preflight failed')
  }
  const grants = await read('SHOW GRANTS FOR CURRENT_USER')
  assertRestrictedSetupTestGrants(database, grants.map(grant => {
    const statement: unknown = Object.values(grant)[0]
    if (typeof statement !== 'string') throw new Error('Unrecognized database grant')
    return statement
  }))
}
