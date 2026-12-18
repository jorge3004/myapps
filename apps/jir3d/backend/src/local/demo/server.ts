import { randomBytes } from 'node:crypto'
import { createLocalTestServer } from '@myapps/platform-backend/local/test-server'
import { AccessDemoModel, isFixture, isInvalidDemoInput, type Fixture } from './model.js'

export const LOCAL_FRONTEND_ORIGIN = 'http://127.0.0.1:4179'
export const LOCAL_BACKEND_PORT = 4180

export function createAccessDemoServer(env: NodeJS.ProcessEnv = process.env) {
  if (env.LOCAL_JIR3D_ACCESS !== 'enabled' || env.NODE_ENV?.toLowerCase() === 'production') {
    throw new Error('Local JIR3D access requires explicit non-production configuration')
  }
  const model = new AccessDemoModel()
  const sessions = new Map<string, { fixture: Fixture; expires: number }>()
  const cookieName = 'jir3d_local_session'
  const maxAge = 60 * 60
  return createLocalTestServer({
    name: 'Local JIR3D access demo',
    assets: new Map(),
    allowedOrigin: LOCAL_FRONTEND_ORIGIN,
    actionPath: '/local-access/action',
    execute: (input, request, response) => {
      const cookies = (request.headers.cookie ?? '').split(';').map((part) => part.trim())
      const matches = cookies.filter((part) => part.startsWith(`${cookieName}=`))
      const token = matches.length === 1 ? matches[0]?.slice(cookieName.length + 1) ?? '' : ''
      const now = Date.now()
      const session = sessions.get(token)
      if (session && session.expires <= now) sessions.delete(token)
      const result = model.execute(input, session && session.expires > now ? session.fixture : undefined)
      if (input.action === 'session-login' && 'status' in result && result.status === 'signed-in' && isFixture(input.fixture)) {
        if (token) sessions.delete(token)
        for (const [key, value] of sessions) if (value.expires <= now) sessions.delete(key)
        const newToken = randomBytes(32).toString('base64url')
        sessions.set(newToken, { fixture: input.fixture, expires: now + maxAge * 1000 })
        response.setHeader('Set-Cookie', `${cookieName}=${newToken}; Path=/local-access/action; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`)
      } else if (input.action === 'session-logout') {
        if (token) sessions.delete(token)
        response.setHeader('Set-Cookie', `${cookieName}=; Path=/local-access/action; HttpOnly; SameSite=Strict; Max-Age=0`)
      }
      return result
    },
    isInvalidInput: isInvalidDemoInput,
  })
}
