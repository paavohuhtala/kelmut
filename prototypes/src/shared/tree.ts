import { canBleed, type Block, type BlockKind, type LayoutNode, type SlotNode } from './types'

export function slotsInOrder(node: LayoutNode): SlotNode[] {
  if (node.type === 'slot') return [node]
  return node.children.flatMap(slotsInOrder)
}

export function mapTree(node: LayoutNode, fn: (n: LayoutNode) => LayoutNode): LayoutNode {
  const mapped = node.type === 'slot' ? node : ({ ...node, children: node.children.map((c) => mapTree(c, fn)) } as LayoutNode)
  return fn(mapped)
}

export function updateSlot(root: LayoutNode, slotId: string, fn: (s: SlotNode) => SlotNode): LayoutNode {
  return mapTree(root, (n) => (n.type === 'slot' && n.id === slotId ? fn(n) : n))
}

export function findParent(root: LayoutNode, id: string): Exclude<LayoutNode, SlotNode> | null {
  if (root.type === 'slot') return null
  if (root.children.some((c) => c.id === id)) return root
  for (const child of root.children) {
    const found = findParent(child, id)
    if (found) return found
  }
  return null
}

export const accepts = (slot: { accepts?: BlockKind[] }, kind: BlockKind) => !slot.accepts || slot.accepts.includes(kind)

// Restricted slots claim first, then preferences, then any free slot. Headings only land in slots that ask for them,
// so switching layouts never turns a slide title into a subheading.
function fitBlocks(blocks: Block[], slots: SlotNode[]) {
  const placed = new Map<string, Block>()
  const used = new Set<string>()
  const claim = (slot: SlotNode, match: (b: Block) => boolean) => {
    if (placed.has(slot.id)) return
    const block = blocks.find((b) => !used.has(b.id) && accepts(slot, b.kind) && match(b))
    if (!block) return
    placed.set(slot.id, block)
    used.add(block.id)
  }
  slots.filter((s) => s.accepts).forEach((s) => claim(s, () => true))
  slots.filter((s) => s.prefer).forEach((s) => claim(s, (b) => b.kind === s.prefer))
  slots.filter((s) => !s.accepts).forEach((s) => claim(s, (b) => b.kind !== 'heading'))
  return { placed, leftover: blocks.filter((b) => !used.has(b.id)) }
}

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

export function fillTree(root: LayoutNode, blocks: Block[]) {
  const { placed, leftover } = fitBlocks(blocks, slotsInOrder(root))
  const filled = mapTree(root, (n) => (n.type === 'slot' ? { ...n, block: placed.get(n.id) ?? null } : n))
  return { root: filled, leftover }
}
