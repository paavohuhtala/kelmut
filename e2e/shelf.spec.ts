import { expect, test, type Page } from '@playwright/test'
import { areas, openSample, shelf } from './open'

const panel = (page: Page) => page.locator('.panel')

async function switchLayout(page: Page, from: string, to: string) {
  await page.getByRole('button', { name: `Layout, ${from}` }).click()
  await page.getByRole('dialog', { name: 'Layout' }).getByRole('button', { name: to, exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await openSample(page)
})

test('opens with content a new layout leaves out, and takes it back on a layout with room', async ({ page }) => {
  await switchLayout(page, 'Title', 'Section')
  const item = shelf(page).getByRole('button', { name: 'Field report, autumn season', exact: true })
  await expect(item).toBeVisible()
  await expect(shelf(page).getByText('Restoring the Kallio Point light')).toBeVisible()
  await switchLayout(page, 'Section', 'Two columns')
  await expect(item).toHaveCount(0)
  await expect(areas(page).nth(1)).toContainText('Field report, autumn season')
})

test('places from the item menu in a chosen area, swapping what was there onto the shelf', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  const image = areas(page).nth(2)
  await image.hover()
  await image.locator('.drag-handle').dragTo(panel(page))
  await shelf(page).getByRole('button', { name: 'Lighthouse on a rocky islet at dusk', exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Place' }).click()
  await expect(page.getByText('Choose an area')).toBeVisible()
  await areas(page).nth(1).click({ button: 'middle' })
  await areas(page).nth(1).click({ button: 'right' })
  await page.keyboard.press('Escape')
  await expect(areas(page).nth(1)).toHaveAccessibleName('Text area')
  await expect(page.getByText('Choose an area')).toBeVisible()
  await areas(page).nth(1).click()
  await expect(areas(page).nth(1)).toHaveAccessibleName('Image area')
  await expect(areas(page).nth(1)).toBeFocused()
  await expect(page.getByText('Choose an area')).toHaveCount(0)
  await expect(shelf(page).getByRole('button', { name: 'Small craft still navigate by it after dark', exact: true })).toBeVisible()
})

test('places by keyboard, and Escape cancels', async ({ page }) => {
  await switchLayout(page, 'Title', 'Section')
  const item = shelf(page).getByRole('button', { name: 'Field report, autumn season', exact: true })
  await item.focus()
  await page.keyboard.press('Shift+F10')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(page.getByText('Choose an area')).toHaveCount(0)
  await item.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Place' }).click()
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await areas(page).nth(1).focus()
  await page.keyboard.press('Enter')
  await expect(item).toHaveCount(0)
  await expect(areas(page).nth(1)).toContainText('Field report, autumn season')
})

test('selects items, adds to the selection with Ctrl, and deletes the selection', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 4' }).click()
  for (const n of [1, 2]) {
    await areas(page).nth(n).hover()
    await areas(page).nth(n).locator('.drag-handle').dragTo(panel(page))
  }
  const [first, second] = [shelf(page).locator('.shelf-item').nth(0), shelf(page).locator('.shelf-item').nth(1)]
  await first.click()
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await second.click({ modifiers: ['Control'] })
  await expect(shelf(page).locator('.shelf-item[aria-pressed="true"]')).toHaveCount(2)
  await page.keyboard.press('Delete')
  await expect(shelf(page).locator('.shelf-item')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(shelf(page).locator('.shelf-item')).toHaveCount(2)
})

test('shelves an area by dragging its handle, and drags it back', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  const image = areas(page).nth(2)
  await image.hover()
  await image.locator('.drag-handle').dragTo(panel(page))
  await expect(image).toHaveAccessibleName('Empty area')
  const item = shelf(page).getByRole('button', { name: 'Lighthouse on a rocky islet at dusk', exact: true })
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
    .getByRole('button', { name: /^Lighthouse/ })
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
  await shelf(page)
    .getByRole('button', { name: /^Delete / })
    .click()
  await expect(shelf(page).locator('.shelf-item')).toHaveCount(0)
  expect(await slideTop()).toBe(withItem)
})

test('the drag handle sits in the top-right corner, and hides while typing', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2', exact: true }).click()
  const area = areas(page).nth(1)
  const handle = area.locator('.drag-handle')
  await area.hover()
  await expect(handle).toBeVisible()
  const [box, handleBox] = await Promise.all([area.boundingBox(), handle.boundingBox()])
  expect(handleBox && box && box.x + box.width - (handleBox.x + handleBox.width)).toBeLessThan(10)
  await area.getByText('Small craft still navigate by it after dark').click()
  await expect(handle).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(handle).toBeVisible()
})
