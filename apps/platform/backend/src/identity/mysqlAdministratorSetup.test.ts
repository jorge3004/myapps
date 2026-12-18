import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { verify } from 'argon2'
import { SyntheticSetupPasswords } from './local/setupPasswords.js'
import { SetupAuthenticator, AuthenticatorProtectionError } from './setupAuthenticator.js'
import { MySqlAdministratorSetup, SetupPersistenceError, type SetupSqlConnection } from './mysqlAdministratorSetup.js'
import {
  assertRestrictedSetupTestGrants, setupTestConfiguration, setupTestConnectionFailure, setupTestTransportOptions,
} from './mysqlSetupTestSafety.js'

const secret = 'a'.repeat(43)
const accountId = '00000000-0000-4000-8000-000000000001'

function fixture(passwords = new SyntheticSetupPasswords(), authenticator?: SetupAuthenticator) {
  const rows: Record<string, Record<string, unknown>[]> = {
    platform_identity_bootstrap: [{
      account_id: accountId, revision: '1', completed_at: null,
      authority_account_id: accountId, authority_verifier: createHash('sha256').update(secret).digest(),
      authority_issued_at: '1000', authority_expires_at: '2000',
    }],
    platform_identity_accounts: [{
      id: accountId, enabled: 1, given_names: 'Alex', first_last_name: 'Sample',
      email: 'owner@example.test', email_lookup: Buffer.from('owner@example.test'),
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
    platform_identity_email_verification_state: [],
    platform_identity_email_verification_links: [],
    platform_identity_initial_setup_permissions: [],
    platform_identity_setup_restart_state: [],
    platform_identity_setup_restart_links: [],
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
    store: new MySqlAdministratorSetup(async () => connection, () => time, passwords, authenticator),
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

function pendingAuthenticator() {
  const crypto = new SetupAuthenticator(Buffer.alloc(32, 7))
  const f = fixture(undefined, crypto)
  f.setTime(61_000)
  Object.assign(f.rows.platform_identity_bootstrap?.[0] ?? {}, { authority_expires_at: 1_801_000 })
  const id = 'c'.repeat(32)
  const encrypted = crypto.create(accountId, id, 'owner@example.test')
  const row = {
    encrypted_secret: encrypted, encryption_key_id: crypto.keyId, verified_at: null, last_accepted_time_step: null,
    enrollment_id: Buffer.from(id, 'hex'), enrollment_owner_verifier: createHash('sha256').update(secret).digest(),
    enrollment_email_lookup: Buffer.from('owner@example.test'), enrollment_issued_at: 61_000,
    enrollment_expires_at: 661_000, attempt_window_at: 61_000, failed_attempts: 0,
  }
  f.rows.platform_identity_totp = [row]
  return { ...f, crypto, row, id, totp: crypto.open(encrypted, crypto.keyId, accountId, id, 'owner@example.test') }
}

test('authenticator envelopes authenticate key, account, enrollment and email; ciphertext never contains the seed', () => {
  const f = pendingAuthenticator()
  assert.equal(f.row.encrypted_secret.includes(f.totp.secret.base32), false)
  for (const [keyId, account, id, email] of [
    ['wrong-key', accountId, f.id, 'owner@example.test'],
    [f.crypto.keyId, 'another-account', f.id, 'owner@example.test'],
    [f.crypto.keyId, accountId, 'd'.repeat(32), 'owner@example.test'],
    [f.crypto.keyId, accountId, f.id, 'other@example.test'],
  ]) {
    assert.throws(() => f.crypto.open(f.row.encrypted_secret, keyId ?? '', account ?? '', id ?? '', email ?? ''), AuthenticatorProtectionError)
  }
  const tampered = Buffer.from(f.row.encrypted_secret)
  tampered[tampered.length - 1]! ^= 1
  assert.throws(() => f.crypto.open(tampered, f.crypto.keyId, accountId, f.id, 'owner@example.test'), AuthenticatorProtectionError)
  const wrongKey = new SetupAuthenticator(Buffer.alloc(32, 8))
  assert.throws(() => wrongKey.open(f.row.encrypted_secret, wrongKey.keyId, accountId, f.id, 'owner@example.test'), AuthenticatorProtectionError)
  const independent = f.crypto.create(accountId, f.id, 'owner@example.test')
  assert.notDeepEqual(independent, f.row.encrypted_secret)
  assert.equal(f.crypto.open(independent, f.crypto.keyId, accountId, f.id, 'owner@example.test').secret.base32 === f.totp.secret.base32, false)
})

test('recovery issuance commits only a verifier and generation, requires completed factors and never redisplays or replaces saved code', async () => {
  const f = fixture()
  f.rows.platform_identity_recovery = []
  assert.deepEqual(await f.store.inspectRecoveryCode(secret), { status: 'allowed', generation: null, saved: false })
  const issued = await f.store.issueRecoveryCode(secret, null)
  if (issued.status !== 'issued') throw new Error('Expected recovery code')
  assert.match(issued.code, /^RI-TEST-(?:[A-F0-9]{8}-){4}[A-F0-9]{8}$/)
  assert.equal(issued.generation, 1)
  assert.deepEqual(f.writes[0]?.values[1], createHash('sha256').update(issued.code).digest())
  assert.equal(f.writes.some(write => write.values.includes(issued.code)), false)
  assert.equal(f.writes[2]?.values.at(-1), 1)
  const existing = fixture()
  assert.deepEqual(await existing.store.issueRecoveryCode(secret, null), { status: 'rejected', reason: 'recovery-code-changed' })
  const replaced = await existing.store.issueRecoveryCode(secret, 1)
  assert.equal(replaced.status, 'issued')
  assert.equal(existing.writes[0]?.sql.includes('saved_acknowledged_at = NULL'), true)
  Object.assign(existing.rows.platform_identity_recovery?.[0] ?? {}, { saved_acknowledged_at: '1000' })
  assert.deepEqual(await existing.store.issueRecoveryCode(secret, 1), { status: 'rejected', reason: 'prerequisites-incomplete' })
  for (const changed of ['factor', 'authority', 'generation'] as const) {
    const invalid = fixture()
    if (changed === 'factor') Object.assign(invalid.rows.platform_identity_totp?.[0] ?? {}, { verified_at: null })
    if (changed === 'authority') invalid.afterRead(() => invalid.setTime(2_000))
    assert.equal((await invalid.store.issueRecoveryCode(secret, changed === 'generation' ? 2 : 1)).status, 'rejected')
    assert.equal(invalid.writes.length, 0)
  }
})

test('recovery issuance and acknowledgment roll back every write; unknown commit releases no code and acknowledgment is idempotent', async () => {
  for (let write = 1; write <= 3; write++) {
    for (const operation of ['issue', 'acknowledge'] as const) {
      const f = fixture()
      f.failAtWrite(write)
      await assert.rejects(operation === 'issue' ? f.store.issueRecoveryCode(secret, 1) : f.store.acknowledge(secret, 1),
        persistenceFailure('unavailable'))
      assert.deepEqual(f.calls.slice(-2), ['rollback', 'release'])
    }
  }
  const unknown = fixture()
  unknown.failCommit()
  await assert.rejects(unknown.store.issueRecoveryCode(secret, 1), persistenceFailure('commit-unknown'))
  assert.equal(unknown.calls.at(-1), 'destroy')
  const saved = fixture()
  Object.assign(saved.rows.platform_identity_recovery?.[0] ?? {}, { saved_acknowledged_at: '1000' })
  assert.deepEqual(await saved.store.acknowledge(secret, 1), { status: 'acknowledged' })
  assert.equal(saved.writes.length, 0)
  assert.deepEqual(await saved.store.acknowledge(secret, 2), { status: 'rejected', reason: 'recovery-code-changed' })
})

test('first authenticator start commits encrypted material and caps pending expiry by owner deadline', async () => {
  const f = pendingAuthenticator()
  f.rows.platform_identity_totp = []
  Object.assign(f.rows.platform_identity_bootstrap?.[0] ?? {}, { authority_expires_at: 62_000 })
  const result = await f.store.beginAuthenticator(secret)
  if (result.status !== 'pending') throw new Error('Expected first enrollment')
  assert.equal(result.expiresAt, 62_000)
  assert.equal(f.writes.length, 3)
  assert.ok(f.writes[0]?.sql.includes('INSERT INTO platform_identity_totp'))
  assert.ok(f.writes[2]?.values.includes('authenticator-started'))
  assert.equal(f.calls.at(-2), 'commit')
  const blocked = pendingAuthenticator()
  blocked.rows.platform_identity_totp = []
  Object.assign(blocked.rows.platform_identity_accounts?.[0] ?? {}, { email_verified_at: null })
  assert.deepEqual(await blocked.store.beginAuthenticator(secret), { status: 'rejected' })
  assert.equal(blocked.writes.length, 0)
})

test('incorrect authenticator codes persist failures and a new minute resets the window without accepting replay', async () => {
  const f = pendingAuthenticator()
  const code = ['000000', '111111', '222222', '333333'].find(token => f.totp.validate({ token, timestamp: 61_000, window: 1 }) === null)
  if (!code) throw new Error('No invalid fixture code')
  assert.deepEqual(await f.store.confirmAuthenticator(secret, f.id, code), { status: 'invalid-code' })
  assert.deepEqual(f.writes[0]?.values.slice(0, 2), [1, 61_000])
  f.writes.length = 0
  f.row.failed_attempts = 5
  f.setTime(120_999)
  assert.deepEqual(await f.store.confirmAuthenticator(secret, f.id, code), { status: 'limited' })
  f.setTime(121_000)
  const invalid = ['000000', '111111', '222222', '333333'].find(token => f.totp.validate({ token, timestamp: 121_000, window: 1 }) === null)
  if (!invalid) throw new Error('No invalid later fixture code')
  assert.deepEqual(await f.store.confirmAuthenticator(secret, f.id, invalid), { status: 'invalid-code' })
  assert.deepEqual(f.writes[0]?.values.slice(0, 2), [1, 121_000])
})

test('pending authenticator resumes without writes, expires exactly, and requires explicit matching-ID restart under current authority', async () => {
  const f = pendingAuthenticator()
  const resumed = await f.store.beginAuthenticator(secret)
  if (resumed.status !== 'pending') throw new Error('Expected pending authenticator')
  assert.equal(resumed.enrollmentId, f.id)
  assert.equal(resumed.manualKey === f.totp.secret.base32, true)
  assert.equal(f.writes.length, 0)
  f.setTime(661_000)
  assert.deepEqual(await f.store.beginAuthenticator(secret), { status: 'restart-required', enrollmentId: f.id })
  assert.deepEqual(await f.store.confirmAuthenticator(secret, f.id, f.totp.generate({ timestamp: 661_000 })), { status: 'rejected' })
  assert.deepEqual(await f.store.beginAuthenticator(secret, 'd'.repeat(32)), { status: 'rejected' })
  const restarted = await f.store.beginAuthenticator(secret, f.id)
  if (restarted.status !== 'pending') throw new Error('Expected explicit restart')
  assert.equal(restarted.manualKey === resumed.manualKey, false)
  assert.equal(restarted.enrollmentId === f.id, false)
  assert.equal(restarted.expiresAt, 1_261_000)
  assert.equal(f.writes.length, 3)
  const changedOwner = pendingAuthenticator()
  Object.assign(changedOwner.row, { enrollment_owner_verifier: Buffer.alloc(32, 0) })
  assert.equal((await changedOwner.store.beginAuthenticator(secret)).status, 'restart-required')
})

test('authenticator limits survive restart and confirmation rechecks ID, owner, email, replay and deadlines', async () => {
  const f = pendingAuthenticator()
  f.row.failed_attempts = 5
  const code = f.totp.generate({ timestamp: 61_000 })
  assert.deepEqual(await f.store.confirmAuthenticator(secret, f.id, code), { status: 'limited' })
  assert.equal((await f.store.beginAuthenticator(secret, f.id)).status, 'pending')
  assert.equal(f.writes[0]?.sql.includes('failed_attempts ='), false)
  f.writes.length = 0
  f.setTime(121_000)
  assert.deepEqual(await f.store.confirmAuthenticator(secret, f.id, f.totp.generate({ timestamp: 121_000 })), { status: 'verified' })
  assert.equal(f.writes.length, 3)
  assert.ok(f.writes[0]?.sql.includes('last_accepted_time_step = ?'))
  for (const changed of ['owner', 'email', 'id', 'replay', 'authority-expiry'] as const) {
    const invalid = pendingAuthenticator()
    if (changed === 'owner') invalid.row.enrollment_owner_verifier = Buffer.alloc(32, 0)
    if (changed === 'email') invalid.row.enrollment_email_lookup = Buffer.from('other@example.test')
    if (changed === 'id') invalid.row.enrollment_id = Buffer.alloc(16, 0)
    if (changed === 'replay') Object.assign(invalid.row, { last_accepted_time_step: 2 })
    if (changed === 'authority-expiry') invalid.afterRead(() => invalid.setTime(1_801_000))
    const result = await invalid.store.confirmAuthenticator(secret, invalid.id, invalid.totp.generate({ timestamp: 61_000 }))
    assert.notEqual(result.status, 'verified', changed)
    if (changed !== 'replay') assert.equal(invalid.writes.length, 0, changed)
  }
})

test('authenticator write/audit failures roll back and unknown commit never publishes QR or successful verification', async () => {
  for (let write = 1; write <= 3; write++) {
    const f = pendingAuthenticator()
    f.failAtWrite(write)
    await assert.rejects(f.store.confirmAuthenticator(secret, f.id, f.totp.generate({ timestamp: 61_000 })), persistenceFailure('unavailable'))
    assert.deepEqual(f.calls.slice(-2), ['rollback', 'release'])
  }
  const unknown = pendingAuthenticator()
  unknown.failCommit()
  await assert.rejects(unknown.store.beginAuthenticator(secret, unknown.id), persistenceFailure('commit-unknown'))
  assert.equal(unknown.calls.at(-1), 'destroy')
  const verified = pendingAuthenticator()
  Object.assign(verified.row, { verified_at: 61_000 })
  assert.deepEqual(await verified.store.beginAuthenticator(secret), { status: 'rejected' })
  assert.deepEqual(await verified.store.confirmAuthenticator(secret, verified.id, '123456'), { status: 'rejected' })
})

const emailToken = 'v'.repeat(43)
const marker = 'c'.repeat(32)
const profile = { givenNames: 'Alex', firstLastName: 'Sample', secondLastName: '', password: 'local test password' }
function pendingEmail() {
  const f = fixture()
  Object.assign(f.rows.platform_identity_accounts?.[0] ?? {}, {
    email_verified_at: null, password_hash: null, password_established_at: null,
  })
  f.rows.platform_identity_email_verification_links = [{
    account_id: accountId, email_lookup: Buffer.from('owner@example.test'),
    issued_at: '1000', expires_at: '86401000', consumed_at: null,
  }]
  return f
}

function pendingPassword(passwords?: SyntheticSetupPasswords) {
  const f = fixture(passwords)
  Object.assign(f.rows.platform_identity_accounts?.[0] ?? {}, { password_hash: null, password_established_at: null })
  f.rows.platform_identity_initial_setup_permissions = [{
    account_id: accountId, email_lookup: Buffer.from('owner@example.test'), marker: Buffer.from(marker, 'hex'),
    issued_at: 1000, expires_at: 901000, consumed_at: null,
  }]
  f.rows.platform_identity_setup_restart_links = [{
    account_id: accountId, email_lookup: Buffer.from('owner@example.test'), issued_at: 1000, expires_at: 86401000, consumed_at: null,
  }]
  return f
}

test('synthetic password preparation enforces fixtures, Argon2id parameters and unique salts; failures never produce hashes', async () => {
  const passwords = new SyntheticSetupPasswords()
  assert.deepEqual(await passwords.prepare({ ...profile, password: 'not an allowed credential' }), { status: 'invalid-input' })
  assert.deepEqual(await passwords.prepare({ ...profile, password: 'blocked test password' }), { status: 'blocked-password' })
  const first = await passwords.prepare(profile)
  const second = await passwords.prepare(profile)
  if (first.status !== 'prepared' || second.status !== 'prepared') throw new Error('Expected fictional hashes')
  assert.match(first.hash.toString(), /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/)
  assert.equal(first.hash.equals(second.hash), false)
  assert.equal(await verify(first.hash.toString(), profile.password), true)
  assert.equal(await verify(first.hash.toString(), 'different fictional password'), false)
  const unavailable = new SyntheticSetupPasswords(async () => { throw new Error('Injected check outage') })
  assert.deepEqual(await unavailable.prepare(profile), { status: 'password-check-unavailable' })
  let release = () => {}
  const delayed = new SyntheticSetupPasswords(() => new Promise<boolean>(resolve => { release = () => resolve(true) }))
  const pending = delayed.prepare(profile)
  assert.deepEqual(await new SyntheticSetupPasswords().prepare(profile), { status: 'busy' })
  release()
  assert.equal((await pending).status, 'prepared')
})

test('restart requests remain neutral and confirmations consume only their link without renewing owner authority', async () => {
  const f = pendingPassword()
  assert.deepEqual(await f.store.requestInitialPasswordRestart('unknown@example.test'), { status: 'pending' })
  assert.equal(f.writes.length, 0)
  const issued = await f.store.requestInitialPasswordRestart('OWNER@example.test')
  if (issued.status !== 'issued') throw new Error('Expected restart link')
  const insert = f.writes.find(write => write.sql.includes('INSERT INTO platform_identity_setup_restart_links'))
  assert.deepEqual(insert?.values, [createHash('sha256').update(issued.token).digest(), accountId,
    Buffer.from('owner@example.test'), 1500, 86401500])
  f.rows.platform_identity_setup_restart_state = [{ last_request_at: 1500 }]
  assert.deepEqual(await f.store.requestInitialPasswordRestart('owner@example.test'), { status: 'pending' })
  f.setTime(2000)
  const confirmation = await f.store.confirmInitialPasswordRestart(emailToken, marker)
  if (confirmation.status !== 'confirmed') throw new Error('Expected permission despite expired owner authority')
  assert.equal(confirmation.expiresAt, 902000)
  const bootstrap = f.writes.find(write => write.sql.includes('UPDATE platform_identity_bootstrap'))
  assert.deepEqual(bootstrap?.values.slice(3, 5), [1000, 2000])
  assert.equal(f.writes.some(write => /UPDATE platform_identity_initial_setup_permissions/.test(write.sql)), false)
  for (const change of [{ consumed_at: 1500 }, { email_lookup: Buffer.from('other@example.test') }]) {
    const invalid = pendingPassword()
    Object.assign(invalid.rows.platform_identity_setup_restart_links?.[0] ?? {}, change)
    assert.deepEqual(await invalid.store.confirmInitialPasswordRestart(emailToken, marker), { status: 'rejected' })
    assert.equal(invalid.writes.length, 0)
  }
  const expired = pendingPassword()
  expired.setTime(86401000)
  assert.deepEqual(await expired.store.confirmInitialPasswordRestart(emailToken, marker), { status: 'rejected' })
})

test('password enrollment hashes outside transactions and atomically saves names, invalidates all proof and audits without granting access', async () => {
  const f = pendingPassword(new SyntheticSetupPasswords(async () => {
    assert.equal(f.calls.at(-1), 'release')
    return true
  }))
  assert.deepEqual(await f.store.establishInitialPassword(secret, emailToken, marker, profile), { status: 'established' })
  assert.equal(f.writes.length, 6)
  assert.deepEqual(f.writes[0]?.values.slice(0, 3), ['Alex', 'Sample', null])
  const hash = f.writes[0]?.values[3]
  assert.ok(Buffer.isBuffer(hash))
  assert.equal(await verify(hash.toString(), profile.password), true)
  assert.equal(f.writes.filter(write => write.sql.includes('SET consumed_at = ?')).length, 3)
  assert.equal(f.writes.some(write => write.sql.includes('SET platform_administrator_granted_at')), false)
  assert.equal(JSON.stringify(f.writes).includes(profile.password), false)
  assert.ok(f.writes.some(write => write.values.includes('password-established')))
})

test('password enrollment rechecks changed cookies, authority, address, account and exact permission expiry after preparation', async () => {
  for (const change of ['marker', 'authority', 'email', 'disabled', 'expiry', 'already-set'] as const) {
    const f = pendingPassword(new SyntheticSetupPasswords(async () => {
      const account = f.rows.platform_identity_accounts?.[0]
      const permission = f.rows.platform_identity_initial_setup_permissions?.[0]
      const bootstrap = f.rows.platform_identity_bootstrap?.[0]
      assert.ok(account && permission && bootstrap)
      if (change === 'marker') permission.marker = Buffer.alloc(16, 0)
      if (change === 'authority') bootstrap.authority_verifier = Buffer.alloc(32, 0)
      if (change === 'email') { account.email = 'other@example.test'; account.email_lookup = Buffer.from('other@example.test') }
      if (change === 'disabled') account.enabled = 0
      if (change === 'expiry') { bootstrap.authority_expires_at = 2_000_000; f.setTime(901000) }
      if (change === 'already-set') { account.password_hash = Buffer.from('other-fictional-hash'); account.password_established_at = 1000 }
      return true
    }))
    assert.deepEqual(await f.store.establishInitialPassword(secret, emailToken, marker, profile), { status: 'rejected' }, change)
    assert.equal(f.writes.length, 0, change)
  }
  const noAuthority = pendingPassword()
  assert.deepEqual(await noAuthority.store.establishInitialPassword('bad', emailToken, marker, profile), { status: 'rejected' })
  assert.deepEqual(await noAuthority.store.establishInitialPassword(secret, emailToken, 'd'.repeat(32), profile), { status: 'rejected' })
  const blocked = pendingPassword()
  assert.deepEqual(await blocked.store.establishInitialPassword(secret, emailToken, marker,
    { ...profile, password: 'blocked test password' }), { status: 'blocked-password' })
  assert.equal(blocked.writes.length, 0)
})

test('every password write and restart audit failure rolls back; unknown commit never reports enrollment success', async () => {
  for (let write = 1; write <= 6; write++) {
    const f = pendingPassword()
    f.failAtWrite(write)
    await assert.rejects(f.store.establishInitialPassword(secret, emailToken, marker, profile), persistenceFailure('unavailable'))
    assert.deepEqual(f.calls.slice(-2), ['rollback', 'release'])
  }
  const unknown = pendingPassword(new SyntheticSetupPasswords(async () => { unknown.failCommit(); return true }))
  await assert.rejects(unknown.store.establishInitialPassword(secret, emailToken, marker, profile), persistenceFailure('commit-unknown'))
  assert.equal(unknown.writes.length, 6)
  const restart = pendingPassword()
  restart.failAtWrite(4)
  await assert.rejects(restart.store.confirmInitialPasswordRestart(emailToken, marker), persistenceFailure('unavailable'))
  assert.deepEqual(restart.calls.slice(-2), ['rollback', 'release'])
})

test('email request persists only a verifier and enforces durable resend timing and current owner authority', async () => {
  const f = pendingEmail()
  const result = await f.store.requestEmailVerification(secret)
  assert.equal(result.status, 'issued')
  if (result.status !== 'issued') throw new Error('Expected verification link')
  assert.equal(result.email, 'owner@example.test')
  assert.match(result.token, /^[A-Za-z0-9_-]{43}$/)
  const insert = f.writes.find(write => write.sql.includes('INSERT INTO platform_identity_email_verification_links'))
  assert.deepEqual(insert?.values, [createHash('sha256').update(result.token).digest(),
    accountId, Buffer.from(result.email), 1500, 86_401_500])
  f.rows.platform_identity_email_verification_state = [{ last_request_at: '1500' }]
  assert.deepEqual(await f.store.requestEmailVerification(secret), { status: 'pending' })
  assert.equal(f.writes.filter(write => write.sql.includes('INSERT INTO platform_identity_email_verification_links')).length, 1)
  const waiting = pendingEmail()
  let reads = 0
  waiting.afterRead(() => { if (++reads === 6) waiting.setTime(2000) })
  assert.deepEqual(await waiting.store.requestEmailVerification(secret), { status: 'rejected', reason: 'invalid-authority' })
  assert.equal(waiting.writes.length, 0)
})

test('email confirmation atomically verifies, invalidates links and issues a separately bound 15-minute permission', async () => {
  const f = pendingEmail()
  const confirmed = await f.store.confirmEmailVerification(emailToken, marker)
  if (confirmed.status !== 'confirmed') throw new Error('Expected confirmed email')
  assert.equal(confirmed.expiresAt, 901_500)
  assert.equal(f.writes.length, 5)
  const permission = f.writes.find(write => write.sql.includes('INSERT INTO platform_identity_initial_setup_permissions'))
  assert.deepEqual(permission?.values, [createHash('sha256').update(confirmed.permission).digest(), accountId,
    Buffer.from('owner@example.test'), Buffer.from(marker, 'hex'), 1500, 901_500])
  const bootstrap = f.writes.find(write => write.sql.includes('UPDATE platform_identity_bootstrap'))
  assert.deepEqual(bootstrap?.values.slice(3, 5), [1000, 2000])
  assert.equal(f.writes.some(write => write.sql.includes('platform_administrator_granted_at =')), false)
  Object.assign(f.rows.platform_identity_accounts?.[0] ?? {}, { email_verified_at: 1500 })
  f.rows.platform_identity_initial_setup_permissions = [{
    account_id: accountId, email_lookup: Buffer.from('owner@example.test'), marker: Buffer.from(marker, 'hex'),
    issued_at: 1500, expires_at: 901_500, consumed_at: null,
  }]
  assert.deepEqual(await f.store.inspectInitialPasswordPermission(confirmed.permission, marker), { email: 'owner@example.test' })
  assert.equal(await f.store.inspectInitialPasswordPermission(confirmed.permission, 'd'.repeat(32)), undefined)
  f.setTime(901_500)
  assert.equal(await f.store.inspectInitialPasswordPermission(confirmed.permission, marker), undefined)
})

test('email proof rejects exact expiry, replay, changed account/address, and closure without writes', async () => {
  for (const change of [
    { consumed_at: 1200 }, { account_id: 'another-account' }, { email_lookup: Buffer.from('old@example.test') },
  ]) {
    const f = pendingEmail()
    Object.assign(f.rows.platform_identity_email_verification_links?.[0] ?? {}, change)
    assert.deepEqual(await f.store.confirmEmailVerification(emailToken, marker), { status: 'rejected' })
    assert.equal(f.writes.length, 0)
  }
  const expired = pendingEmail()
  let reads = 0
  expired.afterRead(() => { if (++reads === 6) expired.setTime(86_401_000) })
  assert.deepEqual(await expired.store.confirmEmailVerification(emailToken, marker), { status: 'rejected' })
  assert.equal(expired.writes.length, 0)
  const closed = pendingEmail()
  Object.assign(closed.rows.platform_identity_bootstrap?.[0] ?? {}, { completed_at: 1000 })
  assert.deepEqual(await closed.store.confirmEmailVerification(emailToken, marker), { status: 'rejected' })
  assert.equal(closed.writes.length, 0)
})

test('email verification failures roll back all changes and never publish proof on unknown commit', async () => {
  for (const failAt of [3, 5]) {
    const f = pendingEmail()
    f.failAtWrite(failAt)
    await assert.rejects(f.store.confirmEmailVerification(emailToken, marker), persistenceFailure('unavailable'))
    assert.deepEqual(f.calls.slice(-2), ['rollback', 'release'])
    assert.equal(f.calls.includes('commit'), false)
  }
  const unknown = pendingEmail()
  unknown.failCommit()
  await assert.rejects(unknown.store.confirmEmailVerification(emailToken, marker), persistenceFailure('commit-unknown'))
  assert.deepEqual(unknown.calls.slice(-2), ['commit', 'destroy'])
})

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

test('completion rolls back every write, surfaces unknown commit, and rechecks expired authority or changed prerequisites', async () => {
  for (let write = 1; write <= 3; write++) {
    const f = fixture()
    Object.assign(f.rows.platform_identity_recovery?.[0] ?? {}, { saved_acknowledged_at: '1200' })
    f.failAtWrite(write)
    await assert.rejects(f.store.complete(secret), persistenceFailure('unavailable'))
    assert.deepEqual(f.calls.slice(-2), ['rollback', 'release'])
  }
  const unknown = fixture()
  Object.assign(unknown.rows.platform_identity_recovery?.[0] ?? {}, { saved_acknowledged_at: '1200' })
  unknown.failCommit()
  await assert.rejects(unknown.store.complete(secret), persistenceFailure('commit-unknown'))
  assert.equal(unknown.calls.at(-1), 'destroy')
  for (const change of ['expiry', 'factor', 'code', 'account', 'closed'] as const) {
    const f = fixture()
    Object.assign(f.rows.platform_identity_recovery?.[0] ?? {}, { saved_acknowledged_at: '1200' })
    if (change === 'expiry') f.afterRead(() => f.setTime(2_000))
    if (change === 'factor') Object.assign(f.rows.platform_identity_totp?.[0] ?? {}, { verified_at: null })
    if (change === 'code') Object.assign(f.rows.platform_identity_recovery?.[0] ?? {}, { saved_acknowledged_at: null })
    if (change === 'account') Object.assign(f.rows.platform_identity_accounts?.[0] ?? {}, { enabled: 0 })
    if (change === 'closed') Object.assign(f.rows.platform_identity_bootstrap?.[0] ?? {}, { completed_at: '1200' })
    assert.equal((await f.store.complete(secret)).status, 'rejected', change)
    assert.equal(f.writes.length, 0, change)
  }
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
