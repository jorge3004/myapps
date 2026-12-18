import { hash, argon2id } from 'argon2'

export interface SyntheticSetupInput {
  readonly givenNames: string
  readonly firstLastName: string
  readonly secondLastName: string
  readonly password: string
}

export function isSyntheticSetupInput(value: unknown): value is SyntheticSetupInput {
  return value !== null && typeof value === 'object' &&
    Object.keys(value).length === 4 &&
    'givenNames' in value && value.givenNames === 'Alex' &&
    'firstLastName' in value && value.firstLastName === 'Sample' &&
    'secondLastName' in value && (value.secondLastName === '' || value.secondLastName === 'Example') &&
    'password' in value && (value.password === 'local test password' || value.password === 'blocked test password')
}

// This fixture tests the rejection path; it is not a compromised-password dataset.
async function checkSyntheticPassword(password: string): Promise<boolean> {
  return password !== 'blocked test password'
}

let preparing = false

export class SyntheticSetupPasswords {
  constructor(private readonly check: (password: string) => Promise<boolean> = checkSyntheticPassword) {}

  async prepare(input: SyntheticSetupInput): Promise<
    { status: 'prepared'; hash: Buffer } |
    { status: 'invalid-input' | 'blocked-password' | 'password-check-unavailable' | 'hash-unavailable' | 'busy' }
  > {
    if (!isSyntheticSetupInput(input)) return { status: 'invalid-input' }
    const password = input.password
    if (preparing) return { status: 'busy' }
    preparing = true
    try {
      try {
        if (!await this.check(password)) return { status: 'blocked-password' }
      } catch {
        return { status: 'password-check-unavailable' }
      }
      try {
        return { status: 'prepared', hash: Buffer.from(await hash(password, {
          type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1, hashLength: 32,
        })) }
      } catch {
        return { status: 'hash-unavailable' }
      }
    } finally {
      preparing = false
    }
  }
}
