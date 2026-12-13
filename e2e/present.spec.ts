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

test('moves by click, key and reveal, keeps still while text is selected, stays on the last step, and returns to the deck at that slide', async ({
  page,
}) => {
  await expect(current(page).getByRole('heading', { name: 'Restoring the Kallio Point light' })).toBeVisible()
  await presenter(page).click()
  await expect(current(page).getByRole('heading', { name: 'Why the light still matters' })).toBeVisible()
  await presenter(page).click({ button: 'right' })
  const title = current(page).getByRole('heading', { name: 'Restoring the Kallio Point light' })
  await expect(title).toBeVisible()

  const box = await title.boundingBox()
  if (!box) throw new Error('not laid out')
  await page.mouse.move(box.x + 4, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 })
  await page.mouse.up()
  expect(await page.evaluate(() => document.getSelection()?.toString())).not.toBe('')
  await expect(title).toBeVisible()
  await presenter(page).click()
  await expect(current(page).getByRole('heading', { name: 'Why the light still matters' })).toBeVisible()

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

  await page.keyboard.press('ArrowRight')
  await expect(current(page).getByText('Rebuild the landing steps')).toBeVisible()
  await expect(presenter(page)).toBeVisible()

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
