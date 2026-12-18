import assert from 'node:assert/strict'
import { chmod, mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { loadPrivateOwnerCode } from './ownerCodeFile.js'
import { createOwnerSetupTestServer, OWNER_SETUP_FRONTEND_ORIGIN } from './server.js'
import type { MySqlAdministratorSetup } from '../mysqlAdministratorSetup.js'

const code = 'a'.repeat(64)
const proof = 'b'.repeat(43)
const env = { NODE_ENV: 'test', SETUP_ADMIN_WEB: 'enabled' }

async function fixture(t: { after: (callback: () => Promise<void>) => void }, store: Pick<MySqlAdministratorSetup, 'exchangeOwnerCode' | 'inspect'>, now = () => Date.now()) {
  const server = createOwnerSetupTestServer(store, env, now)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = `http://127.0.0.1:${address.port}`
  return {
    status: (cookie?: string) => fetch(`${url}/administrator-setup/status`, { headers: cookie ? { Cookie: cookie } : {} }),
    exchange: (origin = OWNER_SETUP_FRONTEND_ORIGIN, body = JSON.stringify({ code })) => fetch(`${url}/administrator-setup/owner-code/exchange`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body,
    }),
  }
}

test('web exchange requires explicit test mode, exact Origin and a single code field; only a Secure cookie carries proof', async t => {
  let exchanges = 0
  let inspections = 0
  const store: Pick<MySqlAdministratorSetup, 'exchangeOwnerCode' | 'inspect'> = {
    async exchangeOwnerCode() {
      exchanges++
      return { status: 'authorized', secret: proof, expiresAt: Date.now() + 60_000 }
    },
    async inspect(input) {
      inspections++
      assert.equal(input, proof)
      return { status: 'allowed', nextStep: 'account' }
    },
  }
  assert.throws(() => createOwnerSetupTestServer(store, { ...env, NODE_ENV: 'production' }), /test mode/)
  const http = await fixture(t, store)
  assert.equal((await http.exchange('https://untrusted.invalid')).status, 403)
  assert.equal((await http.exchange('', JSON.stringify({ code }))).status, 403)
  assert.equal((await http.exchange(undefined, JSON.stringify({ code, email: 'attacker@example.test' }))).status, 400)
  assert.equal(exchanges, 0)
  const response = await http.exchange()
  assert.equal(response.status, 204)
  assert.equal(await response.text(), '')
  assert.match(response.headers.get('set-cookie') ?? '', /__Host-ri-admin-setup=.*; Expires=.*; Path=\/; Secure; HttpOnly; SameSite=Strict$/)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal((await http.status()).status, 403)
  assert.equal((await http.status(`__Host-ri-admin-setup=${proof}; __Host-ri-admin-setup=${proof}`)).status, 403)
  assert.equal(inspections, 0)
  const authorized = await http.status(`__Host-ri-admin-setup=${proof}`)
  assert.deepEqual(await authorized.json(), { nextStep: 'account' })
  assert.equal(inspections, 1)
  assert.equal(exchanges, 1)
})

test('web entry bounds attempts and surfaces uncertain outcomes without leaking secrets', async t => {
  let now = 100_000
  let fail = false
  t.mock.method(console, 'error', () => {})
  const http = await fixture(t, {
    async exchangeOwnerCode() {
      if (fail) throw new Error(`Sensitive driver error ${code}`)
      return { status: 'rejected', reason: 'invalid-authority' }
    },
    async inspect() { return { status: 'rejected', reason: 'invalid-authority' } },
  }, () => now)
  for (let attempt = 0; attempt < 10; attempt++) assert.equal((await http.exchange()).status, 403)
  const limited = await http.exchange()
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('retry-after'), '60')
  now += 60_000
  fail = true
  const failed = await http.exchange()
  assert.equal(failed.status, 503)
  const body = await failed.text()
  assert.match(body, /outcome unavailable/)
  assert.equal(body.includes(code), false)
  assert.equal(body.includes('driver'), false)
})

test('private owner-code file is generated once and refuses shared permissions or symlinks', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'myapps-owner-code-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const path = pathToFileURL(join(directory, 'private-code'))
  const first = await loadPrivateOwnerCode(path)
  assert.match(first, /^[a-f0-9]{64}$/)
  assert.equal(await loadPrivateOwnerCode(path), first)
  await chmod(path, 0o644)
  await assert.rejects(loadPrivateOwnerCode(path), /private regular file/)
  await chmod(path, 0o600)
  const link = pathToFileURL(join(directory, 'linked-code'))
  await symlink(path, link)
  await assert.rejects(loadPrivateOwnerCode(link))
})
