import { expect, test } from '@playwright/test'

test('loads and opens decks without a network after the first visit', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.locator('.deck-card')).toHaveCount(2)
  await page.evaluate(() => navigator.serviceWorker.ready)
  // The first visit installs the worker, and the next load is the first one it serves.
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible()
  await page.getByRole('button', { name: 'Kallio Point light' }).click()
  await expect(page.locator('.thumb')).toHaveCount(8)
  await page.reload()
  await expect(page.locator('.thumb')).toHaveCount(8)
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready
    const faces = [...document.fonts]
    return { loaded: faces.filter((f) => f.status === 'loaded').length, failed: faces.filter((f) => f.status === 'error').length }
  })
  expect(fonts.loaded).toBeGreaterThan(0)
  expect(fonts.failed).toBe(0)
})
