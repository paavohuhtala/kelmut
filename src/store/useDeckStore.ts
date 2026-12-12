import { useEffect, useState, useSyncExternalStore } from 'react'
import { IndexeddbPersistence } from 'y-indexeddb'
import type { Deck } from '../model/types'
import { DeckStore } from './deckStore'
import { syncTabs } from './tabSync'

/** A deck kept in IndexedDB under `name`. An empty document starts from `initial`. */
export function useDeckStore(name: string, initial: () => Deck) {
  const [store] = useState(() => new DeckStore())
  useEffect(() => {
    const persistence = new IndexeddbPersistence(name, store.doc)
    const stopSyncing = syncTabs(name, store.doc)
    let cancelled = false
    persistence.whenSynced.then(() => {
      if (cancelled) return
      if (store.isEmpty) store.seed(initial())
      store.markLoaded()
    })
    return () => {
      cancelled = true
      stopSyncing()
      void persistence.destroy()
    }
  }, [store, name, initial])
  const deck = useSyncExternalStore(store.subscribe, store.getSnapshot)
  return [deck, store] as const
}
