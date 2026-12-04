import { randomUUID } from 'node:crypto'

export interface PendingRegistration {
  id: string
  email: string
  emailKey: string
  delivery: 'pending' | 'accepted' | 'failed'
}

export interface RegistrationStore {
  insertPendingIfAbsent(registration: PendingRegistration): Promise<boolean>
  recordDelivery(id: string, outcome: 'accepted' | 'failed'): Promise<void>
}

export interface VerificationDelivery {
  send(email: string): Promise<void>
}

export class RegistrationService {
  constructor(
    private readonly store: RegistrationStore,
    private readonly delivery: VerificationDelivery,
    private readonly reportDeliveryFailure: () => void,
  ) {}

  async register(email: string): Promise<void> {
    const registration: PendingRegistration = {
      id: randomUUID(),
      email,
      emailKey: email.toLowerCase(),
      delivery: 'pending',
    }
    if (!await this.store.insertPendingIfAbsent(registration)) return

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
