import { createHash, randomBytes } from 'node:crypto'

const LINK_VALIDITY_MS = 24 * 60 * 60 * 1000
const RESEND_INTERVAL_MS = 60 * 1000

type LinkStatus = 'valid' | 'invalid' | 'expired'
type ConfirmationResult = 'verified' | Exclude<LinkStatus, 'valid'>
type ResendResult = { status: 'sent' } | { status: 'wait'; retryAfterMs: number }

interface SimulatedMessage {
  email: string
  token: string
  expiresAt: number
}

interface VerificationState {
  email: string
  verified: boolean
  lastRequestAt: number
}

interface VerificationLink {
  emailKey: string
  issuedAt: number
}

function emailKey(email: string): string {
  if (!/^[^\s@]+@example\.test$/i.test(email)) {
    throw new Error('A synthetic address at example.test is required')
  }
  return email.toLowerCase()
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export class LocalEmailVerification {
  private readonly accounts = new Map<string, VerificationState>()
  private readonly links = new Map<string, VerificationLink>()
  private readonly messages: SimulatedMessage[] = []
  private lastTime = 0

  constructor(private readonly now: () => number = Date.now) {}

  start(email: string): void {
    const key = emailKey(email)
    if (this.accounts.has(key)) throw new Error('Verification already started')
    const now = this.currentTime()
    this.issue(key, email, now)
    this.accounts.set(key, { email, verified: false, lastRequestAt: now })
  }

  resend(email: string): ResendResult {
    const key = emailKey(email)
    const account = this.requirePending(key)
    const now = this.currentTime()
    const remaining = RESEND_INTERVAL_MS - (now - account.lastRequestAt)
    if (remaining > 0) return { status: 'wait', retryAfterMs: remaining }
    this.issue(key, account.email, now)
    account.lastRequestAt = now
    return { status: 'sent' }
  }

  inspect(token: string): LinkStatus {
    return this.inspectAt(token, this.currentTime())
  }

  confirm(token: string): ConfirmationResult {
    const now = this.currentTime()
    const status = this.inspectAt(token, now)
    if (status !== 'valid') return status
    const link = this.links.get(hashToken(token))
    if (!link) throw new Error('Verification link not found')
    const account = this.requirePending(link.emailKey)
    account.verified = true
    for (const [hash, existing] of this.links) {
      if (existing.emailKey === link.emailKey) this.links.delete(hash)
    }
    return 'verified'
  }

  isVerified(email: string): boolean {
    const account = this.accounts.get(emailKey(email))
    if (!account) throw new Error('Verification account not found')
    return account.verified
  }

  messagesFor(email: string): SimulatedMessage[] {
    const key = emailKey(email)
    return this.messages.filter((message) => emailKey(message.email) === key).map((message) => ({ ...message }))
  }

  private issue(key: string, email: string, now: number): void {
    if (!Number.isSafeInteger(now + LINK_VALIDITY_MS)) throw new Error('Clock value is too large')
    this.removeExpiredLinks(now)
    const token = randomBytes(32).toString('base64url')
    const hash = hashToken(token)
    if (this.links.has(hash)) throw new Error('Verification token collision')
    this.links.set(hash, { emailKey: key, issuedAt: now })
    this.messages.push({ email, token, expiresAt: now + LINK_VALIDITY_MS })
  }

  private inspectAt(token: string, now: number): LinkStatus {
    const link = this.links.get(hashToken(token))
    if (!link) return 'invalid'
    if (now - link.issuedAt >= LINK_VALIDITY_MS) {
      this.links.delete(hashToken(token))
      return 'expired'
    }
    return 'valid'
  }

  private removeExpiredLinks(now: number): void {
    for (const [hash, link] of this.links) {
      if (now - link.issuedAt >= LINK_VALIDITY_MS) this.links.delete(hash)
    }
  }

  private requirePending(key: string): VerificationState {
    const account = this.accounts.get(key)
    if (!account) throw new Error('Verification account not found')
    if (account.verified) throw new Error('Email already verified')
    return account
  }

  private currentTime(): number {
    const time = this.now()
    if (!Number.isSafeInteger(time) || time < 0) throw new Error('Invalid clock value')
    if (time < this.lastTime) throw new Error('Clock moved backwards')
    this.lastTime = time
    return time
  }
}
