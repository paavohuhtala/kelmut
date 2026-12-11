import { expect, test, type Page } from '@playwright/test'

const areas = (page: Page) => page.locator('.canvas-slide .slot')
const panel = (page: Page) => page.locator('.panel')
const shelf = (page: Page) => page.getByRole('tabpanel', { name: 'Shelf' })

async function switchLayout(page: Page, from: string, to: string) {
  await page.getByRole('button', { name: `Layout, ${from}` }).click()
  await page.getByRole('dialog', { name: 'Layout' }).getByRole('button', { name: to, exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.thumb')).toHaveCount(8)
})

test('opens with content a new layout leaves out, and places it back by keyboard', async ({ page }) => {
  await switchLayout(page, 'Title', 'Section')
  const item = shelf(page).getByRole('button', { name: 'Place Field report, autumn season' })
  await expect(item).toBeVisible()
  await expect(shelf(page).getByText('Restoring the Kallio Point light')).toBeVisible()
  await switchLayout(page, 'Section', 'Two columns')
  await expect(item).toHaveCount(0)
  await expect(areas(page).nth(1)).toContainText('Field report, autumn season')
})

test('places a shelved item in the selected area, swapping what was there onto the shelf', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  const image = areas(page).nth(2)
  await image.hover()
  await image.locator('.drag-handle').dragTo(panel(page))
  await areas(page).nth(1).click()
  await shelf(page).getByRole('button', { name: 'Place Lighthouse on a rocky islet at dusk' }).click()
  await expect(areas(page).nth(1)).toHaveAccessibleName('Image area')
  await expect(shelf(page).getByRole('button', { name: 'Place Small craft still navigate by it after dark' })).toBeVisible()
})

test('shelves an area by dragging its handle, and drags it back', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  const image = areas(page).nth(2)
  await image.hover()
  await image.locator('.drag-handle').dragTo(panel(page))
  await expect(image).toHaveAccessibleName('Empty area')
  const item = shelf(page).getByRole('button', { name: 'Place Lighthouse on a rocky islet at dusk' })
  await expect(item).toBeVisible()
  await item.dragTo(image)
  await expect(image).toHaveAccessibleName('Image area')
  await expect(item).toHaveCount(0)
})

test('swaps two areas by dragging', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 4' }).click()
  const [left, right] = [areas(page).nth(1), areas(page).nth(2)]
  await expect(left.locator('img')).toHaveAttribute('alt', 'Weathered tower before restoration')
  await left.hover()
  await left.locator('.drag-handle').dragTo(right)
  await expect(left.locator('img')).toHaveAttribute('alt', 'Freshly painted tower after restoration')
  await expect(right.locator('img')).toHaveAttribute('alt', 'Weathered tower before restoration')
})

test('drops a shelved item on a slide in the rail', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  const image = areas(page).nth(2)
  await image.hover()
  await image.locator('.drag-handle').dragTo(panel(page))
  await page.getByRole('button', { name: 'New slide' }).click()
  await shelf(page)
    .getByRole('button', { name: /^Place Lighthouse/ })
    .dragTo(page.getByRole('button', { name: 'Slide 2' }))
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await expect(areas(page).nth(2)).toHaveAccessibleName('Image area')
})

test('deletes a shelved item without moving the slide', async ({ page }) => {
  await switchLayout(page, 'Title', 'Section')
  const slideTop = async () => (await page.locator('.canvas-slide').boundingBox())?.y
  const withItem = await slideTop()
  const card = await shelf(page).locator('.shelf-card').boundingBox()
  const box = await panel(page).boundingBox()
  expect(card && box && card.y + card.height).toBeLessThanOrEqual((box?.y ?? 0) + (box?.height ?? 0))
  await shelf(page).getByRole('button', { name: 'Delete' }).click()
  await expect(shelf(page).getByRole('button', { name: /^Place / })).toHaveCount(0)
  expect(await slideTop()).toBe(withItem)
})
