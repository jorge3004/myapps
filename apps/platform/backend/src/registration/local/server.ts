import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { matchesCode, readJsonObject, respondJson } from '../../local/httpUtils.js'
import { RegistrationService } from '../registrationService.js'
import { MemoryRegistrationStore, SimulatedVerificationInbox } from './memoryAdapters.js'

export const LOCAL_FRONTEND_ORIGIN = 'http://127.0.0.1:4177'
export const NEUTRAL_MESSAGE = 'If this address is eligible, we may send verification instructions.'
export const RESEND_MESSAGE = 'If an account with this email needs verification, we may send a link. Check your inbox and spam folder.'
export const SETUP_MESSAGE = 'If this address is eligible, we may send initial setup instructions.'
const SETUP_COOKIE = '__Host-ri-local-setup'
const TOKEN = /^[A-Za-z0-9_-]{43}$/
const MARKER = /^[a-f0-9]{32}$/
const TEST_PROFILE = { givenNames: 'Alex', firstLastName: 'Sample' }
const TEST_PASSWORD = 'local test password'

function setupCookie(header: string | undefined): string | undefined {
  const cookies = (header ?? '').split(';').map((part) => part.trim())
    .filter((part) => part.startsWith(`${SETUP_COOKIE}=`))
  if (cookies.length !== 1) return undefined
  const value = cookies[0]?.slice(SETUP_COOKIE.length + 1)
  return value && TOKEN.test(value) ? value : undefined
}

export function createLocalRegistrationServer(env: NodeJS.ProcessEnv = process.env, now: () => number = Date.now) {
  if (env.LOCAL_REGISTRATION !== 'enabled' || env.REGISTRATION_STORAGE !== 'memory' || env.NODE_ENV?.toLowerCase() === 'production') {
    throw new Error('Local registration requires explicit development and memory configuration')
  }
  const inbox = new SimulatedVerificationInbox()
  const service = new RegistrationService(new MemoryRegistrationStore(), inbox, () => {
    console.error('Simulated verification delivery failed')
  }, now)
  const code = randomBytes(24).toString('base64url')
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    const address = server.address()
    if (!address || typeof address === 'string' || address.address !== '127.0.0.1' || request.socket.remoteAddress !== '127.0.0.1') {
      return respondJson(response, 403, { error: 'Loopback required' })
    }
    if (request.headers.host !== `127.0.0.1:${address.port}` ||
        (request.headers.origin && request.headers.origin !== LOCAL_FRONTEND_ORIGIN)) {
      return respondJson(response, 403, { error: 'Forbidden' })
    }
    try {
      if (request.method === 'GET' && request.url === '/local/inbox') {
        if (!matchesCode(request.headers['x-local-inbox-code'], code)) return respondJson(response, 403, { error: 'Forbidden' })
        return respondJson(response, 200, { messages: inbox.list() })
      }
      const emailPaths = ['/registrations', '/email-verification/resend', '/initial-password-setup/restart']
      const confirmationPaths = ['/email-verification/confirm', '/initial-password-setup/confirm']
      const readinessPath = '/initial-password-setup/readiness'
      const completionPath = '/initial-password-setup/complete'
      if (request.method !== 'POST' || !request.url ||
          (!emailPaths.includes(request.url) && !confirmationPaths.includes(request.url) &&
            request.url !== readinessPath && request.url !== completionPath)) {
        return respondJson(response, 404, { error: 'Not found' })
      }
      if ((confirmationPaths.includes(request.url) || request.url === readinessPath || request.url === completionPath) &&
          request.headers.origin !== LOCAL_FRONTEND_ORIGIN) {
        return respondJson(response, 403, { error: 'Forbidden' })
      }
      if (request.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
        return respondJson(response, 400, { error: 'Invalid request' })
      }
      const input = await readJsonObject(request)
      if (confirmationPaths.includes(request.url)) {
        if (!input || Object.keys(input).some((key) => key !== 'token' && key !== 'marker') ||
            typeof input.token !== 'string' || !TOKEN.test(input.token) ||
            typeof input.marker !== 'string' || !MARKER.test(input.marker)) {
          return respondJson(response, 400, { error: 'Invalid link or request' })
        }
        const result = await service.confirm(request.url === '/email-verification/confirm' ? 'verification' : 'setup', input.token, input.marker)
        if (!result) return respondJson(response, 400, { error: 'Invalid link or request' })
        response.writeHead(204, {
          'Set-Cookie': `${SETUP_COOKIE}=${result.permission}; Expires=${new Date(result.expiresAt).toUTCString()}; Path=/; Secure; HttpOnly; SameSite=Strict`,
        })
        return response.end()
      }
      if (request.url === readinessPath) {
        if (!input || Object.keys(input).some((key) => key !== 'marker') ||
            typeof input.marker !== 'string' || !MARKER.test(input.marker)) {
          return respondJson(response, 400, { error: 'Invalid request' })
        }
        const permission = setupCookie(request.headers.cookie)
        const email = permission ? await service.checkPermission(permission, input.marker) : undefined
        if (!email) return respondJson(response, 403, { error: 'Setup unavailable' })
        return respondJson(response, 200, { email })
      }
      if (request.url === completionPath) {
        if (!input || Object.keys(input).some((key) => !['marker', 'givenNames', 'firstLastName', 'secondLastName', 'password'].includes(key)) ||
            typeof input.marker !== 'string' || !MARKER.test(input.marker) ||
            input.givenNames !== TEST_PROFILE.givenNames || input.firstLastName !== TEST_PROFILE.firstLastName ||
            (input.secondLastName !== '' && input.secondLastName !== 'Example') || input.password !== TEST_PASSWORD) {
          return respondJson(response, 400, { error: 'Use the specified fictional test values' })
        }
        const permission = setupCookie(request.headers.cookie)
        if (!permission || !await service.completeSetup(permission, input.marker, { ...TEST_PROFILE, secondLastName: input.secondLastName })) {
          return respondJson(response, 403, { error: 'Setup unavailable' })
        }
        response.writeHead(204, {
          'Set-Cookie': `${SETUP_COOKIE}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict`,
        })
        return response.end()
      }
      if (!input || Object.keys(input).some((key) => key !== 'email') ||
          typeof input.email !== 'string' || input.email.length > 77 ||
          !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@example\.test$/i.test(input.email)) {
        return respondJson(response, 400, { error: 'A synthetic example.test address is required' })
      }
      if (request.url === '/registrations') {
        await service.register(input.email)
        return respondJson(response, 202, { message: NEUTRAL_MESSAGE })
      }
      if (request.url === '/initial-password-setup/restart') {
        await service.requestSetupRestart(input.email)
        return respondJson(response, 202, { message: SETUP_MESSAGE })
      }
      await service.resend(input.email)
      return respondJson(response, 202, { message: RESEND_MESSAGE })
    } catch {
      console.error('Local registration operation failed')
      return respondJson(response, 503, { error: 'Registration unavailable' })
    }
  })
  return { server, code }
}
