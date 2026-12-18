import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { Secret, TOTP } from 'otpauth'

export class AuthenticatorProtectionError extends Error {
  constructor() {
    super('Authenticator protection unavailable; inspect the private key and encrypted state without logging secrets')
    this.name = 'AuthenticatorProtectionError'
  }
}

export class SetupAuthenticator {
  readonly keyId: string
  private readonly key: Buffer

  constructor(key: Buffer) {
    if (key.length !== 32) throw new AuthenticatorProtectionError()
    this.key = Buffer.from(key)
    this.keyId = `local-aesgcm-${createHash('sha256').update(key).digest('hex').slice(0, 16)}`
  }

  private aad(accountId: string, enrollmentId: string, email: string): Buffer {
    return Buffer.from(JSON.stringify(['ri-setup-totp-v1', this.keyId, accountId, enrollmentId, email.toLowerCase()]))
  }

  create(accountId: string, enrollmentId: string, email: string): Buffer {
    const seed = new Secret({ size: 20 }).base32
    const nonce = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce)
    cipher.setAAD(this.aad(accountId, enrollmentId, email))
    const encrypted = Buffer.concat([cipher.update(seed, 'ascii'), cipher.final()])
    return Buffer.concat([Buffer.from([1]), nonce, cipher.getAuthTag(), encrypted])
  }

  open(encrypted: Buffer, keyId: string, accountId: string, enrollmentId: string, email: string): TOTP {
    try {
      if (keyId !== this.keyId || encrypted.length !== 61 || encrypted[0] !== 1) throw new AuthenticatorProtectionError()
      const cipher = createDecipheriv('aes-256-gcm', this.key, encrypted.subarray(1, 13))
      cipher.setAAD(this.aad(accountId, enrollmentId, email))
      cipher.setAuthTag(encrypted.subarray(13, 29))
      const seed = Buffer.concat([cipher.update(encrypted.subarray(29)), cipher.final()]).toString('ascii')
      if (!/^[A-Z2-7]{32}$/.test(seed)) throw new AuthenticatorProtectionError()
      return new TOTP({
        issuer: 'Rivera Ideas TEST', label: email, algorithm: 'SHA1', digits: 6, period: 30,
        secret: Secret.fromBase32(seed),
      })
    } catch {
      throw new AuthenticatorProtectionError()
    }
  }
}
