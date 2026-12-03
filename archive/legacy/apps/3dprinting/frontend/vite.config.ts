import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// /identity → backend principal (login); /api → backend de 3dprinting. Evita CORS en desarrollo.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/identity': {
        target: 'http://localhost:4000',
        rewrite: (path) => path.replace(/^\/identity/, '/api'),
      },
      '/api': 'http://localhost:4100',
    },
  },
});
