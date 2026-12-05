import assert from 'node:assert/strict'
import { once } from 'node:events'
import { get } from 'node:http'
import test, { type TestContext } from 'node:test'
import { RegistrationService, type RegistrationStore, type VerificationDelivery } from './registrationService.js'
import { MemoryRegistrationStore, SimulatedVerificationInbox } from './local/memoryAdapters.js'
import { createLocalRegistrationServer, LOCAL_FRONTEND_ORIGIN, NEUTRAL_MESSAGE, RESEND_MESSAGE, SETUP_MESSAGE } from './local/server.js'

const config = { LOCAL_REGISTRATION: 'enabled', REGISTRATION_STORAGE: 'memory', NODE_ENV: 'test' }

async function fixture(t: TestContext, now?: () => number) {
  const { server, code } = createLocalRegistrationServer(config, now)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
    server.closeAllConnections()
  }))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing local server address')
  const base = `http://127.0.0.1:${address.port}`
  async function submit(path: string, email: string, extra: object = {}) {
    const response = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: LOCAL_FRONTEND_ORIGIN },
      body: JSON.stringify({ email, ...extra }),
    })
    return { status: response.status, body: await response.json() as object }
  }
  async function inbox(codeValue: string) {
    return fetch(`${base}/local/inbox`, { headers: { 'X-Local-Inbox-Code': codeValue } })
  }
  return {
    base, code, inbox,
    register: (email: string, extra?: object) => submit('/registrations', email, extra),
    resend: (email: string, extra?: object) => submit('/email-verification/resend', email, extra),
  }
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
  const result = await (await inbox(code)).json() as { messages: { email: string; type: string; token: string }[] }
  assert.deepEqual(result.messages.map(({ email, type }) => ({ email, type })), [
    { email: 'User+test@example.test', type: 'verification' },
    { email: 'usertest@example.test', type: 'verification' },
  ])
  assert.match(result.messages[0]?.token ?? '', /^[A-Za-z0-9_-]{43}$/)
})

test('rejects invalid addresses and unexpected fields without sending', async (t) => {
  const { register, resend, inbox, code } = await fixture(t)
  assert.equal((await register('person@example.com')).status, 400)
  assert.equal((await register('bad address')).status, 400)
  assert.equal((await register('bad..address@example.test')).status, 400)
  assert.equal((await register(`${'a'.repeat(65)}@example.test`)).status, 400)
  assert.equal((await register('user@example.test', { password: 'synthetic-only' })).status, 400)
  assert.equal((await resend('person@example.com')).status, 400)
  assert.equal((await resend('user@example.test', { extra: true })).status, 400)
  assert.deepEqual(await (await inbox(code)).json(), { messages: [] })
})

test('resend is neutral and enforces a 60-second wait between attempts', async (t) => {
  let time = 1_000
  const { register, resend, inbox, code } = await fixture(t, () => time)
  await register('User@example.test')
  const expected = { status: 202, body: { message: RESEND_MESSAGE } }
  assert.deepEqual(await resend('unknown@example.test'), expected)
  time += 59_999
  assert.deepEqual(await resend('user@EXAMPLE.TEST'), expected)
  time += 59_999
  assert.deepEqual(await resend('user@example.test'), expected)
  time += 60_000
  const responses = await Promise.all([resend('USER@example.test'), resend('user@example.test')])
  assert.deepEqual(responses, [expected, expected])
  const result = await (await inbox(code)).json() as { messages: { email: string; type: string }[] }
  assert.deepEqual(result.messages.map(({ email, type }) => ({ email, type })), [
    { email: 'User@example.test', type: 'verification' },
    { email: 'User@example.test', type: 'verification' },
  ])
})

test('a backward clock fails equally for known and unknown addresses', async (t) => {
  let time = 1_000
  const { register, resend } = await fixture(t, () => time)
  await register('user@example.test')
  time--
  assert.deepEqual(await resend('user@example.test'), await resend('unknown@example.test'))
  assert.equal((await resend('user@example.test')).status, 503)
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
    async claimResend() { return { id: 'test-id', email: 'user@example.test' } },
    async issueSetupLink() { return { id: 'test-id', email: 'user@example.test' } },
    async confirmLink() { return true },
    async checkPermission() { return undefined },
    async completeSetup() { return false },
    async recordDelivery(_id, outcome) { outcomes.push(outcome) },
  }
  const service = new RegistrationService(store, { async send() { throw new Error('Unavailable') } }, () => { reported = true })
  await service.register('user@example.test')
  assert.deepEqual(outcomes, ['failed'])
  assert.equal(reported, true)
  reported = false
  await service.resend('user@example.test')
  assert.deepEqual(outcomes, ['failed', 'failed'])
  assert.equal(reported, true)
  const failingStore: RegistrationStore = {
    async insertPendingIfAbsent() { throw new Error('Storage unavailable') },
    async claimResend() { throw new Error('Storage unavailable') },
    async issueSetupLink() { throw new Error('Storage unavailable') },
    async confirmLink() { throw new Error('Storage unavailable') },
    async checkPermission() { throw new Error('Storage unavailable') },
    async completeSetup() { throw new Error('Storage unavailable') },
    async recordDelivery() { throw new Error('Unexpected call') },
  }
  const failingService = new RegistrationService(failingStore, new SimulatedVerificationInbox(), () => {})
  await assert.rejects(failingService.register('user@example.test'), /Storage unavailable/)
  await assert.rejects(failingService.resend('user@example.test'), /Storage unavailable/)
})

test('confirmation and restart use scoped cookies, neutral requests, and explicit origin checks', async (t) => {
  let time = Date.now()
  const { base, code, register, inbox } = await fixture(t, () => time)
  const marker = 'a'.repeat(32)
  const otherMarker = 'b'.repeat(32)
  const post = (path: string, body: object, headers: Record<string, string> = {}) => fetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: LOCAL_FRONTEND_ORIGIN, ...headers },
    body: JSON.stringify(body),
  })
  const messages = async () => (await (await inbox(code)).json() as { messages: { type: string; token: string }[] }).messages
  await register('user@example.test')
  const first = (await messages())[0]
  if (!first) throw new Error('Missing verification link')
  assert.equal((await post('/initial-password-setup/restart', { email: 'unknown@example.test' })).status, 202)
  assert.deepEqual(await (await post('/initial-password-setup/restart', { email: 'user@example.test' })).json(), { message: SETUP_MESSAGE })
  assert.equal((await messages()).length, 1)

  const noOrigin = await fetch(`${base}/email-verification/confirm`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: first.token, marker }),
  })
  assert.equal(noOrigin.status, 403)
  assert.equal((await post('/email-verification/confirm', { token: first.token, marker }, { Origin: 'null' })).status, 403)
  const confirmed = await post('/email-verification/confirm', { token: first.token, marker })
  assert.equal(confirmed.status, 204)
  const setCookie = confirmed.headers.get('set-cookie')
  assert.match(setCookie ?? '', /^__Host-ri-local-setup=[A-Za-z0-9_-]{43}; Expires=.*; Path=\/; Secure; HttpOnly; SameSite=Strict$/)
  const cookie = setCookie?.split(';')[0]
  if (!cookie) throw new Error('Missing setup cookie')
  assert.equal((await post('/email-verification/confirm', { token: first.token, marker })).status, 400)
  assert.deepEqual(await (await post('/initial-password-setup/readiness', { marker }, { Cookie: cookie })).json(), { email: 'user@example.test' })
  assert.equal((await post('/initial-password-setup/readiness', { marker: otherMarker }, { Cookie: cookie })).status, 403)
  assert.equal((await post('/initial-password-setup/readiness', { marker }, { Cookie: `${cookie}; ${cookie}` })).status, 403)
  time += 900_000
  assert.equal((await post('/initial-password-setup/readiness', { marker }, { Cookie: cookie })).status, 403)

  const restart = await post('/initial-password-setup/restart', { email: 'user@example.test' })
  assert.equal(restart.status, 202)
  assert.deepEqual(await restart.json(), { message: SETUP_MESSAGE })
  const setupLink = (await messages())[1]
  if (!setupLink) throw new Error('Missing setup link')
  assert.equal(setupLink.type, 'setup')
  const restarted = await post('/initial-password-setup/confirm', { token: setupLink.token, marker: otherMarker })
  assert.equal(restarted.status, 204)
  assert.equal((await post('/initial-password-setup/confirm', { token: setupLink.token, marker })).status, 400)
  const newCookie = restarted.headers.get('set-cookie')?.split(';')[0]
  if (!newCookie) throw new Error('Missing restarted cookie')
  assert.equal((await post('/initial-password-setup/readiness', { marker }, { Cookie: newCookie })).status, 403)
  assert.deepEqual(await (await post('/initial-password-setup/readiness', { marker: otherMarker }, { Cookie: newCookie })).json(), { email: 'user@example.test' })
})

test('verification is atomic on failure and waits for an in-flight resend delivery', async () => {
  let time = 0
  let fail = true
  const store = new MemoryRegistrationStore(() => { if (fail) throw new Error('Simulated commit failure') })
  const messages: { email: string; type: 'verification' | 'setup'; token: string }[] = []
  let holdNextDelivery = false
  let signalDeliveryStarted!: () => void
  let releaseDelivery!: () => void
  const deliveryStarted = new Promise<void>((resolve) => { signalDeliveryStarted = resolve })
  const blockedDelivery = new Promise<void>((resolve) => { releaseDelivery = resolve })
  const delivery: VerificationDelivery = {
    async send(email, type, token) {
      if (holdNextDelivery) {
        holdNextDelivery = false
        signalDeliveryStarted()
        await blockedDelivery
      }
      messages.push({ email, type, token })
    },
  }
  const service = new RegistrationService(store, delivery, () => {}, () => time)
  const marker = 'a'.repeat(32)
  await service.register('user@example.test')
  const first = messages[0]
  if (!first) throw new Error('Missing verification link')
  await assert.rejects(service.confirm('verification', first.token, marker), /commit failure/)
  assert.equal(messages.length, 1)
  fail = false
  time = 60_000
  holdNextDelivery = true
  const resend = service.resend('user@example.test')
  await deliveryStarted
  let confirmationSettled = false
  const confirmationPromise = service.confirm('verification', first.token, marker).then((result) => {
    confirmationSettled = true
    return result
  })
  await new Promise<void>((resolve) => setImmediate(resolve))
  const confirmedBeforeDelivery = confirmationSettled
  const deliveredBeforeRelease = messages.length
  releaseDelivery()
  await resend
  const confirmation = await confirmationPromise
  assert.equal(confirmedBeforeDelivery, false)
  assert.equal(deliveredBeforeRelease, 1)
  assert.ok(confirmation)
  const second = messages[1]
  if (!second) throw new Error('Missing resent link')
  assert.equal(await service.confirm('verification', second.token, marker), undefined)
  assert.equal(await service.checkPermission(confirmation.permission, marker), 'user@example.test')
})

test('older setup links survive another request and expire after 24 hours', async () => {
  let time = 0
  const inbox = new SimulatedVerificationInbox()
  const service = new RegistrationService(new MemoryRegistrationStore(), inbox, () => {}, () => time)
  const marker = 'a'.repeat(32)
  await service.register('user@example.test')
  const verification = inbox.list()[0]
  if (!verification) throw new Error('Missing verification link')
  assert.ok(await service.confirm('verification', verification.token, marker))
  await service.requestSetupRestart('user@example.test')
  const first = inbox.list()[1]
  if (!first) throw new Error('Missing setup link')
  time = 24 * 60 * 60 * 1000 - 1
  await service.requestSetupRestart('user@example.test')
  const second = inbox.list()[2]
  if (!second) throw new Error('Missing second setup link')
  assert.ok(await service.confirm('setup', first.token, marker))
  assert.ok(await service.confirm('setup', second.token, marker))
  await service.requestSetupRestart('user@example.test')
  const third = inbox.list()[3]
  if (!third) throw new Error('Missing third setup link')
  time += 24 * 60 * 60 * 1000
  assert.equal(await service.confirm('setup', third.token, marker), undefined)
})

test('verification links expire exactly at 24 hours and different accounts remain isolated', async () => {
  let time = 0
  const inbox = new SimulatedVerificationInbox()
  const service = new RegistrationService(new MemoryRegistrationStore(), inbox, () => {}, () => time)
  const marker = 'a'.repeat(32)
  await service.register('user@example.test')
  await service.register('other@example.test')
  const [first, other] = inbox.list()
  if (!first || !other) throw new Error('Missing verification links')
  time = 24 * 60 * 60 * 1000 - 1
  const confirmed = await service.confirm('verification', first.token, marker)
  assert.ok(confirmed)
  assert.equal(await service.checkPermission(confirmed.permission, marker), 'user@example.test')
  time++
  assert.equal(await service.confirm('verification', other.token, marker), undefined)
  assert.equal(await service.checkPermission(confirmed.permission, 'b'.repeat(32)), undefined)
})

test('competing confirmations of the same restart link issue only one permission', async () => {
  const inbox = new SimulatedVerificationInbox()
  const service = new RegistrationService(new MemoryRegistrationStore(), inbox, () => {}, () => 0)
  const marker = 'a'.repeat(32)
  await service.register('user@example.test')
  const first = inbox.list()[0]
  if (!first) throw new Error('Missing verification link')
  assert.ok(await service.confirm('verification', first.token, marker))
  await service.requestSetupRestart('user@example.test')
  const restart = inbox.list()[1]
  if (!restart) throw new Error('Missing restart link')
  const results = await Promise.all([
    service.confirm('setup', restart.token, marker),
    service.confirm('setup', restart.token, marker),
  ])
  assert.equal(results.filter(Boolean).length, 1)
})

test('setup completion waits for in-flight restart delivery', async () => {
  const messages: { type: 'verification' | 'setup'; token: string }[] = []
  let releaseDelivery!: () => void
  let signalDeliveryStarted!: () => void
  const deliveryStarted = new Promise<void>((resolve) => { signalDeliveryStarted = resolve })
  const blockedDelivery = new Promise<void>((resolve) => { releaseDelivery = resolve })
  const delivery: VerificationDelivery = {
    async send(_email, type, token) {
      if (type === 'setup') {
        signalDeliveryStarted()
        await blockedDelivery
      }
      messages.push({ type, token })
    },
  }
  const service = new RegistrationService(new MemoryRegistrationStore(), delivery, () => {}, () => 0)
  const marker = 'a'.repeat(32)
  const profile = { givenNames: 'Alex', firstLastName: 'Sample', secondLastName: '' }
  await service.register('user@example.test')
  const verification = messages[0]
  assert.ok(verification)
  const permission = await service.confirm('verification', verification.token, marker)
  assert.ok(permission)

  const restart = service.requestSetupRestart('user@example.test')
  await deliveryStarted
  let completed = false
  const completion = service.completeSetup(permission.permission, marker, profile).then((result) => {
    completed = true
    return result
  })
  await new Promise<void>((resolve) => setImmediate(resolve))
  const completedBeforeDelivery = completed
  releaseDelivery()
  await restart
  assert.equal(await completion, true)
  assert.equal(completedBeforeDelivery, false)
  const setupLink = messages[1]
  assert.ok(setupLink)
  assert.equal(await service.confirm('setup', setupLink.token, marker), undefined)
  await service.requestSetupRestart('user@example.test')
  assert.equal(messages.length, 2)
})

test('setup confirmation and completion are ordered even when confirmation pauses after committing', async () => {
  let holdConfirmation = false
  let signalConfirmationCommitted!: () => void
  let releaseConfirmation!: () => void
  const confirmationCommitted = new Promise<void>((resolve) => { signalConfirmationCommitted = resolve })
  const blockedConfirmation = new Promise<void>((resolve) => { releaseConfirmation = resolve })
  class DelayedConfirmationStore extends MemoryRegistrationStore {
    override async confirmLink(...args: Parameters<MemoryRegistrationStore['confirmLink']>): Promise<boolean> {
      const result = await super.confirmLink(...args)
      if (holdConfirmation && args[0] === 'setup') {
        signalConfirmationCommitted()
        await blockedConfirmation
      }
      return result
    }
  }
  const inbox = new SimulatedVerificationInbox()
  const service = new RegistrationService(new DelayedConfirmationStore(), inbox, () => {}, () => 0)
  const marker = 'a'.repeat(32)
  const otherMarker = 'b'.repeat(32)
  const profile = { givenNames: 'Alex', firstLastName: 'Sample', secondLastName: '' }
  await service.register('user@example.test')
  const verification = inbox.list()[0]
  assert.ok(verification)
  const permission = await service.confirm('verification', verification.token, marker)
  assert.ok(permission)
  await service.requestSetupRestart('user@example.test')
  const restart = inbox.list()[1]
  assert.ok(restart)

  holdConfirmation = true
  const confirmation = service.confirm('setup', restart.token, otherMarker)
  await confirmationCommitted
  let completed = false
  const completion = service.completeSetup(permission.permission, marker, profile).then((result) => {
    completed = true
    return result
  })
  await new Promise<void>((resolve) => setImmediate(resolve))
  const completedBeforeConfirmationReturned = completed
  releaseConfirmation()
  const newPermission = await confirmation
  assert.ok(newPermission)
  assert.equal(await completion, true)
  assert.equal(completedBeforeConfirmationReturned, false)
  assert.equal(await service.checkPermission(newPermission.permission, otherMarker), undefined)
})

test('a restart confirmation waits for an in-flight setup completion', async () => {
  let signalCompletionStarted!: () => void
  let releaseCompletion!: () => void
  const completionStarted = new Promise<void>((resolve) => { signalCompletionStarted = resolve })
  const blockedCompletion = new Promise<void>((resolve) => { releaseCompletion = resolve })
  class DelayedCompletionStore extends MemoryRegistrationStore {
    override async completeSetup(...args: Parameters<MemoryRegistrationStore['completeSetup']>): Promise<boolean> {
      signalCompletionStarted()
      await blockedCompletion
      return super.completeSetup(...args)
    }
  }
  const inbox = new SimulatedVerificationInbox()
  const service = new RegistrationService(new DelayedCompletionStore(), inbox, () => {}, () => 0)
  const marker = 'a'.repeat(32)
  const profile = { givenNames: 'Alex', firstLastName: 'Sample', secondLastName: '' }
  await service.register('user@example.test')
  const verification = inbox.list()[0]
  assert.ok(verification)
  const permission = await service.confirm('verification', verification.token, marker)
  assert.ok(permission)
  await service.requestSetupRestart('user@example.test')
  const restart = inbox.list()[1]
  assert.ok(restart)

  const completion = service.completeSetup(permission.permission, marker, profile)
  await completionStarted
  let confirmed = false
  const confirmation = service.confirm('setup', restart.token, marker).then((result) => {
    confirmed = true
    return result
  })
  await new Promise<void>((resolve) => setImmediate(resolve))
  const confirmedBeforeCompletion = confirmed
  releaseCompletion()
  assert.equal(await completion, true)
  assert.equal(await confirmation, undefined)
  assert.equal(confirmedBeforeCompletion, false)
})

test('local setup accepts only fictional fixtures and consumes all setup links and permissions', async (t) => {
  const { base, code, register, inbox } = await fixture(t)
  const marker = 'a'.repeat(32)
  const otherMarker = 'b'.repeat(32)
  const post = (path: string, body: object, headers: Record<string, string> = {}) => fetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: LOCAL_FRONTEND_ORIGIN, ...headers },
    body: JSON.stringify(body),
  })
  const messages = async () => (await (await inbox(code)).json() as { messages: { token: string }[] }).messages
  await register('user@example.test')
  const initial = (await messages())[0]
  assert.ok(initial)
  const confirmed = await post('/email-verification/confirm', { token: initial.token, marker })
  const cookie = confirmed.headers.get('set-cookie')?.split(';')[0]
  assert.ok(cookie)
  await post('/initial-password-setup/restart', { email: 'user@example.test' })
  const restart = (await messages())[1]
  assert.ok(restart)
  const restarted = await post('/initial-password-setup/confirm', { token: restart.token, marker: otherMarker })
  const otherCookie = restarted.headers.get('set-cookie')?.split(';')[0]
  assert.ok(otherCookie)
  await post('/initial-password-setup/restart', { email: 'user@example.test' })
  const unusedLink = (await messages())[2]
  assert.ok(unusedLink)
  const fields = { marker, givenNames: 'Alex', firstLastName: 'Sample', secondLastName: '', password: 'local test password' }
  const path = '/initial-password-setup/complete'
  assert.equal((await post(path, { ...fields, password: '123456789012' }, { Cookie: cookie })).status, 400)
  assert.equal((await post(path, { ...fields, givenNames: 'Someone else' }, { Cookie: cookie })).status, 400)
  assert.equal((await post(path, { ...fields, extra: true }, { Cookie: cookie })).status, 400)
  assert.equal((await post(path, fields)).status, 403)
  assert.equal((await post(path, { ...fields, marker: otherMarker }, { Cookie: cookie })).status, 403)
  assert.equal((await post(path, fields, { Cookie: `${cookie}; ${cookie}` })).status, 403)
  assert.equal((await post(path, fields, { Cookie: cookie, Origin: 'null' })).status, 403)
  assert.equal((await post('/initial-password-setup/readiness', { marker }, { Cookie: cookie })).status, 200)

  const results = await Promise.all([
    post(path, fields, { Cookie: cookie }),
    post(path, { ...fields, marker: otherMarker, secondLastName: 'Example' }, { Cookie: otherCookie }),
  ])
  assert.deepEqual(results.map((result) => result.status).sort(), [204, 403])
  assert.match(results.find((result) => result.status === 204)?.headers.get('set-cookie') ?? '', /Max-Age=0; Path=\/; Secure; HttpOnly; SameSite=Strict/)
  assert.equal((await post('/initial-password-setup/readiness', { marker }, { Cookie: cookie })).status, 403)
  assert.equal((await post('/initial-password-setup/confirm', { token: unusedLink.token, marker })).status, 400)
  assert.equal((await post('/initial-password-setup/restart', { email: 'user@example.test' })).status, 202)
  assert.equal((await messages()).length, 3)
})

test('local setup rejects an expired permission without completing the account', async (t) => {
  let time = Date.now()
  const { base, code, register, inbox } = await fixture(t, () => time)
  const marker = 'a'.repeat(32)
  const post = (path: string, body: object, cookie?: string) => fetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: LOCAL_FRONTEND_ORIGIN, ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  })
  await register('user@example.test')
  const messages = await (await inbox(code)).json() as { messages: { token: string }[] }
  const token = messages.messages[0]?.token
  assert.ok(token)
  const confirmed = await post('/email-verification/confirm', { token, marker })
  const cookie = confirmed.headers.get('set-cookie')?.split(';')[0]
  assert.ok(cookie)
  time += 900_000
  const body = { marker, givenNames: 'Alex', firstLastName: 'Sample', secondLastName: '', password: 'local test password' }
  assert.equal((await post('/initial-password-setup/complete', body, cookie)).status, 403)
  await post('/initial-password-setup/restart', { email: 'user@example.test' })
  const updated = await (await inbox(code)).json() as { messages: { token: string }[] }
  assert.equal(updated.messages.length, 2)
  const restart = updated.messages[1]?.token
  assert.ok(restart)
  const restarted = await post('/initial-password-setup/confirm', { token: restart, marker })
  const freshCookie = restarted.headers.get('set-cookie')?.split(';')[0]
  assert.ok(freshCookie)
  assert.equal((await post('/initial-password-setup/complete', { ...body, secondLastName: 'Example' }, freshCookie)).status, 204)
})
