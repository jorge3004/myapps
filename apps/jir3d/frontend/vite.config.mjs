import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: process.env.LOCAL_JIR3D_ACCESS_DEV === 'enabled' ? {
      '/local-access/action': { target: 'http://127.0.0.1:4180', changeOrigin: true },
    } : undefined,
  },
})
