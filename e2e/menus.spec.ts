import { expect, test, type Page } from '@playwright/test'
import { areas, openSample } from './open'

const menu = (page: Page) => page.getByRole('menu')
const item = (page: Page, name: string) => menu(page).getByRole('menuitem', { name })

// Playwright's Firefox doesn't open the context menu for Shift+F10, though Firefox itself does.
const keyMenuSkip = 'Shift+F10 opens no context menu in Playwright Firefox'

test.beforeEach(async ({ page }) => {
  await openSample(page)
})

test('opens the area menu from the keyboard, splits, and focuses the new area', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox', keyMenuSkip)
  await areas(page).nth(1).focus()
  await page.keyboard.press('Shift+F10')
  await expect(item(page, 'Cut')).toBeFocused()
  await item(page, 'Split into columns').focus()
  await page.keyboard.press('Enter')
  await expect(menu(page)).toHaveCount(0)
  await expect(areas(page)).toHaveCount(3)
  await expect(areas(page).nth(2)).toBeFocused()
  await expect(areas(page).nth(2)).toHaveAccessibleName('Empty area')
})

test('Escape closes the menu and returns focus to the area', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox', keyMenuSkip)
  await areas(page).nth(0).focus()
  await page.keyboard.press('Shift+F10')
  await expect(menu(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu(page)).toHaveCount(0)
  await expect(areas(page).nth(0)).toBeFocused()
})

test('moves content to the shelf from the area menu', async ({ page }) => {
  await areas(page).nth(1).click({ button: 'right' })
  await item(page, 'Move to shelf').click()
  await expect(areas(page).nth(1)).toHaveAccessibleName('Empty area')
  await expect(
    page.getByRole('tabpanel', { name: 'Shelf' }).getByRole('button', { name: 'Field report, autumn season', exact: true }),
  ).toBeVisible()
})

test('clears formatting from the area menu', async ({ page }) => {
  await areas(page).nth(1).getByText('Field report, autumn season').dblclick()
  await page.keyboard.press('Control+b')
  await expect(areas(page).nth(1).locator('strong')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await areas(page).nth(1).click({ button: 'right' })
  await item(page, 'Clear formatting').click()
  await expect(areas(page).nth(1).locator('strong')).toHaveCount(0)
})

test('only offers clearing formatting when there is some', async ({ page }) => {
  await areas(page).nth(1).click({ button: 'right' })
  await expect(item(page, 'Clear formatting')).toBeDisabled()
})

test('duplicates, hides and deletes slides from the slide menu', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox', keyMenuSkip)
  const thumb = (n: number) => page.getByRole('button', { name: new RegExp(`^Slide ${n}\\b`) })
  await thumb(2).click({ button: 'right' })
  await item(page, 'Duplicate slide').click()
  await expect(page.locator('.thumb')).toHaveCount(9)
  await expect(thumb(3)).toHaveAttribute('aria-current', 'true')
  await thumb(3).click({ button: 'right' })
  await item(page, 'Hide slide').click()
  await expect(page.getByRole('button', { name: 'Slide 3, hidden' })).toBeVisible()
  await thumb(3).focus()
  await page.keyboard.press('Shift+F10')
  await item(page, 'Delete slide').click()
  await expect(page.locator('.thumb')).toHaveCount(8)
  await expect(thumb(2)).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Control+z')
  await expect(page.locator('.thumb')).toHaveCount(9)
})

test('adds a slide before the one the menu opened on', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 1' }).click({ button: 'right' })
  await item(page, 'New slide before').click()
  await expect(page.getByRole('button', { name: 'Slide 1' })).toHaveAttribute('aria-current', 'true')
  await expect(areas(page).filter({ hasText: 'Restoring' })).toHaveCount(0)
})

test('leaves right-clicks in text being edited to the browser', async ({ page }) => {
  await areas(page).nth(1).getByText('Field report, autumn season').dblclick()
  await areas(page).nth(1).getByText('Field report, autumn season').click({ button: 'right' })
  await expect(menu(page)).toHaveCount(0)
})
