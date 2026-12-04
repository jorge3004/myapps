import { LocalEmailVerification } from '../local/emailVerification.js'
import { LocalInitialPasswordSetup } from '../local/initialPasswordSetup.js'

type Account = { stage: 'pending' | 'setup' | 'completed'; permission?: string }
type Kind = 'verification' | 'restart'
type Message = { kind: Kind; token: string; expiresAt: number }
type Input = Record<string, unknown>

class InvalidInput extends Error {}

function address(value: unknown): string {
  if (typeof value !== 'string' || value.length > 254 || !/^[^\s@]+@example\.test$/i.test(value)) {
    throw new InvalidInput('A synthetic address at example.test is required')
  }
  return value.toLowerCase()
}

function text(value: unknown): string {
  if (typeof value !== 'string' || value.length > 128) throw new InvalidInput('Invalid input')
  return value
}

function kind(value: unknown): Kind {
  if (value !== 'verification' && value !== 'restart') throw new InvalidInput('Invalid message type')
  return value
}

export class WalkthroughModel {
  private offset = 0
  private readonly now = () => Date.now() + this.offset
  private verification = new LocalEmailVerification(this.now)
  private setup = new LocalInitialPasswordSetup(this.verification, this.now)
  private accounts = new Map<string, Account>()

  execute(input: Input): object {
    const action = text(input.action)
    const fields: Record<string, string[]> = {
      register: ['action', 'email'], resend: ['action', 'email'], restart: ['action', 'email'],
      inbox: ['action', 'email'], inspect: ['action', 'email', 'kind', 'token'],
      confirm: ['action', 'email', 'kind', 'token'], complete: ['action', 'email'],
      reset: ['action'], advance: ['action', 'minutes'],
    }
    const allowed = fields[action]
    if (!allowed || Object.keys(input).some((key) => !allowed.includes(key))) throw new InvalidInput('Invalid action or fields')

    if (action === 'reset') {
      this.offset = 0
      this.verification = new LocalEmailVerification(this.now)
      this.setup = new LocalInitialPasswordSetup(this.verification, this.now)
      this.accounts = new Map()
      return { status: 'reset' }
    }
    if (action === 'advance') {
      const minutes = input.minutes
      if (minutes !== 1 && minutes !== 15 && minutes !== 1440) throw new InvalidInput('Invalid time adjustment')
      this.offset += minutes * 60_000
      if (!Number.isSafeInteger(this.now())) throw new Error('Simulated clock overflow')
      return { status: 'advanced', offsetMs: this.offset }
    }

    const email = address(input.email)
    const account = this.accounts.get(email)
    if (action === 'register') {
      if (!account) {
        this.verification.start(email)
        this.accounts.set(email, { stage: 'pending' })
      }
      return { status: 'neutral' }
    }
    if (action === 'resend') {
      if (account?.stage === 'pending') this.verification.resend(email)
      return { status: 'neutral' }
    }
    if (action === 'restart') {
      if (account?.stage === 'setup') this.setup.requestRestart(email)
      return { status: 'neutral' }
    }
    if (action === 'inbox') return { messages: this.messages(email, account), offsetMs: this.offset }
    if (action === 'complete') {
      if (!account?.permission || account.stage !== 'setup') return { status: 'invalid' }
      const status = this.setup.completeSimulatedSetup(account.permission)
      if (status === 'completed') {
        account.stage = 'completed'
        delete account.permission
      }
      return { status }
    }

    const messageKind = kind(input.kind)
    const token = text(input.token)
    if (!this.messages(email, account).some((message) => message.kind === messageKind && message.token === token)) {
      return { status: 'invalid' }
    }
    if (action === 'inspect') {
      return { status: messageKind === 'verification' ? this.verification.inspect(token) : this.setup.inspectRestart(token) }
    }
    if (action === 'confirm') {
      if (!account) return { status: 'invalid' }
      if (messageKind === 'verification') {
        const status = this.verification.confirm(token)
        if (status !== 'verified') return { status }
        account.permission = this.setup.beginAfterVerification(email)
        account.stage = 'setup'
        return { status: 'verified' }
      }
      const result = this.setup.confirmRestart(token)
      if (result.status !== 'ready') return { status: result.status }
      account.permission = result.permission
      account.stage = 'setup'
      return { status: 'ready' }
    }
    throw new InvalidInput('Invalid action')
  }

  private messages(email: string, account: Account | undefined): Message[] {
    if (!account) return []
    const verification = this.verification.messagesFor(email).map(({ token, expiresAt }) => ({ kind: 'verification' as const, token, expiresAt }))
    const restart = account.stage === 'pending' ? [] : this.setup.restartMessagesFor(email).map(({ token, expiresAt }) => ({ kind: 'restart' as const, token, expiresAt }))
    return [...verification, ...restart]
  }
}

export function isInvalidWalkthroughInput(error: unknown): boolean {
  return error instanceof InvalidInput
}
