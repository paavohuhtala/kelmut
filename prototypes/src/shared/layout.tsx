import { useTheme } from './themes'
import type { CSSProperties, ReactNode } from 'react'
import { bleeds, childEdges, paddingFor, slideEdges, type Edges } from './tree'
import type { LayoutNode, Size, SlotNode, SplitNode } from './types'

export type SlotRenderer = (slot: SlotNode) => ReactNode
export type DividerRenderer = (split: SplitNode, index: number) => ReactNode

type Props = { node: LayoutNode; renderSlot: SlotRenderer; renderDivider?: DividerRenderer }

const paneStyle = (slot: SlotNode, edges: Edges): CSSProperties => ({
  paddingTop: paddingFor(slot, edges.top),
  paddingRight: paddingFor(slot, edges.right),
  paddingBottom: paddingFor(slot, edges.bottom),
  paddingLeft: paddingFor(slot, edges.left),
})

const numericSize = (size: Size) => (typeof size === 'number' ? size : 0)

// A band is a fixed content height, so its cell also has to fit the pane's own padding along the split axis.
function flexFor(size: Size, total: number, child: LayoutNode, edges: Edges, dir: SplitNode['dir']): CSSProperties {
  if (size !== 'band') return { flex: `${size / total} 1 0` }
  if (child.type !== 'slot') return { flex: '0 0 var(--band)' }
  const [start, end] = dir === 'col' ? [edges.top, edges.bottom] : [edges.left, edges.right]
  return { flex: `0 0 calc(var(--band) + ${paddingFor(child, start)} + ${paddingFor(child, end)})` }
}

function LayoutNodeView({ node, edges, ...props }: Props & { edges: Edges }) {
  if (node.type === 'slot')
    return (
      <div className={`l-pane${bleeds(node) ? ' is-bleed' : ''}`} style={paneStyle(node, edges)}>
        {props.renderSlot(node)}
      </div>
    )
  if (node.type === 'layers') {
    const [bg, fg] = node.children
    return (
      <div className="l-layers">
        <div className="l-layer-bg">
          <LayoutNodeView {...props} node={bg} edges={edges} />
        </div>
        <div className="l-layer-fg">
          <LayoutNodeView {...props} node={fg} edges={edges} />
        </div>
      </div>
    )
  }
  // Flex grow values that sum below 1 leave space unfilled, so ratios are normalised.
  const total = node.children.reduce((sum, _, i) => sum + numericSize(node.sizes[i] ?? 1), 0) || 1
  return (
    <div className={`l-split l-${node.dir}`} data-split-id={node.id} data-dir={node.dir}>
      {node.children.map((child, i) => {
        const inner = childEdges(node, edges, i)
        return (
          <div key={child.id} className="l-cell" style={flexFor(node.sizes[i] ?? 1, total, child, inner, node.dir)}>
            <LayoutNodeView {...props} node={child} edges={inner} />
            {props.renderDivider && i < node.children.length - 1 && props.renderDivider(node, i)}
          </div>
        )
      })}
    </div>
  )
}

const LayoutView = (props: Props) => <LayoutNodeView {...props} edges={slideEdges} />

type FrameProps = Props & { className?: string; variant?: 'default' | 'inverted' }

export function SlideFrame({ className, variant = 'default', ...props }: FrameProps) {
  const theme = useTheme()
  return (
    <div className={`slide-frame ${className ?? ''}`}>
      <div className={`slide t-${theme} v-${variant}`}>
        <LayoutView {...props} />
      </div>
    </div>
  )
}
