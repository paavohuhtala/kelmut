import { expect, test, type Page } from '@playwright/test'
import { openSample } from './open'

const settings = (page: Page) => page.getByRole('complementary', { name: 'Settings' })
const areas = (page: Page) => page.locator('.canvas-slide .slot')

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await expect(page.locator('.thumb')).toHaveCount(8)
})

test('shows slide settings, inverts colours and hides the slide', async ({ page }) => {
  await expect(settings(page).getByRole('heading', { name: 'Slide' })).toBeVisible()
  await settings(page).getByRole('radio', { name: 'Inverted' }).check()
  await expect(page.locator('.canvas-slide .slide')).toHaveClass(/v-inverted/)
  await settings(page).getByRole('checkbox', { name: 'Hide slide' }).check()
  await expect(page.locator('.thumb').first()).toHaveClass(/is-hidden/)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.thumb').first()).not.toHaveClass(/is-hidden/)
})

test('follows the selection and sets alignment', async ({ page }) => {
  await areas(page).nth(1).click()
  await expect(settings(page).getByRole('heading', { name: 'Text' })).toBeVisible()
  await settings(page).getByRole('radio', { name: 'Middle' }).check()
  await expect(areas(page).nth(1)).toHaveClass(/a-center/)
})

test('sets image fit and position', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await areas(page).nth(2).click()
  await expect(settings(page).getByRole('heading', { name: 'Image' })).toBeVisible()
  await settings(page).getByRole('radio', { name: 'Fit' }).check()
  await settings(page).getByRole('radio', { name: 'Top left' }).check()
  const image = areas(page).nth(2).locator('img')
  await expect(image).toHaveCSS('object-fit', 'contain')
  await expect(image).toHaveCSS('object-position', '0% 0%')
})

test('keeps alt text typed before selecting another area', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await areas(page).nth(2).click()
  const alt = settings(page).getByRole('textbox', { name: 'Alt text' })
  await alt.fill('Red and white lighthouse')
  await areas(page).nth(1).click()
  await expect(areas(page).nth(2).locator('img')).toHaveAttribute('alt', 'Red and white lighthouse')
})

test('closes from the toolbar', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(settings(page)).toHaveCount(0)
})

test('shows undone alt text', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await areas(page).nth(2).click()
  const alt = settings(page).getByRole('textbox', { name: 'Alt text' })
  await alt.fill('Red and white lighthouse')
  await page.getByRole('heading', { name: 'Image' }).click()
  await page.keyboard.press('Control+z')
  await expect(alt).toHaveValue('Lighthouse on a rocky islet at dusk')
})
