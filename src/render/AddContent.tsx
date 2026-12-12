import { Code, Heading, Image, Quote, Type, type LucideIcon } from 'lucide-react'
import { emptyBlock, imageBlock } from '../model/blocks'
import { blockKindLabel, blockKinds, type Block, type BlockKind, type SlotNode } from '../model/types'
import { pickImage } from '../storage/pickImage'
import { useEditing } from './editing'
import { areaSelector } from './areaSelector'

export const kindIcon: Record<BlockKind, LucideIcon> = { heading: Heading, text: Type, image: Image, quote: Quote, code: Code }

/** Role areas offer only their kinds. Content areas offer every kind, with the preferred one first. */
const kindsFor = (slot: SlotNode) =>
  slot.accepts ?? (slot.prefer ? [slot.prefer, ...blockKinds.filter((k) => k !== slot.prefer)] : blockKinds)

async function createBlock(kind: BlockKind): Promise<Block | null> {
  if (kind !== 'image') return emptyBlock(kind)
  const picked = await pickImage()
  return picked && imageBlock(picked.src, picked.alt)
}

/** Buttons that fill an empty area. Arrow keys move between them, so the area stays one tab stop. */
export function AddContent({ slot }: { slot: SlotNode }) {
  const { setSlotBlock } = useEditing()
  return (
    <div
      className="slot-add"
      role="toolbar"
      tabIndex={-1}
      aria-label="Add content"
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
        buttons[(i + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
      }}
    >
      {kindsFor(slot).map((kind) => {
        const Icon = kindIcon[kind]
        const label = `Add ${blockKindLabel[kind].toLowerCase()}`
        return (
          <button
            key={kind}
            type="button"
            tabIndex={-1}
            className="icon-button"
            aria-label={label}
            title={label}
            onClick={async () => {
              const block = await createBlock(kind)
              if (!block) return
              setSlotBlock(slot.id, block)
              // New text is ready to type into.
              requestAnimationFrame(() => document.querySelector<HTMLElement>(`${areaSelector(slot.id)} [contenteditable]`)?.focus())
            }}
          >
            <Icon size={18} strokeWidth={1.75} />
          </button>
        )
      })}
    </div>
  )
}
