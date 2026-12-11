import { expect, type Page } from '@playwright/test'

/** Opens the sample deck that a first visit creates. */
export async function openSample(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Kallio Point light' }).click()
  await expect(page.locator('.thumb')).toHaveCount(8)
}
