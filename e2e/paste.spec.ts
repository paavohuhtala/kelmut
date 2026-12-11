import { expect, test, type Page } from '@playwright/test'
import { openSample } from './open'

const areas = (page: Page) => page.locator('.canvas-slide .slot')
const shelf = (page: Page) => page.getByRole('tabpanel', { name: 'Shelf' })

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

/** Pastes a PNG named `name`, as a screenshot tool would put it on the clipboard. */
async function pasteImage(page: Page, name: string) {
  await page.evaluate(
    ([base64, fileName]) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
      const data = new DataTransfer()
      data.items.add(new File([bytes], fileName, { type: 'image/png' }))
      const target = document.activeElement ?? document.body
      target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    },
    [PIXEL, name],
  )
}

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await expect(page.locator('.thumb')).toHaveCount(8)
})

test('fills the selected empty area', async ({ page }) => {
  await areas(page).nth(1).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Split into columns' }).click()
  await expect(areas(page).nth(2)).toBeFocused()
  await pasteImage(page, 'harbour.png')
  await expect(areas(page).nth(2).getByRole('img', { name: 'harbour' })).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(areas(page).nth(2)).toHaveAccessibleName('Empty area')
})

test('replaces the selected image and keeps the old one on the shelf', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await areas(page).nth(2).click()
  await pasteImage(page, 'harbour.png')
  await expect(areas(page).nth(2).getByRole('img', { name: 'harbour' })).toBeVisible()
  await expect(shelf(page).getByRole('button', { name: 'Lighthouse on a rocky islet at dusk' })).toBeVisible()
})

test('goes to the shelf when no area takes it', async ({ page }) => {
  await pasteImage(page, 'harbour.png')
  await expect(shelf(page).getByRole('button', { name: 'harbour' })).toBeVisible()
})
