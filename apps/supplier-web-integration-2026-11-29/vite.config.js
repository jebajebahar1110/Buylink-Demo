import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
const lanOrigin = 'http://192.168.1.121:5174'

export default defineConfig(({ mode }) => ({
  server: {
    port: 5174,
    strictPort: true,
    ...(mode === 'lan' && {
      host: '0.0.0.0',
      cors: { origin: ['http://localhost:5174', 'http://127.0.0.1:5174', lanOrigin] },
      proxy: {
        '/api/v1': {
          target: 'http://127.0.0.1:5000',
          bypass(request) {
            const { host, origin } = request.headers
            if (host !== new URL(lanOrigin).host || (origin && origin !== lanOrigin)) return false
          },
        },
      },
    }),
  },
  plugins: [react()],
}))
