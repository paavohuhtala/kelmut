import { expect, test, type Page } from '@playwright/test'
import { openSample } from './open'

const imageArea = (page: Page) => page.locator('.canvas-slide .slot.k-image')
const image = (page: Page) => imageArea(page).locator('img')
const cropValue = (page: Page, name: 'x' | 'y' | 'zoom') =>
  image(page).evaluate((img, prop) => Number(img.style.getPropertyValue(`--${prop}`)), name)
const toolbar = (page: Page) => imageArea(page).locator('.crop-toolbar')

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await expect(image(page)).toBeVisible()
})

test('crops by dragging and zooming, as one undo step', async ({ page }) => {
  await imageArea(page).dblclick()
  await expect(toolbar(page)).toBeVisible()
  await toolbar(page).getByRole('slider', { name: 'Zoom' }).fill('2')
  expect(await cropValue(page, 'zoom')).toBeCloseTo(2)

  const box = await imageArea(page).boundingBox()
  if (!box) throw new Error('No image area')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 400, box.y + box.height / 3 + 400, { steps: 5 })
  await page.mouse.up()
  // Dragging right and down shows more of the image's top left.
  expect(await cropValue(page, 'x')).toBeLessThan(0.5)
  expect(await cropValue(page, 'y')).toBeLessThan(0.5)

  await toolbar(page).getByRole('button', { name: 'Done' }).click()
  await expect(toolbar(page)).toHaveCount(0)
  expect(await cropValue(page, 'zoom')).toBeCloseTo(2)
  await page.keyboard.press('Control+z')
  await expect.poll(() => cropValue(page, 'zoom')).toBe(1)
  expect(await cropValue(page, 'x')).toBe(0.5)
})

test('shows the whole image at the lowest zoom, and resets', async ({ page }) => {
  await imageArea(page).dblclick()
  await toolbar(page).getByRole('slider', { name: 'Zoom' }).fill('0')
  const fits = await image(page).evaluate((img) => {
    const frame = img.closest('.b-image-frame')?.getBoundingClientRect()
    const r = img.getBoundingClientRect()
    return !!frame && r.width <= frame.width + 1 && r.height <= frame.height + 1
  })
  expect(fits).toBe(true)
  await toolbar(page).getByRole('button', { name: 'Reset' }).click()
  expect(await cropValue(page, 'zoom')).toBe(1)
})

test('zooms with the wheel, and opens and closes from the keyboard', async ({ page }) => {
  await imageArea(page).click()
  await page.keyboard.press('Enter')
  await expect(toolbar(page)).toBeVisible()
  const box = await imageArea(page).boundingBox()
  if (!box) throw new Error('No image area')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, -300)
  await expect.poll(() => cropValue(page, 'zoom')).toBeGreaterThan(1.2)
  await page.keyboard.press('Escape')
  await expect(toolbar(page)).toHaveCount(0)
  await expect(imageArea(page)).toBeFocused()
  expect(await cropValue(page, 'zoom')).toBeGreaterThan(1.2)
})

test('previews the crop in the settings and opens crop mode from it', async ({ page }) => {
  await imageArea(page).click()
  const preview = page.getByRole('complementary', { name: 'Settings' }).getByRole('button', { name: 'Crop image' })
  const shown = () =>
    preview.locator('.crop-preview-window').evaluate((el) => (el as HTMLElement).style.width + ' ' + (el as HTMLElement).style.height)
  const before = await shown()
  await preview.click()
  await toolbar(page).getByRole('slider', { name: 'Zoom' }).fill('2')
  await toolbar(page).getByRole('button', { name: 'Done' }).click()
  await expect.poll(shown).not.toBe(before)
})
