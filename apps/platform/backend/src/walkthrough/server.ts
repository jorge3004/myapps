import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { matchesCode, readJsonObject, respondJson } from '../local/httpUtils.js'
import { isInvalidWalkthroughInput, WalkthroughModel } from './model.js'

const assets = new Map([
  ['/', { path: new URL('../../walkthrough/index.html', import.meta.url), type: 'text/html; charset=utf-8' }],
  ['/style.css', { path: new URL('../../walkthrough/style.css', import.meta.url), type: 'text/css; charset=utf-8' }],
  ['/client.js', { path: new URL('./client.js', import.meta.url), type: 'text/javascript; charset=utf-8' }],
])

export function createWalkthroughServer() {
  if (process.env.NODE_ENV === 'production') throw new Error('The local walkthrough cannot run in production mode')
  const model = new WalkthroughModel()
  const code = randomBytes(24).toString('base64url')
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
    response.setHeader('Referrer-Policy', 'no-referrer')
    const address = server.address()
    if (!address || typeof address === 'string' || address.address !== '127.0.0.1' || request.socket.remoteAddress !== '127.0.0.1') {
      return respondJson(response, 403, { error: 'Loopback required' })
    }
    const host = `127.0.0.1:${address.port}`
    const origin = `http://${host}`
    if (request.headers.host !== host || (request.headers.origin && request.headers.origin !== origin)) {
      return respondJson(response, 403, { error: 'Forbidden' })
    }

    try {
      if (request.method === 'GET') {
        const asset = assets.get(request.url ?? '')
        if (!asset) return respondJson(response, 404, { error: 'Not found' })
        const contents = await readFile(asset.path)
        response.writeHead(200, { 'Content-Type': asset.type })
        response.end(contents)
        return
      }
      if (request.method !== 'POST' || request.url !== '/api/action') return respondJson(response, 404, { error: 'Not found' })
      if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json' || !matchesCode(request.headers['x-walkthrough-code'], code)) {
        return respondJson(response, 403, { error: 'Forbidden' })
      }
      const input = await readJsonObject(request)
      if (!input) return respondJson(response, 400, { error: 'Invalid request' })
      return respondJson(response, 200, model.execute(input))
    } catch (error) {
      if (isInvalidWalkthroughInput(error)) return respondJson(response, 400, { error: 'Invalid input' })
      console.error('Local walkthrough operation failed:', error instanceof Error ? error.message : 'Unknown error')
      return respondJson(response, 500, { error: 'Local walkthrough operation failed' })
    }
  })
  return { server, code }
}
