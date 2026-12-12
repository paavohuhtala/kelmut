import { X } from 'lucide-react'
import type { MouseEvent } from 'react'
import { blockKindLabel, blockSummary, type ShelfItem } from '../model/types'
import { kindIcon } from '../render/AddContent'
import { useAssetUrl } from '../storage/assets'
import { DRAG_TYPE } from '../render/editing'
import type { Drag } from './drag'

type Props = {
  items: ShelfItem[]
  /** Ids of the selected items' blocks. */
  selected: string[]
  onSelect: (blockIds: string[]) => void
  onDrag: (drag: Drag | null) => void
  onContextMenu: (e: MouseEvent, item: ShelfItem) => void
  onDiscard: (items: ShelfItem[]) => void
}

/** Content stashed to move between slides. Click selects, and Ctrl or Cmd adds to the selection. */
export function Shelf({ items, selected, onSelect, onDrag, onContextMenu, onDiscard }: Props) {
  if (!items.length)
    return (
      <p className="shelf-empty">
        Stash content here to move it between slides. Drag it in by the handle in its corner, then drag it out onto a slide.
      </p>
    )
  const isSelected = (item: ShelfItem) => selected.includes(item.block.id)
  return (
    <ol className="shelf-list">
      {items.map((item) => (
        <ShelfCard
          key={item.block.id}
          item={item}
          selected={isSelected(item)}
          onDrag={onDrag}
          onClick={(e) => {
            const id = item.block.id
            if (e.ctrlKey || e.metaKey) onSelect(isSelected(item) ? selected.filter((s) => s !== id) : [...selected, id])
            else onSelect([id])
          }}
          onContextMenu={(e) => {
            e.preventDefault()
            if (!isSelected(item)) onSelect([item.block.id])
            onContextMenu(e, item)
          }}
          onDelete={() => onDiscard(isSelected(item) ? items.filter(isSelected) : [item])}
          onDiscard={() => onDiscard([item])}
        />
      ))}
    </ol>
  )
}

type CardProps = {
  item: ShelfItem
  selected: boolean
  onDrag: Props['onDrag']
  onClick: (e: MouseEvent) => void
  onContextMenu: (e: MouseEvent) => void
  /** Delete or Backspace on the card, which takes the whole selection along. */
  onDelete: () => void
  onDiscard: () => void
}

function ShelfCard({ item, selected, onDrag, onClick, onContextMenu, onDelete, onDiscard }: CardProps) {
  const { block } = item
  const name = blockSummary(block) || blockKindLabel[block.kind]
  return (
    <li className={selected ? 'shelf-card is-selected' : 'shelf-card'}>
      <button
        type="button"
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(DRAG_TYPE, block.id)
          e.dataTransfer.effectAllowed = 'move'
          onDrag({ kind: 'shelf', block })
        }}
        onDragEnd={() => onDrag(null)}
        className="shelf-item"
        aria-label={name}
        aria-pressed={selected}
        onClick={onClick}
        onContextMenu={onContextMenu}
        onKeyDown={(e) => {
          if (e.key !== 'Delete' && e.key !== 'Backspace') return
          e.preventDefault()
          onDelete()
        }}
      >
        <span className="shelf-preview">
          <ShelfPreview item={item} />
        </span>
        <span className="shelf-source">{item.sourceTitle}</span>
      </button>
      <button type="button" className="icon-button shelf-discard" aria-label={`Delete ${name}`} title="Delete" onClick={onDiscard}>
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
