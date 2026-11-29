import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'motion-vendor': ['framer-motion'],
          'realtime-vendor': ['socket.io-client', 'axios'],
          'i18n-vendor': ['i18next', 'react-i18next'],
          'ui-vendor': ['react-toastify', 'react-loading-skeleton', '@react-oauth/google'],
        },
      },
    },
  },
})
