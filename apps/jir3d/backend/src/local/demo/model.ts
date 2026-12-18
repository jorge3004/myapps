import { MemoryIdentityStore } from '@myapps/platform-backend/local/identity-store'
import { LocalSessionService } from '@myapps/platform-backend/local/session-service'
import { LocalJir3dAccessExample } from '../accessExample.js'

class InvalidDemoInput extends Error {}
export type Fixture = 'admin' | 'member' | 'guest' | 'invitee'
type Participant = 'member' | 'guest' | 'invitee'
type ManagedUser = 'guest' | 'invitee'
type Printer = 'printer-a' | 'printer-b'
type PrinterAction = 'view' | 'start' | 'pause' | 'resume' | 'cancel'

export function isFixture(value: unknown): value is Fixture {
  return value === 'admin' || value === 'member' || value === 'guest' || value === 'invitee'
}

function isManagedUser(value: unknown): value is ManagedUser {
  return value === 'guest' || value === 'invitee'
}

function isPrinter(value: unknown): value is Printer {
  return value === 'printer-a' || value === 'printer-b'
}

function isPrinterAction(value: unknown): value is PrinterAction {
  return value === 'view' || value === 'start' || value === 'pause' || value === 'resume' || value === 'cancel'
}

function isParticipant(value: unknown): value is Participant {
  return value === 'member' || value === 'guest' || value === 'invitee'
}

function isApplication(value: unknown): value is 'jir3d' | 'example' {
  return value === 'jir3d' || value === 'example'
}

export class AccessDemoModel {
  private readonly store = new MemoryIdentityStore()
  private readonly sessions = new LocalSessionService(this.store)
  private readonly example = new LocalJir3dAccessExample(this.sessions)
  private readonly tokens: Partial<Record<Fixture, string>>
  private manager = false
  private readonly delegation = new Set<string>()
  private readonly managed = new Set<ManagedUser>()
  private readonly printerGrants = new Set<string>()
  private readonly invitations = new Map<ManagedUser, number>()

  constructor() {
    this.store.addSimulatedAccount({ id: 'admin', enabled: true, emailVerified: true, platformAdministrator: true })
    for (const id of ['member', 'guest']) {
      this.store.addSimulatedAccount({ id, enabled: true, emailVerified: true, platformAdministrator: false })
    }
    this.store.setSimulatedGrant('member', 'jir3d', true)
    this.store.setSimulatedGrant('member', 'example', true)
    this.store.setSimulatedGrant('admin', 'jir3d', true)
    this.store.setSimulatedGrant('admin', 'example', true)
    this.tokens = {
      admin: this.sessions.createSimulatedSession('admin', 'mfa'),
      member: this.sessions.createSimulatedSession('member', 'password'),
      guest: this.sessions.createSimulatedSession('guest', 'password'),
    }
  }

  execute(input: Record<string, unknown>, active?: Fixture): object {
    const action = input.action
    if (action === 'session-login') {
      if (Object.keys(input).some((key) => key !== 'action' && key !== 'fixture') || !isFixture(input.fixture)) throw new InvalidDemoInput()
      const token = this.tokens[input.fixture]
      if (!token) return { status: 'invalid-session' }
      const result = input.fixture === 'admin'
        ? this.sessions.checkAdministratorAccess(token)
        : this.sessions.checkSession(token)
      if (result.status !== 'allowed' && result.status !== 'active') return { status: result.status }
      return { status: 'signed-in', fixture: input.fixture }
    }
    if (action === 'session-logout') {
      if (Object.keys(input).length !== 1) throw new InvalidDemoInput()
      return { status: 'signed-out' }
    }
    if (action === 'admin-manager' || action === 'admin-delegation' || action === 'admin-manager-status' ||
        action === 'jir3d-manager-status' || action === 'jir3d-users' || action === 'jir3d-invite' ||
        action === 'invitation-accept' || action === 'jir3d-grant' || action === 'printer-grant' || action === 'printer-check') {
      const fields: Record<string, string[]> = {
        'admin-manager': ['enabled', 'expected'],
        'admin-delegation': ['printer', 'permission', 'enabled', 'expected'],
        'admin-manager-status': [],
        'jir3d-manager-status': [],
        'jir3d-users': [],
        'jir3d-invite': ['fixture'],
        'invitation-accept': ['fixture'],
        'jir3d-grant': ['fixture', 'granted', 'expected'],
        'printer-grant': ['fixture', 'printer', 'permission', 'granted', 'expected'],
        'printer-check': ['printer', 'permission'],
      }
      if (Object.keys(input).some((key) => key !== 'action' && !fields[action]?.includes(key))) throw new InvalidDemoInput()
      if ((action === 'jir3d-invite' || action === 'invitation-accept' || action === 'jir3d-grant' || action === 'printer-grant') &&
          !isManagedUser(input.fixture)) throw new InvalidDemoInput()
      if ((action === 'admin-delegation' || action === 'printer-grant' || action === 'printer-check') &&
          (!isPrinter(input.printer) || !isPrinterAction(input.permission))) throw new InvalidDemoInput()
      if ((action === 'admin-manager' || action === 'admin-delegation') &&
          (typeof input.enabled !== 'boolean' || typeof input.expected !== 'boolean' || input.enabled === input.expected)) throw new InvalidDemoInput()
      if ((action === 'jir3d-grant' || action === 'printer-grant') &&
          (typeof input.granted !== 'boolean' || typeof input.expected !== 'boolean' || input.granted === input.expected)) throw new InvalidDemoInput()

      if (action === 'invitation-accept') {
        if (!isManagedUser(input.fixture)) throw new InvalidDemoInput()
        if (input.fixture === 'guest' && active !== 'guest') return { status: 'access-denied' }
        if (input.fixture === 'invitee' && active) return { status: 'access-denied' }
        if (input.fixture === 'guest') {
          const guestToken = this.tokens.guest
          if (!guestToken || this.sessions.checkSession(guestToken).status !== 'active') return { status: 'invalid-session' }
        }
        const expiry = this.invitations.get(input.fixture)
        const managerToken = this.tokens.member
        if (!expiry || expiry <= Date.now() || !this.manager ||
            !managerToken || this.sessions.checkApplicationAccess(managerToken, 'jir3d').status !== 'allowed') {
          return { status: 'invitation-unavailable' }
        }
        if (input.fixture === 'invitee' && !this.tokens.invitee) {
          this.store.addSimulatedAccount({ id: 'invitee', enabled: true, emailVerified: true, platformAdministrator: false })
          this.tokens.invitee = this.sessions.createSimulatedSession('invitee', 'password')
        }
        this.invitations.delete(input.fixture)
        this.managed.add(input.fixture)
        return { status: 'invitation-accepted' }
      }
      if (!active) return { status: 'invalid-session' }
      const token = this.tokens[active]
      if (!token) return { status: 'invalid-session' }
      if (action.startsWith('admin-')) {
        const result = this.sessions.checkAdministratorAccess(token)
        if (result.status !== 'allowed') return result
        if (action === 'admin-manager') {
          if (this.manager !== input.expected) return { status: 'grant-changed' }
          this.manager = input.enabled === true
          if (!this.manager) this.delegation.clear()
        } else if (action === 'admin-delegation') {
          if (!isPrinter(input.printer) || !isPrinterAction(input.permission)) throw new InvalidDemoInput()
          if (!this.manager) return { status: 'access-denied' }
          const key = `${input.printer}:${input.permission}`
          if (this.delegation.has(key) !== input.expected) return { status: 'grant-changed' }
          if (input.enabled) this.delegation.add(key)
          else this.delegation.delete(key)
        }
        return { status: 'manager-configuration', manager: this.manager, delegation: [...this.delegation] }
      }
      if (action === 'jir3d-manager-status') {
        return { status: 'manager-status', manager: active === 'member' && this.manager &&
          this.sessions.checkApplicationAccess(token, 'jir3d').status === 'allowed' }
      }
      const access = this.sessions.checkApplicationAccess(token, 'jir3d')
      if (access.status !== 'allowed') return access
      if (action === 'printer-check') {
        if (!isPrinter(input.printer) || !isPrinterAction(input.permission)) throw new InvalidDemoInput()
        return { status: this.printerGrants.has(`${active}:${input.printer}:${input.permission}`) ? 'permission-granted' : 'access-denied' }
      }
      if (active !== 'member' || !this.manager) return { status: 'access-denied' }
      if (action === 'jir3d-invite') {
        if (!isManagedUser(input.fixture)) throw new InvalidDemoInput()
        this.invitations.set(input.fixture, Date.now() + 7 * 24 * 60 * 60 * 1000)
        return { status: 'invitation-requested' }
      }
      if (action === 'jir3d-users') {
        return { status: 'managed-users', delegation: [...this.delegation], users: [...this.managed].map((fixture) => ({
          fixture, jir3d: this.store.hasApplicationGrant(fixture, 'jir3d'),
          permissions: [...this.printerGrants].filter((key) => key.startsWith(`${fixture}:`)).map((key) => key.slice(fixture.length + 1)),
        })) }
      }
      if (!isManagedUser(input.fixture) || !this.managed.has(input.fixture)) return { status: 'access-denied' }
      if (action === 'jir3d-grant') {
        if (this.store.hasApplicationGrant(input.fixture, 'jir3d') !== input.expected) return { status: 'grant-changed' }
        this.store.setSimulatedGrant(input.fixture, 'jir3d', input.granted === true)
        return { status: 'updated' }
      }
      if (!isPrinter(input.printer) || !isPrinterAction(input.permission)) throw new InvalidDemoInput()
      const delegationKey = `${input.printer}:${input.permission}`
      if (!this.delegation.has(delegationKey)) return { status: 'access-denied' }
      const key = `${input.fixture}:${delegationKey}`
      if (this.printerGrants.has(key) !== input.expected) return { status: 'grant-changed' }
      if (input.granted) this.printerGrants.add(key)
      else this.printerGrants.delete(key)
      return { status: 'updated' }
    }
    if (action === 'session-applications' || action === 'session-open' || action === 'admin-users' || action === 'admin-grant') {
      if (Object.keys(input).some((key) => key !== 'action' &&
          (action !== 'session-open' || key !== 'app') &&
          (action !== 'admin-grant' || !['fixture', 'app', 'granted', 'expected'].includes(key)))) throw new InvalidDemoInput()
      if (action === 'session-open' && !isApplication(input.app)) throw new InvalidDemoInput()
      if (action === 'admin-grant' && (!isParticipant(input.fixture) || !isApplication(input.app) ||
          typeof input.granted !== 'boolean' || typeof input.expected !== 'boolean' || input.expected === input.granted)) {
        throw new InvalidDemoInput()
      }
      if (!active) return { status: 'invalid-session' }
      const token = this.tokens[active]
      if (!token) return { status: 'invalid-session' }
      if (action === 'admin-users' || action === 'admin-grant') {
        const result = this.sessions.checkAdministratorAccess(token)
        if (result.status !== 'allowed') return result
        if (action === 'admin-grant') {
          if (!isParticipant(input.fixture) || !isApplication(input.app) || typeof input.granted !== 'boolean' || typeof input.expected !== 'boolean') throw new InvalidDemoInput()
          if (!this.tokens[input.fixture]) return { status: 'access-denied' }
          if (this.store.hasApplicationGrant(input.fixture, input.app) !== input.expected) return { status: 'grant-changed' }
          this.store.setSimulatedGrant(input.fixture, input.app, input.granted)
          return { status: 'updated', fixture: input.fixture, app: input.app, granted: input.granted }
        }
        return {
          status: 'users',
          users: (['member', 'guest', ...(this.tokens.invitee ? ['invitee' as const] : [])] as const).map((fixture) => ({
            fixture,
            jir3d: this.store.hasApplicationGrant(fixture, 'jir3d'),
            example: this.store.hasApplicationGrant(fixture, 'example'),
          })),
        }
      }
      if (action === 'session-open') {
        if (!isApplication(input.app)) throw new InvalidDemoInput()
        return this.sessions.checkApplicationAccess(token, input.app)
      }
      const applications: string[] = []
      for (const app of ['jir3d', 'example']) {
        const result = this.sessions.checkApplicationAccess(token, app)
        if (result.status === 'allowed') applications.push(app)
        else if (result.status !== 'access-denied') return result
      }
      return { status: 'applications', applications }
    }
    if (action === 'applications' || action === 'open') {
      if ((input.fixture !== 'member' && input.fixture !== 'guest') ||
          Object.keys(input).some((key) => key !== 'action' && key !== 'fixture' && (action !== 'open' || key !== 'app'))) throw new InvalidDemoInput()
      const token = this.tokens[input.fixture]
      if (!token) return { status: 'invalid-session' }
      if (action === 'open') {
        if (input.app !== 'jir3d' && input.app !== 'example') throw new InvalidDemoInput()
        return this.sessions.checkApplicationAccess(token, input.app)
      }
      const applications: string[] = []
      for (const app of ['jir3d', 'example']) {
        const result = this.sessions.checkApplicationAccess(token, app)
        if (result.status === 'allowed') applications.push(app)
        else if (result.status !== 'access-denied') return result
      }
      return { status: 'applications', applications }
    }
    if (action === 'check') {
      if (Object.keys(input).some((key) => key !== 'action' && key !== 'fixture') ||
          (input.fixture !== 'member' && input.fixture !== 'guest')) throw new InvalidDemoInput()
      const token = this.tokens[input.fixture]
      if (!token) return { status: 'invalid-session' }
      return this.example.open(token)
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
