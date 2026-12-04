import { createLocalRegistrationServer, LOCAL_FRONTEND_ORIGIN } from './server.js'

const { server, code } = createLocalRegistrationServer()
server.on('error', (error) => {
  console.error('Unable to start local registration API:', error.message)
  process.exitCode = 1
})
server.listen(4176, '127.0.0.1', () => {
  console.log('Local synthetic registration API: http://127.0.0.1:4176/registrations')
  console.log(`Local frontend: ${LOCAL_FRONTEND_ORIGIN}`)
  console.log(`Temporary tester inbox code: ${code}`)
  console.log('Use synthetic addresses only. Press Ctrl+C to discard all local state.')
})
