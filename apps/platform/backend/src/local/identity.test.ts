import assert from 'node:assert/strict'
import test from 'node:test'
import { MemoryIdentityStore, type IdentityStore, type SimulatedAccount } from './identityStore.js'
import { LocalSessionService } from './sessionService.js'

const minute = 60 * 1000
const account: SimulatedAccount = {
  id: 'user-1',
  enabled: true,
  emailVerified: true,
  platformAdministrator: false,
}

function setup() {
  let now = 0
  const store = new MemoryIdentityStore()
  store.addSimulatedAccount(account)
  const sessions = new LocalSessionService(store, () => now)
  return { store, sessions, setTime: (value: number) => { now = value } }
}

test('expires at the idle boundary and refuses activity after expiration', () => {
  const { sessions, setTime } = setup()
  const token = sessions.createSimulatedSession(account.id, 'password')

  setTime(60 * minute - 1)
  assert.equal(sessions.checkSession(token).status, 'active')
  setTime(60 * minute)
  assert.equal(sessions.checkSession(token).status, 'expired')
  assert.equal(sessions.recordActivity(token).status, 'expired')
})

test('activity uses one clock reading when close to expiry', () => {
  const store = new MemoryIdentityStore()
  store.addSimulatedAccount(account)
  const times = [0, 60 * minute - 1, 60 * minute]
  let reads = 0
  const sessions = new LocalSessionService(store, () => {
    const time = times[reads++]
    if (time === undefined) throw new Error('Unexpected clock read')
    return time
  })
  const token = sessions.createSimulatedSession(account.id, 'password')

  assert.equal(sessions.recordActivity(token).status, 'active')
  assert.equal(reads, 2)
  assert.equal(sessions.checkSession(token).status, 'active')
})

test('deliberate activity refreshes idle time but not the 12-hour maximum', () => {
  const { sessions, setTime } = setup()
  const token = sessions.createSimulatedSession(account.id, 'password')

  for (let elapsed = 59 * minute; elapsed < 12 * 60 * minute; elapsed += 59 * minute) {
    setTime(elapsed)
    assert.equal(sessions.recordActivity(token).status, 'active')
  }
  setTime(12 * 60 * minute - 1)
  assert.equal(sessions.checkSession(token).status, 'active')
  setTime(12 * 60 * minute)
  assert.equal(sessions.recordActivity(token).status, 'expired')
})

test('revokes individual sessions and all sessions without affecting another account', () => {
  const { sessions, store } = setup()
  store.addSimulatedAccount({ ...account, id: 'user-2' })
  const first = sessions.createSimulatedSession(account.id, 'password')
  const second = sessions.createSimulatedSession(account.id, 'password')
  const other = sessions.createSimulatedSession('user-2', 'password')

  assert.equal(sessions.revokeSession(first).status, 'revoked')
  assert.equal(sessions.checkSession(first).status, 'revoked')
  assert.equal(sessions.checkSession(second).status, 'active')
  sessions.revokeAccountSessions(account.id)
  assert.equal(sessions.checkSession(second).status, 'revoked')
  assert.equal(sessions.checkSession(other).status, 'active')
  assert.equal(sessions.revokeSession('unknown').status, 'invalid-session')
  assert.throws(() => sessions.revokeAccountSessions('missing'), /Account not found/)
})

test('disabling an account revokes its sessions and re-enabling does not restore them', () => {
  const { sessions, store } = setup()
  const token = sessions.createSimulatedSession(account.id, 'password')

  store.setSimulatedAccount({ ...account, enabled: false })
  assert.equal(sessions.checkSession(token).status, 'revoked')
  assert.throws(() => sessions.createSimulatedSession(account.id, 'password'), /disabled/)
  store.setSimulatedAccount(account)
  assert.equal(sessions.checkSession(token).status, 'revoked')
})

test('enforces current verification, grants and restrictions on each application check', () => {
  const { sessions, store } = setup()
  const token = sessions.createSimulatedSession(account.id, 'password')

  assert.equal(sessions.checkApplicationAccess(token, 'jir3d').status, 'access-denied')
  store.setSimulatedGrant(account.id, 'jir3d', true)
  assert.equal(sessions.checkApplicationAccess(token, 'jir3d').status, 'allowed')
  store.setSimulatedRestriction(account.id, 'jir3d', true)
  assert.equal(sessions.checkApplicationAccess(token, 'jir3d').status, 'access-denied')
  store.setSimulatedRestriction(account.id, 'jir3d', false)
  store.setSimulatedAccount({ ...account, emailVerified: false })
  assert.equal(sessions.checkSession(token).status, 'active')
  assert.equal(sessions.checkApplicationAccess(token, 'jir3d').status, 'email-unverified')
  store.setSimulatedAccount(account)
  store.setSimulatedGrant(account.id, 'jir3d', false)
  assert.equal(sessions.checkApplicationAccess(token, 'jir3d').status, 'access-denied')
})

test('permits a simulated unverified session but denies protected application access', () => {
  const { sessions, store } = setup()
  store.setSimulatedAccount({ ...account, emailVerified: false })
  store.setSimulatedGrant(account.id, 'jir3d', true)
  const token = sessions.createSimulatedSession(account.id, 'password')
  assert.equal(sessions.checkSession(token).status, 'active')
  assert.equal(sessions.checkApplicationAccess(token, 'jir3d').status, 'email-unverified')
})

test('administrator access requires verified email and MFA, not automatic application access', () => {
  const { sessions, store } = setup()
  store.setSimulatedAccount({ ...account, platformAdministrator: true })
  const password = sessions.createSimulatedSession(account.id, 'password')
  const mfa = sessions.createSimulatedSession(account.id, 'mfa')

  assert.equal(sessions.checkAdministratorAccess(password).status, 'mfa-required')
  assert.equal(sessions.checkAdministratorAccess(mfa).status, 'allowed')
  assert.equal(sessions.checkApplicationAccess(mfa, 'jir3d').status, 'access-denied')
  store.setSimulatedGrant(account.id, 'jir3d', true)
  assert.equal(sessions.checkApplicationAccess(password, 'jir3d').status, 'mfa-required')
  assert.equal(sessions.checkApplicationAccess(mfa, 'jir3d').status, 'allowed')
  store.setSimulatedRestriction(account.id, 'jir3d', true)
  assert.equal(sessions.checkApplicationAccess(mfa, 'jir3d').status, 'access-denied')
  store.setSimulatedAccount({ ...account, platformAdministrator: true, emailVerified: false })
  assert.equal(sessions.checkAdministratorAccess(mfa).status, 'email-unverified')
})

test('rejects missing account and application identifiers', () => {
  const { store, sessions } = setup()
  assert.throws(() => store.addSimulatedAccount({ ...account, id: ' ' }), /Account ID is required/)
  assert.throws(() => sessions.createSimulatedSession('missing', 'password'), /Account not found/)
  assert.throws(() => store.setSimulatedGrant('missing', 'jir3d', true), /Account not found/)
  assert.throws(() => store.setSimulatedGrant(account.id, ' ', true), /Application ID is required/)
  assert.throws(() => sessions.checkApplicationAccess('invalid', ' '), /Application ID is required/)
})

test('surfaces storage failures and invalid or backward clock values', () => {
  const { store, sessions, setTime } = setup()
  const token = sessions.createSimulatedSession(account.id, 'password')
  const unavailable: IdentityStore = {
    ...store,
    getAccount: () => { throw new Error('Storage unavailable') },
    getSession: () => { throw new Error('Storage unavailable') },
    hasApplicationGrant: () => { throw new Error('Storage unavailable') },
    hasApplicationRestriction: () => { throw new Error('Storage unavailable') },
    saveSession: () => { throw new Error('Storage unavailable') },
    revokeAccountSessions: () => { throw new Error('Storage unavailable') },
  }
  assert.throws(() => new LocalSessionService(unavailable).checkSession(token), /Storage unavailable/)
  const readOnly: IdentityStore = {
    getAccount: store.getAccount.bind(store),
    getSession: store.getSession.bind(store),
    hasApplicationGrant: store.hasApplicationGrant.bind(store),
    hasApplicationRestriction: store.hasApplicationRestriction.bind(store),
    saveSession: () => { throw new Error('Storage unavailable') },
    revokeAccountSessions: () => { throw new Error('Storage unavailable') },
  }
  const failingSessions = new LocalSessionService(readOnly, () => 10)
  assert.throws(() => failingSessions.recordActivity(token), /Storage unavailable/)
  assert.throws(() => failingSessions.revokeSession(token), /Storage unavailable/)
  assert.throws(() => failingSessions.revokeAccountSessions(account.id), /Storage unavailable/)
  assert.equal(sessions.checkSession(token).status, 'active')
  setTime(Number.NaN)
  assert.throws(() => sessions.checkSession(token), /Invalid clock/)
  setTime(10)
  sessions.recordActivity(token)
  setTime(5)
  assert.throws(() => sessions.checkSession(token), /Clock moved backwards/)
})
