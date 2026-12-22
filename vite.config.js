import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { verifyAndroidProductionConfig } from './src/utils/androidProductionConfig.js'

// https://vite.dev/config/
const config = {
  server: {
    watch: {
      ignored: ['**/data/knowledge/**'],
    },
    proxy: {
      '/api': 'http://127.0.0.1:5180',
    },
  },
  json: {
    stringify: true,
  },
  build: {
    chunkSizeWarningLimit: 1000,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        maximumFileSizeToCacheInBytes: 50 * 1024 * 1024,
        globIgnores: ['**/crossReferences*.js'],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}', 'images/sanctuary-lighthouse.webp', 'images/sanctuary-chapel.webp', 'images/sanctuary-journal.webp', 'images/sanctuary-fellowship.webp', 'images/sanctuary-journey.webp', 'images/sanctuary-journey-trivia.webp', 'images/sanctuary-journey-cards.webp', 'images/sanctuary-journey-map.webp', 'images/sanctuary-journey-marks.webp', 'images/sanctuary-sermons.webp', 'images/sanctuary-companion.webp', 'images/sanctuary-testimony.webp', 'images/sanctuary-welcome.webp', 'images/sanctuary-tools/*.webp'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
}

export default defineConfig(({ mode }) => {
  if (mode === 'android-production') {
    verifyAndroidProductionConfig(loadEnv(mode, process.cwd()))
  }
  return config
})
