import assert from 'node:assert/strict'
import { chmod, mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { loadPrivateOwnerCode } from './ownerCodeFile.js'
import { createOwnerSetupTestServer, OWNER_SETUP_FRONTEND_ORIGIN, type OwnerSetupStore } from './server.js'
import { SetupPersistenceError, type MySqlAdministratorSetup } from '../mysqlAdministratorSetup.js'
import { SimulatedVerificationInbox } from '../../registration/local/memoryAdapters.js'

const code = 'a'.repeat(64)
const proof = 'b'.repeat(43)
const inboxCode = 'c'.repeat(64)
const env = { NODE_ENV: 'test', SETUP_ADMIN_WEB: 'enabled' }

function verificationStore(store: Pick<MySqlAdministratorSetup, 'exchangeOwnerCode' | 'inspect'> & Partial<OwnerSetupStore>): OwnerSetupStore {
  return {
    requestEmailVerification: async () => { throw new Error('Unexpected email request') },
    recordEmailDelivery: async () => { throw new Error('Unexpected delivery update') },
    confirmEmailVerification: async () => { throw new Error('Unexpected confirmation') },
    inspectInitialPasswordPermission: async () => { throw new Error('Unexpected readiness check') },
    requestInitialPasswordRestart: async () => { throw new Error('Unexpected setup restart request') },
    confirmInitialPasswordRestart: async () => { throw new Error('Unexpected setup restart confirmation') },
    establishInitialPassword: async () => { throw new Error('Unexpected password setup') },
    beginAuthenticator: async () => { throw new Error('Unexpected authenticator setup') },
    confirmAuthenticator: async () => { throw new Error('Unexpected authenticator confirmation') },
    inspectRecoveryCode: async () => { throw new Error('Unexpected recovery-code status') },
    issueRecoveryCode: async () => { throw new Error('Unexpected recovery-code issuance') },
    acknowledge: async () => { throw new Error('Unexpected recovery-code acknowledgment') },
    complete: async () => { throw new Error('Unexpected completion') },
    ...store,
  }
}

async function fixture(t: { after: (callback: () => Promise<void>) => void }, store: Pick<MySqlAdministratorSetup, 'exchangeOwnerCode' | 'inspect'> & Partial<OwnerSetupStore>, now = () => Date.now()) {
  const server = createOwnerSetupTestServer(verificationStore(store), env, inboxCode, now)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = `http://127.0.0.1:${address.port}`
  return {
    url,
    post: (path: string, body: object, cookie = '') => fetch(`${url}/administrator-setup/${path}`, {
      method: 'POST', headers: { Origin: OWNER_SETUP_FRONTEND_ORIGIN, 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(body),
    }),
    status: (cookie?: string) => fetch(`${url}/administrator-setup/status`, { headers: cookie ? { Cookie: cookie } : {} }),
    exchange: (origin = OWNER_SETUP_FRONTEND_ORIGIN, body = JSON.stringify({ code })) => fetch(`${url}/administrator-setup/owner-code/exchange`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body,
    }),
  }
}

test('web exchange requires explicit test mode, exact Origin and a single code field; only a Secure cookie carries proof', async t => {
  let exchanges = 0
  let inspections = 0
  const store: Pick<MySqlAdministratorSetup, 'exchangeOwnerCode' | 'inspect'> = {
    async exchangeOwnerCode() {
      exchanges++
      return { status: 'authorized', secret: proof, expiresAt: Date.now() + 60_000 }
    },
    async inspect(input) {
      inspections++
      assert.equal(input, proof)
      return { status: 'allowed', nextStep: 'account' }
    },
  }
  assert.throws(() => createOwnerSetupTestServer(verificationStore(store), { ...env, NODE_ENV: 'production' }, inboxCode), /test mode/)
  const http = await fixture(t, store)
  assert.equal((await http.exchange('https://untrusted.invalid')).status, 403)
  assert.equal((await http.exchange('', JSON.stringify({ code }))).status, 403)
  assert.equal((await http.exchange(undefined, JSON.stringify({ code, email: 'attacker@example.test' }))).status, 400)
  assert.equal(exchanges, 0)
  const response = await http.exchange()
  assert.equal(response.status, 204)
  assert.equal(await response.text(), '')
  assert.match(response.headers.get('set-cookie') ?? '', /__Host-ri-admin-setup=.*; Expires=.*; Path=\/; Secure; HttpOnly; SameSite=Strict$/)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal((await http.status()).status, 403)
  assert.equal((await http.status(`__Host-ri-admin-setup=${proof}; __Host-ri-admin-setup=${proof}`)).status, 403)
  assert.equal(inspections, 0)
  const authorized = await http.status(`__Host-ri-admin-setup=${proof}`)
  assert.deepEqual(await authorized.json(), { nextStep: 'account' })
  assert.equal(inspections, 1)
  assert.equal(exchanges, 1)
})

test('web entry bounds attempts and surfaces uncertain outcomes without leaking secrets', async t => {
  let now = 100_000
  let fail = false
  t.mock.method(console, 'error', () => {})
  const http = await fixture(t, {
    async exchangeOwnerCode() {
      if (fail) throw new Error(`Sensitive driver error ${code}`)
      return { status: 'rejected', reason: 'invalid-authority' }
    },
    async inspect() { return { status: 'rejected', reason: 'invalid-authority' } },
  }, () => now)
  for (let attempt = 0; attempt < 10; attempt++) assert.equal((await http.exchange()).status, 403)
  const limited = await http.exchange()
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('retry-after'), '60')
  now += 60_000
  fail = true
  const failed = await http.exchange()
  assert.equal(failed.status, 503)
  const body = await failed.text()
  assert.match(body, /outcome unavailable/)
  assert.equal(body.includes(code), false)
  assert.equal(body.includes('driver'), false)
})

test('verification requests bind to owner authority and expose messages only through a separately protected test inbox', async t => {
  const token = 'v'.repeat(43)
  const deliveries: string[] = []
  let requests = 0
  const http = await fixture(t, {
    async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
    async inspect() { return { status: 'allowed', nextStep: 'account' } },
    async requestEmailVerification(value) {
      assert.equal(value, proof)
      return ++requests === 1 ? { status: 'issued', email: 'owner@example.test', token } : { status: 'pending' }
    },
    async recordEmailDelivery(value, outcome) { assert.equal(value, token); deliveries.push(outcome) },
  })
  const path = `${http.url}/administrator-setup/test-inbox`
  assert.equal((await fetch(path)).status, 403)
  assert.equal((await fetch(path, { headers: { 'X-Setup-Inbox-Code': 'wrong' } })).status, 403)
  assert.equal((await http.post('email-verification/request', {})).status, 403)
  const cookie = `__Host-ri-admin-setup=${proof}`
  assert.equal((await http.post('email-verification/request', { email: 'other@example.test' }, cookie)).status, 400)
  const first = await http.post('email-verification/request', {}, cookie)
  const second = await http.post('email-verification/request', {}, cookie)
  assert.equal(first.status, 202)
  assert.deepEqual(await first.json(), await second.json())
  assert.deepEqual(deliveries, ['accepted'])
  const inbox = await fetch(path, { headers: { 'X-Setup-Inbox-Code': inboxCode } })
  assert.deepEqual(await inbox.json(), { messages: [{ email: 'owner@example.test', type: 'verification', token }] })
})

test('explicit email confirmation uses a distinct cookie and marker; GET and owner cookies cannot confirm or grant password readiness', async t => {
  const token = 'v'.repeat(43)
  const marker = 'd'.repeat(32)
  let confirmations = 0
  const http = await fixture(t, {
    async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
    async inspect() { return { status: 'allowed', nextStep: 'account' } },
    async confirmEmailVerification(value, inputMarker) {
      assert.equal(value, token); assert.equal(inputMarker, marker)
      confirmations++
      return { status: 'confirmed', permission: proof, expiresAt: Date.now() + 900_000 }
    },
    async inspectInitialPasswordPermission(value, inputMarker) {
      return value === proof && inputMarker === marker ? { email: 'owner@example.test' } : undefined
    },
  })
  assert.equal((await fetch(`${http.url}/administrator-setup/email-verification/confirm`)).status, 404)
  assert.equal(confirmations, 0)
  assert.equal((await http.post('email-verification/confirm', { token, marker, extra: true })).status, 400)
  const confirmed = await http.post('email-verification/confirm', { token, marker })
  assert.equal(confirmed.status, 204)
  assert.equal(await confirmed.text(), '')
  assert.match(confirmed.headers.get('set-cookie') ?? '', /^__Host-ri-admin-initial-password=.*; Expires=.*; Path=\/; Secure; HttpOnly; SameSite=Strict$/)
  assert.equal((await http.post('initial-password/readiness', { marker }, `__Host-ri-admin-setup=${proof}`)).status, 403)
  const cookie = `__Host-ri-admin-initial-password=${proof}`
  assert.equal((await http.post('initial-password/readiness', { marker }, `${cookie}; ${cookie}`)).status, 403)
  assert.equal((await http.post('initial-password/readiness', { marker: 'e'.repeat(32) }, cookie)).status, 403)
  assert.deepEqual(await (await http.post('initial-password/readiness', { marker }, cookie)).json(), { email: 'owner@example.test' })
})

test('simulated delivery failures remain neutral, recorded and sanitized', async t => {
  const token = 'v'.repeat(43)
  const logs: unknown[][] = []
  t.mock.method(console, 'error', (...args: unknown[]) => { logs.push(args) })
  t.mock.method(SimulatedVerificationInbox.prototype, 'send', async () => { throw new Error(token) })
  const http = await fixture(t, {
    async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
    async inspect() { return { status: 'allowed', nextStep: 'account' } },
    async requestEmailVerification() { return { status: 'issued', email: 'owner@example.test', token } },
    async recordEmailDelivery(value, outcome) { assert.equal(value, token); assert.equal(outcome, 'failed') },
  })
  assert.equal((await http.post('email-verification/request', {}, `__Host-ri-admin-setup=${proof}`)).status, 202)
  assert.equal(logs.length, 1)
  assert.equal(JSON.stringify(logs).includes(token), false)
})

test('setup restart is neutral, synthetic-only and cookie-independent; explicit confirmation sets only password permission', async t => {
  const marker = 'd'.repeat(32)
  let requests = 0
  let confirmations = 0
  const http = await fixture(t, {
    async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
    async inspect() { return { status: 'allowed', nextStep: 'account' } },
    async requestInitialPasswordRestart(email) {
      return ++requests === 1 ? { status: 'issued', email, token: proof } : { status: 'pending' }
    },
    async recordEmailDelivery(token, outcome, kind) {
      assert.equal(token, proof); assert.equal(outcome, 'accepted'); assert.equal(kind, 'setup')
    },
    async confirmInitialPasswordRestart(token, value) {
      assert.equal(token, proof); assert.equal(value, marker); confirmations++
      return { status: 'confirmed', permission: proof, expiresAt: Date.now() + 900_000 }
    },
  })
  assert.equal((await http.post('initial-password/restart/request', { email: 'not-synthetic@invalid.example' })).status, 400)
  const first = await http.post('initial-password/restart/request', { email: 'owner@example.test' })
  const unknown = await http.post('initial-password/restart/request', { email: 'unknown@example.test' })
  assert.equal(first.status, 202)
  assert.deepEqual(await first.json(), await unknown.json())
  assert.equal((await fetch(`${http.url}/administrator-setup/initial-password/restart/confirm`)).status, 404)
  assert.equal(confirmations, 0)
  const confirmed = await http.post('initial-password/restart/confirm', { token: proof, marker })
  assert.equal(confirmed.status, 204)
  assert.match(confirmed.headers.get('set-cookie') ?? '', /^__Host-ri-admin-initial-password=/)
  assert.equal((confirmed.headers.get('set-cookie') ?? '').includes('__Host-ri-admin-setup='), false)
})

test('password endpoint requires both distinct cookies and fixtures; known preparation failures are retryable, unknown writes are not', async t => {
  t.mock.method(console, 'error', () => {})
  const marker = 'd'.repeat(32)
  const profile = { givenNames: 'Alex', firstLastName: 'Sample', secondLastName: '', password: 'local test password' }
  let outcome: Awaited<ReturnType<MySqlAdministratorSetup['establishInitialPassword']>> = { status: 'established' }
  let fail = false
  let calls = 0
  const http = await fixture(t, {
    async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
    async inspect() { return { status: 'allowed', nextStep: 'account' } },
    async establishInitialPassword(owner, permission, flow, input) {
      assert.equal(owner, proof); assert.equal(permission, proof); assert.equal(flow, marker)
      assert.deepEqual(input, profile); calls++
      if (fail) throw new Error('Injected unknown commit')
      return outcome
    },
  })
  const body = { ...profile, marker }
  const ownerCookie = `__Host-ri-admin-setup=${proof}`
  const passwordCookie = `__Host-ri-admin-initial-password=${proof}`
  const cookies = `${ownerCookie}; ${passwordCookie}`
  assert.equal((await http.post('initial-password/complete', body, ownerCookie)).status, 403)
  assert.equal((await http.post('initial-password/complete', body, passwordCookie)).status, 403)
  assert.equal((await http.post('initial-password/complete', { ...body, password: 'unapproved fictional value' }, cookies)).status, 400)
  assert.equal(calls, 0)
  for (const status of ['blocked-password', 'password-check-unavailable', 'busy', 'established'] as const) {
    outcome = { status }
    const response = await http.post('initial-password/complete', body, cookies)
    assert.equal(response.status, { 'blocked-password': 422, 'password-check-unavailable': 503, busy: 429, established: 204 }[status])
    if (status === 'established') assert.match(response.headers.get('set-cookie') ?? '', /Max-Age=0.*Secure; HttpOnly; SameSite=Strict/)
    if (status === 'password-check-unavailable') assert.equal((await response.json()).code, status)
  }
  fail = true
  const unknown = await http.post('initial-password/complete', body, cookies)
  assert.equal(unknown.status, 503)
  assert.equal('code' in await unknown.json(), false)
})

test('private owner-code file is generated once and refuses shared permissions or symlinks', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'myapps-owner-code-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const path = pathToFileURL(join(directory, 'private-code'))
  const first = await loadPrivateOwnerCode(path)
  assert.match(first, /^[a-f0-9]{64}$/)
  assert.equal(await loadPrivateOwnerCode(path), first)
  const keyPath = pathToFileURL(join(directory, 'private-totp-key'))
  await assert.rejects(loadPrivateOwnerCode(keyPath, 'SETUP_ADMIN_TOTP_KEY', { allowCreate: false }))
  const key = await loadPrivateOwnerCode(keyPath, 'SETUP_ADMIN_TOTP_KEY')
  assert.equal(await loadPrivateOwnerCode(keyPath, 'SETUP_ADMIN_TOTP_KEY', { allowCreate: false }), key)
  const inboxPath = pathToFileURL(join(directory, 'private-inbox'))
  assert.match(await loadPrivateOwnerCode(inboxPath, 'SETUP_ADMIN_INBOX_CODE'), /^[a-f0-9]{64}$/)
  await assert.rejects(loadPrivateOwnerCode(inboxPath), /Invalid private owner-code/)
  await chmod(path, 0o644)
  await assert.rejects(loadPrivateOwnerCode(path), /private regular file/)
  await chmod(path, 0o600)
  const link = pathToFileURL(join(directory, 'linked-code'))
  await symlink(path, link)
  await assert.rejects(loadPrivateOwnerCode(link))
})

test('authenticator HTTP requires owner proof and exact bodies; QR is generated locally and confirmation returns no secret', async t => {
  let begins = 0
  let limited = false
  const enrollmentId = 'c'.repeat(32)
  const http = await fixture(t, {
    async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
    async inspect() { return { status: 'allowed', nextStep: 'authenticator' } },
    async beginAuthenticator(value, restartId) {
      assert.equal(value, proof); begins++
      if (restartId) return { status: 'restart-required', enrollmentId }
      return { status: 'pending', enrollmentId, expiresAt: Date.now() + 600_000,
        uri: 'otpauth://totp/Rivera%20Ideas%20TEST:owner%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=Rivera%20Ideas%20TEST',
        manualKey: 'A'.repeat(32) }
    },
    async confirmAuthenticator(value, id, code) {
      assert.equal(value, proof); assert.equal(id, enrollmentId); assert.equal(code, '012345')
      return { status: limited ? 'limited' : 'verified' }
    },
  })

  assert.equal((await http.post('authenticator/begin', {})).status, 403)
  const cookie = `__Host-ri-admin-setup=${proof}`
  assert.equal((await http.post('authenticator/begin', { extra: true }, cookie)).status, 400)
  assert.equal(begins, 0)
  const begin = await http.post('authenticator/begin', {}, cookie)
  assert.equal(begin.status, 200)
  const body = await begin.json()
  assert.match(body.qrCode, /^data:image\/png;base64,/)
  assert.equal('uri' in body, false)
  assert.equal((await http.post('authenticator/restart', { enrollmentId }, cookie)).status, 409)
  assert.equal((await http.post('authenticator/confirm', { enrollmentId, code: '012345', extra: true }, cookie)).status, 400)
  const confirmed = await http.post('authenticator/confirm', { enrollmentId, code: '012345' }, cookie)
  assert.equal(confirmed.status, 204)
  assert.equal(await confirmed.text(), '')
  assert.equal(confirmed.headers.get('set-cookie'), null)
  limited = true
  assert.equal((await http.post('authenticator/confirm', { enrollmentId, code: '012345' }, cookie)).status, 429)
})

test('final completion requires protected empty POST, waits for commit and clears both setup cookies without signing in', async t => {
  let completions = 0
  let release: (() => void) | undefined
  let started: (() => void) | undefined
  const gate = new Promise<void>(resolve => { release = resolve })
  const entered = new Promise<void>(resolve => { started = resolve })
  const http = await fixture(t, {
    async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
    async inspect() { return { status: 'allowed', nextStep: 'completion' } },
    async complete(value) {
      assert.equal(value, proof); completions++; started?.()
      await gate
      return { status: 'completed', freshSignInRequired: true }
    },
  })
  const cookie = `__Host-ri-admin-setup=${proof}`
  assert.equal((await fetch(`${http.url}/administrator-setup/complete`, { headers: { Cookie: cookie } })).status, 404)
  assert.equal((await http.post('complete', {})).status, 403)
  assert.equal((await http.post('complete', { nextStep: 'completion' }, cookie)).status, 400)
  assert.equal((await fetch(`${http.url}/administrator-setup/complete`, {
    method: 'POST', headers: { Origin: 'https://untrusted.invalid', 'Content-Type': 'application/json', Cookie: cookie }, body: '{}',
  })).status, 403)
  assert.equal(completions, 0)
  let settled = false
  const pending = http.post('complete', {}, cookie).then(response => { settled = true; return response })
  await entered
  assert.equal(settled, false)
  release?.()
  const response = await pending
  assert.equal(response.status, 204)
  assert.equal(await response.text(), '')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(response.headers.getSetCookie(), [
    '__Host-ri-admin-setup=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict',
    '__Host-ri-admin-initial-password=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict',
  ])
  assert.equal(completions, 1)
})

test('final completion rejects changed prerequisites and unavailable authority; uncertain commit never clears cookies or claims success', async t => {
  t.mock.method(console, 'error', () => {})
  let outcome: 'prerequisites-incomplete' | 'setup-closed' | 'commit-unknown' = 'prerequisites-incomplete'
  const http = await fixture(t, {
    async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
    async inspect() { return { status: 'allowed', nextStep: 'completion' } },
    async complete() {
      if (outcome === 'commit-unknown') throw new SetupPersistenceError('commit-unknown')
      return { status: 'rejected', reason: outcome }
    },
  })
  const cookie = `__Host-ri-admin-setup=${proof}`
  for (const [result, status] of [['prerequisites-incomplete', 409], ['setup-closed', 403], ['commit-unknown', 503]] as const) {
    outcome = result
    const response = await http.post('complete', {}, cookie)
    assert.equal(response.status, status)
    assert.equal(response.headers.get('set-cookie'), null)
    const body = await response.text()
    assert.equal(body.includes(proof), false)
    assert.equal(body.includes('freshSignInRequired'), false)
  }
})

test('final completion shares the POST limit and rejects excess requests before reaching persistence', async t => {
  let completions = 0
  const http = await fixture(t, {
    async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
    async inspect() { return { status: 'allowed', nextStep: 'completion' } },
    async complete() { completions++; return { status: 'rejected', reason: 'prerequisites-incomplete' } },
  })
  const cookie = `__Host-ri-admin-setup=${proof}`
  for (let attempt = 0; attempt < 10; attempt++) assert.equal((await http.post('complete', {}, cookie)).status, 409)
  const response = await http.post('complete', {}, cookie)
  assert.equal(response.status, 429)
  assert.equal(response.headers.get('retry-after'), '60')
  assert.equal(response.headers.get('set-cookie'), null)
  assert.equal(completions, 10)
})

test('recovery HTTP reads metadata only, requires owner and exact bodies, and acknowledgment accepts generation rather than code', async t => {
    let issues = 0
    let acknowledges = 0
    const http = await fixture(t, {
      async exchangeOwnerCode() { return { status: 'rejected', reason: 'invalid-authority' } },
      async inspect() { return { status: 'allowed', nextStep: 'recovery-code' } },
      async inspectRecoveryCode(value) {
        assert.equal(value, proof)
        return { status: 'allowed', generation: 1, saved: false }
      },
      async issueRecoveryCode(value, generation) {
        assert.equal(value, proof); issues++
        return generation === null ? { status: 'issued', generation: 1, code: `RI-TEST-${Array(5).fill('ABCDEF01').join('-')}` }
          : { status: 'rejected', reason: 'recovery-code-changed' }
      },
      async acknowledge(value, generation) {
        assert.equal(value, proof); assert.equal(generation, 1); acknowledges++
        return { status: 'acknowledged' }
      },
    })
    const cookie = `__Host-ri-admin-setup=${proof}`
    assert.equal((await fetch(`${http.url}/administrator-setup/recovery-code/status`)).status, 403)
    const metadata = await fetch(`${http.url}/administrator-setup/recovery-code/status`, { headers: { Cookie: cookie } })
    assert.deepEqual(await metadata.json(), { generation: 1, saved: false })
    assert.equal(issues, 0)
    assert.equal((await http.post('recovery-code/issue', {})).status, 403)
    assert.equal((await http.post('recovery-code/issue', { generation: 1 }, cookie)).status, 400)
    const issued = await http.post('recovery-code/issue', {}, cookie)
    assert.equal(issued.status, 200)
    assert.equal(issued.headers.get('cache-control'), 'no-store')
    assert.equal(issued.headers.get('set-cookie'), null)
    assert.equal(issues, 1)
    assert.equal((await http.post('recovery-code/replace', { generation: 1 }, cookie)).status, 409)
    assert.equal((await http.post('recovery-code/acknowledge', { generation: 1, code: 'never-submit' }, cookie)).status, 400)
    const saved = await http.post('recovery-code/acknowledge', { generation: 1 }, cookie)
    assert.equal(saved.status, 204)
    assert.equal(await saved.text(), '')
    assert.equal(acknowledges, 1)
    assert.equal((await fetch(`${http.url}/administrator-setup/recovery-code/issue`, { headers: { Cookie: cookie } })).status, 404)
})
