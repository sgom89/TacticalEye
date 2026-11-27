import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Todo lo que empiece por /api se redirige al backend FastAPI.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        // El plan de partido con IA viaja por SSE. Al servir desde caché la respuesta
        // llega de golpe, y el proxy de desarrollo le añadía «Connection: close»: al
        // cerrarse la conexión Chrome lo anotaba como «net::ERR_ABORTED» aunque el
        // stream ya había terminado. Mantenemos la conexión viva y sin búfer.
        configure: (proxy) => {
          proxy.on('proxyRes', (proxyRes) => {
            proxyRes.headers.connection = 'keep-alive'
            proxyRes.headers['cache-control'] = 'no-cache, no-transform'
          })
        },
      },
    },
  },
})
