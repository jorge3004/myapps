import { createServer } from 'node:http'
import { matchesCode, readJsonObject, respondJson } from '../../local/httpUtils.js'
import { SimulatedVerificationInbox } from '../../registration/local/memoryAdapters.js'
import { SetupPersistenceError, type MySqlAdministratorSetup } from '../mysqlAdministratorSetup.js'
import { isSyntheticSetupInput } from './setupPasswords.js'
import QRCode from 'qrcode'

export const OWNER_SETUP_FRONTEND_ORIGIN = 'http://127.0.0.1:4181'
const COOKIE = '__Host-ri-admin-setup'
const PASSWORD_COOKIE = '__Host-ri-admin-initial-password'
const EMAIL_REQUEST = '/administrator-setup/email-verification/request'
const EMAIL_CONFIRM = '/administrator-setup/email-verification/confirm'
const PASSWORD_READINESS = '/administrator-setup/initial-password/readiness'
const PASSWORD_COMPLETE = '/administrator-setup/initial-password/complete'
const RESTART_REQUEST = '/administrator-setup/initial-password/restart/request'
const RESTART_CONFIRM = '/administrator-setup/initial-password/restart/confirm'
const AUTHENTICATOR_BEGIN = '/administrator-setup/authenticator/begin'
const AUTHENTICATOR_RESTART = '/administrator-setup/authenticator/restart'
const AUTHENTICATOR_CONFIRM = '/administrator-setup/authenticator/confirm'
const RECOVERY_STATUS = '/administrator-setup/recovery-code/status'
const RECOVERY_ISSUE = '/administrator-setup/recovery-code/issue'
const RECOVERY_REPLACE = '/administrator-setup/recovery-code/replace'
const RECOVERY_ACKNOWLEDGE = '/administrator-setup/recovery-code/acknowledge'
const COMPLETE = '/administrator-setup/complete'
export type OwnerSetupStore = Pick<MySqlAdministratorSetup, 'exchangeOwnerCode' | 'inspect' |
  'requestEmailVerification' | 'recordEmailDelivery' | 'confirmEmailVerification' | 'inspectInitialPasswordPermission' |
  'requestInitialPasswordRestart' | 'confirmInitialPasswordRestart' | 'establishInitialPassword' |
  'beginAuthenticator' | 'confirmAuthenticator' | 'inspectRecoveryCode' | 'issueRecoveryCode' | 'acknowledge' | 'complete'>

function setupCookie(header: string | undefined, name = COOKIE): string | undefined {
  const matches = (header ?? '').split(';').map(part => part.trim()).filter(part => part.startsWith(`${name}=`))
  const value = matches.length === 1 ? matches[0]?.slice(name.length + 1) : undefined
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined
}

export function createOwnerSetupTestServer(
  store: OwnerSetupStore,
  env: NodeJS.ProcessEnv,
  inboxCode: string,
  now: () => number = Date.now,
) {
  if (env.SETUP_ADMIN_WEB !== 'enabled' || env.NODE_ENV !== 'test') {
    throw new Error('Owner setup web entry requires explicitly enabled isolated test mode')
  }
  if (!/^[a-f0-9]{64}$/.test(inboxCode)) throw new Error('A separate private test-inbox code is required')
  const inbox = new SimulatedVerificationInbox()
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
      if (request.method === 'GET' && request.url === '/administrator-setup/test-inbox') {
        if (!matchesCode(request.headers['x-setup-inbox-code'], inboxCode)) return respondJson(response, 403, { error: 'Forbidden' })
        return respondJson(response, 200, { messages: inbox.list() })
      }
      if (request.method === 'GET' && request.url === '/administrator-setup/status') {
        const proof = setupCookie(request.headers.cookie)
        const result = proof ? await store.inspect(proof) : undefined
        if (result?.status !== 'allowed') return respondJson(response, 403, { error: 'Setup unavailable' })
        return respondJson(response, 200, { nextStep: result.nextStep })
      }
      if (request.method === 'GET' && request.url === RECOVERY_STATUS) {
        const proof = setupCookie(request.headers.cookie)
        const result = proof ? await store.inspectRecoveryCode(proof) : undefined
        if (result?.status !== 'allowed') return respondJson(response, 403, { error: 'Setup unavailable' })
        return respondJson(response, 200, { generation: result.generation, saved: result.saved })
      }
      if (request.method !== 'POST' || !request.url ||
          !['/administrator-setup/owner-code/exchange', EMAIL_REQUEST, EMAIL_CONFIRM, PASSWORD_READINESS,
            PASSWORD_COMPLETE, RESTART_REQUEST, RESTART_CONFIRM,
            AUTHENTICATOR_BEGIN, AUTHENTICATOR_RESTART, AUTHENTICATOR_CONFIRM,
            RECOVERY_ISSUE, RECOVERY_REPLACE, RECOVERY_ACKNOWLEDGE, COMPLETE].includes(request.url)) {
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
      if (request.url === COMPLETE) {
        if (!input || Object.keys(input).length !== 0) return respondJson(response, 400, { error: 'Use an empty completion request' })
        const proof = setupCookie(request.headers.cookie)
        if (!proof) return respondJson(response, 403, { error: 'Setup unavailable' })
        const result = await store.complete(proof)
        if (result.status === 'rejected') {
          return result.reason === 'prerequisites-incomplete'
            ? respondJson(response, 409, { error: 'Current setup prerequisites are incomplete; check status' })
            : respondJson(response, 403, { error: 'Setup unavailable' })
        }
        response.writeHead(204, {
          'Set-Cookie': [COOKIE, PASSWORD_COOKIE].map(name => `${name}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict`),
        })
        return response.end()
      }
      if ([RECOVERY_ISSUE, RECOVERY_REPLACE, RECOVERY_ACKNOWLEDGE].includes(request.url)) {
        const issuing = request.url === RECOVERY_ISSUE
        if (!input || (issuing ? Object.keys(input).length !== 0
          : Object.keys(input).length !== 1 || typeof input.generation !== 'number' ||
            !Number.isSafeInteger(input.generation) || input.generation < 1)) {
          return respondJson(response, 400, { error: 'Invalid recovery-code request; never submit the code itself' })
        }
        const proof = setupCookie(request.headers.cookie)
        if (!proof) return respondJson(response, 403, { error: 'Setup unavailable' })
        const generation = typeof input.generation === 'number' ? input.generation : null
        const result = request.url === RECOVERY_ACKNOWLEDGE && generation !== null
          ? await store.acknowledge(proof, generation) : await store.issueRecoveryCode(proof, generation)
        if (result.status === 'rejected') {
          return result.reason === 'recovery-code-changed' || result.reason === 'prerequisites-incomplete'
            ? respondJson(response, 409, { error: 'Recovery code changed or prerequisites incomplete; check current status' })
            : respondJson(response, 403, { error: 'Setup unavailable' })
        }
        if (result.status === 'issued') return respondJson(response, 200, { generation: result.generation, code: result.code })
        response.writeHead(204)
        return response.end()
      }
      if ([AUTHENTICATOR_BEGIN, AUTHENTICATOR_RESTART, AUTHENTICATOR_CONFIRM].includes(request.url)) {
        const confirming = request.url === AUTHENTICATOR_CONFIRM
        const starting = request.url === AUTHENTICATOR_BEGIN
        if (!input || (starting ? Object.keys(input).length !== 0
          : typeof input.enrollmentId !== 'string' || !/^[a-f0-9]{32}$/.test(input.enrollmentId) ||
            Object.keys(input).length !== (confirming ? 2 : 1)) ||
            (confirming && (typeof input.code !== 'string' || !/^\d{6}$/.test(input.code)))) {
          return respondJson(response, 400, { error: 'Invalid authenticator request' })
        }
        const proof = setupCookie(request.headers.cookie)
        if (!proof) return respondJson(response, 403, { error: 'Setup unavailable' })
        if (confirming && typeof input.enrollmentId === 'string' && typeof input.code === 'string') {
          const result = await store.confirmAuthenticator(proof, input.enrollmentId, input.code)
          if (result.status === 'limited') {
            response.setHeader('Retry-After', '60')
            return respondJson(response, 429, { error: 'Wait at least one minute before trying another code' })
          }
          if (result.status !== 'verified') return respondJson(response, 400, { error: 'Authenticator confirmation unavailable' })
          response.writeHead(204)
          return response.end()
        }
        const result = await store.beginAuthenticator(proof, typeof input.enrollmentId === 'string' ? input.enrollmentId : undefined)
        if (result.status === 'rejected') return respondJson(response, 403, { error: 'Setup unavailable' })
        if (result.status === 'restart-required') return respondJson(response, 409, {
          error: 'Explicit restart required; scan the replacement QR', enrollmentId: result.enrollmentId,
        })
        const qrCode = await QRCode.toDataURL(result.uri, { errorCorrectionLevel: 'M', width: 256, margin: 2 })
        return respondJson(response, 200, {
          enrollmentId: result.enrollmentId, expiresAt: result.expiresAt, manualKey: result.manualKey, qrCode,
        })
      }
      if (request.url === EMAIL_REQUEST || request.url === RESTART_REQUEST) {
        const restarting = request.url === RESTART_REQUEST
        if (!input || (restarting
          ? Object.keys(input).length !== 1 || typeof input.email !== 'string' || input.email.length > 77 ||
            !/^[^\s@]+@example\.test$/i.test(input.email)
          : Object.keys(input).length !== 0)) return respondJson(response, 400, { error: 'Use only a synthetic example.test address and the documented fields' })
        const proof = setupCookie(request.headers.cookie)
        const result = restarting && typeof input.email === 'string'
          ? await store.requestInitialPasswordRestart(input.email)
          : proof ? await store.requestEmailVerification(proof) : undefined
        if (!result || result.status === 'rejected') return respondJson(response, 403, { error: 'Setup unavailable' })
        if (result.status === 'issued') {
          let delivered = false
          try {
            await inbox.send(result.email, restarting ? 'setup' : 'verification', result.token)
            delivered = true
          } catch {
            console.error('Simulated administrator verification delivery failed; no message or secret is logged')
          }
          await store.recordEmailDelivery(result.token, delivered ? 'accepted' : 'failed', restarting ? 'setup' : 'verification')
        }
        return respondJson(response, 202, { message: restarting
          ? 'If this account needs initial setup, a message may be available in the test inbox.'
          : 'If this account needs verification, a message may be available in the test inbox.' })
      }
      if (request.url === PASSWORD_COMPLETE) {
        if (!input || typeof input.marker !== 'string' || !/^[a-f0-9]{32}$/.test(input.marker)) {
          return respondJson(response, 400, { error: 'Invalid request' })
        }
        const { marker, ...profile } = input
        if (!isSyntheticSetupInput(profile)) return respondJson(response, 400, { error: 'Use the specified fictional test values' })
        const proof = setupCookie(request.headers.cookie)
        const permission = setupCookie(request.headers.cookie, PASSWORD_COOKIE)
        if (!proof || !permission) return respondJson(response, 403, { error: 'Setup unavailable' })
        const result = await store.establishInitialPassword(proof, permission, marker, profile)
        if (result.status === 'rejected') return respondJson(response, 403, { error: 'Setup unavailable' })
        if (result.status === 'invalid-input') return respondJson(response, 400, { error: 'Use the specified fictional test values' })
        if (result.status === 'blocked-password') return respondJson(response, 422, { error: 'Test password blocked; permission was not consumed by this request' })
        if (result.status === 'busy') {
          response.setHeader('Retry-After', '60')
          return respondJson(response, 429, { error: 'Password preparation busy; no automatic retry' })
        }
        if (result.status === 'password-check-unavailable' || result.status === 'hash-unavailable') {
          console.error('Synthetic password preparation failed; no submitted data is logged.', result.status)
          return respondJson(response, 503, { error: 'Password preparation unavailable; this request did not consume permission', code: result.status })
        }
        response.writeHead(204, {
          'Set-Cookie': `${PASSWORD_COOKIE}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict`,
        })
        return response.end()
      }
      if (request.url === EMAIL_CONFIRM || request.url === RESTART_CONFIRM || request.url === PASSWORD_READINESS) {
        if (!input || typeof input.marker !== 'string' || !/^[a-f0-9]{32}$/.test(input.marker) ||
            Object.keys(input).some(key => key !== 'marker' && (request.url === PASSWORD_READINESS || key !== 'token'))) {
          return respondJson(response, 400, { error: 'Invalid request' })
        }
        if (request.url === PASSWORD_READINESS) {
          const permission = setupCookie(request.headers.cookie, PASSWORD_COOKIE)
          const ready = permission ? await store.inspectInitialPasswordPermission(permission, input.marker) : undefined
          return ready ? respondJson(response, 200, ready) : respondJson(response, 403, { error: 'Setup unavailable' })
        }
        if (typeof input.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(input.token)) {
          return respondJson(response, 400, { error: 'Invalid request' })
        }
        const confirmed = request.url === RESTART_CONFIRM
          ? await store.confirmInitialPasswordRestart(input.token, input.marker)
          : await store.confirmEmailVerification(input.token, input.marker)
        if (confirmed.status !== 'confirmed') return respondJson(response, 400, { error: 'Link unavailable' })
        if (confirmed.expiresAt <= now() || !Number.isFinite(new Date(confirmed.expiresAt).getTime())) throw new Error('Invalid permission expiry')
        response.writeHead(204, {
          'Set-Cookie': `${PASSWORD_COOKIE}=${confirmed.permission}; Expires=${new Date(confirmed.expiresAt).toUTCString()}; Path=/; Secure; HttpOnly; SameSite=Strict`,
        })
        return response.end()
      }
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
