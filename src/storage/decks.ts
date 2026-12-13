import { IndexeddbPersistence } from 'y-indexeddb'
import * as Y from 'yjs'
import { newId } from '../model/ids'
import { introDeck } from '../model/introDeck'
import { sampleDeck } from '../model/sample'
import type { Deck, Slide, ThemeId } from '../model/types'
import { DeckStore } from '../store/deckStore'
import { deleteAssets, getAsset, isAssetRef, putAsset, storedAssets } from './assets'
import { DeckFileError, imageSources, packDeck, unpackDeck, type DeckFile } from './deckFile'
import { objectStore } from './idb'

/** What the home screen shows of a deck without opening it, and the stored images it uses. */
export type DeckEntry = {
  id: string
  docName: string
  title: string
  theme: ThemeId
  cover: Slide | null
  updated: number
  images: string[]
}

// The deck from before there were several. Its document keeps its name, so nothing moves.
const LEGACY_DOC = 'kelmut-deck'
const entries = objectStore('kelmut-decks', 'decks', { keyPath: 'id' })

export const entryOf = (id: string, docName: string, deck: Deck, updated = Date.now()): DeckEntry => ({
  id,
  docName,
  title: deck.title,
  theme: deck.theme,
  cover: deck.slides[0] ?? null,
  updated,
  images: [...imageSources(deck)].filter(isAssetRef),
})

/** Opens a deck's document, hands it to `work`, and closes it once IndexedDB has every change. */
async function withDocument<T>(docName: string, work: (store: DeckStore) => T) {
  const store = new DeckStore()
  const persistence = new IndexeddbPersistence(docName, store.doc)
  await persistence.whenSynced
  store.markLoaded()
  const result = work(store)
  await persistence.destroy()
  return result
}

// A deck made while the first visit's decks are still being made would end up behind it.
export async function createDeck(deck: Deck): Promise<DeckEntry> {
  await ensureDecks()
  return addDeck(deck)
}

async function addDeck(deck: Deck, updated?: number): Promise<DeckEntry> {
  const id = newId('deck')
  const docName = `kelmut-deck-${id}`
  await withDocument(docName, (store) => store.seed(deck))
  const entry = entryOf(id, docName, deck, updated)
  await saveEntry(entry)
  return entry
}

const saveEntry = (entry: DeckEntry) => entries.run('readwrite', (s) => s.put(entry))

/** Updates a deck's entry, unless the deck was deleted meanwhile, such as in another tab. */
export const updateEntry = (entry: DeckEntry) =>
  entries.run('readwrite', (s) => {
    const existing = s.getKey(entry.id)
    existing.addEventListener('success', () => existing.result !== undefined && s.put(entry))
  })

const deletions = 'kelmut-deleted-decks'

/** Removes the deck from the list at once. Its document goes after, since another tab may still have it open. */
export async function deleteDeck(entry: DeckEntry) {
  await entries.run('readwrite', (s) => s.delete(entry.id))
  const channel = new BroadcastChannel(deletions)
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a BroadcastChannel has no target origin
  channel.postMessage(entry.id)
  channel.close()
  indexedDB.deleteDatabase(entry.docName)
}

/** Calls `onDeleted` when another tab deletes the deck. Returns a function that stops listening. */
export function watchDeletion(id: string, onDeleted: () => void) {
  const channel = new BroadcastChannel(deletions)
  channel.addEventListener('message', (e) => e.data === id && onDeleted())
  return () => channel.close()
}

// The first visit gets the built-in decks, or the deck kept before the home screen existed. Later visits with no decks
// left stay empty.
let firstRun: Promise<void> | null = null
function ensureDecks() {
  firstRun ??= (async () => {
    if (!(await entries.wasCreated())) return
    const existing = await indexedDB.databases()
    if (existing.some((db) => db.name === LEGACY_DOC)) {
      const deck = await withDocument(LEGACY_DOC, (store) => store.getSnapshot())
      if (deck && deck.slides.length) return void (await saveEntry(entryOf(newId('deck'), LEGACY_DOC, deck)))
    }
    await addBuiltInDecks()
  })()
  return firstRun
}

async function addBuiltInDecks() {
  const sample = await addDeck(sampleDeck())
  // Newer by at least a moment, the deck about Kelmut lists first.
  await addDeck(introDeck(), Math.max(Date.now(), sample.updated + 1))
}

/** Deletes every deck and stored image, and adds the built-in decks again. Returns the new list. */
export async function resetDecks() {
  await ensureDecks()
  for (const entry of await entries.run<DeckEntry[]>('readonly', (s) => s.getAll())) await deleteDeck(entry)
  await deleteAssets(await storedAssets())
  localStorage.removeItem(UNUSED_KEY)
  await addBuiltInDecks()
  return listDecks()
}

/** Every deck, most recently edited first. */
export async function listDecks() {
  await ensureDecks()
  const all = await entries.run<DeckEntry[]>('readonly', (s) => s.getAll())
  return all.toSorted((a, b) => b.updated - a.updated)
}

export const getDeck = async (id: string) => {
  await ensureDecks()
  return entries.run<DeckEntry | undefined>('readonly', (s) => s.get(id))
}

/** A deck as a `.kelmut` file, with the images it uses. */
export async function exportDeck(entry: DeckEntry): Promise<Blob> {
  const saved = await withDocument(entry.docName, (store) => ({ deck: store.getSnapshot(), update: Y.encodeStateAsUpdate(store.doc) }))
  if (!saved.deck) throw new Error('The deck has no content.')
  const assets: DeckFile['assets'] = new Map()
  for (const src of imageSources(saved.deck)) {
    const blob = isAssetRef(src) ? await getAsset(src) : undefined
    if (blob) assets.set(src.slice(src.indexOf(':') + 1), { type: blob.type, bytes: new Uint8Array(await blob.arrayBuffer()) })
  }
  return new Blob([packDeck({ deck: saved.deck, update: saved.update, assets }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}

/** Adds a deck from a `.kelmut` file as a new deck. Throws `DeckFileError` for files that aren't decks or are damaged. */
export async function importDeck(file: Blob): Promise<DeckEntry> {
  await ensureDecks()
  const { deck, update, assets } = unpackDeck(new Uint8Array(await file.arrayBuffer()))
  // The deck is read in memory first, so a damaged one leaves nothing behind.
  const imported = readImport(deck, update)
  // Hashes are worked out again on the way in, so a damaged image can't take another image's place.
  for (const { type, bytes } of assets.values()) await putAsset(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }))
  const id = newId('deck')
  const docName = `kelmut-deck-${id}`
  await withDocument(docName, (store) => Y.applyUpdate(store.doc, imported.update))
  const entry = entryOf(id, docName, imported.deck)
  await saveEntry(entry)
  return entry
}

function readImport(deck: Deck, update: Uint8Array) {
  try {
    const store = new DeckStore()
    if (update.length) Y.applyUpdate(store.doc, update)
    store.markLoaded()
    if (store.isEmpty) store.seed(deck)
    const read = store.getSnapshot()
    if (!read?.slides.length) throw new DeckFileError('No slides')
    return { deck: read, update: Y.encodeStateAsUpdate(store.doc) }
  } catch (error) {
    throw error instanceof DeckFileError ? error : new DeckFileError('Damaged deck', { cause: error })
  }
}

// An image no deck uses waits this long before it goes. Until then, undo in a tab that is still open can bring it
// back, and a tab can place it before the deck's entry lists it.
const UNUSED_FOR_MS = 24 * 60 * 60 * 1000
const UNUSED_KEY = 'kelmut-unused-images'

/** Deletes stored images that no deck has used for a day. */
export async function deleteUnusedImages(now = Date.now()) {
  const used = new Set<string>()
  for (const entry of await entries.run<DeckEntry[]>('readonly', (s) => s.getAll())) {
    for (const src of (entry as Partial<DeckEntry>).images ?? (await backfillImages(entry))) used.add(src)
  }
  const unusedSince: Record<string, number> = JSON.parse(localStorage.getItem(UNUSED_KEY) ?? '{}')
  const stillUnused: Record<string, number> = {}
  const expired: string[] = []
  for (const src of await storedAssets()) {
    if (used.has(src)) continue
    const since = unusedSince[src] ?? now
    if (now - since >= UNUSED_FOR_MS) expired.push(src)
    else stillUnused[src] = since
  }
  if (expired.length) await deleteAssets(expired)
  localStorage.setItem(UNUSED_KEY, JSON.stringify(stillUnused))
}

// Entries saved before entries listed their images.
async function backfillImages(entry: DeckEntry) {
  const deck = await withDocument(entry.docName, (store) => store.getSnapshot())
  const images = deck ? entryOf(entry.id, entry.docName, deck).images : []
  await updateEntry({ ...entry, images })
  return images
}
