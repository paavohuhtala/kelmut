import { writeFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { openSample } from './open'
import { pasteImage } from './pasteImage'

test('exports a deck and imports it in another browser, images included', async ({ page, browser }, testInfo) => {
  await openSample(page)
  await pasteImage(page, 'harbour')
  await expect(page.locator('.panel').getByRole('button', { name: 'harbour', exact: true })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export' }).click()
  const file = testInfo.outputPath('deck.kelmut')
  await (await download).saveAs(file)
  expect((await download).suggestedFilename()).toBe('Kallio Point light.kelmut')

  const other = await browser.newContext()
  const fresh = await other.newPage()
  await fresh.goto('/')
  await expect(fresh.locator('.deck-card')).toHaveCount(1)
  await fresh.getByLabel('Import decks').setInputFiles(file)
  await expect(fresh.locator('.deck-card')).toHaveCount(2)
  await fresh.locator('.deck-card').first().click()
  await expect(fresh.locator('.thumb')).toHaveCount(8)
  await fresh.getByRole('tab', { name: 'Shelf' }).click()
  const image = fresh.locator('.panel img')
  await expect(image).toHaveCount(1)
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1)
  await other.close()
})

test('says when a file is not a deck', async ({ page }, testInfo) => {
  await page.goto('/')
  const file = testInfo.outputPath('notes.kelmut')
  await writeFile(file, 'just some notes')
  await page.getByLabel('Import decks').setInputFiles(file)
  await expect(page.getByRole('alert')).toHaveText(
    'Couldn’t open “notes.kelmut”. Choose a .kelmut file exported from Kelmut.'.replace('’', "'"),
  )
  await expect(page.locator('.deck-card')).toHaveCount(1)
})
