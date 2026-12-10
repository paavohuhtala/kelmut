import { useEffect, useState, useSyncExternalStore } from 'react'
import { IndexeddbPersistence } from 'y-indexeddb'
import type { Deck } from '../model/types'
import { DeckStore } from './deckStore'

const deleteDatabase = (name: string) =>
  new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(name)
    request.addEventListener('success', () => resolve())
    request.addEventListener('error', () => resolve())
  })

/** Opening the page with `?reset` starts again from the initial deck. A development aid until decks can be created. */
async function resetRequested(name: string) {
  const params = new URLSearchParams(location.search)
  if (!params.has('reset')) return
  await deleteDatabase(name)
  params.delete('reset')
  history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash)
}

/** A deck kept in IndexedDB under `name`, seeded from `initial` the first time. */
export function useDeckStore(name: string, initial: () => Deck) {
  const [store] = useState(() => new DeckStore())
  useEffect(() => {
    let persistence: IndexeddbPersistence | null = null
    let cancelled = false
    resetRequested(name).then(async () => {
      if (cancelled) return
      persistence = new IndexeddbPersistence(name, store.doc)
      await persistence.whenSynced
      if (cancelled) return
      if (store.isEmpty) store.seed(initial())
      store.markLoaded()
    })
    return () => {
      cancelled = true
      persistence?.destroy()
    }
  }, [store, name, initial])
  const deck = useSyncExternalStore(store.subscribe, store.getSnapshot)
  return [deck, store] as const
}
