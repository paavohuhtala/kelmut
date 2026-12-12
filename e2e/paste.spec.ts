import { expect, test } from '@playwright/test'
import { areas, openSample, shelf } from './open'
import { pasteImage } from './pasteImage'

test('pastes an image to the shelf with nothing selected, into a selected empty area, and over a selected image', async ({ page }) => {
  await openSample(page)
  await pasteImage(page, 'gull.png')
  await expect(shelf(page).getByRole('button', { name: 'gull', exact: true })).toBeVisible()

  await areas(page).nth(1).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Split into columns' }).click()
  await expect(areas(page).nth(2)).toBeFocused()
  await pasteImage(page, 'harbour.png')
  await expect(areas(page).nth(2).getByRole('img', { name: 'harbour' })).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(areas(page).nth(2)).toHaveAccessibleName('Empty area')

  await page.getByRole('button', { name: 'Slide 2' }).click()
  await areas(page).nth(2).click()
  await pasteImage(page, 'buoy.png')
  await expect(areas(page).nth(2).getByRole('img', { name: 'buoy' })).toBeVisible()
  await expect(shelf(page).getByRole('button', { name: 'Lighthouse on a rocky islet at dusk', exact: true })).toBeVisible()
})
