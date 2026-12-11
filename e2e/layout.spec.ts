import { expect, test, type Page } from '@playwright/test'
import { openSample } from './open'

const canvasFrame = (page: Page) => page.locator('.canvas-slide > .slide-frame')

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await expect(page.locator('.thumb')).toHaveCount(8)
})

test('names the layout and previews another on hover', async ({ page }) => {
  const button = page.getByRole('button', { name: 'Layout, Title' })
  await button.click()
  const picker = page.getByRole('dialog', { name: 'Layout' })
  await picker.getByRole('button', { name: 'Two columns' }).hover()
  await expect(canvasFrame(page)).toHaveAttribute('data-mode', 'preview')
  await expect(canvasFrame(page).locator('.slot')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await expect(canvasFrame(page)).toHaveAttribute('data-mode', 'edit')
  await expect(button).toBeFocused()
})

test('marks layouts that would leave content out', async ({ page }) => {
  await page.getByRole('button', { name: 'Layout, Title' }).click()
  const picker = page.getByRole('dialog', { name: 'Layout' })
  await expect(picker.getByRole('button', { name: 'Section', exact: true })).toHaveAccessibleDescription("Some content won't fit")
  await expect(picker.getByRole('button', { name: 'Two columns' })).toHaveAccessibleDescription('')
})

test('changes the layout, keeps the content and undoes in one step', async ({ page }) => {
  await page.getByRole('button', { name: 'Layout, Title' }).click()
  await page.getByRole('dialog', { name: 'Layout' }).getByRole('button', { name: 'Two columns' }).click()
  await expect(page.getByRole('button', { name: 'Layout, Two columns' })).toBeVisible()
  await expect(canvasFrame(page)).toHaveAttribute('data-mode', 'edit')
  await expect(canvasFrame(page).getByRole('heading', { name: 'Restoring the Kallio Point light' })).toBeVisible()
  await expect(canvasFrame(page).getByText('Field report, autumn season')).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('button', { name: 'Layout, Title' })).toBeVisible()
})
