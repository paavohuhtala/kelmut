import { expect, test, type Page } from '@playwright/test'
import { areas, menuItem, openSample, thumbs } from './open'

const content = (page: Page, n: number) => thumbs(page).nth(n).locator('.thumb-slide')

// Firefox grants clipboard access to tests through its preferences instead.
test.use({
  permissions: async ({ browserName }, provide) => provide(browserName === 'chromium' ? ['clipboard-read', 'clipboard-write'] : []),
})

test.beforeEach(async ({ page }) => {
  await openSample(page)
})

async function splitSubtitle(page: Page) {
  await areas(page).nth(1).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Split into columns' }).click()
  await expect(areas(page)).toHaveCount(3)
}

test('copies with the keyboard and pastes from the menu of an empty area, which offers only Paste', async ({ page }) => {
  await splitSubtitle(page)
  await areas(page).nth(1).focus()
  await page.keyboard.press('Control+c')
  await areas(page).nth(2).click({ button: 'right' })
  await expect(menuItem(page, 'Paste')).toBeVisible()
  await expect(menuItem(page, 'Copy')).toHaveCount(0)
  await menuItem(page, 'Paste').click()
  await expect(areas(page).nth(2)).toContainText('Field report, autumn season')
})

test('copies an area into an empty one with the keyboard, and again from the area menu', async ({ page }) => {
  await splitSubtitle(page)
  await areas(page).nth(1).focus()
  await page.keyboard.press('Control+c')
  await areas(page).nth(2).focus()
  await page.keyboard.press('Control+v')
  await expect(areas(page).nth(2)).toContainText('Field report, autumn season')
  await expect(areas(page).nth(1)).toContainText('Field report, autumn season')
  await expect(areas(page).nth(2)).toBeFocused()
  await page.keyboard.press('Control+z')
  await expect(areas(page).nth(2)).toHaveAccessibleName('Empty area')

  await areas(page).nth(0).click({ button: 'right' })
  await menuItem(page, 'Copy').click()
  // Copying from a menu writes to the clipboard in the background.
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Restoring the Kallio Point light')
  await areas(page).nth(2).focus()
  await page.keyboard.press('Control+v')
  await expect(areas(page).nth(2)).toContainText('Restoring the Kallio Point light')
})

test('pastes copied content into text as plain text, then cuts the area and pastes it back', async ({ page }) => {
  await areas(page).nth(0).focus()
  await page.keyboard.press('Control+c')
  await areas(page).nth(1).getByText('Field report, autumn season').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Control+v')
  await expect(areas(page).nth(1)).toContainText('Field report, autumn seasonRestoring the Kallio Point light')
  await expect(areas(page)).toHaveCount(2)
  await page.keyboard.press('Escape')

  await areas(page).nth(1).focus()
  await page.keyboard.press('Control+x')
  await expect(areas(page).nth(1)).toHaveAccessibleName('Empty area')
  await page.keyboard.press('Control+v')
  await expect(areas(page).nth(1)).toContainText('Field report, autumn season')
  await page.keyboard.press('Control+z')
  await expect(areas(page).nth(1)).toHaveAccessibleName('Empty area')
})

test('copies a slide after the current one, then cuts and pastes slides with the keyboard and the slide menu', async ({ page }) => {
  const second = await content(page, 1).textContent()
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  await expect(thumbs(page)).toHaveCount(9)
  await expect(content(page, 2)).toHaveText(second ?? '')
  await expect(page.getByRole('button', { name: 'Slide 3' })).toHaveAttribute('aria-current', 'true')

  await page.getByRole('button', { name: 'Slide 2' }).click()
  await page.keyboard.press('Control+x')
  await expect(thumbs(page)).toHaveCount(8)
  await page.getByRole('button', { name: 'Slide 5' }).click()
  await page.keyboard.press('Control+v')
  await expect(thumbs(page)).toHaveCount(9)
  await expect(content(page, 5)).toHaveText(second ?? '')

  await page.getByRole('button', { name: 'Slide 2' }).click({ button: 'right' })
  await menuItem(page, 'Cut').click()
  await expect(thumbs(page)).toHaveCount(8)
  await expect(content(page, 5)).not.toHaveText(second ?? '')
  await page.getByRole('button', { name: 'Slide 5' }).click({ button: 'right' })
  await menuItem(page, 'Paste').click()
  await expect(content(page, 5)).toHaveText(second ?? '')
})
