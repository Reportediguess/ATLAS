import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// ATLAS AI — Vite configuration.
// The dev server proxies API calls to the FastAPI backend so the browser can use
// same-origin requests (no CORS surprises, and cookies/headers behave in production).
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ['recharts'],
          maps: ['leaflet', 'react-leaflet'],
          pdf: ['jspdf', 'jspdf-autotable'],
        },
      },
    },
  },
})
