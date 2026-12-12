import { defineConfig, devices } from '@playwright/test'

const port = 5199

export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'offline.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: { baseURL: `http://localhost:${port}`, trace: 'on-first-retry' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        // Lets tests use the async clipboard without Firefox's paste prompt.
        launchOptions: { firefoxUserPrefs: { 'dom.events.testing.asyncClipboard': true } },
      },
    },
  ],
  webServer: { command: `pnpm exec vite --port ${port} --strictPort --bypass-lock`, port, reuseExistingServer: !process.env.CI },
})
