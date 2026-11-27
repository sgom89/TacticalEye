import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Pruebas de la interfaz: Vitest + Testing Library sobre un DOM simulado (jsdom).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
