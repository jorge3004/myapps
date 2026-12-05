import { createLocalTestServer } from '../local/testServer.js'
import { isInvalidWalkthroughInput, WalkthroughModel } from './model.js'

const assets = new Map([
  ['/', { path: new URL('../../walkthrough/index.html', import.meta.url), type: 'text/html; charset=utf-8' }],
  ['/style.css', { path: new URL('../../walkthrough/style.css', import.meta.url), type: 'text/css; charset=utf-8' }],
  ['/client.js', { path: new URL('./client.js', import.meta.url), type: 'text/javascript; charset=utf-8' }],
])

export function createWalkthroughServer() {
  const model = new WalkthroughModel()
  return createLocalTestServer({
    name: 'Local walkthrough',
    assets,
    execute: (input) => model.execute(input),
    isInvalidInput: isInvalidWalkthroughInput,
  })
}
