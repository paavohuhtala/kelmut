import { expect, type Page } from '@playwright/test'

/** Opens the sample deck that a first visit creates. */
export async function openSample(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Kallio Point light' }).click()
  await expect(page.locator('.thumb')).toHaveCount(8)
}

export const areas = (page: Page) => page.locator('.canvas-slide .slot')
export const thumbs = (page: Page) => page.locator('.thumb')
export const shelf = (page: Page) => page.getByRole('tabpanel', { name: 'Shelf' })
export const menuItem = (page: Page, name: string) => page.getByRole('menu').getByRole('menuitem', { name })
