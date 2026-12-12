import { expect, test, type Page } from '@playwright/test'
import { areas, openSample } from './open'

const palette = (page: Page) => page.getByRole('dialog', { name: 'Commands' })
const search = (page: Page) => page.getByRole('combobox', { name: 'Search commands' })

test.beforeEach(async ({ page }) => {
  await openSample(page)
})

test('finds a layout by group and name and applies it', async ({ page }) => {
  await page.keyboard.press('Control+k')
  await expect(search(page)).toBeFocused()
  await search(page).fill('layout two')
  await expect(page.getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(palette(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Layout, Two columns' })).toBeVisible()
})

test('offers area commands for the selected area', async ({ page }) => {
  await page.keyboard.press('Control+k')
  await search(page).fill('split into')
  await expect(page.getByRole('option')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await areas(page).nth(1).focus()
  await page.keyboard.press('Control+k')
  await search(page).fill('split into')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('option', { name: 'Split into rows' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(areas(page)).toHaveCount(3)
  await expect(areas(page).nth(2)).toBeFocused()
})

test('Escape closes the palette and returns focus', async ({ page }) => {
  await areas(page).nth(0).focus()
  await page.keyboard.press('Control+k')
  await expect(palette(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(palette(page)).toHaveCount(0)
  await expect(areas(page).nth(0)).toBeFocused()
})

test('says when nothing matches', async ({ page }) => {
  await page.keyboard.press('Control+k')
  await search(page).fill('qwerty')
  await expect(palette(page).getByText('No commands match')).toBeVisible()
})

test('Ctrl+K in text adds a link instead', async ({ page }) => {
  await areas(page).nth(1).getByText('Field report, autumn season').dblclick()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('textbox', { name: 'Link address' })).toBeFocused()
  await expect(palette(page)).toHaveCount(0)
})

test('undo is there after a change', async ({ page }) => {
  await page.keyboard.press('Control+k')
  await search(page).fill('undo')
  await expect(page.getByRole('option')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await page.keyboard.press('Control+k')
  await search(page).fill('hide slide')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Slide 2, hidden' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await search(page).fill('undo')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Slide 2', exact: true })).toBeVisible()
})

test('Escape closes only the palette, not split mode under it', async ({ page }) => {
  await page.keyboard.press('s')
  await expect(page.locator('.canvas-slide.is-splitting')).toHaveCount(1)
  await page.keyboard.press('Control+k')
  await page.keyboard.press('Escape')
  await expect(palette(page)).toHaveCount(0)
  await expect(page.locator('.canvas-slide.is-splitting')).toHaveCount(1)
})

test('a click outside the palette closes it', async ({ page }) => {
  await page.keyboard.press('Control+k')
  await page.mouse.click(5, 5)
  await expect(palette(page)).toHaveCount(0)
})
