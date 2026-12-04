import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawnSync } from 'node:child_process'
import { get } from 'node:http'
import test, { type TestContext } from 'node:test'
import { createWalkthroughServer } from './server.js'

interface ResponseBody {
  status?: string
  messages?: { kind: 'verification' | 'restart'; token: string }[]
  error?: string
}

async function fixture(t: TestContext) {
  const { server, code } = createWalkthroughServer()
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
    const response = await fetch(`${origin}/api/action`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Walkthrough-Code': code, ...headers },
      body: JSON.stringify(input),
    })
    return { response, body: await response.json() as ResponseBody }
  }
  return { origin, code, send }
}

test('requires a valid per-run code, exact local host, origin and JSON', async (t) => {
  const { origin, code, send } = await fixture(t)
  const other = await fixture(t)
  assert.notEqual(code, other.code)
  const invalidHeaders: Record<string, string>[] = [
    { 'X-Walkthrough-Code': other.code }, { Origin: 'https://other.example' },
    { Origin: 'null' }, { 'Content-Type': 'text/plain' },
  ]
  for (const headers of invalidHeaders) {
    assert.equal((await send({ action: 'reset' }, headers)).response.status, 403, JSON.stringify(headers))
  }
  const badHostStatus = await new Promise<number | undefined>((resolve, reject) => {
    get(origin, { headers: { Host: 'attacker.example' } }, (response) => {
      response.resume()
      resolve(response.statusCode)
    }).on('error', reject)
  })
  assert.equal(badHostStatus, 403)
  const missingOrigin = await fetch(`${origin}/api/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Walkthrough-Code': code },
    body: '{"action":"reset"}',
  })
  assert.equal(missingOrigin.status, 403)
  assert.equal(missingOrigin.headers.get('access-control-allow-origin'), null)
  const page = await fetch(origin)
  assert.equal(page.status, 200)
  assert.equal(page.headers.get('cache-control'), 'no-store')
  assert.match(page.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/)
  assert.equal((await fetch(`${origin}/client.js`)).status, 200)
  assert.equal((await fetch(`${origin}/style.css`)).status, 200)
  assert.equal((await fetch(`${origin}/../package.json`)).status, 404)
})

test('rejects real addresses and unexpected data without mutating state', async (t) => {
  const { send } = await fixture(t)
  assert.equal((await send({ action: 'register', email: 'person@example.com' })).response.status, 400)
  assert.equal((await send({ action: 'register', email: 'user@example.test', password: 'not-a-real-password' })).response.status, 400)
  assert.deepEqual((await send({ action: 'inbox', email: 'user@example.test' })).body.messages, [])
  assert.equal((await send({ action: 'register', email: 'x'.repeat(5000) })).response.status, 400)
  assert.equal((await send({ action: 'advance', minutes: -1 })).response.status, 400)
  assert.equal((await send({ action: 'unknown' })).response.status, 400)
})

test('rejects requests when the server is not bound to the required loopback address', async (t) => {
  const { server } = createWalkthroughServer()
  server.listen(0, '127.0.0.2')
  await once(server, 'listening')
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
    server.closeAllConnections()
  }))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing local server address')
  const response = await fetch(`http://127.0.0.2:${address.port}/`)
  assert.equal(response.status, 403)
})

test('models verification, expired setup, restart and isolated reset', async (t) => {
  const { send } = await fixture(t)
  const email = 'user@example.test'
  assert.deepEqual((await send({ action: 'register', email })).body, { status: 'neutral' })
  assert.deepEqual((await send({ action: 'register', email })).body, { status: 'neutral' })
  assert.deepEqual((await send({ action: 'resend', email })).body, { status: 'neutral' })
  let inbox = (await send({ action: 'inbox', email })).body.messages
  assert.equal(inbox?.length, 1)
  const initial = inbox?.[0]
  if (!initial) throw new Error('Expected verification message')
  await send({ action: 'advance', minutes: 1 })
  await send({ action: 'resend', email })
  inbox = (await send({ action: 'inbox', email })).body.messages
  assert.equal(inbox?.length, 2)
  const link = { email, kind: initial.kind, token: initial.token }
  assert.equal((await send({ action: 'inspect', ...link })).body.status, 'valid')
  assert.equal((await send({ action: 'inspect', ...link })).body.status, 'valid')
  assert.equal((await send({ action: 'confirm', ...link })).body.status, 'verified')
  assert.equal((await send({ action: 'confirm', ...link })).body.status, 'invalid')
  await send({ action: 'advance', minutes: 15 })
  assert.equal((await send({ action: 'complete', email })).body.status, 'expired')
  assert.deepEqual((await send({ action: 'restart', email })).body, { status: 'neutral' })
  assert.deepEqual((await send({ action: 'restart', email })).body, { status: 'neutral' })
  inbox = (await send({ action: 'inbox', email })).body.messages
  const restart = inbox?.filter((message) => message.kind === 'restart')
  assert.equal(restart?.length, 2)
  if (!restart?.[0] || !restart[1]) throw new Error('Expected restart messages')
  const first = { email, kind: restart[0].kind, token: restart[0].token }
  const second = { email, kind: restart[1].kind, token: restart[1].token }
  assert.equal((await send({ action: 'inspect', ...first })).body.status, 'valid')
  assert.equal((await send({ action: 'confirm', ...first })).body.status, 'ready')
  assert.equal((await send({ action: 'complete', email })).body.status, 'completed')
  assert.equal((await send({ action: 'complete', email })).body.status, 'invalid')
  assert.equal((await send({ action: 'inspect', ...second })).body.status, 'invalid')
  assert.deepEqual((await send({ action: 'restart', email })).body, { status: 'neutral' })
  assert.equal((await send({ action: 'inbox', email })).body.messages?.length, 4)
  assert.equal((await send({ action: 'reset' })).body.status, 'reset')
  assert.deepEqual((await send({ action: 'inbox', email })).body.messages, [])
  await send({ action: 'register', email })
  assert.equal((await send({ action: 'inbox', email })).body.messages?.length, 1)
})

test('keeps addresses separate and expires links at simulated 24 hours', async (t) => {
  const { send } = await fixture(t)
  const email = 'user@example.test'
  const other = 'other@example.test'
  await send({ action: 'register', email })
  await send({ action: 'register', email: other })
  const message = (await send({ action: 'inbox', email })).body.messages?.[0]
  if (!message) throw new Error('Expected verification message')
  const link = { kind: message.kind, token: message.token }
  assert.equal((await send({ action: 'confirm', email: other, ...link })).body.status, 'invalid')
  await send({ action: 'advance', minutes: 1440 })
  assert.equal((await send({ action: 'inspect', email, ...link })).body.status, 'expired')
  assert.deepEqual((await send({ action: 'resend', email })).body, { status: 'neutral' })
  assert.equal((await send({ action: 'inbox', email })).body.messages?.length, 2)
  assert.equal((await send({ action: 'inbox', email: other })).body.messages?.length, 1)
})

test('refuses to start the walkthrough in production mode', () => {
  const result = spawnSync(process.execPath, ['dist/walkthrough/start.js'], {
    cwd: process.cwd(), env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8',
  })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /cannot run in production mode/)
})
