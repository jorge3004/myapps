import { createLocalTestServer } from '@myapps/platform-backend/local/test-server'
import { AccessDemoModel, isInvalidDemoInput } from './model.js'

export const LOCAL_FRONTEND_ORIGIN = 'http://127.0.0.1:4179'
export const LOCAL_BACKEND_PORT = 4180

export function createAccessDemoServer(env: NodeJS.ProcessEnv = process.env) {
  if (env.LOCAL_JIR3D_ACCESS !== 'enabled' || env.NODE_ENV?.toLowerCase() === 'production') {
    throw new Error('Local JIR3D access requires explicit non-production configuration')
  }
  const model = new AccessDemoModel()
  return createLocalTestServer({
    name: 'Local JIR3D access demo',
    assets: new Map(),
    allowedOrigin: LOCAL_FRONTEND_ORIGIN,
    actionPath: '/local-access/action',
    execute: (input) => model.execute(input),
    isInvalidInput: isInvalidDemoInput,
  })
}
