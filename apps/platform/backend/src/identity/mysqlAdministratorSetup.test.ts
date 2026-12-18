import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { MySqlAdministratorSetup, SetupPersistenceError, type SetupSqlConnection } from './mysqlAdministratorSetup.js'
import {
  assertRestrictedSetupTestGrants, setupTestConfiguration, setupTestConnectionFailure, setupTestTransportOptions,
} from './mysqlSetupTestSafety.js'

const secret = 'a'.repeat(43)
const accountId = '00000000-0000-4000-8000-000000000001'

function fixture() {
  const rows: Record<string, Record<string, unknown>[]> = {
    platform_identity_bootstrap: [{
      account_id: accountId, revision: '1', completed_at: null,
      authority_account_id: accountId, authority_verifier: createHash('sha256').update(secret).digest(),
      authority_issued_at: '1000', authority_expires_at: '2000',
    }],
    platform_identity_accounts: [{
      id: accountId, enabled: 1, given_names: 'Alex', first_last_name: 'Sample',
      email_verified_at: '1000', password_hash: Buffer.from('fictional-hash'),
      password_established_at: '1000', platform_administrator_granted_at: null,
    }],
    platform_identity_totp: [{
      encrypted_secret: Buffer.from('fictional-ciphertext'), encryption_key_id: 'test-only',
      verified_at: '1000', last_accepted_time_step: null,
    }],
    platform_identity_recovery: [{
      generation: '1', verifier: Buffer.alloc(32, 1), issued_at: '1000',
      consumed_at: null, saved_acknowledged_at: null, replacement_required: 0,
    }],
  }
  const writes: { sql: string; values: unknown[] }[] = []
  const calls: string[] = []
  let time = 1_500
  let failWrite = 0
  let conflictWrite = 0
  let commitFails = false
  let rollbackFails = false
  let onRead = () => {}
  const connection: SetupSqlConnection = {
    async read(sql) {
      calls.push('read')
      onRead()
      const table = Object.keys(rows).find(name => sql.includes(`FROM ${name} `))
      if (!table) throw new Error('Unexpected fixture query')
      return rows[table] ?? []
    },
    async write(sql, values) {
      writes.push({ sql, values })
      if (writes.length === failWrite) throw new Error('Injected write failure')
      return writes.length === conflictWrite ? 0 : 1
    },
    async begin() { calls.push('begin') },
    async commit() {
      calls.push('commit')
      if (commitFails) throw new Error('Injected lost commit response')
    },
    async rollback() {
      calls.push('rollback')
      if (rollbackFails) throw new Error('Injected lost rollback response')
    },
    release() { calls.push('release') },
    destroy() { calls.push('destroy') },
  }
  return {
    rows, writes, calls, connection,
    store: new MySqlAdministratorSetup(async () => connection, () => time),
    failAtWrite: (value: number) => { failWrite = value },
    conflictAtWrite: (value: number) => { conflictWrite = value },
    failCommit: () => { commitFails = true },
    failRollback: () => { rollbackFails = true },
    afterRead: (callback: () => void) => { onRead = callback },
    setTime: (value: number) => { time = value },
  }
}

function persistenceFailure(kind: SetupPersistenceError['kind']) {
  return (error: unknown) => error instanceof SetupPersistenceError && error.kind === kind
}

test('maps bigint/binary facts and evaluates expiry after waiting for locks', async () => {
  const f = fixture()
  assert.deepEqual(await f.store.inspect(secret), { status: 'allowed', nextStep: 'acknowledgment' })
  f.afterRead(() => f.setTime(2_000))
  assert.deepEqual(await f.store.inspect(secret), { status: 'rejected', reason: 'invalid-authority' })
  assert.equal(f.writes.length, 0)
})

test('terminal issuance persists and returns 30 minutes from the clock read after locks', async () => {
  const f = fixture()
  f.afterRead(() => f.setTime(2_500))
  const result = await f.store.authorizeFromTrustedTerminal()
  assert.equal(result.status, 'authorized')
  if (result.status !== 'authorized') throw new Error('Expected setup authority')
  assert.equal(result.expiresAt, 1_802_500)
  assert.deepEqual(f.writes[0]?.values.slice(3, 5), [2_500, 1_802_500])
})

test('acknowledgment persists revision, current generation and a non-secret event in one transaction', async () => {
  const f = fixture()
  assert.deepEqual(await f.store.acknowledge(secret, 2), { status: 'rejected', reason: 'recovery-code-changed' })
  assert.equal(f.writes.length, 0)
  assert.deepEqual(await f.store.acknowledge(secret, 1), { status: 'acknowledged' })
  assert.equal(f.writes.length, 3)
  const event = f.writes.find(write => write.sql.includes('INSERT INTO platform_identity_setup_events'))
  assert.ok(event)
  assert.equal(event.values.includes(secret), false)
  assert.equal(event.values.some(value => Buffer.isBuffer(value)), false)
  assert.deepEqual(event.values.slice(1), [2, accountId, 'recovery-code-saved', 'setup-authority', 1_500, 1])
  assert.equal(f.calls.filter(call => call === 'commit').length, 2)
})

test('completion rejects unacknowledged code and commits account grant only with a durable event', async () => {
  const f = fixture()
  assert.deepEqual(await f.store.complete(secret), { status: 'rejected', reason: 'prerequisites-incomplete' })
  assert.equal(f.writes.length, 0)
  const recovery = f.rows.platform_identity_recovery?.[0]
  assert.ok(recovery)
  recovery.saved_acknowledged_at = '1200'
  assert.deepEqual(await f.store.complete(secret), { status: 'completed', freshSignInRequired: true })
  assert.equal(f.writes.length, 3)
  const bootstrap = f.writes[0]
  assert.ok(bootstrap)
  assert.deepEqual(bootstrap.values.slice(1, 6), [null, null, null, null, 1_500])
  assert.ok(f.writes.some(write => write.sql.includes('platform_administrator_granted_at')))
})

test('write/audit failure rolls back and never releases newly generated proof as success', async () => {
  const f = fixture()
  f.failAtWrite(2)
  await assert.rejects(f.store.authorizeFromTrustedTerminal(), persistenceFailure('unavailable'))
  assert.deepEqual(f.calls.slice(-2), ['rollback', 'release'])
  assert.equal(f.calls.includes('commit'), false)
  const conflict = fixture()
  conflict.conflictAtWrite(1)
  await assert.rejects(conflict.store.acknowledge(secret, 1), persistenceFailure('write-conflict'))
  assert.ok(conflict.calls.includes('rollback'))
  assert.equal(conflict.calls.includes('commit'), false)
})

test('unknown commit and failed rollback discard the connection without success-shaped results', async () => {
  const commit = fixture()
  commit.failCommit()
  await assert.rejects(commit.store.authorizeFromTrustedTerminal(), persistenceFailure('commit-unknown'))
  assert.deepEqual(commit.calls.slice(-2), ['commit', 'destroy'])
  assert.equal(commit.calls.includes('rollback'), false)
  assert.equal(commit.calls.includes('release'), false)
  const rollback = fixture()
  rollback.failAtWrite(1)
  rollback.failRollback()
  await assert.rejects(rollback.store.acknowledge(secret, 1), persistenceFailure('rollback-unknown'))
  assert.equal(rollback.calls.at(-1), 'destroy')
})

test('corrupt persisted facts fail explicitly rather than creating usable setup state', async () => {
  for (const [table, column, value] of [
    ['platform_identity_accounts', 'enabled', 2],
    ['platform_identity_bootstrap', 'revision', '9007199254740992'],
    ['platform_identity_bootstrap', 'authority_expires_at', null],
    ['platform_identity_recovery', 'generation', 0],
  ] as const) {
    const f = fixture()
    const row = f.rows[table]?.[0]
    assert.ok(row)
    row[column] = value
    await assert.rejects(f.store.inspect(secret), persistenceFailure('invalid-state'))
    assert.equal(f.writes.length, 0)
    assert.ok(f.calls.includes('rollback'))
  }
})

test('database integration guard refuses unconfirmed configuration and wildcard/global credentials', () => {
  const env = {
    NODE_ENV: 'test', SETUP_MYSQL_TEST: 'enabled', SETUP_MYSQL_DATABASE: 'platform_test',
    SETUP_MYSQL_CONFIRM: 'platform_test', SETUP_MYSQL_PORT: '3306', SETUP_MYSQL_HOST: 'example.invalid',
    SETUP_MYSQL_USER: 'fictional-test-user', SETUP_MYSQL_PASSWORD: 'fictional-not-a-credential',
  }
  assert.equal(setupTestConfiguration(env).database, 'platform_test')
  for (const override of [
    { NODE_ENV: 'production' }, { SETUP_MYSQL_TEST: 'disabled' },
    { SETUP_MYSQL_CONFIRM: 'another_test' }, { SETUP_MYSQL_DATABASE: 'production' },
  ]) assert.throws(() => setupTestConfiguration({ ...env, ...override }), /Requires/)
  const literalGrant = 'GRANT ALL PRIVILEGES ON `platform\\_test`.* TO \'fixture\'@\'localhost\''
  assert.doesNotThrow(() => assertRestrictedSetupTestGrants('platform_test', [literalGrant]))
  for (const grant of [
    'GRANT ALL PRIVILEGES ON *.* TO fixture',
    'GRANT ALL PRIVILEGES ON `platform_test`.* TO fixture',
    'GRANT SELECT ON `other\\_test`.* TO fixture',
    `${literalGrant} WITH GRANT OPTION`,
  ]) assert.throws(() => assertRestrictedSetupTestGrants('platform_test', [grant]), /restricted|refused/)
})

test('test transport defaults to verified TLS; plaintext requires an exact opt-in and all test-target guards', async () => {
  const env = {
    NODE_ENV: 'test', SETUP_MYSQL_TEST: 'enabled', SETUP_MYSQL_DATABASE: 'platform_test',
    SETUP_MYSQL_CONFIRM: 'platform_test', SETUP_MYSQL_PORT: '3306', SETUP_MYSQL_HOST: 'example.invalid',
    SETUP_MYSQL_USER: 'fictional-test-user', SETUP_MYSQL_PASSWORD: 'fictional-not-a-credential',
  }
  const warnings: string[] = []
  assert.deepEqual(await setupTestTransportOptions(setupTestConfiguration(env), message => warnings.push(message)), {
    ssl: { rejectUnauthorized: true, verifyIdentity: true },
  })
  assert.equal(warnings.length, 0)
  const plaintext = { ...env, SETUP_MYSQL_TRANSPORT: 'plaintext-test-only' }
  assert.deepEqual(await setupTestTransportOptions(
    setupTestConfiguration({ ...plaintext, SETUP_MYSQL_CA_FILE: '/unused-in-plaintext-mode' }),
    message => warnings.push(message),
  ), {})
  assert.match(warnings[0] ?? '', /WARNING.*unencrypted.*disposable test/)
  for (const override of [
    { NODE_ENV: 'production' }, { SETUP_MYSQL_TEST: 'disabled' },
    { SETUP_MYSQL_CONFIRM: 'another_test' }, { SETUP_MYSQL_DATABASE: 'production' },
  ]) assert.throws(() => setupTestConfiguration({ ...plaintext, ...override }), /Requires/)
  for (const mode of ['', 'disabled', 'plaintex-test-only']) {
    assert.throws(() => setupTestConfiguration({ ...env, SETUP_MYSQL_TRANSPORT: mode }), /TRANSPORT/)
  }
})

test('connection errors expose only allowlisted categories, never driver messages or connection values', () => {
  const privateMessage = 'fictional-sensitive-connection-details'
  const denied = setupTestConnectionFailure({ code: 'ER_ACCESS_DENIED_ERROR', message: privateMessage })
  assert.match(denied, /ER_ACCESS_DENIED_ERROR/)
  assert.equal(denied.includes(privateMessage), false)
  const unknown = setupTestConnectionFailure({ code: privateMessage, message: privateMessage })
  assert.equal(unknown.includes(privateMessage), false)
  assert.match(unknown, /withheld/)
  assert.match(setupTestConnectionFailure({ code: 'HANDSHAKE_SSL_ERROR' }), /no automatic plaintext fallback/)
})
