import { expect, test, type Page } from '@playwright/test'
import { reloadWhenSaved } from './saved'
import { openSample } from './open'

const notesTab = (page: Page) => page.getByRole('tab', { name: 'Speaker notes' })
const notes = (page: Page) => page.getByRole('textbox', { name: 'Speaker notes' })

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await expect(page.locator('.thumb')).toHaveCount(8)
})

test('keeps notes per slide, saved when switching slides', async ({ page }) => {
  await notesTab(page).click()
  await notes(page).fill('Thank the volunteers')
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await expect(notes(page)).toHaveValue('')
  await page.getByRole('button', { name: 'Slide 1' }).click()
  await expect(notes(page)).toHaveValue('Thank the volunteers')
  await reloadWhenSaved(page)
  await notesTab(page).click()
  await expect(notes(page)).toHaveValue('Thank the volunteers')
})

test('a stretch of typing is one undo step', async ({ page }) => {
  await notesTab(page).click()
  await notes(page).fill('Thank the volunteers')
  await page.locator('.canvas').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Control+z')
  await expect(notes(page)).toHaveValue('')
})

test('arrow keys switch tabs, and both tabs keep the same height', async ({ page }) => {
  await page.getByRole('tab', { name: 'Shelf' }).click()
  const height = (await page.locator('.panel').boundingBox())?.height
  await page.keyboard.press('ArrowRight')
  await expect(notesTab(page)).toBeFocused()
  await expect(notesTab(page)).toHaveAttribute('aria-selected', 'true')
  expect((await page.locator('.panel').boundingBox())?.height).toBe(height)
})
