import { withNewId } from './blocks'
import { newId } from './ids'
import type { Align, Block, BlockKind, Edge, LayoutNode, Size, SlotNode } from './types'

type Container = Exclude<LayoutNode, SlotNode>

export function slotsInOrder(node: LayoutNode): SlotNode[] {
  if (node.type === 'slot') return [node]
  return node.children.flatMap(slotsInOrder)
}

export const blocksIn = (node: LayoutNode) => slotsInOrder(node).flatMap((s) => (s.block ? [s.block] : []))

export const findSlot = (root: LayoutNode, slotId: string) => slotsInOrder(root).find((s) => s.id === slotId)

/** Rebuilds the tree bottom-up. `fn` sees each node after its children have been mapped. */
export function mapTree(node: LayoutNode, fn: (n: LayoutNode) => LayoutNode): LayoutNode {
  if (node.type === 'slot') return fn(node)
  const children = node.children.map((c) => mapTree(c, fn))
  return fn({ ...node, children } as LayoutNode)
}

export const updateSlot = (root: LayoutNode, slotId: string, fn: (s: SlotNode) => SlotNode) =>
  mapTree(root, (n) => (n.type === 'slot' && n.id === slotId ? fn(n) : n))

export function findParent(root: LayoutNode, id: string): Container | null {
  if (root.type === 'slot') return null
  if (root.children.some((c) => c.id === id)) return root
  for (const child of root.children) {
    const found = findParent(child, id)
    if (found) return found
  }
  return null
}

export const accepts = (slot: { accepts?: BlockKind[] }, kind: BlockKind) => !slot.accepts || slot.accepts.includes(kind)

export const canSwap = (from: SlotNode, to: SlotNode) =>
  from.id !== to.id && (!from.block || accepts(to, from.block.kind)) && (!to.block || accepts(from, to.block.kind))

// Role areas claim first, then preferences, then any free area. Headings only land in areas that ask for them, so
// switching layouts never turns a slide title into a subheading.
export function fillTree(root: LayoutNode, blocks: Block[]) {
  const slots = slotsInOrder(root)
  const placed = new Map<string, Block>()
  const used = new Set<string>()
  const claim = (slot: SlotNode, match: (b: Block) => boolean) => {
    if (placed.has(slot.id)) return
    const block = blocks.find((b) => !used.has(b.id) && accepts(slot, b.kind) && match(b))
    if (!block) return
    placed.set(slot.id, block)
    used.add(block.id)
  }
  for (const s of slots) if (s.accepts) claim(s, () => true)
  for (const s of slots) if (s.prefer) claim(s, (b) => b.kind === s.prefer)
  for (const s of slots) if (!s.accepts) claim(s, (b) => b.kind !== 'heading')
  const filled = mapTree(root, (n) => (n.type === 'slot' ? { ...n, block: placed.get(n.id) ?? null } : n))
  return { root: filled, leftover: blocks.filter((b) => !used.has(b.id)) }
}

export const setBlock = (root: LayoutNode, slotId: string, block: Block | null) => updateSlot(root, slotId, (s) => ({ ...s, block }))
export const setEdge = (root: LayoutNode, slotId: string, edge: Edge) => updateSlot(root, slotId, (s) => ({ ...s, edge }))
export const setAlign = (root: LayoutNode, slotId: string, align: Align) => updateSlot(root, slotId, (s) => ({ ...s, align }))

export const setSizes = (root: LayoutNode, splitId: string, sizes: Size[]) =>
  mapTree(root, (n) => (n.id === splitId && n.type === 'split' ? { ...n, sizes } : n))

/** The nearest area before (-1) or after (1) in reading order that can swap content with this one. */
export function swapNeighbour(root: LayoutNode, slotId: string, step: 1 | -1): SlotNode | undefined {
  const slots = slotsInOrder(root)
  const from = slots.findIndex((s) => s.id === slotId)
  if (from < 0) return undefined
  const candidates = step === 1 ? slots.slice(from + 1) : slots.slice(0, from).toReversed()
  return candidates.find((s) => canSwap(slots[from], s))
}

export function swapBlocks(root: LayoutNode, fromId: string, toId: string): LayoutNode {
  const from = findSlot(root, fromId)?.block ?? null
  const to = findSlot(root, toId)?.block ?? null
  return mapTree(root, (n) => (n.type !== 'slot' ? n : n.id === fromId ? { ...n, block: to } : n.id === toId ? { ...n, block: from } : n))
}

/** New areas are always content areas. They keep only the source's soft preference and edge default. */
const contentAreaLike = (source: SlotNode | undefined, id: string): SlotNode => ({
  id,
  type: 'slot',
  block: null,
  ...(source?.prefer && !source.role ? { prefer: source.prefer } : {}),
  ...(source?.edge ? { edge: source.edge } : {}),
})

/**
 * Splits an area in two along `dir`, giving the original `fraction` of its size. Splitting along the parent's own
 * direction adds a sibling instead of nesting, so repeated splits stay one flat row or column.
 */
export function splitArea(root: LayoutNode, slotId: string, dir: 'row' | 'col', fraction: number, createdId: string): LayoutNode {
  const created = contentAreaLike(findSlot(root, slotId), createdId)
  const parent = findParent(root, slotId)
  if (parent?.type === 'split' && parent.dir === dir) {
    const index = parent.children.findIndex((c) => c.id === slotId)
    const size = parent.sizes[index]
    const sizes = [...parent.sizes]
    sizes.splice(index, 1, ...(typeof size === 'number' ? [size * fraction, size * (1 - fraction)] : [size, 1]))
    const children = [...parent.children]
    children.splice(index + 1, 0, created)
    return mapTree(root, (n) => (n.id === parent.id ? { ...parent, sizes, children } : n))
  }
  return mapTree(root, (n) =>
    n.id === slotId ? { id: newId('n'), type: 'split', dir, sizes: [fraction, 1 - fraction], children: [n, created] } : n,
  )
}

const isUniform = (sizes: Size[]) => sizes.every((s) => typeof s === 'number' && Math.abs(s - (sizes[0] as number)) < 1e-6)

// Equal splits stay equal. Otherwise the new area gets the average share and the others keep their proportions.
function sizesWith(sizes: Size[], index: number): Size[] {
  const numeric = sizes.filter((s): s is number => typeof s === 'number')
  const next: Size[] = isUniform(sizes) ? sizes.map(() => 1) : [...sizes]
  next.splice(index, 0, isUniform(sizes) || !numeric.length ? 1 : numeric.reduce((a, b) => a + b, 0) / numeric.length)
  return next
}

/** Inserts a new area into a split at `index`, like the area `likeSlotId` when given. */
export function insertArea(root: LayoutNode, splitId: string, index: number, likeSlotId: string | null, createdId: string): LayoutNode {
  const created = contentAreaLike(likeSlotId ? findSlot(root, likeSlotId) : undefined, createdId)
  return mapTree(root, (n) => {
    if (n.id !== splitId || n.type !== 'split') return n
    const children = [...n.children]
    children.splice(index, 0, created)
    return { ...n, sizes: sizesWith(n.sizes, index), children }
  })
}

// The removed area's share goes to the neighbour it was most likely split from, so the rest keeps its proportions.
function sizesWithout(sizes: Size[], index: number): Size[] {
  if (isUniform(sizes)) return sizes.slice(1).map(() => 1)
  const removed = sizes[index]
  const rest = sizes.filter((_, i) => i !== index)
  if (typeof removed !== 'number') return rest
  const neighbour = [index - 1, index].find((i) => typeof rest[i] === 'number')
  if (neighbour !== undefined) rest[neighbour] = (rest[neighbour] as number) + removed
  return rest
}

/** Removes an area and collapses a split left with one child. The last area of a slide is emptied instead. */
export function removeArea(root: LayoutNode, slotId: string): LayoutNode {
  const parent = findParent(root, slotId)
  if (!parent) return setBlock(root, slotId, null)
  const index = parent.children.findIndex((c) => c.id === slotId)
  const children = parent.children.filter((_, i) => i !== index)
  const replacement: LayoutNode =
    children.length === 1
      ? children[0]
      : parent.type === 'split'
        ? { ...parent, children, sizes: sizesWithout(parent.sizes, index) }
        : parent
  return mapTree(root, (n) => (n.id === parent.id ? replacement : n))
}

/** The same tree with fresh ids throughout, and fresh block ids when content is kept. */
export const cloneTree = (root: LayoutNode, withContent: boolean) =>
  mapTree(root, (n) =>
    n.type === 'slot' ? { ...n, id: newId('s'), block: withContent && n.block ? withNewId(n.block) : null } : { ...n, id: newId('n') },
  )
