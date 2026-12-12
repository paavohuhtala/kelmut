import { useEffect, useEffectEvent, useRef } from 'react'
import { blankDeck } from '../model/ops'
import type { Deck } from '../model/types'
import { goHome } from '../route'
import type { DeckStore } from '../store/deckStore'
import { useDeckStore } from '../store/useDeckStore'
import { entryOf, updateEntry, type DeckEntry } from '../storage/decks'
import { downloadDeck } from '../storage/saveFile'
import { redo, undo } from '../text/undo'
import { Editor } from './Editor'
import { isTyping } from './keys'

export function EditorRoute({ entry }: { entry: DeckEntry }) {
  const [deck, store] = useDeckStore(entry.docName, blankDeck)
  useUndoKeys(store)
  useDeckEntry(entry, deck)
  return (
    deck && <Editor deckId={entry.id} deck={deck} store={store} onHome={() => goHome(entry.id)} onExport={() => void downloadDeck(entry)} />
  )
}

// Typing changes the deck on every key, so its entry is saved once edits pause.
const ENTRY_SAVE_MS = 1000

/** Keeps the home screen's copy of the deck current. Opening a deck changes nothing. */
function useDeckEntry(entry: DeckEntry, deck: Deck | null) {
  const opened = useRef<Deck | null>(null)
  const unsaved = useRef<Deck | null>(null)
  const save = useEffectEvent(() => {
    if (unsaved.current) void updateEntry(entryOf(entry.id, entry.docName, unsaved.current))
    unsaved.current = null
  })
  useEffect(() => {
    if (!deck) return
    opened.current ??= deck
    if (deck === opened.current) return
    unsaved.current = deck
    const timer = setTimeout(save, ENTRY_SAVE_MS)
    return () => clearTimeout(timer)
  }, [deck])
  useEffect(() => {
    const onPageHide = () => save()
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      save()
    }
  }, [])
}

function useUndoKeys(store: DeckStore) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if (!(e.ctrlKey || e.metaKey) || (key !== 'z' && key !== 'y') || isTyping(e.target)) return
      e.preventDefault()
      if (key === 'y' || e.shiftKey) redo(store.undoManager)
      else undo(store.undoManager)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store])
}
