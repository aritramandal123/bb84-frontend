import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const serverConfig = {
  host: true,
  port: 5173,
  proxy: {
    '/remote-engine': {
      target: 'http://192.168.0.187:8000',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/remote-engine/, ''),
    },
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_PROXY_TARGET': JSON.stringify(
      serverConfig.proxy['/remote-engine'].target
    ),
  },
  server: serverConfig,
})
