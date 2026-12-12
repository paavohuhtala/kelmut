import { ArrowLeft, ChevronDown, Download, Play } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { ContextMenu, type Point } from './ContextMenu'

type Props = {
  onHome: () => void
  title: string
  onTitle: (title: string) => void
  theme: ReactNode
  onExport: () => void
  onPresent: (how?: { presenterView?: boolean; fullscreen?: boolean }) => void
  onPresenterView: () => void
}

export function DeckBar({ onHome, title, onTitle, theme, onExport, onPresent, onPresenterView }: Props) {
  const [menu, setMenu] = useState<Point | null>(null)
  const more = useRef<HTMLButtonElement>(null)
  return (
    <header className="deck-bar">
      <button type="button" className="icon-button" aria-label="Decks" title="Decks" onClick={onHome}>
        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden />
      </button>
      <TitleField key={title} value={title} onCommit={onTitle} />
      <div className="deck-bar-actions">
        <button type="button" className="toolbar-button" onClick={onExport}>
          <Download size={16} strokeWidth={1.75} aria-hidden />
          Export
        </button>
        {theme}
        <div className="split-button">
          <button type="button" className="button is-primary" onClick={() => onPresent()}>
            <Play size={14} strokeWidth={2} aria-hidden />
            Present
          </button>
          <button
            ref={more}
            type="button"
            className="button is-primary"
            aria-label="More ways to present"
            title="More ways to present"
            aria-haspopup="menu"
            aria-expanded={menu !== null}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setMenu(menu ? null : { x: r.right, y: r.bottom + 4 })
            }}
          >
            <ChevronDown size={14} strokeWidth={2} aria-hidden />
          </button>
        </div>
      </div>
      {menu && (
        <ContextMenu
          at={menu}
          groups={[
            [
              { label: 'Present with presenter view', onSelect: () => onPresent({ presenterView: true }) },
              { label: 'Present without full screen', onSelect: () => onPresent({ fullscreen: false }) },
              { label: 'Open presenter view', onSelect: onPresenterView },
            ],
          ]}
          onClose={() => setMenu(null)}
          anchor={more}
        />
      )}
    </header>
  )
}

/** Commits on Enter or when focus leaves. Escape puts back the stored title. */
function TitleField({ value, onCommit }: { value: string; onCommit: (title: string) => void }) {
  const [draft, setDraft] = useState(value)
  return (
    <input
      className="deck-title"
      aria-label="Deck title"
      placeholder="Untitled deck"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft.trim() !== value && onCommit(draft.trim())}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          const input = e.currentTarget
          setDraft(value)
          requestAnimationFrame(() => input.blur())
        }
      }}
    />
  )
}
