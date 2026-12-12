import { expect, test, type Page } from '@playwright/test'
import { reloadWhenSaved } from './saved'
import { openSample } from './open'

const canvasSlide = (page: Page) => page.locator('.canvas .slide')

test.beforeEach(async ({ page }) => {
  await openSample(page)
})

test('previews a theme on hover, applies another as one undo step, renames the deck and keeps both', async ({ page }) => {
  await page.getByRole('button', { name: 'Theme' }).click()
  await page.getByRole('button', { name: 'Signal' }).hover()
  await expect(canvasSlide(page)).toHaveClass(/t-signal/)
  await expect(page.locator('.rail .slide').first()).toHaveClass(/t-signal/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Theme' })).toHaveCount(0)
  await expect(canvasSlide(page)).toHaveClass(/t-clear/)

  await page.getByRole('button', { name: 'Theme' }).click()
  await page.getByRole('button', { name: 'Editorial' }).click()
  await expect(canvasSlide(page)).toHaveClass(/t-editorial/)
  await page.keyboard.press('Control+z')
  await expect(canvasSlide(page)).toHaveClass(/t-clear/)
  await page.keyboard.press('Control+Shift+z')
  await expect(canvasSlide(page)).toHaveClass(/t-editorial/)

  const title = page.getByRole('textbox', { name: 'Deck title' })
  await expect(title).toHaveValue('Kallio Point light')
  await title.fill('Lighthouse report')
  await title.press('Enter')
  await expect(page).toHaveTitle('Lighthouse report')
  await reloadWhenSaved(page)
  await expect(title).toHaveValue('Lighthouse report')
  await expect(canvasSlide(page)).toHaveClass(/t-editorial/)
})

test('selects areas by click and by Tab, then moves through the rail with arrow keys', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  const areas = page.locator('.canvas .slot')
  await areas.nth(1).click()
  await expect(areas.nth(1)).toHaveClass(/is-selected/)
  await page.keyboard.press('Tab')
  await expect(page.locator('.canvas').getByRole('separator', { name: 'Resize areas' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(areas.nth(2)).toBeFocused()
  await expect(areas.nth(2)).toHaveClass(/is-selected/)
  await expect(areas.nth(1)).not.toHaveClass(/is-selected/)

  await page.getByRole('button', { name: 'Slide 1' }).click()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('button', { name: 'Slide 2' })).toBeFocused()
  await expect(page.locator('.canvas').getByRole('heading', { name: 'Why the light still matters' })).toBeVisible()
  await page.keyboard.press('End')
  await expect(page.getByRole('button', { name: 'Slide 8' })).toHaveAttribute('aria-current', 'true')
})

test('adds a slide like the last one, and undoing it goes back to the slide before it', async ({ page }) => {
  await page.getByRole('button', { name: 'New slide' }).click()
  await expect(page.locator('.thumb')).toHaveCount(9)
  await expect(page.getByRole('button', { name: 'Slide 9' })).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('.canvas .slot.is-empty')).toHaveCount(3)
  await page.locator('.canvas').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Control+z')
  await expect(page.locator('.thumb')).toHaveCount(8)
  await expect(page.getByRole('button', { name: 'Slide 8', exact: true })).toHaveAttribute('aria-current', 'true')
})

test('the arrow on Present opens and closes its menu', async ({ page }) => {
  const more = page.getByRole('button', { name: 'More ways to present' })
  await more.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await more.click()
  await expect(page.getByRole('menu')).toBeHidden()
})

test('a second tab on the same deck sees edits as they happen', async ({ page, context }) => {
  const other = await context.newPage()
  await other.goto(page.url())
  await expect(other.locator('.thumb')).toHaveCount(8)
  const title = page.getByRole('textbox', { name: 'Deck title' })
  await title.fill('Harbour survey')
  await title.press('Enter')
  await expect(other.getByRole('textbox', { name: 'Deck title' })).toHaveValue('Harbour survey')
  await other.getByRole('button', { name: 'New slide' }).click()
  await expect(page.locator('.thumb')).toHaveCount(9)
})
