import type { CSSProperties } from 'react'
import type { LayoutNode, Size, Slide as SlideData, SlotNode, SplitNode } from '../model/types'
import { useTheme } from '../themes'
import { BlockView } from './BlockView'
import { bleeds, childEdges, paddingFor, slideEdges, type Edges } from './edges'
import './slide.css'

/** One renderer for every place a slide appears. The mode decides editability, motion and interactivity. */
export type RenderMode = 'edit' | 'present' | 'thumbnail' | 'print'

type Props = { slide: SlideData; mode: RenderMode; className?: string }

export function Slide({ slide, mode, className }: Props) {
  const theme = useTheme()
  return (
    <div className={className ? `slide-frame ${className}` : 'slide-frame'} data-mode={mode}>
      <div className={`slide t-${theme} v-${slide.variant ?? 'default'}`}>
        <LayoutNodeView node={slide.root} edges={slideEdges} mode={mode} />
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

// A band is a fixed content height, so its cell also has to fit the pane's own padding along the split axis.
function flexFor(size: Size, total: number, child: LayoutNode, edges: Edges, dir: SplitNode['dir']): CSSProperties {
  if (size !== 'band') return { flex: `${size / total} 1 0` }
  if (child.type !== 'slot') return { flex: '0 0 var(--band)' }
  const [start, end] = dir === 'col' ? [edges.top, edges.bottom] : [edges.left, edges.right]
  return { flex: `0 0 calc(var(--band) + ${paddingFor(child, start)} + ${paddingFor(child, end)})` }
}

type NodeProps = { node: LayoutNode; edges: Edges; mode: RenderMode }

function LayoutNodeView({ node, edges, mode }: NodeProps) {
  if (node.type === 'slot') {
    return (
      <div className={bleeds(node) ? 'l-pane is-bleed' : 'l-pane'} style={paneStyle(node, edges)}>
        <SlotView slot={node} mode={mode} />
      </div>
    )
  }
  if (node.type === 'layers') {
    const [background, foreground] = node.children
    return (
      <div className="l-layers">
        <div className="l-layer-bg">
          <LayoutNodeView node={background} edges={edges} mode={mode} />
        </div>
        <div className="l-layer-fg">
          <LayoutNodeView node={foreground} edges={edges} mode={mode} />
        </div>
      </div>
    )
  }
  // Flex grow values that sum below 1 leave space unfilled, so ratios are normalised.
  const total = node.children.reduce((sum, _, i) => sum + numeric(node.sizes[i] ?? 1), 0) || 1
  return (
    <div className={`l-split l-${node.dir}`}>
      {node.children.map((child, i) => {
        const inner = childEdges(node, edges, i)
        return (
          <div key={child.id} className="l-cell" style={flexFor(node.sizes[i] ?? 1, total, child, inner, node.dir)}>
            <LayoutNodeView node={child} edges={inner} mode={mode} />
          </div>
        )
      })}
    </div>
  )
}

const numeric = (size: Size) => (typeof size === 'number' ? size : 0)

function SlotView({ slot, mode }: { slot: SlotNode; mode: RenderMode }) {
  const { block } = slot
  const className = ['slot', block ? `k-${block.kind}` : 'is-empty', slot.emphasis && 'emphasis', slot.align && `a-${slot.align}`]
    .filter(Boolean)
    .join(' ')
  return (
    <div className={className} data-slot-id={slot.id} data-kind={block?.kind} data-reveal={block?.reveal || undefined}>
      {block && <BlockView block={block} mode={mode} emphasis={slot.emphasis} subheading={slot.role !== 'title'} />}
    </div>
  )
}
