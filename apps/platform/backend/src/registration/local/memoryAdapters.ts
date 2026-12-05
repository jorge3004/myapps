import type { LocalSetupProfile, PendingRegistration, RegistrationStore, VerificationDelivery } from '../registrationService.js'

const LINK_LIFETIME = 24 * 60 * 60 * 1000
const PERMISSION_LIFETIME = 15 * 60 * 1000

interface Account extends PendingRegistration {
  verified: boolean
  profile?: LocalSetupProfile
  verificationLinks: Map<string, number>
  setupLinks: Map<string, number>
  permissions: Map<string, { issuedAt: number; marker: string }>
}

export class MemoryRegistrationStore implements RegistrationStore {
  private readonly accounts = new Map<string, Account>()

  constructor(private readonly beforeConfirmationCommit: () => void = () => {}) {}

  async insertPendingIfAbsent(registration: PendingRegistration, linkHash: string): Promise<boolean> {
    if (this.accounts.has(registration.emailKey)) return false
    this.assertUniqueLink(linkHash)
    this.accounts.set(registration.emailKey, {
      ...registration,
      verified: false,
      verificationLinks: new Map([[linkHash, registration.lastVerificationAttemptAt]]),
      setupLinks: new Map(),
      permissions: new Map(),
    })
    return true
  }

  async claimResend(emailKey: string, now: number, linkHash: string): Promise<{ id: string; email: string } | undefined> {
    const account = this.accounts.get(emailKey)
    if (!account || account.verified) return undefined
    if (now < account.lastVerificationAttemptAt) throw new Error('Clock moved backwards')
    const allowed = now - account.lastVerificationAttemptAt >= 60_000
    const links = this.liveLinks(account.verificationLinks, now)
    if (allowed) {
      this.assertUniqueLink(linkHash)
      links.set(linkHash, now)
    }
    this.accounts.set(emailKey, { ...account, lastVerificationAttemptAt: now, verificationLinks: links })
    return allowed ? { id: account.id, email: account.email } : undefined
  }

  async issueSetupLink(emailKey: string, now: number, linkHash: string): Promise<{ id: string; email: string } | undefined> {
    const account = this.accounts.get(emailKey)
    if (!account || !account.verified || account.profile) return undefined
    this.assertUniqueLink(linkHash)
    const links = this.liveLinks(account.setupLinks, now)
    links.set(linkHash, now)
    this.accounts.set(emailKey, { ...account, setupLinks: links })
    return { id: account.id, email: account.email }
  }

  async confirmLink(kind: 'verification' | 'setup', linkHash: string, permissionHash: string, marker: string, now: number): Promise<boolean> {
    for (const [emailKey, account] of this.accounts) {
      const links = kind === 'verification' ? account.verificationLinks : account.setupLinks
      const issuedAt = links.get(linkHash)
      if (issuedAt === undefined) continue
      if (now < issuedAt || now - issuedAt >= LINK_LIFETIME ||
          account.profile || (kind === 'verification' ? account.verified : !account.verified)) return false
      for (const candidate of this.accounts.values()) {
        if (candidate.permissions.has(permissionHash)) throw new Error('Permission collision')
      }
      const permissions = new Map([...account.permissions].filter(([, value]) => now - value.issuedAt < PERMISSION_LIFETIME))
      permissions.set(permissionHash, { issuedAt: now, marker })
      const next = kind === 'verification'
        ? { ...account, verified: true, verificationLinks: new Map<string, number>(), permissions }
        : { ...account, setupLinks: new Map(account.setupLinks), permissions }
      if (kind === 'setup') next.setupLinks.delete(linkHash)
      this.beforeConfirmationCommit()
      this.accounts.set(emailKey, next)
      return true
    }
    return false
  }

  async checkPermission(permissionHash: string, marker: string, now: number): Promise<string | undefined> {
    for (const account of this.accounts.values()) {
      const permission = account.permissions.get(permissionHash)
      if (permission && account.verified && !account.profile && permission.marker === marker &&
          now >= permission.issuedAt && now - permission.issuedAt < PERMISSION_LIFETIME) return account.email
    }
    return undefined
  }

  async completeSetup(permissionHash: string, marker: string, profile: LocalSetupProfile, now: number): Promise<boolean> {
    for (const [emailKey, account] of this.accounts) {
      const permission = account.permissions.get(permissionHash)
      if (!permission || !account.verified || account.profile || permission.marker !== marker ||
          now < permission.issuedAt || now - permission.issuedAt >= PERMISSION_LIFETIME) continue
      this.accounts.set(emailKey, {
        ...account,
        profile: { ...profile },
        setupLinks: new Map(),
        permissions: new Map(),
      })
      return true
    }
    return false
  }

  async recordDelivery(id: string, outcome: 'accepted' | 'failed'): Promise<void> {
    for (const [key, account] of this.accounts) {
      if (account.id === id) {
        this.accounts.set(key, { ...account, delivery: outcome })
        return
      }
    }
    throw new Error('Pending registration not found')
  }

  private liveLinks(links: Map<string, number>, now: number): Map<string, number> {
    return new Map([...links].filter(([, issuedAt]) => now >= issuedAt && now - issuedAt < LINK_LIFETIME))
  }

  private assertUniqueLink(hash: string): void {
    for (const account of this.accounts.values()) {
      if (account.verificationLinks.has(hash) || account.setupLinks.has(hash)) throw new Error('Link collision')
    }
  }
}

export interface SimulatedNotice {
  email: string
  type: 'verification' | 'setup'
  token: string
}

export class SimulatedVerificationInbox implements VerificationDelivery {
  private readonly messages: SimulatedNotice[] = []

  async send(email: string, type: 'verification' | 'setup', token: string): Promise<void> {
    this.messages.push({ email, type, token })
  }

  list(): SimulatedNotice[] {
    return this.messages.map((message) => ({ ...message }))
  }
}
