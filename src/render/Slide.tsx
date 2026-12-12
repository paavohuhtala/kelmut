import { GripVertical } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { blockKindLabel, type LayoutNode, type Size, type Slide as SlideData, type SlotNode, type SplitNode } from '../model/types'
import { useTheme } from '../themes'
import { BlockView } from './BlockView'
import { bleeds, childEdges, paddingFor, slideEdges, type Edges } from './edges'
import { AddContent } from './AddContent'
import { Divider } from './Divider'
import { Silhouette } from './Silhouette'
import { DRAG_TYPE, useEditing } from './editing'
import './slide.css'

/** One renderer for every place a slide appears. The mode decides editability, motion and interactivity. A preview is
 * a static slide that draws its empty areas, for choosing a layout. */
export type RenderMode = 'edit' | 'present' | 'thumbnail' | 'print' | 'preview'

/** Presenting state: areas held back until a click, and blocks moving to or from the neighbouring slide by transition name. */
export type Motion = { held: ReadonlySet<string>; moving: ReadonlyMap<string, string> }

type Props = { slide: SlideData; mode: RenderMode; motion?: Motion; className?: string }

export function Slide({ slide, mode, motion, className }: Props) {
  const theme = useTheme()
  return (
    <div className={className ? `slide-frame ${className}` : 'slide-frame'} data-mode={mode}>
      <div className={`slide t-${theme} v-${slide.variant ?? 'default'}`}>
        <LayoutNodeView node={slide.root} edges={slideEdges} mode={mode} motion={motion} />
      </div>
    </div>
  )
}

const paneStyle = (slot: SlotNode, edges: Edges): CSSProperties => ({
  paddingTop: paddingFor(slot, edges.top),
  paddingRight: paddingFor(slot, edges.right),
  paddingBottom: paddingFor(slot, edges.bottom),
  paddingLeft: paddingFor(slot, edges.left),
})

// Alt+arrows move content in reading order, so up and left go back, down and right go forward.
const arrowSteps: Record<string, 1 | -1> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }

// A band is a fixed content height, so its cell also has to fit the pane's own padding along the split axis.
function flexFor(size: Size, total: number, child: LayoutNode, edges: Edges, dir: SplitNode['dir']): CSSProperties {
  if (size !== 'band') return { flex: `${size / total} 1 0` }
  if (child.type !== 'slot') return { flex: '0 0 var(--band)' }
  const [start, end] = dir === 'col' ? [edges.top, edges.bottom] : [edges.left, edges.right]
  return { flex: `0 0 calc(var(--band) + ${paddingFor(child, start)} + ${paddingFor(child, end)})` }
}

type NodeProps = { node: LayoutNode; edges: Edges; mode: RenderMode; motion?: Motion }

function LayoutNodeView({ node, edges, ...rest }: NodeProps) {
  if (node.type === 'slot') {
    return (
      <div className={bleeds(node) ? 'l-pane is-bleed' : 'l-pane'} style={paneStyle(node, edges)}>
        <SlotView slot={node} {...rest} />
      </div>
    )
  }
  if (node.type === 'layers') {
    const [background, foreground] = node.children
    return (
      <div className="l-layers">
        <div className="l-layer-bg">
          <LayoutNodeView node={background} edges={edges} {...rest} />
        </div>
        <div className="l-layer-fg">
          <LayoutNodeView node={foreground} edges={edges} {...rest} />
        </div>
      </div>
    )
  }
  // Flex grow values that sum below 1 leave space unfilled, so ratios are normalised.
  const total = node.children.reduce((sum, _, i) => sum + numeric(node.sizes[i] ?? 1), 0) || 1
  return (
    <div className={`l-split l-${node.dir}`} data-split-id={node.id} data-dir={node.dir}>
      {node.children.map((child, i) => {
        const inner = childEdges(node, edges, i)
        return (
          <div key={child.id} className="l-cell" style={flexFor(node.sizes[i] ?? 1, total, child, inner, node.dir)}>
            <LayoutNodeView node={child} edges={inner} {...rest} />
            {rest.mode === 'edit' && i < node.children.length - 1 && <Divider split={node} index={i} />}
          </div>
        )
      })}
    </div>
  )
}

const numeric = (size: Size) => (typeof size === 'number' ? size : 0)

// The kind of moving content picks how its transition looks and where it layers. See present.css.
const movingClass = (kind: string) => (kind === 'image' ? 'morph-image' : `morph-text morph-${kind}`)

function SlotView({ slot, mode, motion }: { slot: SlotNode; mode: RenderMode; motion?: Motion }) {
  const { block } = slot
  const moving = block && motion?.moving.get(block.id)
  const className = [
    'slot',
    block ? `k-${block.kind}` : 'is-empty',
    slot.emphasis && 'emphasis',
    slot.align && `a-${slot.align}`,
    motion?.held.has(slot.id) && 'is-held',
    moving && 'is-morphing',
  ]
    .filter(Boolean)
    .join(' ')
  const style =
    moving && block
      ? ({ '--morph': moving, '--morph-class': movingClass(block.kind), '--morph-picture': `${moving}-picture` } as CSSProperties)
      : undefined
  const content = block ? (
    <BlockView block={block} mode={mode} slotId={slot.id} emphasis={slot.emphasis} subheading={slot.role !== 'title'} />
  ) : mode === 'preview' ? (
    <Silhouette slot={slot} />
  ) : null
  if (mode === 'edit') return <EditableSlot slot={slot} className={className} content={content} />
  return (
    <div className={className} style={style} data-slot-id={slot.id} data-kind={block?.kind} data-reveal={block?.reveal || undefined}>
      {content}
    </div>
  )
}

// An area is a focusable container that selects on focus and holds its own controls. No native element or widget role
// fits it, so it is a plain element with a tab stop and a label.
/* oxlint-disable jsx-a11y/no-static-element-interactions, jsx-a11y/no-noninteractive-tabindex */

/** Areas are tab stops in layout order. Focus selects, Enter goes into the content, Escape comes back out. */
function EditableSlot({ slot, className, content }: { slot: SlotNode; className: string; content: ReactNode }) {
  const {
    selectedSlotId,
    selectSlot,
    clearArea,
    draggingSlotId,
    startAreaDrag,
    endDrag,
    canDrop,
    drop,
    placing,
    openAreaMenu,
    swapWithNeighbour,
    croppingSlotId,
    startCrop,
  } = useEditing()
  const cropping = croppingSlotId === slot.id
  const placeTarget = placing && canDrop(slot)
  const [over, setOver] = useState(false)
  const { block } = slot
  const classes = [
    className,
    'is-editable',
    slot.id === selectedSlotId && 'is-selected',
    slot.id === draggingSlotId && 'is-drag-source',
    over && 'is-drop-target',
    placeTarget && 'is-place-target',
    cropping && 'is-cropping',
  ]
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      data-slot-id={slot.id}
      data-kind={block?.kind}
      data-reveal={block?.reveal || undefined}
      tabIndex={0}
      aria-label={`${block ? blockKindLabel[block.kind] : 'Empty'} area`}
      onMouseDown={(e) => {
        e.stopPropagation()
        if (placeTarget && e.button === 0) {
          e.preventDefault()
          drop(slot)
        } else selectSlot(slot.id)
      }}
      onFocus={(e) => {
        if (e.target === e.currentTarget) selectSlot(slot.id)
      }}
      onDoubleClick={() => block?.kind === 'image' && startCrop(slot.id)}
      onContextMenu={(e) => {
        e.stopPropagation()
        // Inside text being edited, the browser's own menu cuts and copies the selection and suggests spellings.
        const editing = document.activeElement
        if (editing instanceof HTMLElement && editing.isContentEditable && editing.contains(e.target as Node)) return
        e.preventDefault()
        selectSlot(slot.id)
        openAreaMenu(e, slot)
      }}
      onDragOver={(e) => {
        if (!canDrop(slot)) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        drop(slot)
      }}
      onKeyDownCapture={(e) => {
        const area = e.currentTarget
        if (e.key === 'Escape' && e.target !== area) {
          e.preventDefault()
          e.stopPropagation()
          area.focus()
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && e.target === area) {
          e.preventDefault()
          clearArea(slot.id)
        } else if (e.altKey && e.key in arrowSteps && e.target === area) {
          e.preventDefault()
          swapWithNeighbour(slot.id, arrowSteps[e.key])
        } else if (e.key === 'Enter' && e.target === area && placeTarget) {
          e.preventDefault()
          drop(slot)
        } else if (e.key === 'Enter' && e.target === area && block?.kind === 'image') {
          e.preventDefault()
          startCrop(slot.id)
        } else if (e.key === 'Enter' && e.target === area) {
          const inner = area.querySelector<HTMLElement>('[contenteditable="true"], [contenteditable="plaintext-only"], button')
          if (!inner) return
          e.preventDefault()
          inner.focus()
        }
      }}
    >
      {content ?? <AddContent slot={slot} />}
      {/* The area's own controls and markers share its top-right corner, away from where its text starts. */}
      {block && !cropping && (
        <span className="area-corner">
          <span
            className="drag-handle"
            draggable
            title="Drag to another area or to the shelf"
            onMouseDown={(e) => e.stopPropagation()}
            onDragStart={(e) => {
              const area = e.currentTarget.closest<HTMLElement>('.slot')
              if (!area) return
              const rect = area.getBoundingClientRect()
              e.dataTransfer.setData(DRAG_TYPE, slot.id)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setDragImage(area, e.clientX - rect.left, e.clientY - rect.top)
              startAreaDrag(slot.id)
            }}
            onDragEnd={endDrag}
          >
            <GripVertical size={14} aria-hidden />
          </span>
        </span>
      )}
    </div>
  )
}
/* oxlint-enable jsx-a11y/no-static-element-interactions, jsx-a11y/no-noninteractive-tabindex */
