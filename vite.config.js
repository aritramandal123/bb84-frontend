import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/remote-engine': {
        target: 'http://192.168.29.126:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/remote-engine/, ''),
      },
    },
  },
})
