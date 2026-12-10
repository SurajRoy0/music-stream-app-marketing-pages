import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5177 },
  build: { chunkSizeWarningLimit: 1200 }, // three.js + react are most of it
})
