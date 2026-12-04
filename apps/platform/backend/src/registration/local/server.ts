import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { matchesCode, readJsonObject, respondJson } from '../../local/httpUtils.js'
import { RegistrationService } from '../registrationService.js'
import { MemoryRegistrationStore, SimulatedVerificationInbox } from './memoryAdapters.js'

export const LOCAL_FRONTEND_ORIGIN = 'http://127.0.0.1:4177'
export const NEUTRAL_MESSAGE = 'If this address is eligible, we may send verification instructions.'

export function createLocalRegistrationServer(env: NodeJS.ProcessEnv = process.env) {
  if (env.LOCAL_REGISTRATION !== 'enabled' || env.REGISTRATION_STORAGE !== 'memory' || env.NODE_ENV?.toLowerCase() === 'production') {
    throw new Error('Local registration requires explicit development and memory configuration')
  }
  const inbox = new SimulatedVerificationInbox()
  const service = new RegistrationService(new MemoryRegistrationStore(), inbox, () => {
    console.error('Simulated verification delivery failed')
  })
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
      if (request.method !== 'POST' || request.url !== '/registrations') {
        return respondJson(response, 404, { error: 'Not found' })
      }
      if (request.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
        return respondJson(response, 400, { error: 'Invalid request' })
      }
      const input = await readJsonObject(request)
      if (!input || Object.keys(input).some((key) => key !== 'email') ||
          typeof input.email !== 'string' || input.email.length > 77 ||
          !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@example\.test$/i.test(input.email)) {
        return respondJson(response, 400, { error: 'A synthetic example.test address is required' })
      }
      await service.register(input.email)
      return respondJson(response, 202, { message: NEUTRAL_MESSAGE })
    } catch {
      console.error('Local registration operation failed')
      return respondJson(response, 503, { error: 'Registration unavailable' })
    }
  })
  return { server, code }
}
