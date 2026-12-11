import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ContextMenu, menuPoint, type Point } from '../editor/ContextMenu'
import { blankDeck } from '../model/ops'
import { Slide } from '../render/Slide'
import { openDeck } from '../route'
import { createDeck, deleteDeck, listDecks, type DeckEntry } from '../storage/decks'
import { ThemeContext } from '../themes'
import './home.css'

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

function editedAt(updated: number) {
  const date = new Date(updated)
  const now = new Date()
  if (sameDay(date, now)) return `Edited ${date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
  const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric'
  return `Edited ${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year })}`
}

const titleOf = (entry: DeckEntry) => entry.title || 'Untitled deck'

const newDeck = async () => openDeck((await createDeck(blankDeck())).id)

export function Home() {
  const [decks, setDecks] = useState<DeckEntry[] | null>(null)
  const [menu, setMenu] = useState<(Point & { entry: DeckEntry }) | null>(null)
  const [deleting, setDeleting] = useState<DeckEntry | null>(null)

  useEffect(() => {
    document.title = 'Decks'
    let cancelled = false
    void listDecks().then((entries) => !cancelled && setDecks(entries))
    return () => {
      cancelled = true
    }
  }, [])

  const remove = async (entry: DeckEntry) => {
    await deleteDeck(entry)
    setDecks((current) => current?.filter((d) => d.id !== entry.id) ?? null)
  }

  return (
    <div className="home">
      <header className="home-bar">
        <h1>Decks</h1>
        <button type="button" className="button is-primary" onClick={() => void newDeck()}>
          <Plus size={14} strokeWidth={2} aria-hidden />
          New deck
        </button>
      </header>
      {decks && (
        <ul className="deck-grid">
          {decks.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                className="deck-card"
                data-deck-id={entry.id}
                aria-label={titleOf(entry)}
                onClick={() => openDeck(entry.id)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setMenu({ ...menuPoint(e), entry })
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Delete') return
                  e.preventDefault()
                  setDeleting(entry)
                }}
              >
                <span className="deck-cover" inert>
                  {entry.cover && (
                    <ThemeContext value={entry.theme}>
                      <Slide slide={entry.cover} mode="thumbnail" />
                    </ThemeContext>
                  )}
                </span>
                <span className="deck-name">{titleOf(entry)}</span>
                <span className="deck-edited">{editedAt(entry.updated)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {menu && (
        <ContextMenu
          at={menu}
          groups={[
            [{ label: 'Open', onSelect: () => openDeck(menu.entry.id) }],
            [{ label: 'Delete', shortcut: 'Del', onSelect: () => setDeleting(menu.entry) }],
          ]}
          onClose={() => setMenu(null)}
        />
      )}
      {deleting && <ConfirmDelete entry={deleting} onConfirm={() => void remove(deleting)} onClose={() => setDeleting(null)} />}
    </div>
  )
}

/** Deleting a deck can't be undone, so it asks first. */
function ConfirmDelete({ entry, onConfirm, onClose }: { entry: DeckEntry; onConfirm: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog ref={dialog} className="confirm" aria-labelledby="confirm-title" onClose={onClose}>
      <h2 id="confirm-title">Delete “{titleOf(entry)}”?</h2>
      <p>The deck and its slides can't be restored.</p>
      <form method="dialog" className="confirm-actions">
        <button type="submit" className="button" autoFocus>
          Cancel
        </button>
        <button
          type="button"
          className="button is-danger"
          onClick={() => {
            onConfirm()
            dialog.current?.close()
          }}
        >
          Delete
        </button>
      </form>
    </dialog>
  )
}
