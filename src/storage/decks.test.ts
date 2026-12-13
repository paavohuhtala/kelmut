import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { strToU8, zipSync } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { imageBlock } from '../model/blocks'
import { blankDeck, slideFromLayout } from '../model/ops'

// Each test starts with no stored data and fresh modules, as on a first visit.
async function freshStorage() {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
  const stored = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  })
  vi.resetModules()
  return { decks: await import('./decks'), assets: await import('./assets'), files: await import('./deckFile') }
}

let storage: Awaited<ReturnType<typeof freshStorage>>
beforeEach(async () => {
  storage = await freshStorage()
})

describe('decks', () => {
  it('starts with the built-in decks once, about Kelmut first, and stays empty once every deck is deleted', async () => {
    const first = await storage.decks.listDecks()
    expect(first.map((entry) => entry.title)).toEqual(['About Kelmut', 'Kallio Point light'])
    for (const entry of first) await storage.decks.deleteDeck(entry)
    vi.resetModules()
    const { listDecks } = await import('./decks')
    expect(await listDecks()).toEqual([])
  })

  it('resets to the built-in decks, deleting every other deck and stored image', async () => {
    const own = await storage.decks.createDeck(blankDeck())
    await storage.assets.putAsset(new Blob(['picture'], { type: 'image/png' }))
    const reset = await storage.decks.resetDecks()
    expect(reset.map((entry) => entry.title)).toEqual(['About Kelmut', 'Kallio Point light'])
    expect(await storage.decks.getDeck(own.id)).toBeUndefined()
    expect(await storage.assets.storedAssets()).toEqual([])
  })

  it("doesn't bring back a deck deleted while it was open", async () => {
    const entry = await storage.decks.createDeck(blankDeck())
    await storage.decks.deleteDeck(entry)
    await storage.decks.updateEntry({ ...entry, title: 'Edited elsewhere' })
    expect(await storage.decks.getDeck(entry.id)).toBeUndefined()
  })

  it('refuses a damaged deck file and keeps nothing of it', async () => {
    await storage.decks.listDecks()
    const before = await indexedDB.databases()
    const file = zipSync({
      'manifest.json': strToU8(JSON.stringify({ format: 'kelmut-deck', version: 1, assets: {} })),
      'deck.json': strToU8('{"slides": 4'),
      'deck.yjs': new Uint8Array(),
    })
    await expect(storage.decks.importDeck(new Blob([file]))).rejects.toBeInstanceOf(storage.files.DeckFileError)
    const garbled = zipSync({
      'manifest.json': strToU8(JSON.stringify({ format: 'kelmut-deck', version: 1, assets: {} })),
      'deck.json': strToU8('{}'),
      'deck.yjs': new Uint8Array([1, 2, 3, 4, 5]),
    })
    await expect(storage.decks.importDeck(new Blob([garbled]))).rejects.toBeInstanceOf(storage.files.DeckFileError)
    expect(await indexedDB.databases()).toEqual(before)
  })
})

describe('unused images', () => {
  it('deletes an image no deck has used for a day', async () => {
    const used = await storage.assets.putAsset(new Blob(['kept'], { type: 'image/png' }))
    const unused = await storage.assets.putAsset(new Blob(['dropped'], { type: 'image/png' }))
    const deck = { ...blankDeck(), slides: [slideFromLayout('title', [imageBlock(used, 'Kept')])] }
    await storage.decks.createDeck(deck)
    const now = Date.now()
    await storage.decks.deleteUnusedImages(now)
    expect(await storage.assets.storedAssets()).toContain(unused)
    await storage.decks.deleteUnusedImages(now + 25 * 60 * 60 * 1000)
    expect(await storage.assets.storedAssets()).toEqual([used])
  })
})
