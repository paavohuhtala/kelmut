import { Plus, RotateCcw, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ContextMenu, menuPoint, type Point } from '../editor/ContextMenu'
import { blankDeck } from '../model/ops'
import { Slide } from '../render/Slide'
import { openDeck } from '../route'
import { DeckFileError } from '../storage/deckFile'
import { createDeck, deleteDeck, deleteUnusedImages, importDeck, listDecks, resetDecks, type DeckEntry } from '../storage/decks'
import { downloadDeck } from '../storage/saveFile'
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

function importMessage(name: string, error: unknown) {
  if (error instanceof DeckFileError && error.message.startsWith('Unsupported version'))
    return `Couldn't open “${name}”. It comes from a newer version of Kelmut.`
  return `Couldn't open “${name}”. Choose a .kelmut file exported from Kelmut.`
}

// Development and preview builds can start over, since trying things there fills the list.
const canReset = import.meta.env.DEV || import.meta.env.VITE_PREVIEW === 'true'

const newDeck = async () => openDeck((await createDeck(blankDeck())).id)

export function Home() {
  const [decks, setDecks] = useState<DeckEntry[] | null>(null)
  const [menu, setMenu] = useState<(Point & { entry: DeckEntry }) | null>(null)
  const [deleting, setDeleting] = useState<DeckEntry | null>(null)
  const [resetting, setResetting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.title = 'Decks'
    let cancelled = false
    void listDecks().then((entries) => {
      if (!cancelled) setDecks(entries)
      return deleteUnusedImages()
    })
    return () => {
      cancelled = true
    }
  }, [])

  const importFiles = async (files: FileList) => {
    setImportError(null)
    for (const file of Array.from(files)) {
      try {
        const entry = await importDeck(file)
        setDecks((current) => [entry, ...(current ?? [])])
      } catch (error) {
        setImportError(importMessage(file.name, error))
        return
      }
    }
  }

  const remove = async (entry: DeckEntry) => {
    await deleteDeck(entry)
    setDecks((current) => current?.filter((d) => d.id !== entry.id) ?? null)
  }

  return (
    <div className="home">
      <header className="home-bar">
        <h1>Decks</h1>
        <div className="home-actions">
          {canReset && (
            <button type="button" className="button" onClick={() => setResetting(true)}>
              <RotateCcw size={14} strokeWidth={2} aria-hidden />
              Reset to sample decks
            </button>
          )}
          <button type="button" className="button" onClick={() => fileInput.current?.click()}>
            <Upload size={14} strokeWidth={2} aria-hidden />
            Import
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".kelmut"
            multiple
            hidden
            aria-label="Import decks"
            onChange={(e) => {
              if (e.target.files) void importFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <button type="button" className="button is-primary" onClick={() => void newDeck()}>
            <Plus size={14} strokeWidth={2} aria-hidden />
            New deck
          </button>
        </div>
      </header>
      {importError && (
        <p className="home-error" role="alert">
          {importError}
        </p>
      )}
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
            [
              { label: 'Open', onSelect: () => openDeck(menu.entry.id) },
              { label: 'Export', onSelect: () => void downloadDeck(menu.entry) },
            ],
            [{ label: 'Delete', shortcut: 'Del', onSelect: () => setDeleting(menu.entry) }],
          ]}
          onClose={() => setMenu(null)}
        />
      )}
      {deleting && (
        <Confirm
          title={`Delete “${titleOf(deleting)}”?`}
          action="Delete"
          onConfirm={() => void remove(deleting)}
          onClose={() => setDeleting(null)}
        >
          You can't undo this.
        </Confirm>
      )}
      {resetting && (
        <Confirm
          title="Reset to the sample decks?"
          action="Reset"
          onConfirm={() => {
            setImportError(null)
            void resetDecks().then(setDecks)
          }}
          onClose={() => setResetting(false)}
        >
          This deletes every deck in this browser, with its images, and adds the sample decks back. You can't undo this.
        </Confirm>
      )}
    </div>
  )
}

type ConfirmProps = { title: string; action: string; children: string; onConfirm: () => void; onClose: () => void }

/** Asks before something that can't be undone. */
function Confirm({ title, action, children, onConfirm, onClose }: ConfirmProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog ref={dialog} className="confirm" aria-labelledby="confirm-title" onClose={onClose}>
      <h2 id="confirm-title">{title}</h2>
      <p>{children}</p>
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
          {action}
        </button>
      </form>
    </dialog>
  )
}
