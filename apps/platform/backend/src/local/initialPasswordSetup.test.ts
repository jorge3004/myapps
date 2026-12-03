import assert from 'node:assert/strict'
import test from 'node:test'
import { LocalEmailVerification } from './emailVerification.js'
import { LocalInitialPasswordSetup } from './initialPasswordSetup.js'

const email = 'user@example.test'
const minute = 60 * 1000
const day = 24 * 60 * minute

function fixture() {
  let now = 0
  const clock = () => now
  const verification = new LocalEmailVerification(clock)
  const setup = new LocalInitialPasswordSetup(verification, clock)
  verification.start(email)
  const message = verification.messagesFor(email)[0]
  if (!message) throw new Error('Expected verification message')
  return { verification, setup, message, setTime: (value: number) => { now = value } }
}

function begin(f: ReturnType<typeof fixture>): string {
  assert.equal(f.verification.confirm(f.message.token), 'verified')
  return f.setup.beginAfterVerification(email)
}

test('requires explicit verification and permits only one simulated setup', () => {
  const f = fixture()
  assert.equal(f.verification.inspect(f.message.token), 'valid')
  assert.throws(() => f.setup.beginAfterVerification(email), /not verified/)
  const permission = begin(f)
  assert.throws(() => f.setup.beginAfterVerification(email), /already started/)
  assert.equal(f.setup.completeSimulatedSetup(permission), 'completed')
  assert.equal(f.setup.completeSimulatedSetup(permission), 'invalid')
  assert.throws(() => f.setup.requestRestart(email), /already completed/)
})

test('initial permission expires exactly after 15 minutes', () => {
  const f = fixture()
  const permission = begin(f)
  f.setTime(15 * minute)
  assert.equal(f.setup.completeSimulatedSetup(permission), 'expired')
  assert.equal(f.setup.completeSimulatedSetup(permission), 'invalid')
  const before = fixture()
  const valid = begin(before)
  before.setTime(15 * minute - 1)
  assert.equal(before.setup.completeSimulatedSetup(valid), 'completed')
})

test('restart opens without consuming the link and creates a single-use permission', () => {
  const f = fixture()
  const initial = begin(f)
  f.setTime(15 * minute)
  assert.equal(f.setup.completeSimulatedSetup(initial), 'expired')
  f.setup.requestRestart(email)
  const message = f.setup.restartMessagesFor(email)[0]
  if (!message) throw new Error('Expected restart message')
  assert.equal(f.setup.inspectRestart(message.token), 'valid')
  assert.equal(f.setup.inspectRestart(message.token), 'valid')
  const result = f.setup.confirmRestart(message.token)
  assert.equal(result.status, 'ready')
  if (result.status !== 'ready') throw new Error('Expected setup permission')
  assert.equal(f.setup.confirmRestart(message.token).status, 'invalid')
  assert.equal(f.setup.completeSimulatedSetup(result.permission), 'completed')
  assert.equal(f.setup.completeSimulatedSetup(result.permission), 'invalid')
})

test('restart links expire at 24 hours; earlier links survive another request', () => {
  const f = fixture()
  begin(f)
  f.setup.requestRestart(email)
  const first = f.setup.restartMessagesFor(email)[0]
  if (!first) throw new Error('Expected restart message')
  f.setTime(day - 1)
  f.setup.requestRestart(email)
  assert.equal(f.setup.inspectRestart(first.token), 'valid')
  f.setTime(day)
  assert.equal(f.setup.confirmRestart(first.token).status, 'expired')
  const second = f.setup.restartMessagesFor(email)[1]
  if (!second) throw new Error('Expected second restart message')
  assert.equal(f.setup.confirmRestart(second.token).status, 'ready')
})

test('a restarted permission also expires exactly after 15 minutes', () => {
  const f = fixture()
  begin(f)
  f.setup.requestRestart(email)
  const message = f.setup.restartMessagesFor(email)[0]
  if (!message) throw new Error('Expected restart message')
  const result = f.setup.confirmRestart(message.token)
  if (result.status !== 'ready') throw new Error('Expected setup permission')
  f.setTime(15 * minute)
  assert.equal(f.setup.completeSimulatedSetup(result.permission), 'expired')
})

test('completion invalidates other links and permissions without affecting another account', () => {
  const f = fixture()
  const initial = begin(f)
  f.setup.requestRestart(email)
  f.setup.requestRestart(email)
  const [first, second] = f.setup.restartMessagesFor(email)
  if (!first || !second) throw new Error('Expected restart messages')
  const result = f.setup.confirmRestart(first.token)
  if (result.status !== 'ready') throw new Error('Expected setup permission')

  f.verification.start('other@example.test')
  const otherMessage = f.verification.messagesFor('other@example.test')[0]
  if (!otherMessage) throw new Error('Expected other verification message')
  assert.equal(f.verification.confirm(otherMessage.token), 'verified')
  const other = f.setup.beginAfterVerification('other@example.test')
  f.setup.requestRestart('other@example.test')
  const otherRestart = f.setup.restartMessagesFor('other@example.test')[0]
  if (!otherRestart) throw new Error('Expected other restart message')
  assert.equal(f.setup.completeSimulatedSetup(result.permission), 'completed')
  assert.equal(f.setup.completeSimulatedSetup(initial), 'invalid')
  assert.equal(f.setup.confirmRestart(second.token).status, 'invalid')
  assert.equal(f.setup.inspectRestart(otherRestart.token), 'valid')
  assert.equal(f.setup.completeSimulatedSetup(other), 'completed')
})

test('rejects invalid and backward clocks without completing setup', () => {
  const f = fixture()
  const permission = begin(f)
  f.setTime(Number.NaN)
  assert.throws(() => f.setup.completeSimulatedSetup(permission), /Invalid clock/)
  f.setTime(10)
  f.setup.requestRestart(email)
  f.setTime(9)
  assert.throws(() => f.setup.completeSimulatedSetup(permission), /Clock moved backwards/)
  f.setTime(10)
  assert.equal(f.setup.completeSimulatedSetup(permission), 'completed')
})
