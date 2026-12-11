import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useState, type DragEvent } from 'react'
import { blockSummary, type ShelfItem } from '../model/types'
import { kindIcon } from '../render/AddContent'
import { useAssetUrl } from '../storage/assets'
import { DRAG_TYPE } from '../render/editing'
import type { Drag } from './drag'

type Props = {
  items: ShelfItem[]
  open: boolean
  onOpenChange: (open: boolean) => void
  drag: Drag | null
  onDrag: (drag: Drag | null) => void
  /** Area content dropped on the panel, open or not. */
  onShelve: (slotId: string) => void
  /** Whether an item has a place on the current slide: the selected area, or an empty area that takes it. */
  canPlace: (item: ShelfItem) => boolean
  onPlace: (item: ShelfItem) => void
  onDiscard: (item: ShelfItem) => void
}

/** Content set aside from slides. It sits under the canvas, collapsed until needed, and takes area drops either way. */
export function Shelf({ items, open, onOpenChange, drag, onDrag, onShelve, canPlace, onPlace, onDiscard }: Props) {
  const [over, setOver] = useState(false)
  const accepting = drag?.kind === 'area'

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
      if (drag?.kind === 'area') onShelve(drag.slotId)
    },
  }

  return (
    <section
      className={['shelf', open && 'is-open', accepting && 'is-drop-ready', over && 'is-drop-target'].filter(Boolean).join(' ')}
      aria-label="Shelf"
      {...dropProps}
    >
      <button type="button" className="shelf-header" aria-expanded={open} onClick={() => onOpenChange(!open)}>
        Shelf
        {!open && items.length > 0 && <span className="shelf-count">{items.length}</span>}
        {open ? <ChevronDown size={14} strokeWidth={1.75} aria-hidden /> : <ChevronUp size={14} strokeWidth={1.75} aria-hidden />}
      </button>
      {open &&
        (items.length ? (
          <ol className="shelf-list">
            {items.map((item) => (
              <ShelfCard
                key={item.block.id}
                item={item}
                placeable={canPlace(item)}
                onDrag={onDrag}
                onPlace={() => onPlace(item)}
                onDiscard={() => onDiscard(item)}
              />
            ))}
          </ol>
        ) : (
          <p className="shelf-empty">
            Stash content here to move it between slides. Drag it in by the handle in its corner, then drag it out onto a slide.
          </p>
        ))}
    </section>
  )
}

type CardProps = { item: ShelfItem; placeable: boolean; onDrag: Props['onDrag']; onPlace: () => void; onDiscard: () => void }

function ShelfCard({ item, placeable, onDrag, onPlace, onDiscard }: CardProps) {
  const { block } = item
  const summary = blockSummary(block)
  return (
    <li className="shelf-card">
      <button
        type="button"
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(DRAG_TYPE, block.id)
          e.dataTransfer.effectAllowed = 'move'
          onDrag({ kind: 'shelf', block })
        }}
        onDragEnd={() => onDrag(null)}
        className="shelf-place"
        disabled={!placeable}
        aria-label={`Place ${summary || 'content'}`}
        title={placeable ? 'Place on this slide' : undefined}
        onClick={onPlace}
      >
        <span className="shelf-preview">
          <ShelfPreview item={item} />
        </span>
        <span className="shelf-source">{item.sourceTitle}</span>
      </button>
      <button type="button" className="icon-button shelf-discard" aria-label="Delete" title="Delete" onClick={onDiscard}>
        <X size={14} aria-hidden />
      </button>
    </li>
  )
}

function ShelfPreview({ item: { block } }: { item: ShelfItem }) {
  const url = useAssetUrl(block.kind === 'image' ? block.src : '')
  if (block.kind === 'image') return url ? <img src={url} alt="" draggable={false} /> : null
  const Icon = kindIcon[block.kind]
  return (
    <span className="shelf-snippet">
      <Icon size={14} strokeWidth={1.75} aria-hidden />
      <span>{blockSummary(block) || 'Empty'}</span>
    </span>
  )
}
