import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { initializeMySqlSession } from '../database/mysqlSession.js'
import {
  acknowledgeInitialAdministratorRecoveryCode,
  authorizeInitialAdministratorSetup,
  completeInitialAdministratorSetup,
  confirmInitialAdministratorSetupRestart,
  establishInitialAdministratorPassword,
  exchangeInitialAdministratorOwnerCode,
  inspectInitialAdministratorSetup,
  issueInitialAdministratorOwnerCode,
  issueInitialAdministratorRecoveryCode,
  planInitialAdministratorAuthenticator,
  verifyInitialAdministratorEmail,
  type AdministratorSetupState,
  type SetupOwnerCode,
} from './administratorSetup.js'
import { isSyntheticSetupInput, SyntheticSetupPasswords, type SyntheticSetupInput } from './local/setupPasswords.js'
import { SetupAuthenticator } from './setupAuthenticator.js'

type SqlValue = string | number | Buffer | null
type SqlRow = Readonly<Record<string, unknown>>
type Rejection = Extract<ReturnType<typeof completeInitialAdministratorSetup>, { status: 'rejected' }>
const LINK_LIFETIME = 86_400_000
const PERMISSION_LIFETIME = 900_000
const TOKEN = /^[A-Za-z0-9_-]{43}$/
const MARKER = /^[a-f0-9]{32}$/

export interface SetupSqlConnection {
  read(sql: string, values: SqlValue[]): Promise<readonly SqlRow[]>
  write(sql: string, values: SqlValue[]): Promise<number>
  begin(): Promise<void>
  commit(): Promise<void>
  rollback(): Promise<void>
  release(): void
  destroy(): void
}

export class SetupPersistenceError extends Error {
  constructor(readonly kind: 'unavailable' | 'invalid-state' | 'write-conflict' | 'commit-unknown' | 'rollback-unknown') {
    super(`Administrator setup persistence: ${kind}`)
    this.name = 'SetupPersistenceError'
  }
}

function invalid(): never {
  throw new SetupPersistenceError('invalid-state')
}

function integer(value: unknown): number {
  const parsed = typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value) ? Number(value) : value
  if (typeof parsed !== 'number' || !Number.isSafeInteger(parsed) || parsed < 0) return invalid()
  return parsed
}

function timestamp(value: unknown, now: number): number | null {
  if (value === null) return null
  const parsed = integer(value)
  if (parsed > now) return invalid()
  return parsed
}

function flag(value: unknown): boolean {
  if (value !== 0 && value !== 1) return invalid()
  return value === 1
}

function identifier(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9-]{1,36}$/.test(value)) return invalid()
  return value
}

function binary(value: unknown, length?: number): Buffer | null {
  if (value === null) return null
  if (!Buffer.isBuffer(value) || !value.length || (length !== undefined && value.length !== length)) return invalid()
  return value
}

function namePresent(value: unknown): boolean {
  if (value === null) return false
  if (typeof value !== 'string') return invalid()
  return value.trim().length > 0
}

function optionalRow(rows: readonly SqlRow[]): SqlRow | undefined {
  if (rows.length > 1) return invalid()
  return rows[0]
}

function oneRow(rows: readonly SqlRow[]): SqlRow {
  return optionalRow(rows) ?? invalid()
}

async function loadState(connection: SetupSqlConnection, now: () => number): Promise<{ state: AdministratorSetupState; time: number }> {
  const bootstrap = oneRow(await connection.read(
    "SELECT * FROM platform_identity_bootstrap WHERE singleton = 'initial' FOR UPDATE", [],
  ))
  const accountId = bootstrap.account_id === null ? null : identifier(bootstrap.account_id)
  const account = accountId === null ? undefined : optionalRow(await connection.read(
    'SELECT * FROM platform_identity_accounts WHERE id = ? FOR UPDATE', [accountId],
  ))
  if (accountId !== null && !account) return invalid()
  const totp = accountId === null ? undefined : optionalRow(await connection.read(
    'SELECT * FROM platform_identity_totp WHERE account_id = ? FOR UPDATE', [accountId],
  ))
  const recovery = accountId === null ? undefined : optionalRow(await connection.read(
    'SELECT * FROM platform_identity_recovery WHERE account_id = ? FOR UPDATE', [accountId],
  ))
  // Read time after lock acquisition so waiting cannot extend expired authority.
  const time = integer(now())
  const verifier = binary(bootstrap.authority_verifier, 32)
  const authorityAccount = bootstrap.authority_account_id
  const issuedAt = bootstrap.authority_issued_at
  const expiresAt = bootstrap.authority_expires_at
  const authorityEmpty = [authorityAccount, issuedAt, expiresAt, verifier].every(value => value === null)
  if (!authorityEmpty && (authorityAccount === null || issuedAt === null || expiresAt === null || verifier === null)) return invalid()
  if (!authorityEmpty && integer(expiresAt) <= integer(issuedAt)) return invalid()
  const password = account ? binary(account.password_hash) : null
  const passwordAt = account ? timestamp(account.password_established_at, time) : null
  if ((password === null) !== (passwordAt === null)) return invalid()
  const totpVerified = totp ? timestamp(totp.verified_at, time) : null
  if (totp) {
    binary(totp.encrypted_secret) ?? invalid()
    if (typeof totp.encryption_key_id !== 'string' || !totp.encryption_key_id.trim()) return invalid()
    if (totp.last_accepted_time_step !== null) integer(totp.last_accepted_time_step)
  }
  const codeVerifier = recovery ? binary(recovery.verifier, 32) : null
  const codeIssued = recovery ? timestamp(recovery.issued_at, time) : null
  const codeConsumed = recovery ? timestamp(recovery.consumed_at, time) : null
  const codeSaved = recovery ? timestamp(recovery.saved_acknowledged_at, time) : null
  const generation = recovery ? integer(recovery.generation) : 0
  if (codeVerifier !== null && (generation < 1 || codeIssued === null || codeConsumed !== null)) return invalid()
  if (codeIssued !== null && codeSaved !== null && codeSaved < codeIssued) return invalid()
  return {
    time,
    state: {
      revision: integer(bootstrap.revision),
      completedAt: timestamp(bootstrap.completed_at, time),
      authority: authorityEmpty ? null : {
        accountId: identifier(authorityAccount),
        verifier: (verifier ?? invalid()).toString('hex'),
        issuedAt: integer(issuedAt),
        expiresAt: integer(expiresAt),
      },
      account: account ? {
        id: identifier(account.id),
        enabled: flag(account.enabled),
        profileComplete: namePresent(account.given_names) && namePresent(account.first_last_name),
        emailVerified: timestamp(account.email_verified_at, time) !== null,
        passwordEstablished: password !== null,
        authenticatorVerified: totpVerified !== null,
        platformAdministrator: timestamp(account.platform_administrator_granted_at, time) !== null,
      } : null,
      recoveryCode: recovery ? {
        generation,
        active: codeVerifier !== null,
        saved: codeVerifier !== null && codeSaved !== null,
        replacementRequired: flag(recovery.replacement_required),
      } : null,
    },
  }
}

async function writeOne(connection: SetupSqlConnection, sql: string, values: SqlValue[]): Promise<void> {
  if (await connection.write(sql, values) !== 1) throw new SetupPersistenceError('write-conflict')
}

async function accountEmail(connection: SetupSqlConnection, accountId: string): Promise<{ email: string; lookup: Buffer }> {
  const row = oneRow(await connection.read(
    'SELECT email, email_lookup FROM platform_identity_accounts WHERE id = ? FOR UPDATE', [accountId],
  ))
  const lookup = binary(row.email_lookup) ?? invalid()
  if (typeof row.email !== 'string' || row.email.length > 77 || !/^[^\s@]+@example\.test$/i.test(row.email) ||
      !lookup.equals(Buffer.from(row.email.toLowerCase()))) return invalid()
  return { email: row.email, lookup }
}

function liveEmailProof(row: SqlRow, accountId: string, lookup: Buffer, time: number, lifetime: number): boolean {
  const issuedAt = timestamp(row.issued_at, time) ?? invalid()
  const expiresAt = integer(row.expires_at)
  if (expiresAt !== issuedAt + lifetime) return invalid()
  return row.account_id === accountId && (binary(row.email_lookup) ?? invalid()).equals(lookup) &&
    timestamp(row.consumed_at, time) === null && time < expiresAt
}

async function insertInitialPasswordPermission(
  connection: SetupSqlConnection, accountId: string, lookup: Buffer, marker: string, time: number,
): Promise<{ permission: string; expiresAt: number }> {
  const permission = randomBytes(32).toString('base64url')
  const expiresAt = integer(time + PERMISSION_LIFETIME)
  await writeOne(connection, `INSERT INTO platform_identity_initial_setup_permissions
    (verifier, account_id, email_lookup, marker, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)`,
  [createHash('sha256').update(permission).digest(), accountId, lookup, Buffer.from(marker, 'hex'), time, expiresAt])
  return { permission, expiresAt }
}

type SetupChange = Extract<ReturnType<typeof completeInitialAdministratorSetup>, { status: 'changed' }>

async function saveBootstrap(connection: SetupSqlConnection, change: SetupChange): Promise<void> {
  const { state, expectedRevision } = change
  const authority = state.authority
  await writeOne(connection, `UPDATE platform_identity_bootstrap
    SET revision = ?, authority_account_id = ?, authority_verifier = ?,
        authority_issued_at = ?, authority_expires_at = ?, completed_at = ?
    WHERE singleton = 'initial' AND revision = ? AND account_id = ? AND completed_at IS NULL`, [
    state.revision, authority?.accountId ?? null,
    authority ? Buffer.from(authority.verifier, 'hex') : null,
    authority?.issuedAt ?? null, authority?.expiresAt ?? null, state.completedAt,
    expectedRevision, state.account?.id ?? null,
  ])
}

async function recordEvent(
  connection: SetupSqlConnection,
  change: SetupChange,
  event: 'authority-issued' | 'recovery-code-saved' | 'setup-completed' | 'owner-code-issued' | 'owner-code-exchanged' |
    'email-verified' | 'setup-link-confirmed' | 'password-established' |
    'authenticator-started' | 'authenticator-restarted' | 'authenticator-verified' | 'recovery-code-issued',
  now: number,
): Promise<void> {
  await writeOne(connection, `INSERT INTO platform_identity_setup_events
    (id, setup_revision, account_id, event_type, actor_kind, occurred_at, recovery_generation)
    VALUES (?, ?, ?, ?, ?, ?, ?)`, [
    randomUUID(), change.state.revision, change.state.account?.id ?? invalid(), event,
    event === 'authority-issued' ? 'trusted-terminal'
      : event === 'owner-code-issued' ? 'owner-provisioning'
      : event === 'owner-code-exchanged' ? 'owner-code'
      : event === 'email-verified' || event === 'setup-link-confirmed' ? 'email-link' : 'setup-authority', now,
    event === 'recovery-code-saved' || event === 'recovery-code-issued' ? change.state.recoveryCode?.generation ?? invalid() : null,
  ])
}

export class MySqlAdministratorSetup {
  constructor(
    private readonly connect: () => Promise<SetupSqlConnection>,
    private readonly now: () => number = Date.now,
    private readonly passwords: SyntheticSetupPasswords = new SyntheticSetupPasswords(),
    private readonly authenticator?: SetupAuthenticator,
  ) {}

  private async transaction<T>(work: (connection: SetupSqlConnection) => Promise<T>): Promise<T> {
    let connection: SetupSqlConnection
    try {
      connection = await this.connect()
    } catch {
      throw new SetupPersistenceError('unavailable')
    }
    let begun = false
    let committing = false
    let discarded = false
    try {
      await connection.begin()
      begun = true
      const result = await work(connection)
      committing = true
      await connection.commit()
      return result
    } catch (error) {
      if (committing) {
        discarded = true
        connection.destroy()
        throw new SetupPersistenceError('commit-unknown')
      }
      if (begun) {
        try {
          await connection.rollback()
        } catch {
          discarded = true
          connection.destroy()
          throw new SetupPersistenceError('rollback-unknown')
        }
      } else {
        discarded = true
        connection.destroy()
      }
      if (error instanceof SetupPersistenceError) throw error
      throw new SetupPersistenceError('unavailable')
    } finally {
      if (!discarded) connection.release()
    }
  }

  async inspect(secret: string): Promise<ReturnType<typeof inspectInitialAdministratorSetup>> {
    return this.transaction(async connection => {
      const { state, time } = await loadState(connection, this.now)
      return inspectInitialAdministratorSetup(state, secret, time)
    })
  }

  async requestEmailVerification(secret: string): Promise<
    { status: 'issued'; email: string; token: string } | { status: 'pending' } | Rejection
  > {
    return this.transaction(async connection => {
      const { state, time: loadedAt } = await loadState(connection, this.now)
      let time = loadedAt
      const authority = inspectInitialAdministratorSetup(state, secret, time)
      if (authority.status !== 'allowed') return authority
      if (!state.account || state.account.emailVerified || state.account.passwordEstablished) return { status: 'pending' }
      const accountId = state.account.id
      const { email, lookup } = await accountEmail(connection, accountId)
      const previous = optionalRow(await connection.read(
        'SELECT last_request_at FROM platform_identity_email_verification_state WHERE account_id = ? FOR UPDATE', [accountId],
      ))
      time = integer(this.now())
      if (time < loadedAt) return invalid()
      const currentAuthority = inspectInitialAdministratorSetup(state, secret, time)
      if (currentAuthority.status !== 'allowed') return currentAuthority
      const lastRequest = previous ? timestamp(previous.last_request_at, time) ?? invalid() : null
      if (previous) {
        await connection.write('UPDATE platform_identity_email_verification_state SET last_request_at = ? WHERE account_id = ?', [time, accountId])
      } else {
        await writeOne(connection, 'INSERT INTO platform_identity_email_verification_state (account_id, last_request_at) VALUES (?, ?)', [accountId, time])
      }
      if (lastRequest !== null && time - lastRequest < 60_000) return { status: 'pending' }
      const expiresAt = integer(time + LINK_LIFETIME)
      const token = randomBytes(32).toString('base64url')
      await writeOne(connection, `INSERT INTO platform_identity_email_verification_links
        (verifier, account_id, email_lookup, issued_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
      [createHash('sha256').update(token).digest(), accountId, lookup, time, expiresAt])
      return { status: 'issued', email, token }
    })
  }

  async recordEmailDelivery(token: string, outcome: 'accepted' | 'failed', kind: 'verification' | 'setup' = 'verification'): Promise<void> {
    if (!TOKEN.test(token)) return invalid()
    await this.transaction(async connection => {
      const table = kind === 'verification' ? 'platform_identity_email_verification_links' : 'platform_identity_setup_restart_links'
      await writeOne(connection, `UPDATE ${table} SET delivery_state = ?
        WHERE verifier = ? AND delivery_state = 'pending'`, [outcome, createHash('sha256').update(token).digest()])
    })
  }

  async confirmEmailVerification(token: string, marker: string): Promise<
    { status: 'confirmed'; permission: string; expiresAt: number } | { status: 'rejected' }
  > {
    if (!TOKEN.test(token) || !MARKER.test(marker)) return { status: 'rejected' }
    return this.transaction(async connection => {
      const { state, time: loadedAt } = await loadState(connection, this.now)
      if (state.completedAt !== null || !state.account?.enabled || state.account.platformAdministrator ||
          state.account.emailVerified || state.account.passwordEstablished) return { status: 'rejected' }
      const accountId = state.account.id
      const { lookup } = await accountEmail(connection, accountId)
      const link = optionalRow(await connection.read(
        'SELECT * FROM platform_identity_email_verification_links WHERE verifier = ? FOR UPDATE',
        [createHash('sha256').update(token).digest()],
      ))
      const time = integer(this.now())
      if (time < loadedAt) return invalid()
      if (!link || !liveEmailProof(link, accountId, lookup, time, LINK_LIFETIME)) return { status: 'rejected' }
      const change = verifyInitialAdministratorEmail(state, time)
      if (change.status !== 'changed') return { status: 'rejected' }
      await writeOne(connection, `UPDATE platform_identity_accounts SET email_verified_at = ?
        WHERE id = ? AND email_verified_at IS NULL AND password_hash IS NULL AND enabled = 1`, [time, accountId])
      await connection.write(`UPDATE platform_identity_email_verification_links SET consumed_at = ?
        WHERE account_id = ? AND consumed_at IS NULL`, [time, accountId])
      const proof = await insertInitialPasswordPermission(connection, accountId, lookup, marker, time)
      await saveBootstrap(connection, change)
      await recordEvent(connection, change, 'email-verified', time)
      return { status: 'confirmed', ...proof }
    })
  }

  async inspectInitialPasswordPermission(permission: string, marker: string): Promise<{ email: string } | undefined> {
    if (!TOKEN.test(permission) || !MARKER.test(marker)) return undefined
    return this.transaction(async connection => {
      const { state, time: loadedAt } = await loadState(connection, this.now)
      if (state.completedAt !== null || !state.account?.enabled || !state.account.emailVerified ||
          state.account.passwordEstablished || state.account.platformAdministrator) return undefined
      const { email, lookup } = await accountEmail(connection, state.account.id)
      const row = optionalRow(await connection.read(
        'SELECT * FROM platform_identity_initial_setup_permissions WHERE verifier = ? FOR UPDATE',
        [createHash('sha256').update(permission).digest()],
      ))
      const time = integer(this.now())
      if (time < loadedAt) return invalid()
      if (!row || !liveEmailProof(row, state.account.id, lookup, time, PERMISSION_LIFETIME) ||
          !(binary(row.marker, 16) ?? invalid()).equals(Buffer.from(marker, 'hex'))) return undefined
      return { email }
    })
  }

  async requestInitialPasswordRestart(email: string): Promise<
    { status: 'issued'; email: string; token: string } | { status: 'pending' }
  > {
    if (email.length > 77 || !/^[^\s@]+@example\.test$/i.test(email)) return invalid()
    return this.transaction(async connection => {
      const { state, time: loadedAt } = await loadState(connection, this.now)
      if (state.completedAt !== null || !state.account?.enabled || !state.account.emailVerified ||
          state.account.passwordEstablished || state.account.platformAdministrator) return { status: 'pending' }
      const { email: designatedEmail, lookup } = await accountEmail(connection, state.account.id)
      if (!lookup.equals(Buffer.from(email.toLowerCase()))) return { status: 'pending' }
      const previous = optionalRow(await connection.read(
        'SELECT last_request_at FROM platform_identity_setup_restart_state WHERE account_id = ? FOR UPDATE', [state.account.id],
      ))
      const time = integer(this.now())
      if (time < loadedAt) return invalid()
      const lastRequest = previous ? timestamp(previous.last_request_at, time) ?? invalid() : null
      if (previous) {
        await connection.write('UPDATE platform_identity_setup_restart_state SET last_request_at = ? WHERE account_id = ?', [time, state.account.id])
      } else {
        await writeOne(connection, 'INSERT INTO platform_identity_setup_restart_state (account_id, last_request_at) VALUES (?, ?)', [state.account.id, time])
      }
      if (lastRequest !== null && time - lastRequest < 60_000) return { status: 'pending' }
      const token = randomBytes(32).toString('base64url')
      await writeOne(connection, `INSERT INTO platform_identity_setup_restart_links
        (verifier, account_id, email_lookup, issued_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
      [createHash('sha256').update(token).digest(), state.account.id, lookup, time, integer(time + LINK_LIFETIME)])
      return { status: 'issued', email: designatedEmail, token }
    })
  }

  async confirmInitialPasswordRestart(token: string, marker: string): Promise<
    { status: 'confirmed'; permission: string; expiresAt: number } | { status: 'rejected' }
  > {
    if (!TOKEN.test(token) || !MARKER.test(marker)) return { status: 'rejected' }
    return this.transaction(async connection => {
      const { state, time: loadedAt } = await loadState(connection, this.now)
      const eligible = confirmInitialAdministratorSetupRestart(state, loadedAt)
      if (eligible.status !== 'changed' || !state.account) return { status: 'rejected' }
      const { lookup } = await accountEmail(connection, state.account.id)
      const link = optionalRow(await connection.read(
        'SELECT * FROM platform_identity_setup_restart_links WHERE verifier = ? FOR UPDATE',
        [createHash('sha256').update(token).digest()],
      ))
      const time = integer(this.now())
      if (time < loadedAt) return invalid()
      if (!link || !liveEmailProof(link, state.account.id, lookup, time, LINK_LIFETIME)) return { status: 'rejected' }
      const change = confirmInitialAdministratorSetupRestart(state, time)
      if (change.status !== 'changed') return { status: 'rejected' }
      await writeOne(connection, `UPDATE platform_identity_setup_restart_links SET consumed_at = ?
        WHERE verifier = ? AND consumed_at IS NULL`, [time, createHash('sha256').update(token).digest()])
      const proof = await insertInitialPasswordPermission(connection, state.account.id, lookup, marker, time)
      await saveBootstrap(connection, change)
      await recordEvent(connection, change, 'setup-link-confirmed', time)
      return { status: 'confirmed', ...proof }
    })
  }

  async establishInitialPassword(secret: string, permission: string, marker: string, input: SyntheticSetupInput): Promise<
    { status: 'established' | 'rejected' } | Exclude<Awaited<ReturnType<SyntheticSetupPasswords['prepare']>>, { status: 'prepared' }>
  > {
    if (!isSyntheticSetupInput(input)) return { status: 'invalid-input' }
    const profile = { ...input }
    if ((await this.inspect(secret)).status !== 'allowed' ||
        !await this.inspectInitialPasswordPermission(permission, marker)) return { status: 'rejected' }
    const prepared = await this.passwords.prepare(profile)
    if (prepared.status !== 'prepared') return prepared
    return this.transaction(async connection => {
      const { state, time: loadedAt } = await loadState(connection, this.now)
      if (!state.account) return { status: 'rejected' }
      const { lookup } = await accountEmail(connection, state.account.id)
      const row = optionalRow(await connection.read(
        'SELECT * FROM platform_identity_initial_setup_permissions WHERE verifier = ? FOR UPDATE',
        [createHash('sha256').update(permission).digest()],
      ))
      const time = integer(this.now())
      if (time < loadedAt) return invalid()
      const change = establishInitialAdministratorPassword(state, secret, time)
      if (change.status !== 'changed' || !row ||
          !liveEmailProof(row, state.account.id, lookup, time, PERMISSION_LIFETIME) ||
          !(binary(row.marker, 16) ?? invalid()).equals(Buffer.from(marker, 'hex'))) return { status: 'rejected' }
      await writeOne(connection, `UPDATE platform_identity_accounts
        SET given_names = ?, first_last_name = ?, second_last_name = ?, password_hash = ?, password_established_at = ?
        WHERE id = ? AND enabled = 1 AND email_verified_at IS NOT NULL AND password_hash IS NULL
          AND password_established_at IS NULL AND email_lookup = ? AND platform_administrator_granted_at IS NULL`,
      [profile.givenNames, profile.firstLastName, profile.secondLastName || null, prepared.hash, time, state.account.id, lookup])
      for (const table of ['platform_identity_initial_setup_permissions', 'platform_identity_setup_restart_links',
        'platform_identity_email_verification_links']) {
        await connection.write(`UPDATE ${table} SET consumed_at = ? WHERE account_id = ? AND consumed_at IS NULL`, [time, state.account.id])
      }
      await saveBootstrap(connection, change)
      await recordEvent(connection, change, 'password-established', time)
      return { status: 'established' }
    })
  }

  async beginAuthenticator(secret: string, restartId?: string): Promise<
    { status: 'pending'; enrollmentId: string; expiresAt: number; uri: string; manualKey: string } |
    { status: 'restart-required'; enrollmentId: string } | { status: 'rejected' }
  > {
    const authenticator = this.authenticator
    if (!authenticator) throw new SetupPersistenceError('unavailable')
    if (restartId !== undefined && !MARKER.test(restartId)) return { status: 'rejected' }
    return this.transaction(async connection => {
      const { state, time: loadedAt } = await loadState(connection, this.now)
      if (planInitialAdministratorAuthenticator(state, secret, loadedAt, false).status !== 'changed' || !state.account) return { status: 'rejected' }
      const { email, lookup } = await accountEmail(connection, state.account.id)
      const row = optionalRow(await connection.read('SELECT * FROM platform_identity_totp WHERE account_id = ? FOR UPDATE', [state.account.id]))
      const time = integer(this.now())
      if (time < loadedAt) return invalid()
      const change = planInitialAdministratorAuthenticator(state, secret, time, false)
      if (change.status !== 'changed' || !state.authority) return { status: 'rejected' }
      const ownerVerifier = Buffer.from(state.authority.verifier, 'hex')
      if (row) {
        const id = (binary(row.enrollment_id, 16) ?? invalid()).toString('hex')
        const issuedAt = timestamp(row.enrollment_issued_at, time) ?? invalid()
        const expiresAt = integer(row.enrollment_expires_at)
        if (expiresAt <= issuedAt || expiresAt > issuedAt + 600_000) return invalid()
        if (restartId === undefined) {
          if (time >= expiresAt || !(binary(row.enrollment_owner_verifier, 32) ?? invalid()).equals(ownerVerifier) ||
              !(binary(row.enrollment_email_lookup) ?? invalid()).equals(lookup)) return { status: 'restart-required', enrollmentId: id }
          if (typeof row.encryption_key_id !== 'string') return invalid()
          const totp = authenticator.open(binary(row.encrypted_secret) ?? invalid(), row.encryption_key_id, state.account.id, id, email)
          return { status: 'pending', enrollmentId: id, expiresAt, uri: totp.toString(), manualKey: totp.secret.base32 }
        }
        if (restartId !== id) return { status: 'rejected' }
      } else if (restartId !== undefined) return { status: 'rejected' }
      const id = randomBytes(16).toString('hex')
      const encrypted = authenticator.create(state.account.id, id, email)
      const expiresAt = integer(Math.min(time + 600_000, state.authority.expiresAt))
      if (row) {
        await writeOne(connection, `UPDATE platform_identity_totp SET encrypted_secret = ?, encryption_key_id = ?,
          enrollment_id = ?, enrollment_owner_verifier = ?, enrollment_email_lookup = ?, enrollment_issued_at = ?, enrollment_expires_at = ?
          WHERE account_id = ? AND verified_at IS NULL AND enrollment_id = ?`, [
          encrypted, authenticator.keyId, Buffer.from(id, 'hex'), ownerVerifier, lookup, time, expiresAt,
          state.account.id, Buffer.from(restartId ?? invalid(), 'hex'),
        ])
      } else {
        await writeOne(connection, `INSERT INTO platform_identity_totp
          (account_id, encrypted_secret, encryption_key_id, enrollment_id, enrollment_owner_verifier,
           enrollment_email_lookup, enrollment_issued_at, enrollment_expires_at, attempt_window_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [state.account.id, encrypted, authenticator.keyId, Buffer.from(id, 'hex'), ownerVerifier, lookup, time, expiresAt, time])
      }
      await saveBootstrap(connection, change)
      await recordEvent(connection, change, row ? 'authenticator-restarted' : 'authenticator-started', time)
      const totp = authenticator.open(encrypted, authenticator.keyId, state.account.id, id, email)
      return { status: 'pending', enrollmentId: id, expiresAt, uri: totp.toString(), manualKey: totp.secret.base32 }
    })
  }

  async confirmAuthenticator(secret: string, enrollmentId: string, code: string): Promise<
    { status: 'verified' | 'rejected' | 'invalid-code' | 'limited' }
  > {
    if (!MARKER.test(enrollmentId) || !/^\d{6}$/.test(code)) return { status: 'rejected' }
    const authenticator = this.authenticator
    if (!authenticator) throw new SetupPersistenceError('unavailable')
    return this.transaction(async connection => {
      const { state, time: loadedAt } = await loadState(connection, this.now)
      if (planInitialAdministratorAuthenticator(state, secret, loadedAt, true).status !== 'changed' || !state.account) return { status: 'rejected' }
      const { email, lookup } = await accountEmail(connection, state.account.id)
      const row = optionalRow(await connection.read('SELECT * FROM platform_identity_totp WHERE account_id = ? FOR UPDATE', [state.account.id]))
      const time = integer(this.now())
      if (time < loadedAt) return invalid()
      const change = planInitialAdministratorAuthenticator(state, secret, time, true)
      if (change.status !== 'changed' || !state.authority || !row ||
          !(binary(row.enrollment_id, 16) ?? invalid()).equals(Buffer.from(enrollmentId, 'hex')) ||
          !(binary(row.enrollment_owner_verifier, 32) ?? invalid()).equals(Buffer.from(state.authority.verifier, 'hex')) ||
          !(binary(row.enrollment_email_lookup) ?? invalid()).equals(lookup)) return { status: 'rejected' }
      const issuedAt = timestamp(row.enrollment_issued_at, time) ?? invalid()
      const expiresAt = integer(row.enrollment_expires_at)
      if (expiresAt <= issuedAt || expiresAt > issuedAt + 600_000) return invalid()
      if (time >= expiresAt) return { status: 'rejected' }
      const windowAt = timestamp(row.attempt_window_at, time) ?? invalid()
      const previousAttempts = integer(row.failed_attempts)
      if (previousAttempts > 5) return invalid()
      const attempts = time - windowAt >= 60_000 ? 0 : previousAttempts
      if (attempts >= 5) return { status: 'limited' }
      if (typeof row.encryption_key_id !== 'string') return invalid()
      const totp = authenticator.open(binary(row.encrypted_secret) ?? invalid(), row.encryption_key_id, state.account.id, enrollmentId, email)
      const delta = totp.validate({ token: code, timestamp: time, window: 1 })
      const step = delta === null ? null : Math.floor(time / 30_000) + delta
      const lastStep = row.last_accepted_time_step === null ? null : integer(row.last_accepted_time_step)
      if (step === null || step < 0 || (lastStep !== null && step <= lastStep)) {
        await writeOne(connection, `UPDATE platform_identity_totp SET failed_attempts = ?, attempt_window_at = ?
          WHERE account_id = ? AND enrollment_id = ? AND verified_at IS NULL`,
        [attempts + 1, time - windowAt >= 60_000 ? time : windowAt, state.account.id, Buffer.from(enrollmentId, 'hex')])
        return { status: 'invalid-code' }
      }
      await writeOne(connection, `UPDATE platform_identity_totp SET verified_at = ?, last_accepted_time_step = ?,
        enrollment_owner_verifier = NULL WHERE account_id = ? AND enrollment_id = ? AND verified_at IS NULL`,
      [time, step, state.account.id, Buffer.from(enrollmentId, 'hex')])
      await saveBootstrap(connection, change)
      await recordEvent(connection, change, 'authenticator-verified', time)
      return { status: 'verified' }
    })
  }

  // Private backend provisioning only. No HTTP operation may call this method.
  async provisionOwnerCode(email: string, secret: string): Promise<{
    status: 'provisioned' | 'unchanged'; accountId: string; expiresAt: number
  } | { status: 'closed' }> {
    if (!/^[a-f0-9]{64}$/.test(secret) || email.length > 320 ||
        !/^[^\s@]+@[^\s@]+$/.test(email)) throw new SetupPersistenceError('invalid-state')
    return this.transaction(async connection => {
      let { state, time } = await loadState(connection, this.now)
      if (state.completedAt !== null) return { status: 'closed' }
      const lookup = Buffer.from(email.toLowerCase())
      const account = optionalRow(await connection.read(
        'SELECT id FROM platform_identity_accounts WHERE email_lookup = ? FOR UPDATE', [lookup],
      ))
      if (state.account && account?.id !== state.account.id) return invalid()
      const verifier = createHash('sha256').update(secret).digest()
      const previous = optionalRow(await connection.read(
        'SELECT * FROM platform_identity_setup_owner_codes WHERE verifier = ? FOR UPDATE', [verifier],
      ))
      if (previous) {
        if (!state.account || previous.account_id !== state.account.id || previous.revoked_at !== null) return invalid()
        const issuedAt = timestamp(previous.issued_at, time) ?? invalid()
        const expiresAt = integer(previous.expires_at)
        if (expiresAt !== issuedAt + 1_800_000) return invalid()
        timestamp(previous.consumed_at, time)
        return { status: 'unchanged', accountId: state.account.id, expiresAt }
      }
      if (!state.account) {
        const accountId = account ? identifier(account.id) : randomUUID()
        if (!account) await writeOne(connection, `INSERT INTO platform_identity_accounts
          (id, email, email_lookup, created_at) VALUES (?, ?, ?, ?)`, [accountId, email, lookup, time])
        await writeOne(connection, `UPDATE platform_identity_bootstrap SET account_id = ?
          WHERE singleton = 'initial' AND account_id IS NULL AND revision = ? AND completed_at IS NULL`, [accountId, state.revision])
        ;({ state, time } = await loadState(connection, this.now))
      }
      const change = issueInitialAdministratorOwnerCode(state, secret, time)
      if (change.status !== 'changed') return invalid()
      const code = change.ownerCode
      await connection.write(`UPDATE platform_identity_setup_owner_codes SET revoked_at = ?
        WHERE account_id = ? AND revoked_at IS NULL`, [time, code.accountId])
      await writeOne(connection, `INSERT INTO platform_identity_setup_owner_codes
        (verifier, account_id, issued_at, expires_at) VALUES (?, ?, ?, ?)`,
      [verifier, code.accountId, code.issuedAt, code.expiresAt])
      await saveBootstrap(connection, change)
      await recordEvent(connection, change, 'owner-code-issued', time)
      return { status: 'provisioned', accountId: code.accountId, expiresAt: code.expiresAt }
    })
  }

  async exchangeOwnerCode(secret: string): Promise<{ status: 'authorized'; secret: string; expiresAt: number } | Rejection> {
    return this.transaction(async connection => {
      const { state, time } = await loadState(connection, this.now)
      const verifier = createHash('sha256').update(secret).digest()
      const row = optionalRow(await connection.read(
        'SELECT * FROM platform_identity_setup_owner_codes WHERE verifier = ? FOR UPDATE', [verifier],
      ))
      const code: SetupOwnerCode | null = row ? {
        accountId: identifier(row.account_id),
        verifier: (binary(row.verifier, 32) ?? invalid()).toString('hex'),
        issuedAt: timestamp(row.issued_at, time) ?? invalid(),
        expiresAt: integer(row.expires_at),
        consumedAt: timestamp(row.consumed_at, time),
        revokedAt: timestamp(row.revoked_at, time),
      } : null
      const change = exchangeInitialAdministratorOwnerCode(state, code, secret, time)
      if (change.status === 'rejected') return change
      await writeOne(connection, `UPDATE platform_identity_setup_owner_codes SET consumed_at = ?
        WHERE verifier = ? AND consumed_at IS NULL AND revoked_at IS NULL`, [time, verifier])
      await saveBootstrap(connection, change)
      await recordEvent(connection, change, 'owner-code-exchanged', time)
      return { status: 'authorized', secret: change.secret, expiresAt: code?.expiresAt ?? invalid() }
    })
  }

  // Only an independently authorized owner-terminal command may call this method.
  async authorizeFromTrustedTerminal(): Promise<{ status: 'authorized'; secret: string; expiresAt: number } | Rejection> {
    return this.transaction(async connection => {
      const { state, time } = await loadState(connection, this.now)
      const change = authorizeInitialAdministratorSetup(state, time)
      if (change.status === 'rejected') return change
      await saveBootstrap(connection, change)
      await recordEvent(connection, change, 'authority-issued', time)
      return { status: 'authorized', secret: change.secret, expiresAt: change.state.authority?.expiresAt ?? invalid() }
    })
  }

  async inspectRecoveryCode(secret: string): Promise<
    { status: 'allowed'; generation: number | null; saved: boolean } | Rejection
  > {
    return this.transaction(async connection => {
      const { state, time } = await loadState(connection, this.now)
      const inspected = inspectInitialAdministratorSetup(state, secret, time)
      if (inspected.status === 'rejected') return inspected
      if (!['recovery-code', 'acknowledgment', 'completion'].includes(inspected.nextStep)) {
        return { status: 'rejected', reason: 'prerequisites-incomplete' }
      }
      return { status: 'allowed', generation: state.recoveryCode?.generation ?? null,
        saved: state.recoveryCode?.saved === true && !state.recoveryCode.replacementRequired }
    })
  }

  async issueRecoveryCode(secret: string, generation: number | null): Promise<
    { status: 'issued'; generation: number; code: string } | Rejection
  > {
    if (generation !== null && (!Number.isSafeInteger(generation) || generation < 1)) {
      return { status: 'rejected', reason: 'recovery-code-changed' }
    }
    return this.transaction(async connection => {
      const { state, time } = await loadState(connection, this.now)
      const change = issueInitialAdministratorRecoveryCode(state, secret, generation, time)
      if (change.status === 'rejected') return change
      const nextGeneration = change.state.recoveryCode?.generation ?? invalid()
      const values = [nextGeneration, createHash('sha256').update(change.code).digest(), time, state.account?.id ?? invalid()]
      if (state.recoveryCode) {
        await writeOne(connection, `UPDATE platform_identity_recovery SET generation = ?, verifier = ?, issued_at = ?,
          consumed_at = NULL, saved_acknowledged_at = NULL, replacement_required = 0
          WHERE account_id = ? AND generation = ?`, [...values, generation])
      } else {
        await writeOne(connection, `INSERT INTO platform_identity_recovery
          (generation, verifier, issued_at, account_id) VALUES (?, ?, ?, ?)`, values)
      }
      await saveBootstrap(connection, change)
      await recordEvent(connection, change, 'recovery-code-issued', time)
      return { status: 'issued', generation: nextGeneration, code: change.code }
    })
  }

  async acknowledge(secret: string, generation: number): Promise<{ status: 'acknowledged' } | Rejection> {
    return this.transaction(async connection => {
      const { state, time } = await loadState(connection, this.now)
      const change = acknowledgeInitialAdministratorRecoveryCode(state, secret, generation, time)
      if (change.status === 'rejected') return change
      if (state.recoveryCode?.saved && !state.recoveryCode.replacementRequired) return { status: 'acknowledged' }
      await saveBootstrap(connection, change)
      await writeOne(connection, `UPDATE platform_identity_recovery
        SET saved_acknowledged_at = ?, replacement_required = 0
        WHERE account_id = ? AND generation = ? AND verifier IS NOT NULL AND consumed_at IS NULL`, [
        time, state.account?.id ?? invalid(), generation,
      ])
      await recordEvent(connection, change, 'recovery-code-saved', time)
      return { status: 'acknowledged' }
    })
  }

  async complete(secret: string): Promise<{ status: 'completed'; freshSignInRequired: true } | Rejection> {
    return this.transaction(async connection => {
      const { state, time } = await loadState(connection, this.now)
      const change = completeInitialAdministratorSetup(state, secret, time)
      if (change.status === 'rejected') return change
      await saveBootstrap(connection, change)
      await writeOne(connection, `UPDATE platform_identity_accounts
        SET platform_administrator_granted_at = ?
        WHERE id = ? AND enabled = 1 AND platform_administrator_granted_at IS NULL`, [
        time, state.account?.id ?? invalid(),
      ])
      await recordEvent(connection, change, 'setup-completed', time)
      return { status: 'completed', freshSignInRequired: true }
    })
  }
}

export function createMySqlAdministratorSetup(
  pool: Pool, now: () => number = Date.now, passwords: SyntheticSetupPasswords = new SyntheticSetupPasswords(),
  authenticator?: SetupAuthenticator,
): MySqlAdministratorSetup {
  return new MySqlAdministratorSetup(async () => {
    const connection = await pool.getConnection()
    try {
      await initializeMySqlSession(connection)
    } catch {
      connection.destroy()
      throw new SetupPersistenceError('unavailable')
    }
    return {
      read: async (sql, values) => (await connection.execute<RowDataPacket[]>(sql, values))[0],
      write: async (sql, values) => (await connection.execute<ResultSetHeader>(sql, values))[0].affectedRows,
      begin: () => connection.beginTransaction(),
      commit: () => connection.commit(),
      rollback: () => connection.rollback(),
      release: () => connection.release(),
      destroy: () => connection.destroy(),
    }
  }, now, passwords, authenticator)
}
