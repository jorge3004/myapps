import { randomUUID } from 'node:crypto'

export interface PendingRegistration {
  id: string
  email: string
  emailKey: string
  delivery: 'pending' | 'accepted' | 'failed'
  lastVerificationAttemptAt: number
}

export interface RegistrationStore {
  insertPendingIfAbsent(registration: PendingRegistration): Promise<boolean>
  claimResend(emailKey: string, now: number): Promise<{ id: string; email: string } | undefined>
  recordDelivery(id: string, outcome: 'accepted' | 'failed'): Promise<void>
}

export interface VerificationDelivery {
  send(email: string): Promise<void>
}

export class RegistrationService {
  private lastTime = 0

  constructor(
    private readonly store: RegistrationStore,
    private readonly delivery: VerificationDelivery,
    private readonly reportDeliveryFailure: () => void,
    private readonly now: () => number = Date.now,
  ) {}

  async register(email: string): Promise<void> {
    const registration: PendingRegistration = {
      id: randomUUID(),
      email,
      emailKey: email.toLowerCase(),
      delivery: 'pending',
      lastVerificationAttemptAt: this.currentTime(),
    }
    if (!await this.store.insertPendingIfAbsent(registration)) return

    await this.sendVerification(registration)
  }

  async resend(email: string): Promise<void> {
    const registration = await this.store.claimResend(email.toLowerCase(), this.currentTime())
    if (registration) await this.sendVerification(registration)
  }

  private currentTime(): number {
    const now = this.now()
    if (!Number.isSafeInteger(now) || now < 0) throw new Error('Invalid clock value')
    if (now < this.lastTime) throw new Error('Clock moved backwards')
    this.lastTime = now
    return now
  }

  private async sendVerification(registration: { id: string; email: string }): Promise<void> {
    try {
      await this.delivery.send(registration.email)
    } catch {
      await this.store.recordDelivery(registration.id, 'failed')
      this.reportDeliveryFailure()
      return
    }
    await this.store.recordDelivery(registration.id, 'accepted')
  }
}
