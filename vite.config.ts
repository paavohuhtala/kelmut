/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // GitHub Pages serves the app from the repository's path.
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    VitePWA({
      // A new version waits until the user reloads, so an open deck never switches code under them.
      registerType: 'prompt',
      manifest: {
        name: 'Kelmut',
        short_name: 'Kelmut',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#14171a',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2}'] },
    }),
  ],
  // The native watcher misses some writes on this drive, which leaves stale modules in the browser.
  server: { port: 5173, watch: { usePolling: true, interval: 200 } },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
})
