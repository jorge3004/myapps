import { MemoryIdentityStore } from '@myapps/platform-backend/local/identity-store'
import { LocalSessionService } from '@myapps/platform-backend/local/session-service'
import { LocalJir3dAccessExample } from '../accessExample.js'

class InvalidDemoInput extends Error {}

export class AccessDemoModel {
  private readonly store = new MemoryIdentityStore()
  private readonly sessions = new LocalSessionService(this.store)
  private readonly example = new LocalJir3dAccessExample(this.sessions)
  private readonly tokens: Record<'member' | 'guest', string>

  constructor() {
    for (const id of ['member', 'guest']) {
      this.store.addSimulatedAccount({ id, enabled: true, emailVerified: true, platformAdministrator: false })
    }
    this.store.setSimulatedGrant('member', 'jir3d', true)
    this.tokens = {
      member: this.sessions.createSimulatedSession('member', 'password'),
      guest: this.sessions.createSimulatedSession('guest', 'password'),
    }
  }

  execute(input: Record<string, unknown>): object {
    const action = input.action
    if (action === 'check') {
      if (Object.keys(input).some((key) => key !== 'action' && key !== 'fixture') ||
          (input.fixture !== 'member' && input.fixture !== 'guest')) throw new InvalidDemoInput()
      return this.example.open(this.tokens[input.fixture])
    }
    if (Object.keys(input).length !== 1) throw new InvalidDemoInput()
    if (action === 'revoke' || action === 'restore') {
      this.store.setSimulatedGrant('member', 'jir3d', action === 'restore')
    } else if (action !== 'status') {
      throw new InvalidDemoInput()
    }
    return { status: action, granted: this.store.hasApplicationGrant('member', 'jir3d') }
  }
}

export function isInvalidDemoInput(error: unknown): boolean {
  return error instanceof InvalidDemoInput
}
