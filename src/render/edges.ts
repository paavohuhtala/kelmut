import { canBleed, type LayoutNode, type SlotNode } from '../model/types'
import { slotsInOrder } from '../model/tree'

/** What lies beyond each side of an area: the slide edge, an inset neighbour or an edge-to-edge neighbour. */
export type Beyond = 'slide' | 'inset' | 'bleed'
export type Edges = Record<'top' | 'right' | 'bottom' | 'left', Beyond>

export const slideEdges: Edges = { top: 'slide', right: 'slide', bottom: 'slide', left: 'slide' }

export const bleeds = (slot: SlotNode) => slot.edge === 'bleed' && canBleed(slot.block)

const bleedsEverywhere = (node: LayoutNode) => slotsInOrder(node).every(bleeds)

export function childEdges(parent: Exclude<LayoutNode, SlotNode>, edges: Edges, index: number): Edges {
  if (parent.type === 'layers') return edges
  const neighbour = (i: number): Beyond => (bleedsEverywhere(parent.children[i]) ? 'bleed' : 'inset')
  const before = index === 0 ? null : neighbour(index - 1)
  const after = index === parent.children.length - 1 ? null : neighbour(index + 1)
  return parent.dir === 'row'
    ? { ...edges, left: before ?? edges.left, right: after ?? edges.right }
    : { ...edges, top: before ?? edges.top, bottom: after ?? edges.bottom }
}

/** Ratios measure the whole slide. Each area pads itself so that inset content keeps the theme's margin and gaps. */
export function paddingFor(slot: SlotNode, beyond: Beyond): string {
  const self = bleeds(slot)
  if (beyond === 'slide') return self ? '0px' : 'var(--pad)'
  if (self) return beyond === 'bleed' ? 'calc(var(--seam) / 2)' : '0px'
  return beyond === 'bleed' ? 'var(--gap)' : 'calc(var(--gap) / 2)'
}
