import { expect, test, type Page } from '@playwright/test'
import { reloadWhenSaved } from './saved'
import { openSample } from './open'

const canvas = (page: Page) => page.locator('.canvas')
const area = (page: Page, index: number) => canvas(page).locator('.slot').nth(index)

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await expect(page.locator('.thumb')).toHaveCount(8)
})

test('types into a heading, keeps it, and shows it in the rail', async ({ page }) => {
  const heading = canvas(page).getByRole('heading', { name: 'Restoring the Kallio Point light' })
  await heading.click()
  await page.keyboard.press('End')
  await page.keyboard.type(' today')
  await page.keyboard.press('Escape')
  await expect(page.locator('.rail').getByText('Restoring the Kallio Point light today')).toBeVisible()
  await reloadWhenSaved(page)
  await expect(canvas(page).getByRole('heading', { name: 'Restoring the Kallio Point light today' })).toBeVisible()
})

test('Enter goes into an area and Escape comes back out', async ({ page }) => {
  await area(page, 0).focus()
  await page.keyboard.press('Enter')
  await expect(area(page, 0).locator('.ProseMirror')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(area(page, 0)).toBeFocused()
})

test('undoes typing in one step and redoes it', async ({ page }) => {
  const subtitle = canvas(page).getByText('Field report, autumn season')
  await subtitle.click()
  await page.keyboard.press('End')
  await page.keyboard.type(', 2026')
  await expect(canvas(page).getByText('Field report, autumn season, 2026')).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(canvas(page).getByText('Field report, autumn season', { exact: true })).toBeVisible()
  await page.keyboard.press('Control+Shift+z')
  await expect(canvas(page).getByText('Field report, autumn season, 2026')).toBeVisible()
})

test('fills an empty area and builds a nested list', async ({ page }) => {
  await page.getByRole('button', { name: 'New slide' }).click()
  await area(page, 0).getByRole('button', { name: 'Add heading' }).click()
  await page.keyboard.type('Agenda')
  await area(page, 1).getByRole('button', { name: 'Add text' }).click()
  await page.keyboard.type('- One')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Two')
  await page.keyboard.press('Tab')
  const lists = area(page, 1).locator('ul')
  await expect(lists).toHaveCount(2)
  await expect(lists.nth(1).getByText('Two')).toBeVisible()
  await expect(canvas(page).getByRole('heading', { name: 'Agenda' })).toBeVisible()
})

test('formats selected text from the keyboard and the format bar', async ({ page }) => {
  await canvas(page).getByText('Field report, autumn season').dblclick()
  const bar = page.getByRole('toolbar', { name: 'Text format' })
  await expect(bar).toBeVisible()
  await page.keyboard.press('Control+b')
  await expect(bar.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true')
  await expect(canvas(page).locator('strong')).toHaveCount(1)
  await bar.getByRole('button', { name: 'Italic' }).click()
  await expect(canvas(page).locator('em')).toHaveCount(1)
})

test('links selected text', async ({ page }) => {
  await canvas(page).getByText('Field report, autumn season').dblclick()
  await page.keyboard.press('Control+k')
  const address = page.getByRole('textbox', { name: 'Link address' })
  await address.fill('javascript:alert(1)')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Use a web or email address')).toBeVisible()
  await expect(canvas(page).locator('a')).toHaveCount(0)
  await address.fill('example.com')
  await page.keyboard.press('Enter')
  await expect(canvas(page).locator('a[href="https://example.com"]')).toHaveCount(1)
})

test('edits a caption', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 4' }).click()
  const caption = canvas(page).locator('figcaption').first()
  await caption.click()
  await page.keyboard.press('End')
  await page.keyboard.type(' 2026')
  await page.keyboard.press('Escape')
  await reloadWhenSaved(page)
  await page.getByRole('button', { name: 'Slide 4' }).click()
  await expect(canvas(page).getByText('March, before work started 2026')).toBeVisible()
})

async function pasteInto(page: Page, data: Record<string, string>) {
  await page.evaluate((entries) => {
    const transfer = new DataTransfer()
    for (const [type, value] of Object.entries(entries)) transfer.setData(type, value)
    document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }))
  }, data)
}

const googleDocs =
  '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">' +
  '<h2 style="font-size:20pt;color:#c00"><span style="font-family:Georgia">Plan</span></h2>' +
  '<p dir="ltr"><span style="font-weight:700">Bold</span><span>&nbsp;then </span><span style="font-family:\'Courier New\'">code</span></p>' +
  '<br><p><span style="font-style:italic">Last</span></p></b>'

test('pastes from a document as plain paragraphs in the theme', async ({ page }) => {
  await page.getByRole('button', { name: 'New slide' }).click()
  await area(page, 1).getByRole('button', { name: 'Add text' }).click()
  await pasteInto(page, { 'text/html': googleDocs, 'text/plain': 'Plan\nBold then code\nLast' })
  const text = area(page, 1).locator('.ProseMirror')
  await expect(text.locator('p')).toHaveText(['Plan', 'Bold then code', 'Last'])
  await expect(text.locator('strong')).toHaveText(['Bold'])
  await expect(text.locator('code')).toHaveText(['code'])
  await expect(text.locator('em')).toHaveText(['Last'])
  await expect(text.locator('[style], h2, span')).toHaveCount(0)
})

test('pastes several lines into a heading as one line', async ({ page }) => {
  await page.getByRole('button', { name: 'New slide' }).click()
  await area(page, 0).getByRole('button', { name: 'Add heading' }).click()
  await pasteInto(page, { 'text/html': '<p>Big</p><p>news</p>', 'text/plain': 'Big\nnews' })
  await expect(canvas(page).getByRole('heading', { name: 'Big news' })).toBeVisible()
})

test('pastes plain text lists as lists', async ({ page }) => {
  await page.getByRole('button', { name: 'New slide' }).click()
  await area(page, 1).getByRole('button', { name: 'Add text' }).click()
  await pasteInto(page, { 'text/plain': 'Bring\n- rope\n- lamp' })
  await expect(area(page, 1).locator('li')).toHaveText(['rope', 'lamp'])
})

test('shrinking keeps the theme sizes for text that fits them', async ({ page }) => {
  await page.getByRole('button', { name: 'New slide' }).click()
  await area(page, 1).getByRole('button', { name: 'Add text' }).click()
  await page.keyboard.type('Short')
  await page.getByRole('checkbox', { name: 'Shrink text to fit' }).check()
  await expect(area(page, 1).locator('.fit')).toHaveAttribute('data-fit', '0')
  await expect(area(page, 1).locator('.fit')).not.toHaveAttribute('style', /--fit/)
})

test('warns about text that does not fit, and shrinks it on request', async ({ page }) => {
  await page.getByRole('button', { name: 'New slide' }).click()
  await area(page, 1).getByRole('button', { name: 'Add text' }).click()
  await pasteInto(page, { 'text/plain': Array.from({ length: 30 }, (_, i) => `Line ${i + 1}`).join('\n') })
  const warning = area(page, 1).getByRole('status')
  await expect(warning).toHaveText("Text doesn't fitShrink to fit")
  const text = area(page, 1).locator('.fit')
  const fits = () => text.evaluate((el) => el.scrollHeight <= (el.closest('.slot')?.clientHeight ?? 0) + 1)
  expect(await fits()).toBe(false)

  const lastStep = await text.evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--fit')))
  await warning.getByRole('button', { name: 'Shrink to fit' }).click()
  await expect(warning).toHaveCount(0)
  expect(await fits()).toBe(true)
  expect(await text.evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--fit')))).toBeLessThan(lastStep)
  await expect(page.getByRole('checkbox', { name: 'Shrink text to fit' })).toBeChecked()
  await expect(page.locator('.thumb.is-current .fit')).toHaveAttribute('style', /--fit/)

  await page.getByRole('checkbox', { name: 'Shrink text to fit' }).uncheck()
  await expect(warning).toBeVisible()
})

test('still warns when even the smallest text does not fit, without offering to shrink', async ({ page }) => {
  await page.getByRole('button', { name: 'New slide' }).click()
  await area(page, 1).getByRole('button', { name: 'Add text' }).click()
  await pasteInto(page, { 'text/plain': Array.from({ length: 3000 }, (_, i) => `Line ${i + 1}`).join('\n') })
  await page.getByRole('checkbox', { name: 'Shrink text to fit' }).check()
  await expect(area(page, 1).getByRole('status')).toHaveText("Text doesn't fit")
})
