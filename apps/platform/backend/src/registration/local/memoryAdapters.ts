import type { PendingRegistration, RegistrationStore, VerificationDelivery } from '../registrationService.js'

export class MemoryRegistrationStore implements RegistrationStore {
  private readonly accounts = new Map<string, PendingRegistration>()

  async insertPendingIfAbsent(registration: PendingRegistration): Promise<boolean> {
    if (this.accounts.has(registration.emailKey)) return false
    this.accounts.set(registration.emailKey, { ...registration })
    return true
  }

  async claimResend(emailKey: string, now: number): Promise<{ id: string; email: string } | undefined> {
    const account = this.accounts.get(emailKey)
    if (!account) return undefined
    if (now < account.lastVerificationAttemptAt) throw new Error('Clock moved backwards')
    const allowed = now - account.lastVerificationAttemptAt >= 60_000
    account.lastVerificationAttemptAt = now
    return allowed ? { id: account.id, email: account.email } : undefined
  }

  async recordDelivery(id: string, outcome: 'accepted' | 'failed'): Promise<void> {
    for (const account of this.accounts.values()) {
      if (account.id === id) {
        account.delivery = outcome
        return
      }
    }
    throw new Error('Pending registration not found')
  }
}

export interface SimulatedNotice {
  email: string
  type: 'verification-placeholder'
}

export class SimulatedVerificationInbox implements VerificationDelivery {
  private readonly messages: SimulatedNotice[] = []

  async send(email: string): Promise<void> {
    this.messages.push({ email, type: 'verification-placeholder' })
  }

  list(): SimulatedNotice[] {
    return this.messages.map((message) => ({ ...message }))
  }
}
