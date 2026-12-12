import { expect, test, type Page } from '@playwright/test'
import { openSample } from './open'
import { pasteImage } from './pasteImage'

async function setZoom(page: Page, slide: string, zoom: string) {
  await page.getByRole('button', { name: slide }).click()
  const area = page.locator('.canvas-slide .slot.k-image')
  await area.dblclick()
  await area.getByRole('slider', { name: 'Zoom' }).fill(zoom)
  await area.getByRole('button', { name: 'Done' }).click()
}

type Probe = { shown?: string; settled?: boolean }

/** Records which snapshot of the moving image shows in each transition: the old slide's or the new one's. */
async function probeTransitions(page: Page) {
  await page.evaluate(() => {
    const probe = window as unknown as Probe
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (update) => {
      const transition = start(update)
      probe.settled = false
      // The presenter hides the smaller picture once the transition is ready, after this handler, so look a task later.
      void transition.ready.then(() =>
        setTimeout(() => {
          const hidden = document
            .getAnimations()
            .map((a) => (a.effect as KeyframeEffect).pseudoElement ?? '')
            .find((pseudo) => !pseudo.startsWith('::view-transition-group') && pseudo.endsWith('-picture)'))
          probe.shown = !hidden ? 'none' : hidden.startsWith('::view-transition-new') ? 'old' : 'new'
        }),
      )
      void transition.finished.finally(() => (probe.settled = true))
      return transition
    }
  })
}

async function shownSnapshot(page: Page, key: string) {
  await page.evaluate(() => delete (window as unknown as Probe).shown)
  await page.keyboard.press(key)
  const shown = await page.waitForFunction(() => (window as unknown as Probe).shown).then((h) => h.jsonValue())
  await page.waitForFunction(() => (window as unknown as Probe).settled)
  return shown
}

test.beforeEach(async ({ page }) => {
  await openSample(page)
  await page.getByRole('button', { name: 'Slide 2' }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Duplicate slide' }).click()
  await setZoom(page, 'Slide 3', '2.5')
})

test('a crop change keeps the larger picture in front, so it never blurs', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox', 'Firefox has no nested view transition groups, so it crossfades the crops instead')
  await page.getByRole('button', { name: 'Slide 2' }).click()
  await page.getByRole('button', { name: 'Present', exact: true }).click()
  await expect(page.locator('.presenter')).toBeVisible()
  await probeTransitions(page)
  expect(await shownSnapshot(page, 'ArrowRight')).toBe('new')
  expect(await shownSnapshot(page, 'ArrowLeft')).toBe('old')
})

test('a stored image is on the next slide, in its crop, when the move starts', async ({ page }) => {
  await page.getByRole('button', { name: 'New slide' }).click()
  await page.locator('.canvas-slide .slot').nth(1).click()
  await pasteImage(page, 'square')
  await expect(page.locator('.canvas-slide .slot.k-image')).toHaveCount(1)
  const original = (await page.locator('.thumb.is-current').getAttribute('aria-label')) ?? ''
  await page.locator('.thumb.is-current').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Duplicate slide' }).click()
  await page.getByRole('button', { name: original, exact: true }).click()
  await page.getByRole('button', { name: 'Present', exact: true }).click()
  await expect(page.locator('.presenter .b-image-frame img')).toHaveCount(1)
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (update) => {
      const transition = start(update)
      void transition.ready.then(() => {
        const images = [...document.querySelectorAll<HTMLElement>('.presenter .b-image-frame img')]
        ;(window as unknown as { ratios: string[] }).ratios = images.map((img) => img.style.getPropertyValue('--ratio'))
      })
      return transition
    }
  })
  await page.keyboard.press('ArrowRight')
  const ratios = await page.waitForFunction(() => (window as unknown as { ratios?: string[] }).ratios).then((h) => h.jsonValue())
  expect(ratios).toEqual(['1'])
})

test('the image stays cropped the moment the move ends', async ({ page }) => {
  await page.getByRole('button', { name: 'Slide 3' }).click()
  await page.getByRole('button', { name: 'Present', exact: true }).click()
  await expect(page.locator('.presenter .b-image-frame')).toHaveCount(1)
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (update) => {
      const transition = start(update)
      void transition.finished.then(() => {
        const frames = [...document.querySelectorAll('.presenter .b-image-frame')]
        ;(window as unknown as { overflow: string[] }).overflow = frames.map((f) => getComputedStyle(f).overflow)
      })
      return transition
    }
  })
  await page.keyboard.press('ArrowLeft')
  const overflow = await page.waitForFunction(() => (window as unknown as { overflow?: string[] }).overflow).then((h) => h.jsonValue())
  expect(overflow).toEqual(['hidden'])
})
