import assert from 'node:assert/strict'
import test from 'node:test'
import { MemoryIdentityStore, type SimulatedAccount } from '@myapps/platform-backend/local/identity-store'
import { LocalSessionService } from '@myapps/platform-backend/local/session-service'
import { LocalJir3dAccessExample } from './accessExample.js'

const account: SimulatedAccount = {
  id: 'synthetic-user',
  enabled: true,
  emailVerified: true,
  platformAdministrator: false,
}

function setup() {
  let now = 0
  const store = new MemoryIdentityStore()
  store.addSimulatedAccount(account)
  const sessions = new LocalSessionService(store, () => now)
  const example = new LocalJir3dAccessExample(sessions)
  const token = sessions.createSimulatedSession(account.id, 'password')
  return { store, sessions, example, token, setTime: (value: number) => { now = value } }
}

test('requires a current JIR3D grant and immediately respects restrictions and revocation', () => {
  const { store, sessions, example, token } = setup()
  store.setSimulatedGrant(account.id, 'another-app', true)
  assert.deepEqual(example.open(token), { status: 'access-denied' })
  store.setSimulatedGrant(account.id, 'jir3d', true)
  assert.deepEqual(example.open(token), { status: 'allowed', message: 'Simulated JIR3D application access' })
  store.setSimulatedRestriction(account.id, 'jir3d', true)
  assert.deepEqual(example.open(token), { status: 'access-denied' })
  store.setSimulatedRestriction(account.id, 'jir3d', false)
  assert.equal(example.open(token).status, 'allowed')
  store.setSimulatedGrant(account.id, 'jir3d', false)
  assert.equal(example.open(token).status, 'access-denied')
  assert.equal(sessions.checkApplicationAccess(token, 'another-app').status, 'allowed')
})

test('rejects invalid, expired, revoked, disabled, or unverified sessions', () => {
  const { store, sessions, example, token, setTime } = setup()
  store.setSimulatedGrant(account.id, 'jir3d', true)
  assert.equal(example.open('invalid').status, 'invalid-session')
  store.setSimulatedAccount({ ...account, emailVerified: false })
  assert.equal(example.open(token).status, 'email-unverified')
  store.setSimulatedAccount(account)
  assert.equal(example.open(token).status, 'allowed')
  setTime(60 * 60 * 1000)
  assert.equal(example.open(token).status, 'expired')
  const revoked = sessions.createSimulatedSession(account.id, 'password')
  sessions.revokeSession(revoked)
  assert.equal(example.open(revoked).status, 'revoked')
  const disabled = sessions.createSimulatedSession(account.id, 'password')
  store.setSimulatedAccount({ ...account, enabled: false })
  assert.equal(example.open(disabled).status, 'revoked')
})

test('requires administrator MFA and a separate JIR3D grant', () => {
  const { store, sessions, example } = setup()
  store.setSimulatedAccount({ ...account, platformAdministrator: true })
  const password = sessions.createSimulatedSession(account.id, 'password')
  const mfa = sessions.createSimulatedSession(account.id, 'mfa')
  assert.equal(example.open(password).status, 'mfa-required')
  assert.equal(example.open(mfa).status, 'access-denied')
  store.setSimulatedGrant(account.id, 'jir3d', true)
  assert.equal(example.open(password).status, 'mfa-required')
  assert.equal(example.open(mfa).status, 'allowed')
})

test('one account’s JIR3D grant does not give another account access', () => {
  const { store, sessions, example, token } = setup()
  store.addSimulatedAccount({ ...account, id: 'another-synthetic-user' })
  const other = sessions.createSimulatedSession('another-synthetic-user', 'password')
  store.setSimulatedGrant(account.id, 'jir3d', true)
  assert.equal(example.open(token).status, 'allowed')
  assert.equal(example.open(other).status, 'access-denied')
  store.setSimulatedGrant(account.id, 'jir3d', false)
  assert.equal(example.open(token).status, 'access-denied')
  assert.equal(example.open(other).status, 'access-denied')
})

test('surfaces access-check failures instead of granting access', () => {
  const example = new LocalJir3dAccessExample({
    checkApplicationAccess() { throw new Error('Storage unavailable') },
  })
  assert.throws(() => example.open('synthetic-token'), /Storage unavailable/)
})
