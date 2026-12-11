import { IndexeddbPersistence } from 'y-indexeddb'
import * as Y from 'yjs'
import { newId } from '../model/ids'
import { sampleDeck } from '../model/sample'
import type { Deck, Slide, ThemeId } from '../model/types'
import { DeckStore } from '../store/deckStore'
import { getAsset, isAssetRef, putAsset } from './assets'
import { imageSources, packDeck, unpackDeck, type DeckFile } from './deckFile'

/** What the home screen shows of a deck without opening it. */
export type DeckEntry = { id: string; docName: string; title: string; theme: ThemeId; cover: Slide | null; updated: number }

// The deck from before there were several. Its document keeps its name, so nothing moves.
const LEGACY_DOC = 'kelmut-deck'
const STORE = 'decks'

let database: Promise<IDBDatabase> | null = null
function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('kelmut-decks', 1)
    request.addEventListener('upgradeneeded', () => request.result.createObjectStore(STORE, { keyPath: 'id' }))
    request.addEventListener('success', () => resolve(request.result))
    request.addEventListener('error', () => reject(request.error))
  })
  return database
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>) {
  const store = (await open()).transaction(STORE, mode).objectStore(STORE)
  return new Promise<T>((resolve, reject) => {
    const request = fn(store)
    request.addEventListener('success', () => resolve(request.result))
    request.addEventListener('error', () => reject(request.error))
  })
}

export const entryOf = (id: string, docName: string, deck: Deck): DeckEntry => ({
  id,
  docName,
  title: deck.title,
  theme: deck.theme,
  cover: deck.slides[0] ?? null,
  updated: Date.now(),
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

export async function createDeck(deck: Deck): Promise<DeckEntry> {
  const id = newId('deck')
  const docName = `kelmut-deck-${id}`
  await withDocument(docName, (store) => store.seed(deck))
  const entry = entryOf(id, docName, deck)
  await saveEntry(entry)
  return entry
}

export const saveEntry = (entry: DeckEntry) => run('readwrite', (s) => s.put(entry))

/** Removes the deck from the list at once. Its document goes after, since another tab may still have it open. */
export async function deleteDeck(entry: DeckEntry) {
  await run('readwrite', (s) => s.delete(entry.id))
  indexedDB.deleteDatabase(entry.docName)
}

// The first visit gets the sample deck, or the deck kept before the home screen existed.
let firstRun: Promise<void> | null = null
function ensureDecks() {
  firstRun ??= (async () => {
    if (await run('readonly', (s) => s.count())) return
    const existing = await indexedDB.databases()
    if (existing.some((db) => db.name === LEGACY_DOC)) {
      const deck = await withDocument(LEGACY_DOC, (store) => store.getSnapshot())
      if (deck && deck.slides.length) return void (await saveEntry(entryOf(newId('deck'), LEGACY_DOC, deck)))
    }
    await createDeck(sampleDeck())
  })()
  return firstRun
}

/** Every deck, most recently edited first. */
export async function listDecks() {
  await ensureDecks()
  const entries = await run<DeckEntry[]>('readonly', (s) => s.getAll())
  return entries.toSorted((a, b) => b.updated - a.updated)
}

export const getDeck = async (id: string) => {
  await ensureDecks()
  return run<DeckEntry | undefined>('readonly', (s) => s.get(id))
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

/** Adds a deck from a `.kelmut` file as a new deck. Throws `DeckFileError` for files that aren't decks. */
export async function importDeck(file: Blob): Promise<DeckEntry> {
  const { deck, update, assets } = unpackDeck(new Uint8Array(await file.arrayBuffer()))
  // Hashes are worked out again on the way in, so a damaged image can't take another image's place.
  for (const { type, bytes } of assets.values()) await putAsset(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }))
  const id = newId('deck')
  const docName = `kelmut-deck-${id}`
  const imported = await withDocument(docName, (store) => {
    Y.applyUpdate(store.doc, update)
    if (store.isEmpty) store.seed(deck)
    return store.getSnapshot() ?? deck
  })
  const entry = entryOf(id, docName, imported)
  await saveEntry(entry)
  return entry
}
