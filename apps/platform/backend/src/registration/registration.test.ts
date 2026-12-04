import assert from 'node:assert/strict'
import { once } from 'node:events'
import { get } from 'node:http'
import test, { type TestContext } from 'node:test'
import { RegistrationService, type RegistrationStore } from './registrationService.js'
import { MemoryRegistrationStore, SimulatedVerificationInbox } from './local/memoryAdapters.js'
import { createLocalRegistrationServer, LOCAL_FRONTEND_ORIGIN, NEUTRAL_MESSAGE } from './local/server.js'

const config = { LOCAL_REGISTRATION: 'enabled', REGISTRATION_STORAGE: 'memory', NODE_ENV: 'test' }

async function fixture(t: TestContext) {
  const { server, code } = createLocalRegistrationServer(config)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
    server.closeAllConnections()
  }))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing local server address')
  const base = `http://127.0.0.1:${address.port}`
  async function register(email: string, extra: object = {}) {
    const response = await fetch(`${base}/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: LOCAL_FRONTEND_ORIGIN },
      body: JSON.stringify({ email, ...extra }),
    })
    return { status: response.status, body: await response.json() as object }
  }
  async function inbox(codeValue: string) {
    return fetch(`${base}/local/inbox`, { headers: { 'X-Local-Inbox-Code': codeValue } })
  }
  return { base, code, register, inbox }
}

test('requires explicit safe configuration and disallows production', () => {
  assert.throws(() => createLocalRegistrationServer({}), /explicit/)
  assert.throws(() => createLocalRegistrationServer({ ...config, REGISTRATION_STORAGE: 'mysql' }), /explicit/)
  assert.throws(() => createLocalRegistrationServer({ ...config, NODE_ENV: 'production' }), /explicit/)
})

test('new and duplicate registration responses are identical and do not send twice', async (t) => {
  const { register, inbox, code } = await fixture(t)
  const first = await register('User+test@example.test')
  const duplicate = await register('user+test@EXAMPLE.TEST')
  assert.deepEqual(first, { status: 202, body: { message: NEUTRAL_MESSAGE } })
  assert.deepEqual(duplicate, first)
  await register('usertest@example.test')
  const result = await (await inbox(code)).json() as { messages: { email: string; type: string }[] }
  assert.deepEqual(result.messages, [
    { email: 'User+test@example.test', type: 'verification-placeholder' },
    { email: 'usertest@example.test', type: 'verification-placeholder' },
  ])
})

test('rejects invalid addresses and unexpected fields without sending', async (t) => {
  const { register, inbox, code } = await fixture(t)
  assert.equal((await register('person@example.com')).status, 400)
  assert.equal((await register('bad address')).status, 400)
  assert.equal((await register('bad..address@example.test')).status, 400)
  assert.equal((await register(`${'a'.repeat(65)}@example.test`)).status, 400)
  assert.equal((await register('user@example.test', { password: 'synthetic-only' })).status, 400)
  assert.deepEqual(await (await inbox(code)).json(), { messages: [] })
})

test('protects the inbox and rejects cross-origin and invalid-host requests', async (t) => {
  const { base, code, inbox } = await fixture(t)
  assert.equal((await inbox('incorrect')).status, 403)
  assert.equal((await inbox(code)).status, 200)
  const crossOrigin = await fetch(`${base}/registrations`, {
    method: 'POST', headers: { Origin: 'https://other.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'user@example.test' }),
  })
  assert.equal(crossOrigin.status, 403)
  assert.equal(crossOrigin.headers.get('access-control-allow-origin'), null)
  const badHost = await new Promise<number | undefined>((resolve, reject) => {
    get(`${base}/local/inbox`, { headers: { Host: 'attacker.example', 'X-Local-Inbox-Code': code } }, (response) => {
      response.resume()
      resolve(response.statusCode)
    }).on('error', reject)
  })
  assert.equal(badHost, 403)
  const formPost = await fetch(`${base}/registrations`, {
    method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'user@example.test',
  })
  assert.equal(formPost.status, 400)
})

test('concurrent duplicate requests produce one pending registration and one simulated notice', async () => {
  const store = new MemoryRegistrationStore()
  const inbox = new SimulatedVerificationInbox()
  const service = new RegistrationService(store, inbox, () => { throw new Error('Unexpected delivery failure') })
  await Promise.all([service.register('user@example.test'), service.register('USER@example.test')])
  assert.equal(inbox.list().length, 1)
})

test('delivery failures are recorded and reported while storage failures propagate', async () => {
  const outcomes: string[] = []
  let reported = false
  const store: RegistrationStore = {
    async insertPendingIfAbsent() { return true },
    async recordDelivery(_id, outcome) { outcomes.push(outcome) },
  }
  const service = new RegistrationService(store, { async send() { throw new Error('Unavailable') } }, () => { reported = true })
  await service.register('user@example.test')
  assert.deepEqual(outcomes, ['failed'])
  assert.equal(reported, true)
  const failingStore: RegistrationStore = {
    async insertPendingIfAbsent() { throw new Error('Storage unavailable') },
    async recordDelivery() { throw new Error('Unexpected call') },
  }
  await assert.rejects(new RegistrationService(failingStore, new SimulatedVerificationInbox(), () => {}).register('user@example.test'), /Storage unavailable/)
})
