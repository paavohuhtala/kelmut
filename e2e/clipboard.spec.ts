import { expect, test, type Page } from '@playwright/test'
import { openSample } from './open'

const areas = (page: Page) => page.locator('.canvas-slide .slot')
const thumbs = (page: Page) => page.locator('.thumb')
const content = (page: Page, n: number) => thumbs(page).nth(n).locator('.thumb-slide')

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await expect(thumbs(page)).toHaveCount(8)
})

async function splitSubtitle(page: Page) {
  await areas(page).nth(1).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Split into columns' }).click()
  await expect(areas(page)).toHaveCount(3)
}

test('copies an area into an empty one', async ({ page }) => {
  await splitSubtitle(page)
  await areas(page).nth(1).focus()
  await page.keyboard.press('Control+c')
  await areas(page).nth(2).focus()
  await page.keyboard.press('Control+v')
  await expect(areas(page).nth(2)).toContainText('Field report, autumn season')
  await expect(areas(page).nth(1)).toContainText('Field report, autumn season')
  await expect(areas(page).nth(2)).toBeFocused()
})

test('cuts an area and pastes it back', async ({ page }) => {
  await areas(page).nth(1).focus()
  await page.keyboard.press('Control+x')
  await expect(areas(page).nth(1)).toHaveAccessibleName('Empty area')
  await page.keyboard.press('Control+v')
  await expect(areas(page).nth(1)).toContainText('Field report, autumn season')
  await page.keyboard.press('Control+z')
  await expect(areas(page).nth(1)).toHaveAccessibleName('Empty area')
})

test('copies a slide after the current one', async ({ page }) => {
  const second = await content(page, 1).textContent()
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  await expect(thumbs(page)).toHaveCount(9)
  await expect(content(page, 2)).toHaveText(second ?? '')
  await expect(page.getByRole('button', { name: 'Slide 3' })).toHaveAttribute('aria-current', 'true')
})

test('cuts a slide and pastes it elsewhere', async ({ page }) => {
  const second = await content(page, 1).textContent()
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await page.keyboard.press('Control+x')
  await expect(thumbs(page)).toHaveCount(7)
  await page.getByRole('button', { name: 'Slide 5' }).click()
  await page.keyboard.press('Control+v')
  await expect(thumbs(page)).toHaveCount(8)
  await expect(content(page, 5)).toHaveText(second ?? '')
})

test('pastes copied content into text as plain text', async ({ page }) => {
  await areas(page).nth(0).focus()
  await page.keyboard.press('Control+c')
  await areas(page).nth(1).getByText('Field report, autumn season').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Control+v')
  await expect(areas(page).nth(1)).toContainText('Field report, autumn seasonRestoring the Kallio Point light')
  await expect(areas(page)).toHaveCount(2)
})

const menuItem = (page: Page, name: string) => page.getByRole('menu').getByRole('menuitem', { name })

test('copies from the area menu and pastes with the keyboard', async ({ page }) => {
  await splitSubtitle(page)
  await areas(page).nth(1).click({ button: 'right' })
  await menuItem(page, 'Copy').click()
  await areas(page).nth(2).focus()
  await page.keyboard.press('Control+v')
  await expect(areas(page).nth(2)).toContainText('Field report, autumn season')
})

test('copies with the keyboard and pastes from the area menu', async ({ page }) => {
  await splitSubtitle(page)
  await areas(page).nth(1).focus()
  await page.keyboard.press('Control+c')
  await areas(page).nth(2).click({ button: 'right' })
  await menuItem(page, 'Paste').click()
  await expect(areas(page).nth(2)).toContainText('Field report, autumn season')
})

test('cuts and pastes slides from the slide menu', async ({ page }) => {
  const second = await content(page, 1).textContent()
  await page.getByRole('button', { name: 'Slide 2' }).click({ button: 'right' })
  await menuItem(page, 'Cut').click()
  await expect(thumbs(page)).toHaveCount(7)
  await page.getByRole('button', { name: 'Slide 5' }).click({ button: 'right' })
  await menuItem(page, 'Paste').click()
  await expect(content(page, 5)).toHaveText(second ?? '')
})

test('an empty area offers only Paste', async ({ page }) => {
  await splitSubtitle(page)
  await areas(page).nth(2).click({ button: 'right' })
  await expect(menuItem(page, 'Paste')).toBeVisible()
  await expect(menuItem(page, 'Copy')).toHaveCount(0)
})
