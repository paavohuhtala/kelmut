import { expect, test, type Page } from '@playwright/test'

const card = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible()
})

test('a first visit has the sample deck', async ({ page }) => {
  await expect(page.locator('.deck-card')).toHaveCount(1)
  await expect(card(page, 'Kallio Point light')).toBeVisible()
})

test('creates a deck, names it, and lists it first', async ({ page }) => {
  await page.getByRole('button', { name: 'New deck' }).click()
  await expect(page.locator('.thumb')).toHaveCount(1)
  const title = page.getByRole('textbox', { name: 'Deck title' })
  await title.fill('Harbour survey')
  await title.press('Enter')
  await page.getByRole('button', { name: 'Decks' }).click()
  await expect(page.locator('.deck-name')).toHaveText(['Harbour survey', 'Kallio Point light'])
  await page.goBack()
  await expect(page.getByRole('textbox', { name: 'Deck title' })).toHaveValue('Harbour survey')
})

test('opening a deck leaves its place in the list alone', async ({ page }) => {
  await page.getByRole('button', { name: 'New deck' }).click()
  await page.getByRole('button', { name: 'Decks' }).click()
  await card(page, 'Kallio Point light').click()
  await page.getByRole('button', { name: 'Decks' }).click()
  await expect(page.locator('.deck-name')).toHaveText(['Untitled deck', 'Kallio Point light'])
})

test('deletes a deck after asking', async ({ page }) => {
  await page.getByRole('button', { name: 'New deck' }).click()
  await page.getByRole('button', { name: 'Decks' }).click()
  await card(page, 'Untitled deck').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete “Untitled deck”?' })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  // A closed dialog leaves the accessibility tree before it leaves the page.
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('.deck-card')).toHaveCount(2)
  await card(page, 'Untitled deck').press('Delete')
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.deck-card')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.deck-card')).toHaveCount(1)
})

test('a deck that no longer exists goes home', async ({ page }) => {
  await page.goto('/?deck=missing')
  await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible()
  expect(new URL(page.url()).search).toBe('')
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
  await expect(page.locator('.deck-card')).toHaveCount(1)
})

test('stays empty once every deck is deleted', async ({ page }) => {
  await card(page, 'Kallio Point light').press('Delete')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.deck-card')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible()
  await expect(page.locator('.deck-card')).toHaveCount(0)
})
