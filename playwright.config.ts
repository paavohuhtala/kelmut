import { defineConfig, devices } from '@playwright/test'

const port = 5199

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: { baseURL: `http://localhost:${port}`, trace: 'on-first-retry' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: `pnpm exec vite --port ${port} --strictPort --bypass-lock`, port, reuseExistingServer: !process.env.CI },
})
