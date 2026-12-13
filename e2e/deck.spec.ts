import { expect, test } from '@playwright/test'
import { reloadWhenSaved } from './saved'
import { openSample } from './open'

test('opens the sample deck without errors and keeps it across reloads', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await openSample(page)
  await expect(page.locator('.canvas').getByRole('heading', { name: 'Restoring the Kallio Point light' })).toBeVisible()
  const slotIds = () => page.locator('.rail [data-slot-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-slot-id')))
  const ids = await slotIds()
  await reloadWhenSaved(page)
  await expect(page.locator('.thumb')).toHaveCount(8)
  expect(await slotIds()).toEqual(ids)
  expect(errors).toEqual([])
})

test('fits the text of the built-in decks in every theme and variant', async ({ page }) => {
  await page.goto('/?sheet')
  await expect(page.locator('.slide')).toHaveCount(3 * 2 * 16)
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('[data-overflow]')).toHaveCount(0)
})
