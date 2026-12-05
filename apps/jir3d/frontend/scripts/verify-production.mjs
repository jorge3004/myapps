import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'

const assets = new URL('../dist/assets/', import.meta.url)
const scripts = (await readdir(assets)).filter((name) => name.endsWith('.js'))
assert.ok(scripts.length > 0, 'Production JavaScript is missing')
const output = (await Promise.all(scripts.map((name) => readFile(new URL(name, assets), 'utf8')))).join('\n')
assert.ok(output.includes('JIR3D is under development'), 'Expected application content is missing')
for (const marker of ['Local tester controls', 'Controles de prueba local', '/local-access/action', 'LOCAL SIMULATION ONLY', 'Fictional users']) {
  assert.ok(!output.includes(marker), `Local tester feature found in production: ${marker}`)
}
console.log('Production bundle excludes local tester controls and access API.')
