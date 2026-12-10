import { useState, type DragEvent } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { kindIcon } from '../../shared/controls'
import { blockSummary } from '../../shared/types'
import type { ShelfItem } from './model'

export const SHELF_TYPE = 'application/x-kelmut-shelf'

type Props = {
  items: ShelfItem[]
  acceptsAreaDrop: boolean
  onDropArea: () => void
  onDragItem: (blockId: string | null) => void
  onDiscard: (blockId: string) => void
}


function ShelfCard({ item, onDragItem, onDiscard }: { item: ShelfItem } & Pick<Props, 'onDragItem' | 'onDiscard'>) {
  const { block } = item
  const Icon = kindIcon[block.kind]
  return (
    <li
      className="shelf-card"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(SHELF_TYPE, block.id)
        e.dataTransfer.effectAllowed = 'move'
        onDragItem(block.id)
      }}
      onDragEnd={() => onDragItem(null)}
    >
      <div className="shelf-preview">
        {block.kind === 'image' ? (
          <img src={block.src} alt={block.alt} draggable={false} />
        ) : (
          <span className="shelf-snippet">
            <Icon size={14} strokeWidth={1.75} aria-hidden />
            <span>{blockSummary(block) || 'Empty'}</span>
          </span>
        )}
      </div>
      <span className="shelf-source" title={`From ${item.sourceTitle}`}>
        {item.sourceTitle}
      </span>
      <button type="button" className="icon-button shelf-discard" aria-label="Delete" title="Delete" onClick={() => onDiscard(block.id)}>
        <X size={14} />
      </button>
    </li>
  )
}

export type PanelTab = 'shelf' | 'notes'

type PanelProps = Props & { notes: string; notesKey: string; onNotes: (notes: string) => void }

/** Shelf and speaker notes share the bottom panel and its collapsed state. Area drops land on the shelf in any state. */
export function BottomPanel({ items, acceptsAreaDrop, onDropArea, onDragItem, onDiscard, notes, notesKey, onNotes }: PanelProps) {
  const [expanded, setExpanded] = useState(false)
  const [tab, setTab] = useState<PanelTab>('shelf')
  const [dropping, setDropping] = useState(false)

  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if (!acceptsAreaDrop) return
      e.preventDefault()
      setDropping(true)
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setDropping(false)
      if (!acceptsAreaDrop) return
      onDropArea()
      if (expanded) setTab('shelf')
    },
  }

  const open = (next: PanelTab) => {
    setTab(next)
    setExpanded(true)
  }

  const className = ['bottom-panel', expanded ? 'is-open' : '', acceptsAreaDrop ? 'is-drop-ready' : '', dropping ? 'is-drop-target' : ''].join(' ')

  return (
    <section className={className} {...dropProps}>
      <div className="panel-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={expanded && tab === 'shelf'} className="panel-tab is-shelf" onClick={() => open('shelf')}>
          Shelf
          {items.length > 0 && <span className="shelf-count">{items.length}</span>}
        </button>
        <button type="button" role="tab" aria-selected={expanded && tab === 'notes'} className="panel-tab" onClick={() => open('notes')}>
          Speaker notes
        </button>
        <button
          type="button"
          className="icon-button panel-toggle"
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse' : 'Expand'}
          title={expanded ? 'Collapse' : 'Expand'}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <ChevronDown size={14} strokeWidth={1.75} /> : <ChevronUp size={14} strokeWidth={1.75} />}
        </button>
      </div>
      {expanded && tab === 'shelf' && (
        <div role="tabpanel" aria-label="Shelf" className="panel-body">
          {items.length ? (
            <ol className="shelf-list">
              {items.map((item) => (
                <ShelfCard key={item.block.id} item={item} onDragItem={onDragItem} onDiscard={onDiscard} />
              ))}
            </ol>
          ) : (
            <p className="shelf-empty">Empty</p>
          )}
        </div>
      )}
      {expanded && tab === 'notes' && <Notes key={notesKey} value={notes} onCommit={onNotes} />}
    </section>
  )
}

/** Commits on blur, so a stretch of typing is one undo step. */
function Notes({ value, onCommit }: { value: string; onCommit: (notes: string) => void }) {
  const [draft, setDraft] = useState(value)
  return (
    <textarea
      className="panel-body notes"
      aria-label="Speaker notes"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
    />
  )
}
