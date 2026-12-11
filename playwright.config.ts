import { defineConfig, devices } from '@playwright/test'

const port = 5199
// The service worker only exists in a build, so offline runs against a preview of one.
const previewPort = 5198

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: { baseURL: `http://localhost:${port}`, trace: 'on-first-retry' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: 'offline.spec.ts' },
    {
      name: 'offline',
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${previewPort}` },
      testMatch: 'offline.spec.ts',
    },
  ],
  webServer: [
    { command: `pnpm exec vite --port ${port} --strictPort --bypass-lock`, port, reuseExistingServer: !process.env.CI },
    {
      command: `pnpm exec vite build --logLevel error && pnpm exec vite preview --port ${previewPort} --strictPort`,
      port: previewPort,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
})
