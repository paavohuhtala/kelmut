import { ChevronDown, ChevronUp } from 'lucide-react'
import { useId, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'

export type PanelTab = 'shelf' | 'notes'
export type PanelState = { open: boolean; tab: PanelTab }

const tabNames: Record<PanelTab, string> = { shelf: 'Shelf', notes: 'Speaker notes' }
const tabOrder: PanelTab[] = ['shelf', 'notes']

type Props = {
  state: PanelState
  onState: (state: PanelState) => void
  /** Shown beside the shelf tab while the panel is closed. */
  shelfCount: number
  /** Whether a drag can land on the shelf. The panel takes it on either tab, open or closed. */
  accepting: boolean
  onDrop: () => void
  children: (tab: PanelTab) => ReactNode
}

/** The shelf and speaker notes share one panel under the canvas. Open, it keeps one height whatever it holds. */
export function BottomPanel({ state, onState, shelfCount, accepting, onDrop, children }: Props) {
  const [over, setOver] = useState(false)
  const id = useId()
  const { open, tab } = state

  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if (!accepting) return
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setOver(false)
      if (accepting) onDrop()
    },
  }

  // Arrow keys move between tabs, and the tab that gets focus opens.
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const step = e.key === 'ArrowRight' ? 1 : tabOrder.length - 1
    const next = tabOrder[(tabOrder.indexOf(tab) + step) % tabOrder.length]
    onState({ open: true, tab: next })
    e.currentTarget.parentElement?.querySelector<HTMLElement>(`#${CSS.escape(`${id}-${next}`)}`)?.focus()
  }

  return (
    <section
      className={['panel', open && 'is-open', accepting && 'is-drop-ready', over && 'is-drop-target'].filter(Boolean).join(' ')}
      {...dropProps}
    >
      <div className="panel-header">
        <div className="panel-tabs" role="tablist" aria-label="Panel">
          {tabOrder.map((name) => (
            <button
              key={name}
              id={`${id}-${name}`}
              type="button"
              role="tab"
              className="panel-tab"
              aria-selected={open && tab === name}
              aria-controls={open && tab === name ? `${id}-panel` : undefined}
              tabIndex={tab === name ? 0 : -1}
              onClick={() => onState({ open: true, tab: name })}
              onKeyDown={onTabKey}
            >
              {tabNames[name]}
              {name === 'shelf' && !open && shelfCount > 0 && <span className="panel-count">{shelfCount}</span>}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="icon-button panel-toggle"
          aria-expanded={open}
          aria-label={open ? 'Collapse' : 'Expand'}
          title={open ? 'Collapse' : 'Expand'}
          onClick={() => onState({ open: !open, tab })}
        >
          {open ? <ChevronDown size={14} strokeWidth={1.75} aria-hidden /> : <ChevronUp size={14} strokeWidth={1.75} aria-hidden />}
        </button>
      </div>
      {open && (
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="panel-body">
          {children(tab)}
        </div>
      )}
    </section>
  )
}
