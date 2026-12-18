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

test('isolated MySQL administrator setup transactions', { timeout: 180_000 }, async t => {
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
  const store = createMySqlAdministratorSetup(pool, () => clock)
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
    await owner.execute(`UPDATE platform_identity_accounts SET given_names = 'Alex', first_last_name = 'Sample',
      email_verified_at = 1000, password_hash = ?, password_established_at = 1000 WHERE id = ?`,
    [Buffer.from('fictional-hash-only'), accountId])
    await owner.execute(`INSERT INTO platform_identity_totp
      (account_id, encrypted_secret, encryption_key_id, verified_at)
      VALUES (?, ?, 'fictional-test-key', 1000)`, [accountId, Buffer.from('fictional-ciphertext-only')])
    await owner.execute(`INSERT INTO platform_identity_recovery
      (account_id, generation, verifier, issued_at) VALUES (?, 1, ?, 1000)`, [accountId, Buffer.alloc(32, 1)])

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
      assert.deepEqual(await store.acknowledge(proof, 1), { status: 'acknowledged' })
    })
    await t.test('rotation invalidates stale acknowledgment and code generation', async () => {
      await owner.execute(`UPDATE platform_identity_recovery SET generation = 2,
        verifier = ?, issued_at = 1500, saved_acknowledged_at = NULL, replacement_required = 1
        WHERE account_id = ?`, [Buffer.alloc(32, 2), accountId])
      assert.deepEqual(await store.acknowledge(proof, 1), { status: 'rejected', reason: 'recovery-code-changed' })
      assert.deepEqual(await store.complete(proof), { status: 'rejected', reason: 'prerequisites-incomplete' })
      assert.deepEqual(await store.acknowledge(proof, 2), { status: 'acknowledged' })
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
