import { ArrowLeft, Download, Play } from 'lucide-react'
import { useState, type ReactNode } from 'react'

type Props = {
  onHome: () => void
  title: string
  onTitle: (title: string) => void
  theme: ReactNode
  onExport: () => void
  onPresent: () => void
}

export function DeckBar({ onHome, title, onTitle, theme, onExport, onPresent }: Props) {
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
        <button type="button" className="button is-primary" onClick={onPresent}>
          <Play size={14} strokeWidth={2} aria-hidden />
          Present
        </button>
      </div>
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
