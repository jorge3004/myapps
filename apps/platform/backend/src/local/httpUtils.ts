import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

export function respondJson(response: ServerResponse, status: number, body: object): void {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(body))
}

export function matchesCode(input: string | string[] | undefined, code: string): boolean {
  if (typeof input !== 'string') return false
  const actual = Buffer.from(input)
  const expected = Buffer.from(code)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export async function readJsonObject(request: IncomingMessage): Promise<Record<string, unknown> | undefined> {
  let length = 0
  const chunks: Buffer[] = []
  for await (const chunk of request) {
    const data: Buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    length += data.length
    if (length > 4096) return undefined
    chunks.push(data)
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
    return parsed as Record<string, unknown>
  } catch (error) {
    if (error instanceof SyntaxError) return undefined
    throw error
  }
}
