import { createWalkthroughServer } from './server.js'

const { server, code } = createWalkthroughServer()
server.on('error', (error) => {
  console.error('Unable to start the local walkthrough:', error.message)
  process.exitCode = 1
})
server.listen(0, '127.0.0.1', () => {
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Walkthrough server address is unavailable')
  console.log(`Local simulation: http://127.0.0.1:${address.port}/`)
  console.log(`Temporary walkthrough access code: ${code}`)
  console.log('Use synthetic data only. Press Ctrl+C to stop and discard all walkthrough state.')
})
