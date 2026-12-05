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
  async function send(input: object, headers: Record<string, string> = {}) {
    const response = await fetch(`${origin}/local-access/action`, {
      method: 'POST',
      headers: { Origin: LOCAL_FRONTEND_ORIGIN, 'Content-Type': 'application/json', 'X-Walkthrough-Code': code, ...headers },
      body: JSON.stringify(input),
    })
    return { response, body: await response.json() as Record<string, unknown> }
  }
  return { origin, code, send }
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
