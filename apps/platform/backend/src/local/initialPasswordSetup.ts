import { createHash, randomBytes } from 'node:crypto'
import { LocalEmailVerification } from './emailVerification.js'

const PERMISSION_LIFETIME_MS = 15 * 60 * 1000
const RESTART_LIFETIME_MS = 24 * 60 * 60 * 1000

type TokenStatus = 'valid' | 'invalid' | 'expired'
type ConfirmRestartResult = { status: 'ready'; permission: string } | { status: 'invalid' | 'expired' }
type CompleteResult = 'completed' | 'invalid' | 'expired'

interface TimedToken {
  email: string
  issuedAt: number
}

interface SimulatedRestartMessage {
  email: string
  token: string
  expiresAt: number
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export class LocalInitialPasswordSetup {
  private readonly accounts = new Map<string, { completed: boolean }>()
  private readonly permissions = new Map<string, TimedToken>()
  private readonly restartLinks = new Map<string, TimedToken>()
  private readonly messages: SimulatedRestartMessage[] = []
  private lastTime = 0

  constructor(
    private readonly verification: LocalEmailVerification,
    private readonly now: () => number = Date.now,
  ) {}

  beginAfterVerification(email: string): string {
    if (!this.verification.isVerified(email)) throw new Error('Email is not verified')
    const key = email.toLowerCase()
    if (this.accounts.has(key)) throw new Error('Setup already started')
    const now = this.currentTime()
    const permission = this.createToken(this.permissions, key, now, PERMISSION_LIFETIME_MS)
    this.accounts.set(key, { completed: false })
    return permission
  }

  requestRestart(email: string): void {
    const key = email.toLowerCase()
    this.requirePending(key)
    const now = this.currentTime()
    const token = this.createToken(this.restartLinks, key, now, RESTART_LIFETIME_MS)
    this.messages.push({ email, token, expiresAt: now + RESTART_LIFETIME_MS })
  }

  restartMessagesFor(email: string): SimulatedRestartMessage[] {
    const key = email.toLowerCase()
    this.requireAccount(key)
    return this.messages.filter((message) => message.email.toLowerCase() === key).map((message) => ({ ...message }))
  }

  inspectRestart(token: string): TokenStatus {
    return this.inspect(this.restartLinks, token, this.currentTime(), RESTART_LIFETIME_MS)
  }

  confirmRestart(token: string): ConfirmRestartResult {
    const now = this.currentTime()
    const status = this.inspect(this.restartLinks, token, now, RESTART_LIFETIME_MS)
    if (status !== 'valid') return { status }
    const hash = hashToken(token)
    const link = this.restartLinks.get(hash)
    if (!link) throw new Error('Restart link not found')
    this.requirePending(link.email)
    const permission = this.createToken(this.permissions, link.email, now, PERMISSION_LIFETIME_MS)
    this.restartLinks.delete(hash)
    return { status: 'ready', permission }
  }

  completeSimulatedSetup(permission: string): CompleteResult {
    const now = this.currentTime()
    const status = this.inspect(this.permissions, permission, now, PERMISSION_LIFETIME_MS)
    if (status !== 'valid') return status
    const entry = this.permissions.get(hashToken(permission))
    if (!entry) throw new Error('Setup permission not found')
    const account = this.requirePending(entry.email)
    account.completed = true
    for (const [hash, existing] of this.permissions) {
      if (existing.email === entry.email) this.permissions.delete(hash)
    }
    for (const [hash, existing] of this.restartLinks) {
      if (existing.email === entry.email) this.restartLinks.delete(hash)
    }
    return 'completed'
  }

  private createToken(store: Map<string, TimedToken>, email: string, now: number, lifetime: number): string {
    if (!Number.isSafeInteger(now + lifetime)) throw new Error('Clock value is too large')
    for (const [hash, entry] of store) {
      if (now - entry.issuedAt >= lifetime) store.delete(hash)
    }
    const token = randomBytes(32).toString('base64url')
    const hash = hashToken(token)
    if (store.has(hash)) throw new Error('Setup token collision')
    store.set(hash, { email, issuedAt: now })
    return token
  }

  private inspect(store: Map<string, TimedToken>, token: string, now: number, lifetime: number): TokenStatus {
    const hash = hashToken(token)
    const entry = store.get(hash)
    if (!entry) return 'invalid'
    if (now - entry.issuedAt >= lifetime) {
      store.delete(hash)
      return 'expired'
    }
    return 'valid'
  }

  private requireAccount(email: string): { completed: boolean } {
    const account = this.accounts.get(email)
    if (!account) throw new Error('Setup account not found')
    return account
  }

  private requirePending(email: string): { completed: boolean } {
    const account = this.requireAccount(email)
    if (account.completed) throw new Error('Setup already completed')
    if (!this.verification.isVerified(email)) throw new Error('Email is not verified')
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
