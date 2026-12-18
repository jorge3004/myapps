import { createServer } from 'node:http'
import { readJsonObject, respondJson } from '../../local/httpUtils.js'
import { SetupPersistenceError, type MySqlAdministratorSetup } from '../mysqlAdministratorSetup.js'

export const OWNER_SETUP_FRONTEND_ORIGIN = 'http://127.0.0.1:4181'
const COOKIE = '__Host-ri-admin-setup'

function setupCookie(header: string | undefined): string | undefined {
  const matches = (header ?? '').split(';').map(part => part.trim()).filter(part => part.startsWith(`${COOKIE}=`))
  const value = matches.length === 1 ? matches[0]?.slice(COOKIE.length + 1) : undefined
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined
}

export function createOwnerSetupTestServer(
  store: Pick<MySqlAdministratorSetup, 'exchangeOwnerCode' | 'inspect'>,
  env: NodeJS.ProcessEnv,
  now: () => number = Date.now,
) {
  if (env.SETUP_ADMIN_WEB !== 'enabled' || env.NODE_ENV !== 'test') {
    throw new Error('Owner setup web entry requires explicitly enabled isolated test mode')
  }
  let windowStart = 0
  let attempts = 0
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    const address = server.address()
    if (!address || typeof address === 'string' || address.address !== '127.0.0.1' ||
        request.socket.remoteAddress !== '127.0.0.1' || request.headers.host !== `127.0.0.1:${address.port}` ||
        (request.headers.origin && request.headers.origin !== OWNER_SETUP_FRONTEND_ORIGIN) ||
        (request.headers['sec-fetch-site'] && request.headers['sec-fetch-site'] !== 'same-origin')) {
      return respondJson(response, 403, { error: 'Setup unavailable' })
    }
    try {
      if (request.method === 'GET' && request.url === '/administrator-setup/status') {
        const proof = setupCookie(request.headers.cookie)
        const result = proof ? await store.inspect(proof) : undefined
        if (result?.status !== 'allowed') return respondJson(response, 403, { error: 'Setup unavailable' })
        return respondJson(response, 200, { nextStep: result.nextStep })
      }
      if (request.method !== 'POST' || request.url !== '/administrator-setup/owner-code/exchange') {
        return respondJson(response, 404, { error: 'Not found' })
      }
      if (request.headers.origin !== OWNER_SETUP_FRONTEND_ORIGIN) {
        return respondJson(response, 403, { error: 'Setup unavailable' })
      }
      const time = now()
      if (!Number.isSafeInteger(time) || time < windowStart) throw new Error('Invalid request clock')
      if (time >= windowStart + 60_000) {
        windowStart = time
        attempts = 0
      }
      if (attempts >= 10) {
        response.setHeader('Retry-After', '60')
        return respondJson(response, 429, { error: 'Too many setup attempts' })
      }
      attempts++
      if (request.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
        return respondJson(response, 400, { error: 'Invalid request' })
      }
      const input = await readJsonObject(request)
      if (!input || Object.keys(input).length !== 1 || typeof input.code !== 'string' || !/^[a-f0-9]{64}$/.test(input.code)) {
        return respondJson(response, 400, { error: 'Invalid request' })
      }
      const result = await store.exchangeOwnerCode(input.code)
      if (result.status !== 'authorized') return respondJson(response, 403, { error: 'Setup unavailable' })
      const remaining = result.expiresAt - now()
      if (!Number.isSafeInteger(remaining) || remaining <= 0 ||
          !Number.isFinite(new Date(result.expiresAt).getTime())) throw new Error('Expired or invalid setup response clock')
      response.writeHead(204, {
        'Set-Cookie': `${COOKIE}=${result.secret}; Expires=${new Date(result.expiresAt).toUTCString()}; Path=/; Secure; HttpOnly; SameSite=Strict`,
      })
      response.end()
    } catch (error) {
      console.error('Owner setup operation failed; outcome may be unknown. No credentials or database details are logged.',
        error instanceof SetupPersistenceError ? error.kind : 'request-or-response')
      respondJson(response, 503, { error: 'Setup outcome unavailable; check current status before trying again' })
    }
  })
  server.requestTimeout = 10_000
  server.headersTimeout = 10_000
  return server
}
