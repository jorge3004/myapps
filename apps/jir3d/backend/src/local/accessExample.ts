import type { AccessResult } from '@myapps/platform-backend/local/session-service'

interface LocalApplicationAccess {
  checkApplicationAccess(token: string, appId: string): AccessResult
}

type ExampleResult =
  | { status: 'allowed'; message: string }
  | Exclude<AccessResult, { status: 'allowed' }>

export class LocalJir3dAccessExample {
  constructor(private readonly platform: LocalApplicationAccess) {}

  open(token: string): ExampleResult {
    const result = this.platform.checkApplicationAccess(token, 'jir3d')
    if (result.status !== 'allowed') return result
    return { status: 'allowed', message: 'Simulated JIR3D application access' }
  }
}
