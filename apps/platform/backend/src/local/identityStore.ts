export type AuthenticationLevel = 'password' | 'mfa'

export interface SimulatedAccount {
  id: string
  enabled: boolean
  emailVerified: boolean
  platformAdministrator: boolean
}

export interface LocalSession {
  accountId: string
  authenticationLevel: AuthenticationLevel
  createdAt: number
  lastActivityAt: number
  revoked: boolean
}

export interface IdentityStore {
  getAccount(accountId: string): SimulatedAccount | undefined
  hasApplicationGrant(accountId: string, appId: string): boolean
  hasApplicationRestriction(accountId: string, appId: string): boolean
  getSession(tokenHash: string): LocalSession | undefined
  saveSession(tokenHash: string, session: LocalSession): void
  revokeAccountSessions(accountId: string): void
}

export class MemoryIdentityStore implements IdentityStore {
  private readonly accounts = new Map<string, SimulatedAccount>()
  private readonly grants = new Map<string, Set<string>>()
  private readonly restrictions = new Map<string, Set<string>>()
  private readonly sessions = new Map<string, LocalSession>()

  addSimulatedAccount(account: SimulatedAccount): void {
    if (!account.id.trim()) throw new Error('Account ID is required')
    if (this.accounts.has(account.id)) throw new Error('Account already exists')
    this.accounts.set(account.id, { ...account })
  }

  setSimulatedAccount(account: SimulatedAccount): void {
    const previous = this.getAccount(account.id)
    if (!previous) throw new Error('Account not found')
    this.accounts.set(account.id, { ...account })
    if (previous.enabled && !account.enabled) this.revokeAccountSessions(account.id)
  }

  setSimulatedGrant(accountId: string, appId: string, granted: boolean): void {
    this.setMembership(this.grants, accountId, appId, granted)
  }

  setSimulatedRestriction(accountId: string, appId: string, restricted: boolean): void {
    this.setMembership(this.restrictions, accountId, appId, restricted)
  }

  getAccount(accountId: string): SimulatedAccount | undefined {
    const account = this.accounts.get(accountId)
    return account && { ...account }
  }

  hasApplicationGrant(accountId: string, appId: string): boolean {
    return this.grants.get(accountId)?.has(appId) ?? false
  }

  hasApplicationRestriction(accountId: string, appId: string): boolean {
    return this.restrictions.get(accountId)?.has(appId) ?? false
  }

  getSession(tokenHash: string): LocalSession | undefined {
    const session = this.sessions.get(tokenHash)
    return session && { ...session }
  }

  saveSession(tokenHash: string, session: LocalSession): void {
    this.sessions.set(tokenHash, { ...session })
  }

  revokeAccountSessions(accountId: string): void {
    for (const [hash, session] of this.sessions) {
      if (session.accountId === accountId) this.sessions.set(hash, { ...session, revoked: true })
    }
  }

  private setMembership(
    memberships: Map<string, Set<string>>,
    accountId: string,
    appId: string,
    enabled: boolean,
  ): void {
    if (!this.accounts.has(accountId)) throw new Error('Account not found')
    if (!appId.trim()) throw new Error('Application ID is required')
    let appIds = memberships.get(accountId)
    if (!appIds) {
      appIds = new Set()
      memberships.set(accountId, appIds)
    }
    if (enabled) appIds.add(appId)
    else appIds.delete(appId)
  }
}
