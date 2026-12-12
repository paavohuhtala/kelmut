import { expect, test, type Page } from '@playwright/test'
import { areas, openSample } from './open'

const layoutButton = (page: Page) => page.getByRole('button', { name: /^Layout, / })

async function clickIn(page: Page, index: number, fx: number, fy: number) {
  const box = await areas(page).nth(index).boundingBox()
  if (!box) throw new Error('area not laid out')
  await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy)
  await page.mouse.down()
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await page.getByRole('button', { name: 'Slide 2' }).click()
})

test('cuts an area in two at a snapped ratio, undoes it, then Delete empties an area and removes it', async ({ page }) => {
  await page.keyboard.press('s')
  await expect(page.getByRole('button', { name: 'Split' })).toHaveAttribute('aria-pressed', 'true')
  // Near the top edge of the image, a third of the way across: a cut running top to bottom.
  await clickIn(page, 2, 0.34, 0.08)
  await expect(areas(page)).toHaveCount(4)
  await expect(areas(page).nth(3)).toHaveClass(/is-selected/)
  await expect(layoutButton(page)).toHaveAccessibleName('Layout, Custom')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Split' })).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Control+z')
  await expect(areas(page)).toHaveCount(3)
  await expect(layoutButton(page)).toHaveAccessibleName('Layout, Side by side')

  await areas(page).nth(2).focus()
  await page.keyboard.press('Delete')
  await expect(areas(page).nth(2)).toHaveAccessibleName('Empty area')
  await page.keyboard.press('Delete')
  await expect(areas(page)).toHaveCount(2)
})

test('steps a divider with arrow keys, drags and snaps it, and keeps the layout when a drag ends where it started', async ({ page }) => {
  const divider = page.locator('.canvas-slide').getByRole('separator', { name: 'Resize areas' })
  const image = areas(page).nth(2)
  await divider.focus()
  await expect(divider).toHaveAttribute('aria-valuetext', '1/2')
  const before = (await image.boundingBox())?.width ?? 0
  await page.keyboard.press('ArrowRight')
  await expect(divider).toHaveAttribute('aria-valuetext', '2/3')
  await expect.poll(async () => (await image.boundingBox())?.width ?? 0).toBeLessThan(before)

  const slide = await page.locator('.canvas-slide .slide').boundingBox()
  if (!slide) throw new Error('not laid out')
  const dragDividerTo = async (x: number) => {
    const handle = await divider.boundingBox()
    if (!handle) throw new Error('not laid out')
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
    await page.mouse.down()
    await page.mouse.move(x, handle.y + handle.height / 2, { steps: 5 })
  }
  await dragDividerTo(slide.x + slide.width * 0.27)
  await expect(page.locator('.divider-label')).toHaveText('1/4')
  await page.mouse.up()
  await expect(divider).toHaveAttribute('aria-valuetext', '1/4')

  await dragDividerTo(slide.x + 4)
  await page.mouse.up()
  await expect(divider).toHaveAttribute('aria-valuetext', '1/4')
  await expect.poll(async () => ((await image.boundingBox())?.width ?? 0) / slide.width).toBeGreaterThan(0.6)
})
