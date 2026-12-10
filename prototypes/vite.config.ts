import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // The native watcher misses some writes on this drive, which left stale modules in the browser.
  server: { port: 5180, watch: { usePolling: true, interval: 200 } },
})
