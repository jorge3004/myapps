import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import { createPool, type RowDataPacket } from 'mysql2/promise'
import { createMySqlAdministratorSetup, SetupPersistenceError } from './mysqlAdministratorSetup.js'
import {
  assertSetupTestConnection, setupDatabaseLockName, setupTestConfiguration,
  setupTestConnectionFailure, setupTestTransportOptions,
} from './mysqlSetupTestSafety.js'
import { assertCurrentSchema, loadMigrations } from '../database/migrations.js'
import { initializeMySqlSession } from '../database/mysqlSession.js'
import { verify } from 'argon2'
import { SyntheticSetupPasswords, type SyntheticSetupInput } from './local/setupPasswords.js'
import { SetupAuthenticator } from './setupAuthenticator.js'
import { Secret, TOTP } from 'otpauth'

test('isolated MySQL administrator setup transactions', { timeout: 420_000 }, async t => {
  const configuration = setupTestConfiguration(process.env)
  const { database, host, port, user, password } = configuration
  const pool = createPool({
    host, port, user, password, database, connectionLimit: 4, connectTimeout: 5_000,
    multipleStatements: false, supportBigNumbers: true, bigNumberStrings: true,
    ...await setupTestTransportOptions(configuration),
  })
  const owner = await pool.getConnection().catch(async error => {
    await pool.end()
    throw new Error(setupTestConnectionFailure(error))
  })
  const lockName = setupDatabaseLockName(database)
  let locked = false
  let fixtureInserted = false
  let accountId: string = randomUUID()
  const ownerEmail = `${accountId}@example.test`
  const collisionId = randomUUID()
  let clock = 1_500
  let recoveryGeneration = 0
  const authenticator = new SetupAuthenticator(randomBytes(32))
  const store = createMySqlAdministratorSetup(pool, () => clock, undefined, authenticator)
  try {
    await initializeMySqlSession(owner)
    await assertSetupTestConnection(async sql => (await owner.query<RowDataPacket[]>(sql))[0], database)
    const [lock] = await owner.query<RowDataPacket[]>('SELECT GET_LOCK(?, 0) AS acquired', [lockName])
    if (String(lock[0]?.acquired) !== '1') throw new Error('Another setup integration test is using this database')
    locked = true
    const tables = [
      'platform_identity_accounts', 'platform_identity_totp', 'platform_identity_recovery',
      'platform_identity_bootstrap', 'platform_identity_setup_events',
      'platform_identity_setup_owner_codes',
      'platform_identity_email_verification_state', 'platform_identity_email_verification_links',
      'platform_identity_initial_setup_permissions',
      'platform_identity_setup_restart_state', 'platform_identity_setup_restart_links',
    ]
    await assertCurrentSchema({
      read: async (sql, values) => (await owner.execute<RowDataPacket[]>(sql, values))[0],
    }, await loadMigrations())
    for (const table of tables.filter(value => value !== 'platform_identity_bootstrap')) {
      const [count] = await owner.query<RowDataPacket[]>(`SELECT COUNT(*) AS count FROM ${table}`)
      if (String(count[0]?.count) !== '0') throw new Error('Refusing to modify a nonempty identity test database')
    }
    const [initial] = await owner.query<RowDataPacket[]>('SELECT * FROM platform_identity_bootstrap')
    const bootstrap = initial[0]
    if (initial.length !== 1 || !bootstrap || bootstrap.singleton !== 'initial' ||
        String(bootstrap.revision) !== '0' || [
          bootstrap.account_id, bootstrap.authority_account_id, bootstrap.authority_verifier,
          bootstrap.authority_issued_at, bootstrap.authority_expires_at, bootstrap.completed_at,
        ].some(value => value !== null)) throw new Error('Refusing to reset an initialized bootstrap')

    await t.test('private provisioning and web exchange preserve the deadline, survive restart and consume one code once', async () => {
      const code = randomBytes(32).toString('hex')
      const provisioned = await store.provisionOwnerCode(ownerEmail, code)
      if (provisioned.status === 'closed') throw new Error('Empty fixture bootstrap unexpectedly closed')
      accountId = provisioned.accountId
      fixtureInserted = true
      assert.equal(provisioned.status, 'provisioned')
      assert.equal(provisioned.expiresAt, 1_801_500)
      const [pending] = await owner.execute<RowDataPacket[]>(`SELECT email_verified_at, password_hash,
        platform_administrator_granted_at FROM platform_identity_accounts WHERE id = ?`, [accountId])
      assert.equal(pending[0]?.email_verified_at, null)
      assert.equal(pending[0]?.password_hash, null)
      assert.equal(pending[0]?.platform_administrator_granted_at, null)
      clock = 2_000
      assert.deepEqual(await store.provisionOwnerCode(ownerEmail.toUpperCase(), code), {
        status: 'unchanged', accountId, expiresAt: 1_801_500,
      })
      await owner.execute(`INSERT INTO platform_identity_setup_events
        (id, setup_revision, account_id, event_type, actor_kind, occurred_at)
        VALUES (?, 2, ?, 'owner-code-exchanged', 'owner-code', 2000)`, [collisionId, accountId])
      await assert.rejects(store.exchangeOwnerCode(code), error =>
        error instanceof SetupPersistenceError && error.kind === 'unavailable')
      const [unconsumed] = await owner.query<RowDataPacket[]>('SELECT consumed_at FROM platform_identity_setup_owner_codes')
      assert.equal(unconsumed[0]?.consumed_at, null)
      await owner.execute('DELETE FROM platform_identity_setup_events WHERE id = ?', [collisionId])
      const exchanged = await Promise.all([store.exchangeOwnerCode(code), store.exchangeOwnerCode(code)])
      assert.equal(exchanged.filter(result => result.status === 'authorized').length, 1)
      assert.equal(exchanged.filter(result => result.status === 'rejected').length, 1)
      const success = exchanged.find(result => result.status === 'authorized')
      if (!success || success.status !== 'authorized') throw new Error('Expected one web authorization')
      assert.equal(success.expiresAt, 1_801_500)
      assert.deepEqual(await store.inspect(success.secret), { status: 'allowed', nextStep: 'account' })
      const renewed = randomBytes(32).toString('hex')
      const renewal = await store.provisionOwnerCode(ownerEmail, renewed)
      assert.equal(renewal.status, 'provisioned')
      assert.deepEqual(await store.inspect(success.secret), { status: 'rejected', reason: 'invalid-authority' })
      await assert.rejects(store.provisionOwnerCode(ownerEmail, code), error =>
        error instanceof SetupPersistenceError && error.kind === 'invalid-state')
      clock = 1_802_000
      assert.deepEqual(await store.exchangeOwnerCode(renewed), { status: 'rejected', reason: 'invalid-authority' })
      assert.deepEqual(await store.provisionOwnerCode(ownerEmail, renewed), {
        status: 'unchanged', accountId, expiresAt: 1_802_000,
      })
    })
    await t.test('persistent email proof survives restart, expires exactly, rolls back with audit and confirms once across competing links', async () => {
      const authority = await store.authorizeFromTrustedTerminal()
      if (authority.status !== 'authorized') throw new Error('Expected fixture owner authority')
      const issuedAt = clock
      const first = await store.requestEmailVerification(authority.secret)
      if (first.status !== 'issued') throw new Error('Expected first verification message')
      await store.recordEmailDelivery(first.token, 'accepted')
      assert.deepEqual(await store.requestEmailVerification(authority.secret), { status: 'pending' })
      const [stored] = await owner.query<RowDataPacket[]>('SELECT verifier, delivery_state FROM platform_identity_email_verification_links')
      assert.equal(stored.length, 1)
      assert.deepEqual(stored[0]?.verifier, createHash('sha256').update(first.token).digest())
      assert.equal(stored[0]?.delivery_state, 'accepted')
      clock += 60_000
      const second = await store.requestEmailVerification(authority.secret)
      if (second.status !== 'issued') throw new Error('Expected resend after 60 seconds')
      clock = issuedAt + 86_400_000
      const marker = randomBytes(16).toString('hex')
      const restarted = createMySqlAdministratorSetup(pool, () => clock)
      assert.deepEqual(await restarted.confirmEmailVerification(first.token, marker), { status: 'rejected' })
      const renewed = await restarted.authorizeFromTrustedTerminal()
      if (renewed.status !== 'authorized') throw new Error('Expected fresh fixture owner authority')
      const third = await restarted.requestEmailVerification(renewed.secret)
      if (third.status !== 'issued') throw new Error('Expected new pending verification link')
      const [before] = await owner.query<RowDataPacket[]>('SELECT revision, authority_expires_at FROM platform_identity_bootstrap')
      await owner.execute(`INSERT INTO platform_identity_setup_events
        (id, setup_revision, account_id, event_type, actor_kind, occurred_at)
        VALUES (?, ?, ?, 'email-verified', 'email-link', ?)`,
      [collisionId, Number(before[0]?.revision) + 1, accountId, clock])
      await assert.rejects(restarted.confirmEmailVerification(second.token, marker), error =>
        error instanceof SetupPersistenceError && error.kind === 'unavailable')
      const [pending] = await owner.execute<RowDataPacket[]>('SELECT email_verified_at FROM platform_identity_accounts WHERE id = ?', [accountId])
      assert.equal(pending[0]?.email_verified_at, null)
      const [unconsumed] = await owner.query<RowDataPacket[]>('SELECT consumed_at FROM platform_identity_email_verification_links')
      assert.equal(unconsumed.every(row => row.consumed_at === null), true)
      const [permissions] = await owner.query<RowDataPacket[]>('SELECT COUNT(*) AS count FROM platform_identity_initial_setup_permissions')
      assert.equal(String(permissions[0]?.count), '0')
      await owner.execute('DELETE FROM platform_identity_setup_events WHERE id = ?', [collisionId])
      const outcomes = await Promise.all([
        restarted.confirmEmailVerification(second.token, marker), store.confirmEmailVerification(third.token, marker),
      ])
      assert.equal(outcomes.filter(result => result.status === 'confirmed').length, 1)
      assert.equal(outcomes.filter(result => result.status === 'rejected').length, 1)
      const success = outcomes.find(result => result.status === 'confirmed')
      if (!success || success.status !== 'confirmed') throw new Error('Expected exactly one confirmed email')
      assert.equal(success.expiresAt, clock + 900_000)
      assert.deepEqual(await createMySqlAdministratorSetup(pool, () => clock).inspectInitialPasswordPermission(success.permission, marker), { email: ownerEmail })
      assert.equal(await store.inspectInitialPasswordPermission(success.permission, randomBytes(16).toString('hex')), undefined)
      const [after] = await owner.query<RowDataPacket[]>('SELECT authority_expires_at FROM platform_identity_bootstrap')
      assert.equal(String(after[0]?.authority_expires_at), String(before[0]?.authority_expires_at))
      const [account] = await owner.execute<RowDataPacket[]>('SELECT password_hash, platform_administrator_granted_at FROM platform_identity_accounts WHERE id = ?', [accountId])
      assert.equal(account[0]?.password_hash, null)
      assert.equal(account[0]?.platform_administrator_granted_at, null)
      clock += 900_000
      assert.equal(await store.inspectInitialPasswordPermission(success.permission, marker), undefined)
      assert.deepEqual(await store.confirmEmailVerification(second.token, marker), { status: 'rejected' })
    })
    await t.test('restart links survive restart, retain older proof, enforce exact expiry and confirm independently without owner renewal', async () => {
      assert.deepEqual(await store.requestInitialPasswordRestart('unknown@example.test'), { status: 'pending' })
      const first = await store.requestInitialPasswordRestart(ownerEmail)
      if (first.status !== 'issued') throw new Error('Expected setup restart')
      await store.recordEmailDelivery(first.token, 'accepted', 'setup')
      assert.deepEqual(await store.requestInitialPasswordRestart(ownerEmail), { status: 'pending' })
      const issuedAt = clock
      clock += 60_000
      const second = await store.requestInitialPasswordRestart(ownerEmail)
      if (second.status !== 'issued') throw new Error('Expected older unused setup links to remain')
      clock = issuedAt + 86_400_000
      assert.deepEqual(await store.confirmInitialPasswordRestart(first.token, randomBytes(16).toString('hex')), { status: 'rejected' })
      const restarted = createMySqlAdministratorSetup(pool, () => clock)
      const confirmation = await restarted.confirmInitialPasswordRestart(second.token, randomBytes(16).toString('hex'))
      if (confirmation.status !== 'confirmed') throw new Error('Expected independent setup-link confirmation')
      assert.equal(confirmation.expiresAt, clock + 900_000)
      assert.deepEqual(await store.confirmInitialPasswordRestart(second.token, randomBytes(16).toString('hex')), { status: 'rejected' })
      const [row] = await owner.query<RowDataPacket[]>('SELECT authority_expires_at FROM platform_identity_bootstrap')
      assert.ok(Number(row[0]?.authority_expires_at) < clock)
      const [links] = await owner.query<RowDataPacket[]>('SELECT verifier FROM platform_identity_setup_restart_links')
      assert.deepEqual(links.find(link => Buffer.isBuffer(link.verifier) &&
        link.verifier.equals(createHash('sha256').update(first.token).digest()))?.verifier, createHash('sha256').update(first.token).digest())
      clock += 60_000
    })
    await t.test('password checks and audit rollback preserve proof; different permissions compete in SQL and establish one Argon2id credential', async () => {
      const profile = { givenNames: 'Alex', firstLastName: 'Sample', secondLastName: 'Example', password: 'local test password' }
      const authority = await store.authorizeFromTrustedTerminal()
      if (authority.status !== 'authorized') throw new Error('Expected owner authority')
      const link = await store.requestInitialPasswordRestart(ownerEmail)
      if (link.status !== 'issued') throw new Error('Expected setup restart')
      const marker = randomBytes(16).toString('hex')
      const confirmed = await store.confirmInitialPasswordRestart(link.token, marker)
      if (confirmed.status !== 'confirmed') throw new Error('Expected setup permission')
      assert.deepEqual(await store.establishInitialPassword(authority.secret, confirmed.permission, marker,
        { ...profile, password: 'blocked test password' }), { status: 'blocked-password' })
      const unavailable = createMySqlAdministratorSetup(pool, () => clock,
        new SyntheticSetupPasswords(async () => { throw new Error('Injected fixture check failure') }))
      assert.deepEqual(await unavailable.establishInitialPassword(authority.secret, confirmed.permission, marker, profile),
        { status: 'password-check-unavailable' })
      assert.deepEqual(await store.inspectInitialPasswordPermission(confirmed.permission, marker), { email: ownerEmail })
      const [before] = await owner.query<RowDataPacket[]>('SELECT revision FROM platform_identity_bootstrap')
      await owner.execute(`INSERT INTO platform_identity_setup_events
        (id, setup_revision, account_id, event_type, actor_kind, occurred_at)
        VALUES (?, ?, ?, 'password-established', 'setup-authority', ?)`,
      [collisionId, Number(before[0]?.revision) + 1, accountId, clock])
      await assert.rejects(store.establishInitialPassword(authority.secret, confirmed.permission, marker, profile),
        error => error instanceof SetupPersistenceError && error.kind === 'unavailable')
      const [rolledBack] = await owner.execute<RowDataPacket[]>('SELECT given_names, password_hash FROM platform_identity_accounts WHERE id = ?', [accountId])
      assert.equal(rolledBack[0]?.given_names, null)
      assert.equal(rolledBack[0]?.password_hash, null)
      assert.deepEqual(await store.inspectInitialPasswordPermission(confirmed.permission, marker), { email: ownerEmail })
      await owner.execute('DELETE FROM platform_identity_setup_events WHERE id = ?', [collisionId])
      clock += 60_000
      const another = await store.requestInitialPasswordRestart(ownerEmail)
      if (another.status !== 'issued') throw new Error('Expected second setup restart')
      const otherMarker = randomBytes(16).toString('hex')
      const other = await store.confirmInitialPasswordRestart(another.token, otherMarker)
      if (other.status !== 'confirmed') throw new Error('Expected another live permission')
      assert.deepEqual(await store.inspectInitialPasswordPermission(confirmed.permission, marker), { email: ownerEmail })
      let prepared = () => {}
      let release = () => {}
      const firstPrepared = new Promise<void>(resolve => { prepared = resolve })
      const bothPrepared = new Promise<void>(resolve => { release = resolve })
      const firstPasswords = new SyntheticSetupPasswords()
      const secondPasswords = new SyntheticSetupPasswords()
      const firstPrepare = firstPasswords.prepare.bind(firstPasswords)
      const secondPrepare = secondPasswords.prepare.bind(secondPasswords)
      t.mock.method(firstPasswords, 'prepare', async (input: SyntheticSetupInput) => {
        const result = await firstPrepare(input)
        prepared()
        await bothPrepared
        return result
      })
      t.mock.method(secondPasswords, 'prepare', async (input: SyntheticSetupInput) => {
        const result = await secondPrepare(input)
        release()
        return result
      })
      const first = createMySqlAdministratorSetup(pool, () => clock, firstPasswords)
        .establishInitialPassword(authority.secret, confirmed.permission, marker, profile)
      await firstPrepared
      const second = createMySqlAdministratorSetup(pool, () => clock, secondPasswords)
        .establishInitialPassword(authority.secret, other.permission, otherMarker, profile).finally(release)
      const outcomes = await Promise.all([first, second])
      assert.equal(outcomes.filter(result => result.status === 'established').length, 1)
      assert.equal(outcomes.filter(result => result.status === 'rejected').length, 1)
      const [account] = await owner.execute<RowDataPacket[]>(`SELECT given_names, first_last_name, second_last_name,
        password_hash, platform_administrator_granted_at FROM platform_identity_accounts WHERE id = ?`, [accountId])
      assert.equal(account[0]?.given_names, 'Alex')
      assert.equal(account[0]?.first_last_name, 'Sample')
      assert.equal(account[0]?.second_last_name, 'Example')
      const hash: unknown = account[0]?.password_hash
      assert.ok(Buffer.isBuffer(hash))
      assert.equal(await verify(hash.toString(), profile.password), true)
      assert.equal(account[0]?.platform_administrator_granted_at, null)
      for (const table of ['platform_identity_initial_setup_permissions', 'platform_identity_setup_restart_links']) {
        const [live] = await owner.query<RowDataPacket[]>(`SELECT COUNT(*) AS count FROM ${table} WHERE consumed_at IS NULL`)
        assert.equal(String(live[0]?.count), '0')
      }
      assert.equal(await store.inspectInitialPasswordPermission(confirmed.permission, marker), undefined)
      assert.deepEqual(await store.requestInitialPasswordRestart(ownerEmail), { status: 'pending' })
      assert.deepEqual(await store.establishInitialPassword(authority.secret, confirmed.permission, marker, profile), { status: 'rejected' })
      assert.deepEqual(await store.inspect(authority.secret), { status: 'allowed', nextStep: 'authenticator' })
    })
    await t.test('protected authenticator resumes, expires, preserves limits across restart, rolls back audit and confirms once', async () => {
      const authority = await store.authorizeFromTrustedTerminal()
      if (authority.status !== 'authorized') throw new Error('Expected fixture owner authority')
      const pending = await store.beginAuthenticator(authority.secret)
      if (pending.status !== 'pending') throw new Error('Expected pending authenticator')
      const restartedStore = createMySqlAdministratorSetup(pool, () => clock, undefined, authenticator)
      const resumed = await restartedStore.beginAuthenticator(authority.secret)
      if (resumed.status !== 'pending') throw new Error('Expected resumable authenticator')
      assert.equal(resumed.enrollmentId, pending.enrollmentId)
      assert.equal(resumed.manualKey === pending.manualKey, true)
      assert.equal(resumed.expiresAt, pending.expiresAt)
      const [stored] = await owner.query<RowDataPacket[]>('SELECT encrypted_secret FROM platform_identity_totp')
      const encrypted: unknown = stored[0]?.encrypted_secret
      assert.ok(Buffer.isBuffer(encrypted))
      assert.equal(encrypted.includes(pending.manualKey), false)
      clock = pending.expiresAt
      assert.equal((await store.beginAuthenticator(authority.secret)).status, 'restart-required')
      const replacement = await store.beginAuthenticator(authority.secret, pending.enrollmentId)
      if (replacement.status !== 'pending') throw new Error('Expected replacement authenticator')
      assert.equal(replacement.manualKey === pending.manualKey, false)
      assert.deepEqual(await store.confirmAuthenticator(authority.secret, pending.enrollmentId, '000000'), { status: 'rejected' })
      const totp = new TOTP({ secret: Secret.fromBase32(replacement.manualKey), algorithm: 'SHA1', digits: 6, period: 30 })
      const badCode = ['000000', '111111', '222222', '333333'].find(token => totp.validate({ token, timestamp: clock, window: 1 }) === null)
      if (!badCode) throw new Error('No invalid fixture code')
      assert.deepEqual(await store.confirmAuthenticator(authority.secret, replacement.enrollmentId, badCode), { status: 'invalid-code' })
      const next = await restartedStore.beginAuthenticator(authority.secret, replacement.enrollmentId)
      if (next.status !== 'pending') throw new Error('Expected explicit second replacement')
      const [attempts] = await owner.query<RowDataPacket[]>('SELECT failed_attempts FROM platform_identity_totp')
      assert.equal(String(attempts[0]?.failed_attempts), '1')
      const currentTotp = new TOTP({ secret: Secret.fromBase32(next.manualKey), algorithm: 'SHA1', digits: 6, period: 30 })
      const code = currentTotp.generate({ timestamp: clock })
      const [before] = await owner.query<RowDataPacket[]>('SELECT revision FROM platform_identity_bootstrap')
      await owner.execute(`INSERT INTO platform_identity_setup_events
        (id, setup_revision, account_id, event_type, actor_kind, occurred_at)
        VALUES (?, ?, ?, 'authenticator-verified', 'setup-authority', ?)`,
      [collisionId, Number(before[0]?.revision) + 1, accountId, clock])
      await assert.rejects(store.confirmAuthenticator(authority.secret, next.enrollmentId, code), error =>
        error instanceof SetupPersistenceError && error.kind === 'unavailable')
      const [rolledBack] = await owner.query<RowDataPacket[]>('SELECT verified_at, last_accepted_time_step FROM platform_identity_totp')
      assert.equal(rolledBack[0]?.verified_at, null)
      assert.equal(rolledBack[0]?.last_accepted_time_step, null)
      await owner.execute('DELETE FROM platform_identity_setup_events WHERE id = ?', [collisionId])
      const results = await Promise.all([
        store.confirmAuthenticator(authority.secret, next.enrollmentId, code),
        restartedStore.confirmAuthenticator(authority.secret, next.enrollmentId, code),
      ])
      assert.equal(results.filter(result => result.status === 'verified').length, 1)
      assert.equal(results.filter(result => result.status === 'rejected').length, 1)
      assert.deepEqual(await store.beginAuthenticator(authority.secret), { status: 'rejected' })
      assert.deepEqual(await store.inspect(authority.secret), { status: 'allowed', nextStep: 'recovery-code' })
      const [after] = await owner.query<RowDataPacket[]>('SELECT authority_expires_at, completed_at FROM platform_identity_bootstrap')
      assert.equal(String(after[0]?.authority_expires_at), String(authority.expiresAt))
      assert.equal(after[0]?.completed_at, null)
    })
    await t.test('one verifier-only recovery code survives restart, replaces explicitly, rejects stale tabs and rolls back audit', async () => {
      const authority = await store.authorizeFromTrustedTerminal()
      if (authority.status !== 'authorized') throw new Error('Expected fixture owner authority')
      const [before] = await owner.query<RowDataPacket[]>('SELECT revision FROM platform_identity_bootstrap')
      await owner.execute(`INSERT INTO platform_identity_setup_events
        (id, setup_revision, account_id, event_type, actor_kind, occurred_at)
        VALUES (?, ?, ?, 'recovery-code-issued', 'setup-authority', ?)`,
      [collisionId, Number(before[0]?.revision) + 1, accountId, clock])
      await assert.rejects(store.issueRecoveryCode(authority.secret, null), error =>
        error instanceof SetupPersistenceError && error.kind === 'unavailable')
      const [empty] = await owner.query<RowDataPacket[]>('SELECT COUNT(*) AS count FROM platform_identity_recovery')
      assert.equal(String(empty[0]?.count), '0')
      await owner.execute('DELETE FROM platform_identity_setup_events WHERE id = ?', [collisionId])
      const competing = await Promise.all([
        store.issueRecoveryCode(authority.secret, null), store.issueRecoveryCode(authority.secret, null),
      ])
      assert.equal(competing.filter(result => result.status === 'issued').length, 1)
      const issued = competing.find(result => result.status === 'issued')
      if (!issued || issued.status !== 'issued') throw new Error('Expected issued recovery code')
      const restarted = createMySqlAdministratorSetup(pool, () => clock, undefined, authenticator)
      assert.deepEqual(await restarted.inspectRecoveryCode(authority.secret), { status: 'allowed', generation: 1, saved: false })
      assert.deepEqual(await restarted.issueRecoveryCode(authority.secret, null),
        { status: 'rejected', reason: 'recovery-code-changed' })
      const replacements = await Promise.all([
        store.issueRecoveryCode(authority.secret, 1), restarted.issueRecoveryCode(authority.secret, 1),
      ])
      assert.equal(replacements.filter(result => result.status === 'issued').length, 1)
      const replacement = replacements.find(result => result.status === 'issued')
      if (!replacement || replacement.status !== 'issued') throw new Error('Expected replacement recovery code')
      recoveryGeneration = replacement.generation
      assert.equal(replacement.code === issued.code, false)
      const [stored] = await owner.query<RowDataPacket[]>('SELECT verifier, saved_acknowledged_at, consumed_at FROM platform_identity_recovery')
      assert.deepEqual(stored[0]?.verifier, createHash('sha256').update(replacement.code).digest())
      assert.notDeepEqual(stored[0]?.verifier, createHash('sha256').update(issued.code).digest())
      assert.equal(stored[0]?.saved_acknowledged_at, null)
      assert.equal(stored[0]?.consumed_at, null)
      assert.deepEqual(await store.acknowledge(authority.secret, 1), { status: 'rejected', reason: 'recovery-code-changed' })
      const [revision] = await owner.query<RowDataPacket[]>('SELECT revision FROM platform_identity_bootstrap')
      await owner.execute(`INSERT INTO platform_identity_setup_events
        (id, setup_revision, account_id, event_type, actor_kind, occurred_at)
        VALUES (?, ?, ?, 'recovery-code-saved', 'setup-authority', ?)`,
      [collisionId, Number(revision[0]?.revision) + 1, accountId, clock])
      await assert.rejects(store.acknowledge(authority.secret, recoveryGeneration), error =>
        error instanceof SetupPersistenceError && error.kind === 'unavailable')
      const [unacknowledged] = await owner.query<RowDataPacket[]>('SELECT saved_acknowledged_at FROM platform_identity_recovery')
      assert.equal(unacknowledged[0]?.saved_acknowledged_at, null)
      await owner.execute('DELETE FROM platform_identity_setup_events WHERE id = ?', [collisionId])
      assert.deepEqual(await store.inspect(authority.secret), { status: 'allowed', nextStep: 'acknowledgment' })
    })

    await t.test('audit failure rolls back authority issuance', async () => {
      const [before] = await owner.query<RowDataPacket[]>('SELECT revision, authority_verifier FROM platform_identity_bootstrap')
      const revision = Number(before[0]?.revision)
      await owner.execute(`INSERT INTO platform_identity_setup_events
        (id, setup_revision, account_id, event_type, actor_kind, occurred_at)
        VALUES (?, ?, ?, 'authority-issued', 'trusted-terminal', 1000)`, [collisionId, revision + 1, accountId])
      await assert.rejects(store.authorizeFromTrustedTerminal(), error =>
        error instanceof SetupPersistenceError && error.kind === 'unavailable')
      const [rows] = await owner.query<RowDataPacket[]>('SELECT revision, authority_verifier FROM platform_identity_bootstrap')
      assert.equal(String(rows[0]?.revision), String(revision))
      assert.deepEqual(rows[0]?.authority_verifier, before[0]?.authority_verifier)
      await owner.execute('DELETE FROM platform_identity_setup_events WHERE id = ?', [collisionId])
    })

    const issued = await store.authorizeFromTrustedTerminal()
    if (issued.status !== 'authorized') throw new Error('Fixture authorization rejected')
    assert.equal(issued.expiresAt, clock + 1_800_000)
    const [authority] = await owner.query<RowDataPacket[]>(
      'SELECT authority_issued_at, authority_expires_at FROM platform_identity_bootstrap',
    )
    assert.equal(String(authority[0]?.authority_issued_at), String(clock))
    assert.equal(String(authority[0]?.authority_expires_at), String(clock + 1_800_000))
    const proof = issued.secret
    await t.test('current server state requires saved-code acknowledgment', async () => {
      assert.deepEqual(await store.inspect(proof), { status: 'allowed', nextStep: 'acknowledgment' })
      assert.deepEqual(await store.complete(proof), { status: 'rejected', reason: 'prerequisites-incomplete' })
      const [before] = await owner.query<RowDataPacket[]>('SELECT revision FROM platform_identity_bootstrap')
      const acknowledgments = await Promise.all([store.acknowledge(proof, recoveryGeneration), store.acknowledge(proof, recoveryGeneration)])
      assert.equal(acknowledgments.filter(result => result.status === 'acknowledged').length, 2)
      const [after] = await owner.query<RowDataPacket[]>('SELECT revision FROM platform_identity_bootstrap')
      assert.equal(Number(after[0]?.revision), Number(before[0]?.revision) + 1)
      assert.deepEqual(await store.issueRecoveryCode(proof, recoveryGeneration), { status: 'rejected', reason: 'prerequisites-incomplete' })
    })
    await t.test('rotation invalidates stale acknowledgment and code generation', async () => {
      await owner.execute(`UPDATE platform_identity_recovery SET generation = ?,
        verifier = ?, issued_at = 1500, saved_acknowledged_at = NULL, replacement_required = 1
        WHERE account_id = ?`, [recoveryGeneration + 1, Buffer.alloc(32, 2), accountId])
      assert.deepEqual(await store.acknowledge(proof, recoveryGeneration), { status: 'rejected', reason: 'recovery-code-changed' })
      assert.deepEqual(await store.complete(proof), { status: 'rejected', reason: 'prerequisites-incomplete' })
      assert.deepEqual(await store.acknowledge(proof, recoveryGeneration + 1), { status: 'acknowledged' })
    })
    await t.test('audit failure rolls back both completion and the administrator grant', async () => {
      const [before] = await owner.query<RowDataPacket[]>('SELECT revision FROM platform_identity_bootstrap')
      const nextRevision = Number(before[0]?.revision) + 1
      await owner.execute(`INSERT INTO platform_identity_setup_events
        (id, setup_revision, account_id, event_type, actor_kind, occurred_at)
        VALUES (?, ?, ?, 'setup-completed', 'setup-authority', 1500)`, [collisionId, nextRevision, accountId])
      await assert.rejects(store.complete(proof), error =>
        error instanceof SetupPersistenceError && error.kind === 'unavailable')
      const [accounts] = await owner.execute<RowDataPacket[]>(
        'SELECT platform_administrator_granted_at FROM platform_identity_accounts WHERE id = ?', [accountId],
      )
      assert.equal(accounts[0]?.platform_administrator_granted_at, null)
      assert.deepEqual(await store.inspect(proof), { status: 'allowed', nextStep: 'completion' })
      await owner.execute('DELETE FROM platform_identity_setup_events WHERE id = ?', [collisionId])
    })
    await t.test('competing completions produce one grant and permanently close bootstrap', async () => {
      const results = await Promise.all([store.complete(proof), store.complete(proof)])
      assert.equal(results.filter(result => result.status === 'completed').length, 1)
      assert.equal(results.filter(result => result.status === 'rejected' && result.reason === 'setup-closed').length, 1)
      assert.deepEqual(await store.authorizeFromTrustedTerminal(), { status: 'rejected', reason: 'setup-closed' })
      assert.deepEqual(await store.provisionOwnerCode(ownerEmail, randomBytes(32).toString('hex')), { status: 'closed' })
      assert.deepEqual(await store.exchangeOwnerCode(randomBytes(32).toString('hex')), { status: 'rejected', reason: 'setup-closed' })
      const [rows] = await owner.query<RowDataPacket[]>('SELECT completed_at, authority_verifier FROM platform_identity_bootstrap')
      assert.equal(String(rows[0]?.completed_at), String(clock))
      assert.equal(rows[0]?.authority_verifier, null)
      const restarted = createMySqlAdministratorSetup(pool, () => clock, undefined, authenticator)
      assert.deepEqual(await restarted.inspect(proof), { status: 'rejected', reason: 'setup-closed' })
      assert.deepEqual(await restarted.complete(proof), { status: 'rejected', reason: 'setup-closed' })
      const [events] = await owner.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS count FROM platform_identity_setup_events WHERE event_type = 'setup-completed'",
      )
      assert.equal(String(events[0]?.count), '1')
      await owner.execute('UPDATE platform_identity_accounts SET enabled = 0, platform_administrator_granted_at = NULL WHERE id = ?', [accountId])
      assert.deepEqual(await restarted.authorizeFromTrustedTerminal(), { status: 'rejected', reason: 'setup-closed' })
      assert.deepEqual(await restarted.provisionOwnerCode(ownerEmail, randomBytes(32).toString('hex')), { status: 'closed' })
      const [closed] = await owner.query<RowDataPacket[]>('SELECT completed_at FROM platform_identity_bootstrap')
      assert.equal(String(closed[0]?.completed_at), String(clock))
    })
  } finally {
    try {
      if (fixtureInserted) {
        await owner.beginTransaction()
        try {
          await owner.execute('DELETE FROM platform_identity_setup_events WHERE account_id = ?', [accountId])
          await owner.execute('DELETE FROM platform_identity_setup_owner_codes WHERE account_id = ?', [accountId])
          await owner.execute('DELETE FROM platform_identity_initial_setup_permissions WHERE account_id = ?', [accountId])
          await owner.execute('DELETE FROM platform_identity_email_verification_links WHERE account_id = ?', [accountId])
          await owner.execute('DELETE FROM platform_identity_email_verification_state WHERE account_id = ?', [accountId])
          await owner.execute('DELETE FROM platform_identity_setup_restart_links WHERE account_id = ?', [accountId])
          await owner.execute('DELETE FROM platform_identity_setup_restart_state WHERE account_id = ?', [accountId])
          await owner.execute(`UPDATE platform_identity_bootstrap SET account_id = NULL, revision = 0,
            authority_account_id = NULL, authority_verifier = NULL, authority_issued_at = NULL,
            authority_expires_at = NULL, completed_at = NULL
            WHERE singleton = 'initial' AND account_id = ?`, [accountId])
          await owner.execute('DELETE FROM platform_identity_recovery WHERE account_id = ?', [accountId])
          await owner.execute('DELETE FROM platform_identity_totp WHERE account_id = ?', [accountId])
          await owner.execute('DELETE FROM platform_identity_accounts WHERE id = ?', [accountId])
          await owner.commit()
        } catch {
          await owner.rollback()
          throw new Error('Synthetic fixture cleanup failed; inspect the isolated test database before retrying')
        }
      }
    } finally {
      try {
        if (locked) await owner.query('SELECT RELEASE_LOCK(?)', [lockName])
      } finally {
        owner.release()
        await pool.end()
      }
    }
  }
})
