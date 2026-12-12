import { expect, test, type Page } from '@playwright/test'
import { openSample } from './open'

const presenter = (page: Page) => page.locator('.presenter')
const current = (page: Page) => presenter(page).locator('.slide')

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openSample(page)
  await page.getByRole('button', { name: 'Present', exact: true }).click()
  await expect(presenter(page)).toBeVisible()
})

test('steps through slides and reveals, and back', async ({ page }) => {
  await expect(current(page).getByRole('heading', { name: 'Restoring the Kallio Point light' })).toBeVisible()
  await page.keyboard.press('End')
  const held = current(page).locator('[data-reveal]')
  await expect(held).not.toHaveClass(/is-held/)
  await page.keyboard.press('ArrowLeft')
  await expect(held).toHaveClass(/is-held/)
  await expect(held.getByText('Rebuild the landing steps')).toBeHidden()
  await page.keyboard.press('ArrowLeft')
  await expect(current(page).locator('[data-reveal]')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(held).toHaveClass(/is-held/)
  await page.keyboard.press('Space')
  await expect(held.getByText('Rebuild the landing steps')).toBeVisible()
})

test('moves forward on click and back on right-click', async ({ page }) => {
  await presenter(page).click()
  await expect(current(page).getByRole('heading', { name: 'Why the light still matters' })).toBeVisible()
  await presenter(page).click({ button: 'right' })
  await expect(current(page).getByRole('heading', { name: 'Restoring the Kallio Point light' })).toBeVisible()
})

test('stays on the last step at the end', async ({ page }) => {
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await expect(current(page).getByText('Rebuild the landing steps')).toBeVisible()
  await expect(presenter(page)).toBeVisible()
})

test('returns to the deck on Escape, at the slide it ended on', async ({ page }) => {
  await page.keyboard.press('End')
  await page.keyboard.press('Escape')
  await expect(presenter(page)).toHaveCount(0)
  await expect(page.locator('.thumb').last()).toHaveAttribute('aria-current', 'true')
})

test('keeps editor shortcuts from changing the deck while presenting', async ({ page }) => {
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: 'Speaker notes' }).click()
  await page.getByRole('textbox', { name: 'Speaker notes' }).fill('Thank the volunteers')
  await page.getByRole('button', { name: 'Present', exact: true }).click()
  await page.keyboard.press('Control+z')
  await page.keyboard.press('s')
  await page.keyboard.press('Escape')
  await expect(presenter(page)).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Speaker notes' })).toHaveValue('Thank the volunteers')
  await expect(page.locator('.canvas-slide.is-splitting')).toHaveCount(0)
})
