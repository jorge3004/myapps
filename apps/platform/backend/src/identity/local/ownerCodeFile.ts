import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'

export async function loadPrivateOwnerCode(
  path: URL, setting: 'SETUP_ADMIN_OWNER_CODE' | 'SETUP_ADMIN_INBOX_CODE' | 'SETUP_ADMIN_TOTP_KEY' = 'SETUP_ADMIN_OWNER_CODE',
  options: { allowCreate?: boolean } = {},
): Promise<string> {
  if (options.allowCreate !== false) {
    try {
      const file = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600)
      try {
        const code = randomBytes(32).toString('hex')
        await file.writeFile(`${setting}=${code}\n`)
        await file.sync()
        return code
      } finally {
        await file.close()
      }
    } catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'EEXIST') {
        throw new Error('Private owner-code creation failed; inspect local file permissions')
      }
    }
  }
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const metadata = await file.stat()
    if (!process.getuid || !metadata.isFile() || metadata.uid !== process.getuid() ||
        (metadata.mode & 0o077) !== 0 || metadata.nlink !== 1 || metadata.size > 128) {
      throw new Error('Owner-code file must be a private regular file owned by the current Linux user')
    }
    const match = new RegExp(`^${setting}=([a-f0-9]{64})\\n$`).exec(await file.readFile('utf8'))
    if (!match?.[1]) throw new Error('Invalid private owner-code file; inspect it privately, never paste it into logs or chat')
    return match[1]
  } finally {
    await file.close()
  }
}
