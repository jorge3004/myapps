import { createHash, randomBytes, randomUUID } from 'node:crypto'

export interface PendingRegistration {
  id: string
  email: string
  emailKey: string
  delivery: 'pending' | 'accepted' | 'failed'
  lastVerificationAttemptAt: number
}

export interface LocalSetupProfile {
  givenNames: string
  firstLastName: string
  secondLastName: string
}

export interface RegistrationStore {
  insertPendingIfAbsent(registration: PendingRegistration, linkHash: string): Promise<boolean>
  claimResend(emailKey: string, now: number, linkHash: string): Promise<{ id: string; email: string } | undefined>
  issueSetupLink(emailKey: string, now: number, linkHash: string): Promise<{ id: string; email: string } | undefined>
  confirmLink(kind: 'verification' | 'setup', linkHash: string, permissionHash: string, marker: string, now: number): Promise<boolean>
  checkPermission(permissionHash: string, marker: string, now: number): Promise<string | undefined>
  completeSetup(permissionHash: string, marker: string, profile: LocalSetupProfile, now: number): Promise<boolean>
  recordDelivery(id: string, outcome: 'accepted' | 'failed'): Promise<void>
}

export interface VerificationDelivery {
  send(email: string, type: 'verification' | 'setup', token: string): Promise<void>
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function secret(): string {
  return randomBytes(32).toString('base64url')
}

export class RegistrationService {
  private lastTime = 0
  private registrationOperations: Promise<void> = Promise.resolve()

  constructor(
    private readonly store: RegistrationStore,
    private readonly delivery: VerificationDelivery,
    private readonly reportDeliveryFailure: () => void,
    private readonly now: () => number = Date.now,
  ) {}

  async register(email: string): Promise<void> {
    await this.withRegistrationOrder(async () => {
      const token = secret()
      const registration: PendingRegistration = {
        id: randomUUID(),
        email,
        emailKey: email.toLowerCase(),
        delivery: 'pending',
        lastVerificationAttemptAt: this.currentTime(),
      }
      if (!await this.store.insertPendingIfAbsent(registration, hash(token))) return

      await this.send(registration, 'verification', token)
    })
  }

  async resend(email: string): Promise<void> {
    await this.withRegistrationOrder(async () => {
      const token = secret()
      const registration = await this.store.claimResend(email.toLowerCase(), this.currentTime(), hash(token))
      if (registration) await this.send(registration, 'verification', token)
    })
  }

  async requestSetupRestart(email: string): Promise<void> {
    await this.withRegistrationOrder(async () => {
      const token = secret()
      const registration = await this.store.issueSetupLink(email.toLowerCase(), this.currentTime(), hash(token))
      if (registration) await this.send(registration, 'setup', token)
    })
  }

  async confirm(kind: 'verification' | 'setup', token: string, marker: string): Promise<{ permission: string; expiresAt: number } | undefined> {
    return this.withRegistrationOrder(() => this.confirmLink(kind, token, marker))
  }

  private async confirmLink(kind: 'verification' | 'setup', token: string, marker: string): Promise<{ permission: string; expiresAt: number } | undefined> {
    const now = this.currentTime()
    if (!Number.isSafeInteger(now + 900_000) || !Number.isFinite(new Date(now + 900_000).getTime())) throw new Error('Clock value is too large')
    const permission = secret()
    if (!await this.store.confirmLink(kind, hash(token), hash(permission), marker, now)) return undefined
    return { permission, expiresAt: now + 900_000 }
  }

  private async withRegistrationOrder<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.registrationOperations
    let release!: () => void
    this.registrationOperations = new Promise<void>((resolve) => { release = resolve })
    await previous
    try {
      return await operation()
    } finally {
      release()
    }
  }

  async checkPermission(permission: string, marker: string): Promise<string | undefined> {
    return this.store.checkPermission(hash(permission), marker, this.currentTime())
  }

  async completeSetup(permission: string, marker: string, profile: LocalSetupProfile): Promise<boolean> {
    return this.withRegistrationOrder(() => this.store.completeSetup(hash(permission), marker, profile, this.currentTime()))
  }

  private currentTime(): number {
    const now = this.now()
    if (!Number.isSafeInteger(now) || now < 0) throw new Error('Invalid clock value')
    if (now < this.lastTime) throw new Error('Clock moved backwards')
    this.lastTime = now
    return now
  }

  private async send(registration: { id: string; email: string }, type: 'verification' | 'setup', token: string): Promise<void> {
    try {
      await this.delivery.send(registration.email, type, token)
    } catch {
      await this.store.recordDelivery(registration.id, 'failed')
      this.reportDeliveryFailure()
      return
    }
    await this.store.recordDelivery(registration.id, 'accepted')
  }
}
