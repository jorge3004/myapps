import assert from 'node:assert/strict'
import test from 'node:test'
import { LocalEmailVerification } from './emailVerification.js'

const email = 'User+test@example.test'
const day = 24 * 60 * 60 * 1000

function setup() {
  let now = 0
  const verification = new LocalEmailVerification(() => now)
  verification.start(email)
  const initial = verification.messagesFor(email)[0]
  if (!initial) throw new Error('Expected simulated verification message')
  return { verification, initial, setTime: (value: number) => { now = value } }
}

test('opening a simulated message does not verify or consume its link', () => {
  const { verification, initial } = setup()
  assert.equal(verification.inspect(initial.token), 'valid')
  assert.equal(verification.inspect(initial.token), 'valid')
  assert.equal(verification.isVerified(email), false)
  assert.equal(verification.confirm(initial.token), 'verified')
  assert.equal(verification.isVerified(email), true)
  assert.equal(verification.confirm(initial.token), 'invalid')
  assert.throws(() => verification.resend(email), /already verified/)
})

test('a verification link expires exactly 24 hours after issuance', () => {
  const { verification, initial, setTime } = setup()
  assert.equal(initial.expiresAt, day)
  setTime(day - 1)
  assert.equal(verification.inspect(initial.token), 'valid')
  setTime(day)
  assert.equal(verification.inspect(initial.token), 'expired')
  const links = Reflect.get(verification, 'links') as Map<string, unknown>
  assert.equal(links.size, 0)
  assert.equal(verification.confirm(initial.token), 'invalid')
  assert.equal(verification.isVerified(email), false)
})

test('resends are limited to 60 seconds and earlier links work until verification', () => {
  const { verification, initial, setTime } = setup()
  assert.deepEqual(verification.resend(email), { status: 'wait', retryAfterMs: 60_000 })
  setTime(59_999)
  assert.deepEqual(verification.resend(email), { status: 'wait', retryAfterMs: 1 })
  assert.equal(verification.messagesFor(email).length, 1)
  setTime(60_000)
  assert.deepEqual(verification.resend(email), { status: 'sent' })
  const second = verification.messagesFor(email)[1]
  if (!second) throw new Error('Expected second simulated message')
  setTime(119_999)
  assert.deepEqual(verification.resend(email), { status: 'wait', retryAfterMs: 1 })
  assert.equal(verification.messagesFor(email).length, 2)
  setTime(120_000)
  assert.deepEqual(verification.resend(email), { status: 'sent' })
  assert.equal(verification.inspect(initial.token), 'valid')
  assert.equal(verification.confirm(initial.token), 'verified')
  assert.equal(verification.inspect(second.token), 'invalid')
  const third = verification.messagesFor(email)[2]
  if (!third) throw new Error('Expected third simulated message')
  assert.equal(verification.confirm(third.token), 'invalid')
})

test('simulated messages and verification are isolated between addresses', () => {
  const { verification, initial } = setup()
  verification.start('other@example.test')
  const other = verification.messagesFor('other@example.test')[0]
  if (!other) throw new Error('Expected other simulated message')
  assert.equal(verification.confirm('invalid-token'), 'invalid')
  assert.equal(verification.confirm(initial.token), 'verified')
  assert.equal(verification.inspect(other.token), 'valid')
  assert.equal(verification.isVerified('other@example.test'), false)
})

test('fixtures use synthetic addresses and a fresh model can reuse an address', () => {
  const { verification } = setup()
  assert.equal(verification.messagesFor('user+test@EXAMPLE.TEST').length, 1)
  assert.equal(verification.messagesFor('usertest@example.test').length, 0)
  assert.throws(() => verification.start('USER+TEST@example.test'), /already started/)
  assert.throws(() => verification.start('user@example.com'), /synthetic address/)
  assert.throws(() => verification.start('missing-address'), /synthetic address/)
  const fresh = new LocalEmailVerification(() => 0)
  fresh.start(email)
  assert.equal(fresh.messagesFor(email).length, 1)
  assert.equal(fresh.isVerified(email), false)
})

test('invalid and backward clock values are rejected', () => {
  const { verification, initial, setTime } = setup()
  setTime(Number.NaN)
  assert.throws(() => verification.inspect(initial.token), /Invalid clock/)
  setTime(10)
  assert.equal(verification.inspect(initial.token), 'valid')
  setTime(9)
  assert.throws(() => verification.confirm(initial.token), /Clock moved backwards/)
  assert.equal(verification.isVerified(email), false)
})
