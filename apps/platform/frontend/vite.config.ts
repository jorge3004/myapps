import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      ...(process.env.LOCAL_REGISTRATION_DEV === 'enabled' ? {
      '/registrations': { target: 'http://127.0.0.1:4176', changeOrigin: true },
      '/email-verification/resend': { target: 'http://127.0.0.1:4176', changeOrigin: true },
      '/email-verification/confirm': { target: 'http://127.0.0.1:4176', changeOrigin: true },
      '/initial-password-setup': { target: 'http://127.0.0.1:4176', changeOrigin: true },
      '/local/inbox': { target: 'http://127.0.0.1:4176', changeOrigin: true },
      } : {}),
      ...(process.env.OWNER_SETUP_DEV === 'enabled' ? {
        '/administrator-setup/owner-code/exchange': { target: 'http://127.0.0.1:4182', changeOrigin: true },
        '/administrator-setup/status': { target: 'http://127.0.0.1:4182', changeOrigin: true },
        '/administrator-setup/email-verification/': { target: 'http://127.0.0.1:4182', changeOrigin: true },
        '/administrator-setup/initial-password/': { target: 'http://127.0.0.1:4182', changeOrigin: true },
        '/administrator-setup/test-inbox': { target: 'http://127.0.0.1:4182', changeOrigin: true },
        '/administrator-setup/authenticator/': { target: 'http://127.0.0.1:4182', changeOrigin: true },
        '/administrator-setup/recovery-code/': { target: 'http://127.0.0.1:4182', changeOrigin: true },
        '/administrator-setup/complete': { target: 'http://127.0.0.1:4182', changeOrigin: true },
      } : {}),
    },
  },
})
