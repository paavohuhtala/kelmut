import { expect, test } from '@playwright/test'
import { reloadWhenSaved } from './saved'
import { openSample } from './open'

test('opens the sample deck without errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await openSample(page)
  await expect(page.locator('.thumb')).toHaveCount(8)
  await expect(page.locator('.canvas').getByRole('heading', { name: 'Restoring the Kallio Point light' })).toBeVisible()
  expect(errors).toEqual([])
})

test('keeps the deck across reloads', async ({ page }) => {
  await openSample(page)
  await expect(page.locator('.thumb')).toHaveCount(8)
  const ids = await page.locator('.rail [data-slot-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-slot-id')))
  await reloadWhenSaved(page)
  await expect(page.locator('.thumb')).toHaveCount(8)
  expect(await page.locator('.rail [data-slot-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-slot-id')))).toEqual(ids)
})

test('fits the sample text in every theme and variant', async ({ page }) => {
  await page.goto('/?sheet')
  await expect(page.locator('.slide')).toHaveCount(3 * 2 * 8)
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('[data-overflow]')).toHaveCount(0)
})
