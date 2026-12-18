import { createPool, type RowDataPacket } from 'mysql2/promise'
import { assertCurrentSchema, loadMigrations } from '../../database/migrations.js'
import { initializeMySqlSession } from '../../database/mysqlSession.js'
import { createMySqlAdministratorSetup } from '../mysqlAdministratorSetup.js'
import { SetupAuthenticator } from '../setupAuthenticator.js'
import {
  assertSetupTestConnection, setupDatabaseLockName, setupTestConfiguration, setupTestTransportOptions,
} from '../mysqlSetupTestSafety.js'
import { loadPrivateOwnerCode } from './ownerCodeFile.js'
import { createOwnerSetupTestServer } from './server.js'

async function main() {
  if (process.env.SETUP_ADMIN_WEB !== 'enabled' || process.env.NODE_ENV !== 'test') {
    throw new Error('Owner web setup is disabled or not in test mode')
  }
  const email = process.env.SETUP_ADMIN_OWNER_EMAIL
  if (!email || email.length > 77 ||
      !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@example\.test$/i.test(email)) {
    throw new Error('Configure SETUP_ADMIN_OWNER_EMAIL with a synthetic example.test address in the private backend configuration')
  }
  const configuration = setupTestConfiguration(process.env)
  const { host, port, user, password, database } = configuration
  const pool = createPool({
    host, port, user, password, database, connectionLimit: 4, connectTimeout: 5_000,
    multipleStatements: false, supportBigNumbers: true, bigNumberStrings: true,
    ...await setupTestTransportOptions(configuration),
  })
  let server: ReturnType<typeof createOwnerSetupTestServer> | undefined
  const lockName = setupDatabaseLockName(database)
  let locked = false
  const owner = await pool.getConnection().catch(async () => {
    await pool.end()
    throw new Error('Owner setup database connection failed; check the private configuration and secure transport')
  })
  async function close() {
    try {
      const activeServer = server
      if (activeServer?.listening) await new Promise<void>((resolve, reject) => activeServer.close(error => error ? reject(error) : resolve()))
      if (locked) {
        const [rows] = await owner.query<RowDataPacket[]>('SELECT RELEASE_LOCK(?) AS released', [lockName])
        if (String(rows[0]?.released) !== '1') throw new Error('Owner setup database lock release was not confirmed')
        locked = false
      }
    } finally {
      owner.release()
      await pool.end()
    }
  }
  try {
    await initializeMySqlSession(owner)
    await assertSetupTestConnection(async sql => (await owner.query<RowDataPacket[]>(sql))[0], database)
    const [lock] = await owner.query<RowDataPacket[]>('SELECT GET_LOCK(?, 0) AS acquired', [lockName])
    if (String(lock[0]?.acquired) !== '1') throw new Error('Another migration, SQL test or setup web server is using this test database')
    locked = true
    await assertCurrentSchema({ read: async (sql, values) => (await owner.execute<RowDataPacket[]>(sql, values))[0] }, await loadMigrations())
    const [keyIds] = await owner.query<RowDataPacket[]>('SELECT DISTINCT encryption_key_id FROM platform_identity_totp')
    const key = await loadPrivateOwnerCode(new URL('../../../.env.setup-authenticator-key', import.meta.url),
      'SETUP_ADMIN_TOTP_KEY', { allowCreate: keyIds.length === 0 })
    const authenticator = new SetupAuthenticator(Buffer.from(key, 'hex'))
    if (keyIds.some(row => row.encryption_key_id !== authenticator.keyId)) {
      throw new Error('Stored authenticator key differs; restore the original private key, never replace enrollment')
    }
    const store = createMySqlAdministratorSetup(pool, Date.now, undefined, authenticator)
    const inboxCode = await loadPrivateOwnerCode(new URL('../../../.env.setup-owner-inbox', import.meta.url), 'SETUP_ADMIN_INBOX_CODE')
    const webServer = createOwnerSetupTestServer(store, process.env, inboxCode)
    server = webServer
    const code = await loadPrivateOwnerCode(new URL('../../../.env.setup-owner-code', import.meta.url))
    const provisioned = await store.provisionOwnerCode(email, code)
    console.log(provisioned.status === 'closed'
      ? 'Initial administrator setup is permanently closed; owner codes cannot reopen it.'
      : 'Open the private backend file .env.setup-owner-code in your editor. Do not share its value or put it in a URL. Restarting does not renew it.')
    await new Promise<void>((resolve, reject) => {
      webServer.once('error', reject)
      webServer.listen(4182, '127.0.0.1', () => {
        webServer.off('error', reject)
        resolve()
      })
    })
    console.log('Isolated owner-code checkpoint: http://127.0.0.1:4181/administrator-setup . Real credentials and administrator completion are not enabled.')
    let closing = false
    const shutdown = () => {
      if (closing) return
      closing = true
      void close().catch(() => {
        console.error('Owner setup shutdown failed; inspect the test database before restarting')
        process.exitCode = 1
      })
    }
    webServer.on('error', () => {
      console.error('Owner setup web server failed; stopping without reopening or renewing setup')
      process.exitCode = 1
      shutdown()
    })
    owner.on('error', () => {
      console.error('Owner setup database-lock connection was lost; stopping the test web service')
      process.exitCode = 1
      shutdown()
    })
    process.once('SIGINT', shutdown)
    process.once('SIGTERM', shutdown)
  } catch (error) {
    await close()
    throw error
  }
}

main().catch(() => {
  console.error('Owner setup startup failed. Check test flags, synthetic owner email, schema:check, private files and database access. If authenticator rows exist, restore the original .env.setup-authenticator-key; it is never regenerated automatically. No automatic migration or repair was performed.')
  process.exitCode = 1
})
