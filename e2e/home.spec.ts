import { expect, test, type Page } from '@playwright/test'

const card = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible()
})

test('a first visit has the built-in decks, and a new deck lists first and keeps its place when another opens', async ({ page }) => {
  await expect(page.locator('.deck-name')).toHaveText(['About Kelmut', 'Kallio Point light'])

  await page.getByRole('button', { name: 'New deck' }).click()
  await expect(page.locator('.thumb')).toHaveCount(1)
  const title = page.getByRole('textbox', { name: 'Deck title' })
  await title.fill('Harbour survey')
  await title.press('Enter')
  await page.getByRole('button', { name: 'Decks' }).click()
  await expect(page.locator('.deck-name')).toHaveText(['Harbour survey', 'About Kelmut', 'Kallio Point light'])
  await page.goBack()
  await expect(title).toHaveValue('Harbour survey')

  await page.getByRole('button', { name: 'Decks' }).click()
  await card(page, 'Kallio Point light').click()
  await page.getByRole('button', { name: 'Decks' }).click()
  await expect(page.locator('.deck-name')).toHaveText(['Harbour survey', 'About Kelmut', 'Kallio Point light'])
})

test('deletes decks after asking, stays empty, and sends a deleted deck home', async ({ page }) => {
  await page.getByRole('button', { name: 'New deck' }).click()
  await expect(page.locator('.thumb')).toHaveCount(1)
  const deleted = page.url()
  await page.getByRole('button', { name: 'Decks' }).click()
  await card(page, 'Untitled deck').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete “Untitled deck”?' })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  // A closed dialog leaves the accessibility tree before it leaves the page.
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('.deck-card')).toHaveCount(3)
  await card(page, 'Untitled deck').press('Delete')
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.deck-card')).toHaveCount(2)

  for (const name of ['Kallio Point light', 'About Kelmut']) {
    await card(page, name).press('Delete')
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
    await expect(page.locator('dialog')).toHaveCount(0)
  }
  await expect(page.locator('.deck-card')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible()
  await expect(page.locator('.deck-card')).toHaveCount(0)

  await page.goto(deleted)
  await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible()
  expect(new URL(page.url()).search).toBe('')
  await expect(page.locator('.deck-card')).toHaveCount(0)
})

test('the deck card grows into the slide, and shrinks back', async ({ page }) => {
  await page.evaluate(() => {
    const w = window as unknown as { morphs: string[] }
    w.morphs = []
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (update) => {
      const transition = start(update)
      void transition.ready.then(() => {
        for (const a of document.getAnimations()) {
          const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement
          if (pseudo === '::view-transition-group(deck)') w.morphs.push(pseudo)
        }
      })
      return transition
    }
  })
  const morphs = () => page.evaluate(() => (window as unknown as { morphs: string[] }).morphs.length)
  await card(page, 'Kallio Point light').click()
  await expect(page.locator('.thumb')).toHaveCount(8)
  await expect.poll(morphs).toBe(1)
  await page.getByRole('button', { name: 'Decks' }).click()
  await expect(card(page, 'Kallio Point light')).toBeVisible()
  await expect.poll(morphs).toBe(2)
})

test('a deck deleted in another tab closes there and stays deleted', async ({ page, context }) => {
  await page.getByRole('button', { name: 'New deck' }).click()
  await expect(page.locator('.thumb')).toHaveCount(1)
  const home = await context.newPage()
  await home.goto('/')
  await card(home, 'Untitled deck').press('Delete')
  await home.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible()
  await expect(page.locator('.deck-card')).toHaveCount(2)
})

test('resets to the sample decks after asking', async ({ page }) => {
  await page.getByRole('button', { name: 'New deck' }).click()
  await expect(page.locator('.thumb')).toHaveCount(1)
  await page.getByRole('button', { name: 'Decks' }).click()
  await card(page, 'Kallio Point light').press('Delete')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.deck-name')).toHaveText(['Untitled deck', 'About Kelmut'])

  await page.getByRole('button', { name: 'Reset to sample decks' }).click()
  const dialog = page.getByRole('dialog', { name: 'Reset to the sample decks?' })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('.deck-card')).toHaveCount(2)

  await page.getByRole('button', { name: 'Reset to sample decks' }).click()
  await dialog.getByRole('button', { name: 'Reset' }).click()
  await expect(page.locator('.deck-name')).toHaveText(['About Kelmut', 'Kallio Point light'])
  await page.reload()
  await expect(page.locator('.deck-name')).toHaveText(['About Kelmut', 'Kallio Point light'])
})
