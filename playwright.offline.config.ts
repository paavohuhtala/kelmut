import { defineConfig, devices } from '@playwright/test'

// The service worker only exists in a build, so offline runs against a preview of one.
const port = 5198

export default defineConfig({
  testDir: 'e2e',
  testMatch: 'offline.spec.ts',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: { baseURL: `http://localhost:${port}`, trace: 'on-first-retry' },
  projects: [{ name: 'offline', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm exec vite build --logLevel error && pnpm exec vite preview --port ${port} --strictPort`,
    port,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
