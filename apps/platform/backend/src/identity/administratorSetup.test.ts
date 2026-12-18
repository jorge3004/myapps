import assert from 'node:assert/strict'
import test from 'node:test'
import {
  acknowledgeInitialAdministratorRecoveryCode,
  authorizeInitialAdministratorSetup,
  completeInitialAdministratorSetup,
  exchangeInitialAdministratorOwnerCode,
  inspectInitialAdministratorSetup,
  issueInitialAdministratorOwnerCode,
  type AdministratorSetupState,
} from './administratorSetup.js'

function pending(): AdministratorSetupState {
  return {
    revision: 0,
    account: {
      id: 'designated-account',
      enabled: true,
      profileComplete: false,
      emailVerified: false,
      passwordEstablished: false,
      authenticatorVerified: false,
      platformAdministrator: false,
    },
    authority: null,
    recoveryCode: null,
    completedAt: null,
  }
}

function authorized() {
  const result = authorizeInitialAdministratorSetup(pending(), 1_000)
  assert.equal(result.status, 'changed')
  if (result.status !== 'changed') throw new Error('Expected setup authority')
  return result
}

function ready(state: AdministratorSetupState): AdministratorSetupState {
  assert.ok(state.account)
  return {
    ...state,
    account: { ...state.account, profileComplete: true, emailVerified: true, passwordEstablished: true, authenticatorVerified: true },
    recoveryCode: { generation: 1, active: true, saved: false, replacementRequired: false },
  }
}

test('issues fixed 30-minute bound authority and rejects exact expiry, future issuance and malformed proof', () => {
  const { state, secret } = authorized()
  assert.equal(state.authority?.issuedAt, 1_000)
  assert.equal(state.authority?.expiresAt, 1_801_000)
  assert.deepEqual(inspectInitialAdministratorSetup(state, secret, 1_800_999), { status: 'allowed', nextStep: 'account' })
  for (const [proof, now] of [[secret, 1_801_000], [secret, 999], ['', 1_000], ['x'.repeat(43), 1_000]] as const) {
    assert.deepEqual(inspectInitialAdministratorSetup(state, proof, now), { status: 'rejected', reason: 'invalid-authority' })
  }
  assert.ok(state.authority)
  assert.deepEqual(inspectInitialAdministratorSetup({
    ...state, authority: { ...state.authority, accountId: 'another-account' },
  }, secret, 1_000), { status: 'rejected', reason: 'invalid-authority' })
  assert.throws(() => inspectInitialAdministratorSetup(state, secret, NaN), /clock/)
})

test('private owner codes bind the account, revoke old authority and cannot extend the provisioning deadline', () => {
  const initial = authorized()
  const progress = ready(initial.state)
  const secret = 'a'.repeat(64)
  const issued = issueInitialAdministratorOwnerCode(progress, secret, 1_000)
  assert.equal(issued.status, 'changed')
  if (issued.status !== 'changed') throw new Error('Expected private owner code')
  assert.equal(issued.state.authority, null)
  assert.deepEqual(issued.state.account, progress.account)
  assert.deepEqual(issued.state.recoveryCode, progress.recoveryCode)
  assert.equal(issued.ownerCode.expiresAt, 1_801_000)
  assert.notEqual(issued.ownerCode.verifier, secret)
  assert.deepEqual(inspectInitialAdministratorSetup(issued.state, initial.secret, 1_500), {
    status: 'rejected', reason: 'invalid-authority',
  })
  const rejected = { status: 'rejected', reason: 'invalid-authority' }
  for (const [code, proof, now] of [
    [issued.ownerCode, 'b'.repeat(64), 1_500],
    [issued.ownerCode, secret, 1_801_000],
    [issued.ownerCode, secret, 999],
    [{ ...issued.ownerCode, accountId: 'another-account' }, secret, 1_500],
    [{ ...issued.ownerCode, consumedAt: 1_400 }, secret, 1_500],
    [{ ...issued.ownerCode, revokedAt: 1_400 }, secret, 1_500],
  ] as const) {
    assert.deepEqual(exchangeInitialAdministratorOwnerCode(issued.state, code, proof, now), rejected)
  }
  const exchanged = exchangeInitialAdministratorOwnerCode(issued.state, issued.ownerCode, secret, 1_500)
  assert.equal(exchanged.status, 'changed')
  if (exchanged.status !== 'changed') throw new Error('Expected code exchange')
  assert.equal(exchanged.state.authority?.expiresAt, 1_801_000)
  assert.equal(exchanged.state.authority?.issuedAt, 1_500)
  assert.deepEqual(exchangeInitialAdministratorOwnerCode(exchanged.state, issued.ownerCode, secret, 1_501), rejected)
})

test('terminal reauthorization starts a fresh 30 minutes without overwriting completed account steps', () => {
  const first = authorized()
  const progress = ready(first.state)
  for (const now of [2_001, 1_801_001]) {
    const second = authorizeInitialAdministratorSetup(progress, now)
    assert.equal(second.status, 'changed')
    if (second.status !== 'changed') throw new Error('Expected renewed authority')
    assert.equal(second.state.authority?.issuedAt, now)
    assert.equal(second.state.authority?.expiresAt, now + 1_800_000)
    assert.deepEqual(second.state.account, progress.account)
    assert.deepEqual(second.state.recoveryCode, progress.recoveryCode)
    assert.equal(second.expectedRevision, progress.revision)
    assert.deepEqual(inspectInitialAdministratorSetup(second.state, first.secret, now), {
      status: 'rejected', reason: 'invalid-authority',
    })
    assert.deepEqual(inspectInitialAdministratorSetup(second.state, second.secret, now + 1_799_999), {
      status: 'allowed', nextStep: 'acknowledgment',
    })
    assert.deepEqual(inspectInitialAdministratorSetup(second.state, second.secret, now + 1_800_000), {
      status: 'rejected', reason: 'invalid-authority',
    })
  }
})

test('resumes only missing steps and never completes with missing prerequisites', () => {
  const { state, secret } = authorized()
  assert.ok(state.account)
  const accountReady = { ...state, account: { ...state.account, profileComplete: true, emailVerified: true, passwordEstablished: true } }
  const mfaReady = ready(state)
  const cases: [AdministratorSetupState, string][] = [
    [state, 'account'],
    [{ ...accountReady, account: { ...accountReady.account, profileComplete: false } }, 'account'],
    [{ ...accountReady, account: { ...accountReady.account, emailVerified: false } }, 'account'],
    [{ ...accountReady, account: { ...accountReady.account, passwordEstablished: false } }, 'account'],
    [accountReady, 'authenticator'],
    [{ ...mfaReady, recoveryCode: null }, 'recovery-code'],
    [{ ...mfaReady, recoveryCode: { generation: 1, active: false, saved: true, replacementRequired: false } }, 'recovery-code'],
    [{ ...mfaReady, recoveryCode: { generation: 1, active: true, saved: true, replacementRequired: true } }, 'acknowledgment'],
    [mfaReady, 'acknowledgment'],
  ]
  for (const [snapshot, step] of cases) {
    assert.deepEqual(inspectInitialAdministratorSetup(snapshot, secret, 1_500), { status: 'allowed', nextStep: step })
    assert.deepEqual(completeInitialAdministratorSetup(snapshot, secret, 1_500), {
      status: 'rejected', reason: 'prerequisites-incomplete',
    })
  }
})

test('acknowledgment is bound to the active code generation and valid setup authority', () => {
  const { state, secret } = authorized()
  const snapshot = ready(state)
  for (const generation of [0, 2, NaN]) {
    assert.deepEqual(acknowledgeInitialAdministratorRecoveryCode(snapshot, secret, generation, 1_500), {
      status: 'rejected', reason: 'recovery-code-changed',
    })
  }
  assert.deepEqual(acknowledgeInitialAdministratorRecoveryCode(state, secret, 1, 1_500), {
    status: 'rejected', reason: 'recovery-code-changed',
  })
  assert.deepEqual(acknowledgeInitialAdministratorRecoveryCode(snapshot, secret, 1, 1_801_000), {
    status: 'rejected', reason: 'invalid-authority',
  })
  assert.ok(snapshot.account)
  for (const incomplete of [
    { ...snapshot, account: { ...snapshot.account, authenticatorVerified: false } },
    { ...snapshot, recoveryCode: { generation: 1, active: false, saved: false, replacementRequired: false } },
  ]) {
    assert.deepEqual(acknowledgeInitialAdministratorRecoveryCode(incomplete, secret, 1, 1_500), {
      status: 'rejected', reason: 'prerequisites-incomplete',
    })
  }
  const acknowledged = acknowledgeInitialAdministratorRecoveryCode(snapshot, secret, 1, 1_500)
  assert.equal(acknowledged.status, 'changed')
  if (acknowledged.status !== 'changed') throw new Error('Expected saved-code acknowledgment')
  assert.equal(snapshot.recoveryCode?.saved, false)
  assert.equal(acknowledged.expectedRevision, snapshot.revision)
  assert.deepEqual(inspectInitialAdministratorSetup(acknowledged.state, secret, 1_500), {
    status: 'allowed', nextStep: 'completion',
  })
})

test('completion closes bootstrap, consumes authority and cannot be reopened', () => {
  const { state, secret } = authorized()
  const result = completeInitialAdministratorSetup({
    ...ready(state), recoveryCode: { generation: 1, active: true, saved: true, replacementRequired: false },
  }, secret, 1_500)
  assert.equal(result.status, 'changed')
  if (result.status !== 'changed') throw new Error('Expected completed setup')
  assert.equal(result.state.account?.platformAdministrator, true)
  assert.equal(result.state.completedAt, 1_500)
  assert.equal(result.state.authority, null)
  assert.deepEqual(completeInitialAdministratorSetup(result.state, secret, 1_501), {
    status: 'rejected', reason: 'setup-closed',
  })
  assert.deepEqual(authorizeInitialAdministratorSetup(result.state, 1_501), {
    status: 'rejected', reason: 'setup-closed',
  })
  assert.equal(state.account?.platformAdministrator, false)
})

test('disabled or missing accounts and exhausted revisions cannot yield a setup change', () => {
  const { state, secret } = authorized()
  assert.ok(state.account)
  for (const account of [null, { ...state.account, enabled: false }]) {
    const snapshot = { ...state, account }
    assert.deepEqual(completeInitialAdministratorSetup(snapshot, secret, 1_500), {
      status: 'rejected', reason: 'account-unavailable',
    })
    assert.deepEqual(authorizeInitialAdministratorSetup(snapshot, 1_500), {
      status: 'rejected', reason: 'account-unavailable',
    })
  }
  for (const now of [-1, NaN, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => authorizeInitialAdministratorSetup(state, now), /clock/)
  }
  assert.throws(() => authorizeInitialAdministratorSetup({ ...state, revision: Number.MAX_SAFE_INTEGER }, 1_000), /revision/)
  assert.throws(() => completeInitialAdministratorSetup({
    ...ready(state),
    recoveryCode: { generation: 0, active: true, saved: true, replacementRequired: false },
  }, secret, 1_500), /generation/)
})
