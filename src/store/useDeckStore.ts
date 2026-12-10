import { useEffect, useState, useSyncExternalStore } from 'react'
import { IndexeddbPersistence } from 'y-indexeddb'
import type { Deck } from '../model/types'
import { DeckStore } from './deckStore'

/** A deck kept in IndexedDB under `name`, seeded from `initial` the first time. */
export function useDeckStore(name: string, initial: () => Deck) {
  const [store] = useState(() => new DeckStore())
  useEffect(() => {
    const persistence = new IndexeddbPersistence(name, store.doc)
    let cancelled = false
    persistence.whenSynced.then(() => {
      if (cancelled) return
      if (store.isEmpty) store.seed(initial())
      store.markLoaded()
    })
    return () => {
      cancelled = true
      persistence.destroy()
    }
  }, [store, name, initial])
  const deck = useSyncExternalStore(store.subscribe, store.getSnapshot)
  return [deck, store] as const
}
