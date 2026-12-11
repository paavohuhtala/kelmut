import { expect, test, type Page } from '@playwright/test'
import { openSample } from './open'

const areas = (page: Page) => page.locator('.canvas-slide .slot')
const thumbs = (page: Page) => page.locator('.thumb')
const content = (page: Page, n: number) => thumbs(page).nth(n).locator('.thumb-slide')
const menuItem = (page: Page, name: string) => page.getByRole('menu').getByRole('menuitem', { name })

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await expect(thumbs(page)).toHaveCount(8)
})

test('Alt+arrows move the focused slide in the rail', async ({ page }) => {
  const second = await content(page, 1).textContent()
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await page.keyboard.press('Alt+ArrowUp')
  await expect(content(page, 0)).toHaveText(second ?? '')
  await expect(thumbs(page).nth(0)).toBeFocused()
  await expect(thumbs(page).nth(0)).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Control+z')
  await expect(content(page, 1)).toHaveText(second ?? '')
})

test('the slide menu moves slides and knows the ends', async ({ page }) => {
  const first = await content(page, 0).textContent()
  await page.getByRole('button', { name: 'Slide 1' }).click({ button: 'right' })
  await expect(menuItem(page, 'Move up')).toBeDisabled()
  await menuItem(page, 'Move down').click()
  await expect(content(page, 1)).toHaveText(first ?? '')
  await expect(page.getByRole('button', { name: 'Slide 2' })).toHaveAttribute('aria-current', 'true')
})

test('Alt+arrows swap content into the next area that takes it', async ({ page }) => {
  await areas(page).nth(1).click({ button: 'right' })
  await menuItem(page, 'Split into columns').click()
  await expect(areas(page)).toHaveCount(3)
  await areas(page).nth(1).focus()
  await page.keyboard.press('Alt+ArrowRight')
  await expect(areas(page).nth(1)).toHaveAccessibleName('Empty area')
  await expect(areas(page).nth(2)).toContainText('Field report, autumn season')
  await expect(areas(page).nth(2)).toBeFocused()
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(areas(page).nth(1)).toContainText('Field report, autumn season')
})

test('the area menu offers only swaps the layout allows', async ({ page }) => {
  await areas(page).nth(1).click({ button: 'right' })
  await expect(menuItem(page, 'Swap with previous area')).toBeDisabled()
  await expect(menuItem(page, 'Swap with next area')).toBeDisabled()
})
