import type { HTMLAttributes } from 'react'
import { BlockView } from './blocks'
import { kindIcon } from './controls'
import { blockKindLabel, blockKinds, type Block, type BlockKind, type SlotNode } from './types'
import { newId } from './ids'
import { pickImage } from './images'
import { richFromPlain } from './richText'

export async function createBlock(kind: BlockKind): Promise<Block | null> {
  const id = newId('b')
  switch (kind) {
    case 'heading':
    case 'quote':
      return kind === 'quote' ? { id, kind, content: richFromPlain('', 'line'), attribution: '' } : { id, kind, content: richFromPlain('', 'line') }
    case 'text':
      return { id, kind, content: richFromPlain('', 'flow') }
    case 'code':
      return { id, kind, code: '' }
    case 'image': {
      const picked = await pickImage()
      return picked && { id, kind, ...picked }
    }
  }
}

export const renderStaticSlot = (slot: SlotNode) => <SlotView slot={slot} editable={false} onChange={() => {}} />

/** For layout previews: empty areas show a silhouette of the content they expect, so a layout reads even without content. */
export const renderPreviewSlot = (slot: SlotNode) =>
  slot.block ? renderStaticSlot(slot) : (
    <div className={`slot is-empty${slot.align ? ` a-${slot.align}` : ''}`}>
      <Placeholder kind={slot.accepts?.[0] ?? slot.prefer} emphasis={slot.emphasis} />
    </div>
  )

function Placeholder({ kind, emphasis }: { kind?: BlockKind; emphasis?: boolean }) {
  const lines = (widths: number[]) => widths.map((w, i) => <span key={i} className="ph-line" style={{ width: `${w}%` }} />)
  switch (kind) {
    case 'heading':
      return <div className={`ph ph-heading${emphasis ? ' is-emphasis' : ''}`}>{lines([70])}</div>
    case 'text':
      return <div className="ph ph-text">{lines([92, 84, 88, 60])}</div>
    case 'quote':
      return <div className="ph ph-quote">{lines([80, 86, 50])}</div>
    case 'code':
      return <div className="ph ph-code">{lines([50, 70, 40, 62])}</div>
    case 'image':
      return <div className="ph ph-image" />
    default:
      return <div className={`ph ph-any${emphasis ? ' is-emphasis' : ''}`}>{lines([88, 76, 52])}</div>
  }
}

type Props = {
  slot: SlotNode
  editable: boolean
  selected?: boolean
  onSelect?: () => void
  onChange: (block: Block | null) => void
} & Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'onSelect' | 'slot'>

export function SlotView({ slot, editable, selected, onSelect, onChange, className, children, ...rest }: Props) {
  const { block } = slot
  const kinds = slot.accepts ?? (slot.prefer ? [slot.prefer, ...blockKinds.filter((k) => k !== slot.prefer)] : blockKinds)
  return (
    <div
      {...rest}
      data-slot-id={slot.id}
      data-kind={block?.kind}
      data-reveal={block?.reveal || undefined}
      className={[
        'slot',
        block ? `k-${block.kind}` : 'is-empty',
        slot.emphasis ? 'emphasis' : '',
        slot.align ? `a-${slot.align}` : '',
        editable ? 'is-editable' : '',
        selected ? 'is-selected' : '',
        className ?? '',
      ].join(' ')}
      onMouseDown={(e) => {
        if (!editable) return
        e.stopPropagation()
        onSelect?.()
      }}
      // Areas are tab stops in layout order. Focus selects, Enter goes into the content, Escape comes back out.
      tabIndex={editable ? 0 : undefined}
      aria-label={editable ? `${block ? blockKindLabel[block.kind] : 'Empty'} area` : undefined}
      onFocus={(e) => editable && e.target === e.currentTarget && onSelect?.()}
      onKeyDownCapture={(e) => {
        if (!editable) return
        const area = e.currentTarget
        if (e.key === 'Escape' && e.target !== area && !(e.target as HTMLElement).closest('.format-bar')) {
          e.preventDefault()
          e.stopPropagation()
          area.focus()
        } else if (e.key === 'Enter' && e.target === area) {
          const inner = area.querySelector<HTMLElement>('[contenteditable="true"], [contenteditable="plaintext-only"], .slot-add button')
          if (!inner) return
          e.preventDefault()
          inner.focus()
        }
      }}
    >
      {block ? (
        <BlockView block={block} editable={editable} emphasis={slot.emphasis} subheading={slot.role !== 'title'} onChange={onChange} />
      ) : (
        editable && (
          <div
            className="slot-add"
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              const buttons = [...e.currentTarget.querySelectorAll('button')]
              const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
              buttons[(i + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
            }}
          >
            {kinds.map((kind) => {
              const Icon = kindIcon[kind]
              return (
                <button
                  key={kind}
                  type="button"
                  tabIndex={-1}
                  className="icon-button"
                  aria-label={`Add ${blockKindLabel[kind].toLowerCase()}`}
                  title={`Add ${blockKindLabel[kind].toLowerCase()}`}
                  onClick={async () => {
                    const created = await createBlock(kind)
                    if (created) onChange(created)
                  }}
                >
                  <Icon size={18} strokeWidth={1.75} />
                </button>
              )
            })}
          </div>
        )
      )}
      {children}
    </div>
  )
}
