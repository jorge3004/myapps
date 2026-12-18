import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { get } from 'node:http'
import test, { type TestContext } from 'node:test'
import { createAccessDemoServer, LOCAL_FRONTEND_ORIGIN } from './server.js'

async function fixture(t: TestContext) {
  const { server, code } = createAccessDemoServer({ LOCAL_JIR3D_ACCESS: 'enabled' })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
    server.closeAllConnections()
  }))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing local server address')
  const origin = `http://127.0.0.1:${address.port}`
  function client() {
    let cookie = ''
    return async function send(input: object, headers: Record<string, string> = {}) {
      const response = await fetch(`${origin}/local-access/action`, {
        method: 'POST',
        headers: { Origin: LOCAL_FRONTEND_ORIGIN, 'Content-Type': 'application/json', 'X-Walkthrough-Code': code, Cookie: cookie, ...headers },
        body: JSON.stringify(input),
      })
      const setCookie = response.headers.get('set-cookie')
      if (setCookie) cookie = setCookie.includes('Max-Age=0') ? '' : setCookie.split(';')[0] ?? ''
      return { response, body: await response.json() as Record<string, unknown> }
    }
  }
  return { origin, code, send: client(), client }
}

test('requires a per-run code, exact local host, origin and JSON', async (t) => {
  const { origin, code, send } = await fixture(t)
  const other = await fixture(t)
  assert.notEqual(code, other.code)
  const invalidHeaders: Record<string, string>[] = [
    { 'X-Walkthrough-Code': other.code }, { Origin: 'https://other.example' },
    { Origin: 'null' }, { 'Content-Type': 'text/plain' },
  ]
  for (const headers of invalidHeaders) {
    assert.equal((await send({ action: 'status' }, headers)).response.status, 403)
  }
  const missingOrigin = await fetch(`${origin}/local-access/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Walkthrough-Code': code },
    body: '{"action":"status"}',
  })
  assert.equal(missingOrigin.status, 403)
  assert.equal(missingOrigin.headers.get('access-control-allow-origin'), null)
  const badHost = await new Promise<number | undefined>((resolve, reject) => {
    get(origin, { headers: { Host: 'attacker.example' } }, (response) => {
      response.resume()
      resolve(response.statusCode)
    }).on('error', reject)
  })
  assert.equal(badHost, 403)
  const api = await send({ action: 'status' })
  assert.equal(api.response.headers.get('cache-control'), 'no-store')
  assert.match(api.response.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/)
  assert.equal((await fetch(origin)).status, 404)
  assert.equal((await fetch(`${origin}/package.json`)).status, 404)
})

test('checks fictional users and immediately applies grant changes in an isolated run', async (t) => {
  const { send } = await fixture(t)
  const other = await fixture(t)
  assert.deepEqual((await send({ action: 'status' })).body, { status: 'status', granted: true })
  assert.equal((await send({ action: 'check', fixture: 'member' })).body.status, 'allowed')
  assert.deepEqual((await send({ action: 'check', fixture: 'guest' })).body, { status: 'access-denied' })
  assert.deepEqual((await send({ action: 'revoke' })).body, { status: 'revoke', granted: false })
  assert.deepEqual((await send({ action: 'check', fixture: 'member' })).body, { status: 'access-denied' })
  assert.equal((await other.send({ action: 'check', fixture: 'member' })).body.status, 'allowed')
  assert.deepEqual((await send({ action: 'restore' })).body, { status: 'restore', granted: true })
  assert.equal((await send({ action: 'check', fixture: 'member' })).body.status, 'allowed')
  assert.equal((await send({ action: 'check', fixture: 'guest' })).body.status, 'access-denied')
})

test('lists and opens only applications granted to the fictional user', async (t) => {
  const { send } = await fixture(t)
  assert.deepEqual((await send({ action: 'applications', fixture: 'member' })).body,
    { status: 'applications', applications: ['jir3d', 'example'] })
  assert.deepEqual((await send({ action: 'applications', fixture: 'guest' })).body,
    { status: 'applications', applications: [] })
  assert.deepEqual((await send({ action: 'open', fixture: 'member', app: 'example' })).body, { status: 'allowed' })
  assert.deepEqual((await send({ action: 'open', fixture: 'guest', app: 'example' })).body, { status: 'access-denied' })
  await send({ action: 'revoke' })
  assert.deepEqual((await send({ action: 'applications', fixture: 'member' })).body,
    { status: 'applications', applications: ['example'] })
  assert.deepEqual((await send({ action: 'open', fixture: 'member', app: 'jir3d' })).body, { status: 'access-denied' })
  for (const input of [
    { action: 'applications', fixture: 'member', app: 'jir3d' },
    { action: 'open', fixture: 'member', app: 'other' },
    { action: 'open', fixture: 'guest', app: 'example', extra: true },
  ]) {
    assert.equal((await send(input)).response.status, 400)
  }
})

test('allows only the fictional administrator to manage application grants', async (t) => {
  const { send } = await fixture(t)
  assert.deepEqual((await send({ action: 'admin-users' })).body, { status: 'invalid-session' })
  assert.deepEqual((await send({ action: 'session-login', fixture: 'admin' })).body, { status: 'signed-in', fixture: 'admin' })
  assert.deepEqual((await send({ action: 'admin-users' })).body, {
    status: 'users',
    users: [
      { fixture: 'member', jir3d: true, example: true },
      { fixture: 'guest', jir3d: false, example: false },
    ],
  })
  assert.deepEqual((await send({ action: 'admin-grant', fixture: 'guest', app: 'jir3d', expected: false, granted: true })).body,
    { status: 'updated', fixture: 'guest', app: 'jir3d', granted: true })
  assert.deepEqual((await send({ action: 'admin-grant', fixture: 'guest', app: 'jir3d', expected: false, granted: true })).body,
    { status: 'grant-changed' })
  assert.deepEqual((await send({ action: 'session-logout' })).body, { status: 'signed-out' })
  await send({ action: 'session-login', fixture: 'guest' })
  assert.deepEqual((await send({ action: 'admin-users' })).body, { status: 'access-denied' })
  assert.deepEqual((await send({ action: 'admin-grant', fixture: 'guest', app: 'example', expected: false, granted: true })).body, { status: 'access-denied' })
  assert.deepEqual((await send({ action: 'session-applications' })).body, { status: 'applications', applications: ['jir3d'] })
  assert.deepEqual((await send({ action: 'session-open', app: 'example' })).body, { status: 'access-denied' })
  await send({ action: 'session-login', fixture: 'admin' })
  await send({ action: 'admin-grant', fixture: 'guest', app: 'jir3d', expected: true, granted: false })
  await send({ action: 'session-login', fixture: 'guest' })
  assert.deepEqual((await send({ action: 'session-open', app: 'jir3d' })).body, { status: 'access-denied' })
  assert.equal((await send({ action: 'session-login', fixture: 'other' })).response.status, 400)
  assert.equal((await send({ action: 'admin-grant', fixture: 'guest', app: 'jir3d', expected: false, granted: true, extra: true })).response.status, 400)
})

test('isolates browser sessions and invalidates cookies on sign-out and replacement', async (t) => {
  const { send: admin, client } = await fixture(t)
  const guest = client()
  const login = await admin({ action: 'session-login', fixture: 'admin' })
  const adminCookie = login.response.headers.get('set-cookie')
  assert.ok(adminCookie)
  assert.match(adminCookie, /^jir3d_local_session=[A-Za-z0-9_-]+;/)
  assert.match(adminCookie, /HttpOnly/)
  assert.match(adminCookie, /SameSite=Strict/)
  assert.match(adminCookie, /Path=\/local-access\/action/)
  assert.match(adminCookie, /Max-Age=3600/)
  const savedCookie = adminCookie.split(';')[0]
  assert.ok(savedCookie)
  const otherRun = await fixture(t)
  assert.equal((await otherRun.send({ action: 'admin-users' }, { Cookie: savedCookie })).body.status, 'invalid-session')
  assert.deepEqual((await guest({ action: 'admin-users' })).body, { status: 'invalid-session' })
  const guestLogin = await guest({ action: 'session-login', fixture: 'guest' })
  const guestCookie = guestLogin.response.headers.get('set-cookie')?.split(';')[0]
  assert.ok(guestCookie)
  assert.equal((await admin({ action: 'admin-users' })).body.status, 'users')
  assert.equal((await guest({ action: 'admin-users' })).body.status, 'access-denied')
  assert.equal((await admin({ action: 'admin-users' }, { 'X-Walkthrough-Code': 'wrong' })).response.status, 403)
  assert.equal((await admin({ action: 'admin-users' }, { 'X-Walkthrough-Code': '' })).response.status, 403)
  assert.equal((await admin({ action: 'admin-users' }, { Origin: 'https://other.example' })).response.status, 403)
  assert.equal((await admin({ action: 'admin-users' }, { Cookie: `${savedCookie}; ${savedCookie}` })).body.status, 'invalid-session')
  await admin({ action: 'session-login', fixture: 'member' })
  assert.equal((await admin({ action: 'admin-users' }, { Cookie: savedCookie })).body.status, 'invalid-session')
  const logout = await guest({ action: 'session-logout' })
  assert.match(logout.response.headers.get('set-cookie') ?? '', /Max-Age=0/)
  assert.equal((await guest({ action: 'session-applications' })).body.status, 'invalid-session')
  assert.equal((await guest({ action: 'session-applications' }, { Cookie: guestCookie })).body.status, 'invalid-session')
  assert.equal((await admin({ action: 'session-applications' })).body.status, 'applications')
})

test('enforces manager, user, printer and action scope through a fictional invitation', async (t) => {
  const { send: admin, client } = await fixture(t)
  const manager = client()
  const guest = client()
  const invitee = client()
  await admin({ action: 'session-login', fixture: 'admin' })
  await manager({ action: 'session-login', fixture: 'member' })
  await guest({ action: 'session-login', fixture: 'guest' })
  assert.equal((await manager({ action: 'jir3d-users' })).body.status, 'access-denied')
  assert.equal((await manager({ action: 'admin-manager', expected: false, enabled: true })).body.status, 'access-denied')
  assert.equal((await admin({ action: 'admin-manager', expected: false, enabled: true })).body.status, 'manager-configuration')
  assert.equal((await admin({ action: 'admin-delegation', printer: 'printer-a', permission: 'pause', expected: false, enabled: true })).body.status, 'manager-configuration')
  assert.equal((await manager({ action: 'jir3d-grant', fixture: 'guest', expected: false, granted: true })).body.status, 'access-denied')
  assert.equal((await manager({ action: 'jir3d-invite', fixture: 'guest' })).body.status, 'invitation-requested')
  assert.equal((await guest({ action: 'invitation-accept', fixture: 'guest' })).body.status, 'invitation-accepted')
  assert.equal((await guest({ action: 'invitation-accept', fixture: 'guest' })).body.status, 'invitation-unavailable')
  assert.equal((await guest({ action: 'session-open', app: 'jir3d' })).body.status, 'access-denied')
  assert.equal((await manager({ action: 'jir3d-grant', fixture: 'guest', expected: false, granted: true })).body.status, 'updated')
  assert.equal((await manager({ action: 'jir3d-grant', fixture: 'guest', expected: false, granted: true })).body.status, 'grant-changed')
  const grant = { action: 'printer-grant', fixture: 'guest', printer: 'printer-a', permission: 'pause', expected: false, granted: true }
  assert.equal((await manager({ ...grant, printer: 'printer-b' })).body.status, 'access-denied')
  assert.equal((await manager({ ...grant, permission: 'start' })).body.status, 'access-denied')
  assert.equal((await manager({ ...grant, fixture: 'invitee' })).body.status, 'access-denied')
  assert.equal((await manager(grant)).body.status, 'updated')
  assert.equal((await manager({ action: 'printer-check', printer: 'printer-a', permission: 'pause' })).body.status, 'access-denied')
  assert.equal((await guest({ action: 'printer-check', printer: 'printer-a', permission: 'pause' })).body.status, 'permission-granted')
  assert.equal((await guest({ action: 'printer-check', printer: 'printer-a', permission: 'start' })).body.status, 'access-denied')
  assert.equal((await manager({ action: 'jir3d-invite', fixture: 'invitee' })).body.status, 'invitation-requested')
  assert.equal((await invitee({ action: 'session-login', fixture: 'invitee' })).body.status, 'invalid-session')
  assert.equal((await invitee({ action: 'invitation-accept', fixture: 'invitee' })).body.status, 'invitation-accepted')
  assert.equal((await invitee({ action: 'session-login', fixture: 'invitee' })).body.status, 'signed-in')
  assert.equal((await invitee({ action: 'session-open', app: 'jir3d' })).body.status, 'access-denied')
  assert.equal((await manager({ action: 'jir3d-grant', fixture: 'invitee', expected: false, granted: true })).body.status, 'updated')
  assert.equal((await invitee({ action: 'session-open', app: 'jir3d' })).body.status, 'allowed')
  assert.equal((await admin({ action: 'admin-manager', expected: true, enabled: false })).body.status, 'manager-configuration')
  assert.equal((await manager({ ...grant, expected: true, granted: false })).body.status, 'access-denied')
  assert.equal((await guest({ action: 'printer-check', printer: 'printer-a', permission: 'pause' })).body.status, 'permission-granted')
  assert.equal((await admin({ action: 'admin-manager', expected: false, enabled: true })).body.status, 'manager-configuration')
  assert.equal((await manager({ ...grant, expected: true, granted: false })).body.status, 'access-denied')
  assert.equal((await manager({ action: 'admin-delegation', printer: 'printer-a', permission: 'start', expected: false, enabled: true })).body.status, 'access-denied')
  assert.equal((await admin({ action: 'admin-grant', fixture: 'member', app: 'jir3d', expected: true, granted: false })).body.status, 'updated')
  assert.equal((await manager({ action: 'jir3d-users' })).body.status, 'access-denied')
})

test('expires fictional invitations and rejects acceptance by another session', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const { send: admin, client } = await fixture(t)
  const manager = client()
  const guest = client()
  const anonymous = client()
  await admin({ action: 'session-login', fixture: 'admin' })
  await manager({ action: 'session-login', fixture: 'member' })
  await guest({ action: 'session-login', fixture: 'guest' })
  await admin({ action: 'admin-manager', expected: false, enabled: true })
  await manager({ action: 'jir3d-invite', fixture: 'guest' })
  await manager({ action: 'jir3d-invite', fixture: 'invitee' })
  assert.equal((await manager({ action: 'invitation-accept', fixture: 'guest' })).body.status, 'access-denied')
  assert.equal((await guest({ action: 'invitation-accept', fixture: 'invitee' })).body.status, 'access-denied')
  now += 7 * 24 * 60 * 60 * 1000
  assert.equal((await anonymous({ action: 'invitation-accept', fixture: 'invitee' })).body.status, 'invitation-unavailable')
})

test('rejects unknown actions, user-provided data and extra fields without changing the grant', async (t) => {
  const { send } = await fixture(t)
  for (const input of [
    { action: 'check', fixture: 'real-user' },
    { action: 'check', fixture: 'member', password: 'not-a-real-password' },
    { action: 'revoke', fixture: 'member' },
    { action: 'unknown' },
  ]) {
    assert.equal((await send(input)).response.status, 400)
  }
  assert.deepEqual((await send({ action: 'status' })).body, { status: 'status', granted: true })
})

test('rejects requests when the server is not bound to the required loopback address', async (t) => {
  const { server } = createAccessDemoServer({ LOCAL_JIR3D_ACCESS: 'enabled' })
  server.listen(0, '127.0.0.2')
  await once(server, 'listening')
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
    server.closeAllConnections()
  }))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing local server address')
  assert.equal((await fetch(`http://127.0.0.2:${address.port}/`)).status, 403)
})

test('requires explicit non-production configuration', () => {
  assert.throws(() => createAccessDemoServer({}), /explicit non-production/)
  assert.throws(() => createAccessDemoServer({ LOCAL_JIR3D_ACCESS: 'enabled', NODE_ENV: 'Production' }), /explicit non-production/)
  const result = spawnSync(process.execPath, ['dist/local/demo/start.js'], {
    cwd: process.cwd(), env: { ...process.env, LOCAL_JIR3D_ACCESS: 'enabled', NODE_ENV: 'production' }, encoding: 'utf8',
  })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /explicit non-production/)
})
