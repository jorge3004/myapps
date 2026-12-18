import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export interface SetupAccount {
  readonly id: string
  readonly enabled: boolean
  readonly profileComplete: boolean
  readonly emailVerified: boolean
  readonly passwordEstablished: boolean
  readonly authenticatorVerified: boolean
  readonly platformAdministrator: boolean
}

export interface SetupAuthority {
  readonly accountId: string
  readonly verifier: string
  readonly issuedAt: number
  readonly expiresAt: number
}

export interface SetupOwnerCode {
  readonly accountId: string
  readonly verifier: string
  readonly issuedAt: number
  readonly expiresAt: number
  readonly consumedAt: number | null
  readonly revokedAt: number | null
}

export interface SetupRecoveryCode {
  readonly generation: number
  readonly active: boolean
  readonly saved: boolean
  readonly replacementRequired: boolean
}

export interface AdministratorSetupState {
  readonly revision: number
  readonly account: SetupAccount | null
  readonly authority: SetupAuthority | null
  readonly recoveryCode: SetupRecoveryCode | null
  readonly completedAt: number | null
}

export type SetupStep = 'account' | 'authenticator' | 'recovery-code' | 'acknowledgment' | 'completion'

interface SetupRejection {
  readonly status: 'rejected'
  readonly reason: 'setup-closed' | 'invalid-authority' | 'account-unavailable' |
    'prerequisites-incomplete' | 'recovery-code-changed'
}

interface SetupChange {
  readonly status: 'changed'
  readonly expectedRevision: number
  readonly state: AdministratorSetupState
}

function assertTime(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid setup clock value')
}

function nextRevision(state: AdministratorSetupState): number {
  if (!Number.isSafeInteger(state.revision) || state.revision < 0 ||
      !Number.isSafeInteger(state.revision + 1)) throw new Error('Invalid setup revision')
  return state.revision + 1
}

function checkAccount(state: AdministratorSetupState): SetupRejection | undefined {
  if (state.completedAt !== null) return { status: 'rejected', reason: 'setup-closed' }
  if (!state.account?.enabled || state.account.platformAdministrator) {
    return { status: 'rejected', reason: 'account-unavailable' }
  }
  return undefined
}

function checkAuthority(state: AdministratorSetupState, secret: string, now: number): SetupRejection | undefined {
  assertTime(now)
  const accountFailure = checkAccount(state)
  if (accountFailure) return accountFailure
  const authority = state.authority
  if (!authority || authority.accountId !== state.account?.id ||
      !Number.isSafeInteger(authority.issuedAt) || !Number.isSafeInteger(authority.expiresAt) ||
      authority.issuedAt < 0 || now < authority.issuedAt || now >= authority.expiresAt ||
      !/^[a-f0-9]{64}$/.test(authority.verifier) || !/^[A-Za-z0-9_-]{43}$/.test(secret) ||
      !timingSafeEqual(Buffer.from(authority.verifier, 'hex'), createHash('sha256').update(secret).digest())) {
    return { status: 'rejected', reason: 'invalid-authority' }
  }
  return undefined
}

function nextStep(state: AdministratorSetupState): SetupStep {
  if (!state.account?.profileComplete || !state.account.emailVerified || !state.account.passwordEstablished) return 'account'
  if (!state.account.authenticatorVerified) return 'authenticator'
  if (!state.recoveryCode?.active) return 'recovery-code'
  if (!Number.isSafeInteger(state.recoveryCode.generation) || state.recoveryCode.generation < 1) {
    throw new Error('Invalid active recovery-code generation')
  }
  if (!state.recoveryCode.saved || state.recoveryCode.replacementRequired) return 'acknowledgment'
  return 'completion'
}

function issueAuthority(
  state: AdministratorSetupState,
  now: number,
  expiresAt: number,
): (SetupChange & { readonly secret: string }) | SetupRejection {
  assertTime(now)
  assertTime(expiresAt)
  if (expiresAt <= now) throw new Error('Setup authority must expire after issuance')
  const failure = checkAccount(state)
  if (failure) return failure
  const account = state.account
  if (!account) throw new Error('Missing designated setup account')
  const secret = randomBytes(32).toString('base64url')
  return {
    status: 'changed',
    secret,
    expectedRevision: state.revision,
    state: {
      ...state,
      revision: nextRevision(state),
      authority: {
        accountId: account.id,
        verifier: createHash('sha256').update(secret).digest('hex'),
        issuedAt: now,
        expiresAt,
      },
    },
  }
}

// Owner authorization and database commit are caller responsibilities; never expose this as a public registration action.
export function authorizeInitialAdministratorSetup(state: AdministratorSetupState, now: number) {
  return issueAuthority(state, now, now + 30 * 60 * 1_000)
}

export function issueInitialAdministratorOwnerCode(
  state: AdministratorSetupState,
  secret: string,
  now: number,
): (SetupChange & { readonly ownerCode: SetupOwnerCode }) | SetupRejection {
  assertTime(now)
  const expiresAt = now + 30 * 60 * 1_000
  assertTime(expiresAt)
  if (!/^[a-f0-9]{64}$/.test(secret)) throw new Error('Invalid private owner-code format')
  const failure = checkAccount(state)
  if (failure) return failure
  if (!state.account) throw new Error('Missing designated setup account')
  return {
    status: 'changed',
    expectedRevision: state.revision,
    state: { ...state, revision: nextRevision(state), authority: null },
    ownerCode: {
      accountId: state.account.id, verifier: createHash('sha256').update(secret).digest('hex'),
      issuedAt: now, expiresAt, consumedAt: null, revokedAt: null,
    },
  }
}

export function exchangeInitialAdministratorOwnerCode(
  state: AdministratorSetupState,
  code: SetupOwnerCode | null,
  secret: string,
  now: number,
) {
  assertTime(now)
  const failure = checkAccount(state)
  if (failure) return failure
  if (!code || state.authority || code.accountId !== state.account?.id ||
      code.consumedAt !== null || code.revokedAt !== null ||
      !Number.isSafeInteger(code.issuedAt) || code.issuedAt < 0 ||
      !Number.isSafeInteger(code.expiresAt) || code.expiresAt !== code.issuedAt + 1_800_000 ||
      now < code.issuedAt || now >= code.expiresAt ||
      !/^[a-f0-9]{64}$/.test(code.verifier) || !/^[a-f0-9]{64}$/.test(secret) ||
      !timingSafeEqual(Buffer.from(code.verifier, 'hex'), createHash('sha256').update(secret).digest())) {
    return { status: 'rejected', reason: 'invalid-authority' } as const
  }
  return issueAuthority(state, now, code.expiresAt)
}

export function inspectInitialAdministratorSetup(
  state: AdministratorSetupState,
  secret: string,
  now: number,
): { readonly status: 'allowed'; readonly nextStep: SetupStep } | SetupRejection {
  const failure = checkAuthority(state, secret, now)
  return failure ?? { status: 'allowed', nextStep: nextStep(state) }
}

// Call only after validating the persisted, account-and-address-bound email proof.
export function verifyInitialAdministratorEmail(state: AdministratorSetupState, now: number): SetupChange | SetupRejection {
  assertTime(now)
  const failure = checkAccount(state)
  if (failure) return failure
  if (!state.account || state.account.emailVerified || state.account.passwordEstablished) {
    return { status: 'rejected', reason: 'account-unavailable' }
  }
  return {
    status: 'changed', expectedRevision: state.revision,
    state: { ...state, revision: nextRevision(state), account: { ...state.account, emailVerified: true } },
  }
}

// Call only after validating the persisted account-and-address-bound restart link.
export function confirmInitialAdministratorSetupRestart(state: AdministratorSetupState, now: number): SetupChange | SetupRejection {
  assertTime(now)
  const failure = checkAccount(state)
  if (failure) return failure
  if (!state.account?.emailVerified || state.account.passwordEstablished) {
    return { status: 'rejected', reason: 'account-unavailable' }
  }
  return {
    status: 'changed', expectedRevision: state.revision,
    state: { ...state, revision: nextRevision(state) },
  }
}

// Call only after validating the persisted permission and preparing the password outside the transaction.
export function establishInitialAdministratorPassword(
  state: AdministratorSetupState, secret: string, now: number,
): SetupChange | SetupRejection {
  const failure = checkAuthority(state, secret, now)
  if (failure) return failure
  const change = confirmInitialAdministratorSetupRestart(state, now)
  if (change.status !== 'changed' || !change.state.account) return change
  return {
    ...change,
    state: { ...change.state, account: { ...change.state.account, profileComplete: true, passwordEstablished: true } },
  }
}

// The persistence caller must verify the protected pending TOTP secret and code before marking it verified.
export function planInitialAdministratorAuthenticator(
  state: AdministratorSetupState, secret: string, now: number, verified: boolean,
): SetupChange | SetupRejection {
  const failure = checkAuthority(state, secret, now)
  if (failure) return failure
  if (!state.account || nextStep(state) !== 'authenticator') {
    return { status: 'rejected', reason: 'prerequisites-incomplete' }
  }
  return {
    status: 'changed', expectedRevision: state.revision,
    state: {
      ...state, revision: nextRevision(state),
      account: { ...state.account, authenticatorVerified: verified },
    },
  }
}

export function issueInitialAdministratorRecoveryCode(
  state: AdministratorSetupState, secret: string, generation: number | null, now: number,
): (SetupChange & { readonly code: string }) | SetupRejection {
  const failure = checkAuthority(state, secret, now)
  if (failure) return failure
  const step = nextStep(state)
  if (step !== 'recovery-code' && step !== 'acknowledgment') {
    return { status: 'rejected', reason: 'prerequisites-incomplete' }
  }
  const current = state.recoveryCode
  if (current ? generation !== current.generation : generation !== null) {
    return { status: 'rejected', reason: 'recovery-code-changed' }
  }
  const nextGeneration = (current?.generation ?? 0) + 1
  if (!Number.isSafeInteger(nextGeneration) || nextGeneration < 1) throw new Error('Invalid recovery-code generation')
  const code = `RI-TEST-${randomBytes(20).toString('hex').toUpperCase().replace(/(.{8})(?=.)/g, '$1-')}`
  return {
    status: 'changed', expectedRevision: state.revision, code,
    state: {
      ...state, revision: nextRevision(state),
      recoveryCode: { generation: nextGeneration, active: true, saved: false, replacementRequired: false },
    },
  }
}

export function acknowledgeInitialAdministratorRecoveryCode(
  state: AdministratorSetupState,
  secret: string,
  generation: number,
  now: number,
): SetupChange | SetupRejection {
  const failure = checkAuthority(state, secret, now)
  if (failure) return failure
  if (!Number.isSafeInteger(generation) || generation < 1 ||
      state.recoveryCode?.generation !== generation) {
    return { status: 'rejected', reason: 'recovery-code-changed' }
  }
  if (nextStep(state) !== 'acknowledgment' && nextStep(state) !== 'completion') {
    return { status: 'rejected', reason: 'prerequisites-incomplete' }
  }
  return {
    status: 'changed',
    expectedRevision: state.revision,
    state: {
      ...state,
      revision: nextRevision(state),
      recoveryCode: { generation, active: true, saved: true, replacementRequired: false },
    },
  }
}

export function completeInitialAdministratorSetup(
  state: AdministratorSetupState,
  secret: string,
  now: number,
): SetupChange | SetupRejection {
  const failure = checkAuthority(state, secret, now)
  if (failure) return failure
  if (nextStep(state) !== 'completion') return { status: 'rejected', reason: 'prerequisites-incomplete' }
  const account = state.account
  if (!account) throw new Error('Missing designated setup account')
  return {
    status: 'changed',
    expectedRevision: state.revision,
    state: {
      ...state,
      revision: nextRevision(state),
      account: { ...account, platformAdministrator: true },
      authority: null,
      completedAt: now,
    },
  }
}
