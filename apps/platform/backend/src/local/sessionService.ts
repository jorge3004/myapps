import { createHash, randomBytes } from 'node:crypto'
import type { AuthenticationLevel, IdentityStore, LocalSession, SimulatedAccount } from './identityStore.js'

const IDLE_LIMIT_MS = 60 * 60 * 1000
const ABSOLUTE_LIMIT_MS = 12 * 60 * 60 * 1000

type SessionFailure = 'invalid-session' | 'revoked' | 'expired' | 'account-disabled'
export type AccessResult = { status: 'allowed' } | { status: SessionFailure | 'email-unverified' | 'mfa-required' | 'access-denied' }
type SessionResult =
  | { status: 'active'; session: LocalSession; account: SimulatedAccount }
  | { status: SessionFailure }

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export class LocalSessionService {
  constructor(
    private readonly store: IdentityStore,
    private readonly now: () => number = Date.now,
  ) {}

  createSimulatedSession(accountId: string, authenticationLevel: AuthenticationLevel): string {
    const account = this.store.getAccount(accountId)
    if (!account) throw new Error('Account not found')
    if (!account.enabled) throw new Error('Account is disabled')
    const now = this.currentTime()
    const token = randomBytes(32).toString('base64url')
    const tokenHash = hashToken(token)
    if (this.store.getSession(tokenHash)) throw new Error('Session token collision')
    this.store.saveSession(tokenHash, {
      accountId,
      authenticationLevel,
      createdAt: now,
      lastActivityAt: now,
      revoked: false,
    })
    return token
  }

  checkSession(token: string): SessionResult {
    return this.checkSessionAt(token, this.currentTime())
  }

  private checkSessionAt(token: string, now: number): SessionResult {
    const session = this.store.getSession(hashToken(token))
    if (!session) return { status: 'invalid-session' }
    if (session.revoked) return { status: 'revoked' }
    if (now < session.createdAt || now < session.lastActivityAt) throw new Error('Clock moved backwards')
    if (now - session.createdAt >= ABSOLUTE_LIMIT_MS || now - session.lastActivityAt >= IDLE_LIMIT_MS) {
      return { status: 'expired' }
    }
    const account = this.store.getAccount(session.accountId)
    if (!account) throw new Error('Session account not found')
    if (!account.enabled) return { status: 'account-disabled' }
    return { status: 'active', session, account }
  }

  recordActivity(token: string): SessionResult {
    const now = this.currentTime()
    const result = this.checkSessionAt(token, now)
    if (result.status !== 'active') return result
    result.session.lastActivityAt = now
    this.store.saveSession(hashToken(token), result.session)
    return result
  }

  checkApplicationAccess(token: string, appId: string): AccessResult {
    if (!appId.trim()) throw new Error('Application ID is required')
    const result = this.checkSession(token)
    if (result.status !== 'active') return result
    if (!result.account.emailVerified) return { status: 'email-unverified' }
    if (result.account.platformAdministrator && result.session.authenticationLevel !== 'mfa') {
      return { status: 'mfa-required' }
    }
    if (this.store.hasApplicationRestriction(result.account.id, appId) || !this.store.hasApplicationGrant(result.account.id, appId)) {
      return { status: 'access-denied' }
    }
    return { status: 'allowed' }
  }

  checkAdministratorAccess(token: string): AccessResult {
    const result = this.checkSession(token)
    if (result.status !== 'active') return result
    if (!result.account.emailVerified) return { status: 'email-unverified' }
    if (!result.account.platformAdministrator) return { status: 'access-denied' }
    if (result.session.authenticationLevel !== 'mfa') return { status: 'mfa-required' }
    return { status: 'allowed' }
  }

  revokeSession(token: string): SessionResult {
    const result = this.checkSession(token)
    if (result.status !== 'active') return result
    result.session.revoked = true
    this.store.saveSession(hashToken(token), result.session)
    return { status: 'revoked' }
  }

  revokeAccountSessions(accountId: string): void {
    if (!this.store.getAccount(accountId)) throw new Error('Account not found')
    this.store.revokeAccountSessions(accountId)
  }

  private currentTime(): number {
    const time = this.now()
    if (!Number.isSafeInteger(time) || time < 0) throw new Error('Invalid clock value')
    return time
  }
}
