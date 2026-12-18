import { createAccessDemoServer, LOCAL_BACKEND_PORT, LOCAL_FRONTEND_ORIGIN } from './server.js'

const { server, code } = createAccessDemoServer()
server.on('error', (error) => {
  console.error('Unable to start the local JIR3D access demo:', error.message)
  process.exitCode = 1
})
server.listen(LOCAL_BACKEND_PORT, '127.0.0.1', () => {
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Local demo address is unavailable')
  console.log(`Local simulation API: http://127.0.0.1:${address.port}/`)
  console.log(`Local frontend: ${LOCAL_FRONTEND_ORIGIN}/`)
  console.log(`Open this private setup link: ${LOCAL_FRONTEND_ORIGIN}/#local-setup=${code}`)
  console.log(`Temporary access code: ${code}`)
  console.log('Use fictional fixtures only. Press Ctrl+C to stop and discard the simulation.')
})
