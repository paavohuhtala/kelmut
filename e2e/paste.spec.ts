import { expect, test } from '@playwright/test'
import { areas, openSample, shelf } from './open'
import { pasteImage } from './pasteImage'

test.beforeEach(async ({ page }) => {
  await openSample(page)
})

test('fills the selected empty area', async ({ page }) => {
  await areas(page).nth(1).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Split into columns' }).click()
  await expect(areas(page).nth(2)).toBeFocused()
  await pasteImage(page, 'harbour.png')
  await expect(areas(page).nth(2).getByRole('img', { name: 'harbour' })).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(areas(page).nth(2)).toHaveAccessibleName('Empty area')
})

test('replaces the selected image and keeps the old one on the shelf', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await areas(page).nth(2).click()
  await pasteImage(page, 'harbour.png')
  await expect(areas(page).nth(2).getByRole('img', { name: 'harbour' })).toBeVisible()
  await expect(shelf(page).getByRole('button', { name: 'Lighthouse on a rocky islet at dusk', exact: true })).toBeVisible()
})

test('goes to the shelf when no area takes it', async ({ page }) => {
  await pasteImage(page, 'harbour.png')
  await expect(shelf(page).getByRole('button', { name: 'harbour', exact: true })).toBeVisible()
})
