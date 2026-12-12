import { expect, test, type Page } from '@playwright/test'
import { openSample } from './open'
import { whenSaved } from './saved'

const audience = (page: Page) => page.locator('.presenter .slide')

async function openFromMenu(page: Page, item: string) {
  await page.getByRole('button', { name: 'More ways to present' }).click()
  const opening = page.waitForEvent('popup')
  await page.getByRole('menuitem', { name: item }).click()
  const view = await opening
  await expect(view.getByText(/Slide \d+ of \d+/)).toBeVisible()
  return view
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openSample(page)
  await page.getByRole('tab', { name: 'Speaker notes' }).click()
  await page.getByRole('textbox', { name: 'Speaker notes' }).fill('Thank the volunteers')
  await page.getByRole('button', { name: 'Slide 1' }).click()
  await whenSaved(page)
})

test('presents with the presenter view, and either window moves both', async ({ page }) => {
  const view = await openFromMenu(page, 'Present with presenter view')
  await expect(audience(page).getByRole('heading', { name: 'Restoring the Kallio Point light' })).toBeVisible()
  await expect(view.getByText('Slide 1 of 8')).toBeVisible()
  await expect(view.getByRole('region', { name: 'Speaker notes' })).toHaveText('Thank the volunteers')

  await view.keyboard.press('ArrowRight')
  await expect(audience(page).getByRole('heading', { name: 'Why the light still matters' })).toBeVisible()
  await expect(view.getByText('Slide 2 of 8')).toBeVisible()
  await expect(view.getByText('No notes for this slide')).toBeVisible()

  await page.keyboard.press('ArrowLeft')
  await expect(view.getByText('Slide 1 of 8')).toBeVisible()

  // The window closes while the key press is still being reported, which ends the press with an error.
  await Promise.all([view.waitForEvent('close'), view.keyboard.press('Escape').catch(() => {})])
  await expect(page.locator('.presenter')).toBeHidden()
})

test('ending the presentation closes the presenter view', async ({ page }) => {
  const view = await openFromMenu(page, 'Present with presenter view')
  const closing = view.waitForEvent('close')
  await page.keyboard.press('Escape')
  await closing
})

test('opens the presenter view on its own', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  const view = await openFromMenu(page, 'Open presenter view')
  await expect(page.locator('.presenter')).toBeHidden()
  await expect(view.getByText('Slide 2 of 8')).toBeVisible()
  await view.getByRole('button', { name: 'Next' }).click()
  await expect(view.getByText('Slide 3 of 8')).toBeVisible()
  // As with Escape, the window can close before the click finishes reporting.
  await Promise.all([
    view.waitForEvent('close'),
    view
      .getByRole('button', { name: 'End' })
      .click()
      .catch(() => {}),
  ])
})

test('presents without full screen', async ({ page }) => {
  await page.getByRole('button', { name: 'More ways to present' }).click()
  await page.getByRole('menuitem', { name: 'Present without full screen' }).click()
  await expect(audience(page).getByRole('heading', { name: 'Restoring the Kallio Point light' })).toBeVisible()
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull()
  await page.keyboard.press('ArrowRight')
  await expect(audience(page).getByRole('heading', { name: 'Why the light still matters' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.presenter')).toBeHidden()
})

test('shows what the next press does', async ({ page }) => {
  const view = await openFromMenu(page, 'Open presenter view')
  const next = view.getByRole('region', { name: 'Next' })
  await expect(next.getByRole('heading', { name: 'Why the light still matters' })).toBeVisible()
  await view.keyboard.press('End')
  await expect(next).toContainText('End of presentation')
  await view.keyboard.press('ArrowLeft')
  await expect(next).toContainText('Rebuild the landing steps')
  await expect(next).toContainText('1 until next slide')
})

test('times the presentation against a target', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-12T09:00:00') })
  const view = await openFromMenu(page, 'Open presenter view')
  // Time stands still from here, so each check sees exactly the time the test let pass.
  await view.clock.pauseAt(new Date('2026-12-12T09:01:00'))
  const times = view.locator('.presenter-view-times')
  await expect(times).toContainText('00:00')
  await expect(times).toContainText('7 slides left')
  await view.clock.runFor(5000)
  await expect(times).toContainText('00:00')

  await view.keyboard.press('ArrowRight')
  await view.clock.runFor(65_000)
  await expect(times).toContainText('01:05')
  await expect(times).toContainText('6 slides left')

  await view.getByRole('button', { name: 'Pause timer' }).click()
  await view.clock.runFor(10_000)
  await expect(times).toContainText('01:05')

  await view.getByRole('button', { name: 'Set target' }).click()
  await view.getByRole('spinbutton', { name: 'Target time in minutes' }).fill('20')
  await view.keyboard.press('Enter')
  await expect(times).toContainText('18:55 left')

  await view.getByRole('button', { name: 'Reset timer' }).click()
  await view.getByRole('button', { name: 'Start timer' }).click()
  await view.clock.runFor(2000)
  await expect(times).toContainText('00:02')
  await expect(times).toContainText('19:58 left')
})

test('jumps to any slide from the slide list, hidden ones included', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await page.getByRole('checkbox', { name: 'Hide slide' }).check()
  await page.getByRole('button', { name: 'Slide 1' }).click()
  await whenSaved(page)
  const view = await openFromMenu(page, 'Present with presenter view')

  await view.keyboard.press('ArrowRight')
  await expect(view.getByText('Slide 3 of 8')).toBeVisible()

  await view.getByRole('button', { name: 'Slides' }).click()
  const grid = view.getByRole('dialog', { name: 'Slides' })
  await view.keyboard.press('Escape')
  await expect(grid).toBeHidden()
  await expect(page.locator('.presenter')).toBeVisible()

  await view.getByRole('button', { name: 'Slides' }).click()
  await grid.getByRole('button', { name: 'Slide 2, hidden' }).click()
  await expect(grid).toBeHidden()
  await expect(view.getByText('Slide 2 of 8')).toBeVisible()
  await expect(audience(page).getByRole('heading', { name: 'Why the light still matters' })).toBeVisible()

  await view.keyboard.press('ArrowRight')
  await expect(view.getByText('Slide 3 of 8')).toBeVisible()
})

test('jumps to a typed slide number in either window', async ({ page }) => {
  const view = await openFromMenu(page, 'Present with presenter view')
  const panel = view.locator('.presenter-view-next')
  await view.keyboard.type('12')
  await expect(panel.locator('#presenter-view-next')).toHaveText('No slide 12')
  await view.keyboard.press('Backspace')
  await expect(panel.locator('#presenter-view-next')).toHaveText('Go to slide 1')
  await view.keyboard.press('Escape')
  await expect(panel.locator('#presenter-view-next')).toHaveText('Next')
  await expect(page.locator('.presenter')).toBeVisible()

  await page.keyboard.type('3')
  await expect(panel.locator('#presenter-view-next')).toHaveText('Go to slide 3')
  await page.keyboard.press('Backspace')
  await expect(panel.locator('#presenter-view-next')).toHaveText('Next')

  await view.keyboard.type('2')
  await view.keyboard.press('Enter')
  await expect(audience(page).getByRole('heading', { name: 'Why the light still matters' })).toBeVisible()
  await page.keyboard.type('1')
  await page.keyboard.press('Enter')
  await expect(view.getByText('Slide 1 of 8')).toBeVisible()
})

test('blanks the audience screen from either window, and a step brings it back', async ({ page }) => {
  const view = await openFromMenu(page, 'Present with presenter view')
  const cover = page.locator('.presenter-blank')
  const notice = view.getByRole('status')

  await view.keyboard.press('b')
  await expect(cover).toHaveClass(/is-black/)
  await expect(notice).toContainText('Audience screen is black')
  await view.keyboard.press('ArrowRight')
  await expect(cover).not.toHaveClass(/is-black/)
  await expect(notice).toBeHidden()
  await expect(view.getByText('Slide 1 of 8')).toBeVisible()

  await page.keyboard.press('w')
  await expect(notice).toContainText('Audience screen is white')
  await view.getByRole('button', { name: 'Show' }).click()
  await expect(cover).not.toHaveClass(/is-white/)

  await view.getByRole('button', { name: 'Blank' }).click()
  await expect(cover).toHaveClass(/is-black/)
  await page.keyboard.press('b')
  await expect(notice).toBeHidden()
})

test('clicker keys keep working after clicking a button in the presenter view', async ({ page }) => {
  const view = await openFromMenu(page, 'Open presenter view')
  await view.getByRole('button', { name: 'Next' }).click()
  await expect(view.getByText('Slide 2 of 8')).toBeVisible()
  await view.keyboard.press('PageDown')
  await expect(view.getByText('Slide 3 of 8')).toBeVisible()
})

test('the presenter view follows edits made in the editor during the talk', async ({ page }) => {
  const view = await openFromMenu(page, 'Open presenter view')
  await page.getByRole('textbox', { name: 'Speaker notes' }).fill('Thank the volunteers and the harbour master')
  await page.getByRole('textbox', { name: 'Speaker notes' }).blur()
  await expect(view.getByRole('region', { name: 'Speaker notes' })).toHaveText('Thank the volunteers and the harbour master')

  await page.getByRole('button', { name: 'Slide 1', exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete slide' }).click()
  await expect(view.getByText('Slide 1 of 7')).toBeVisible()
  await expect(view.getByText('No notes for this slide')).toBeVisible()
})
