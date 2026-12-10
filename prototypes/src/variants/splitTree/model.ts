import { newId } from '../../shared/ids'
import type { ThemeId } from '../../shared/themes'
import type { SampleSlide } from '../../shared/sample'
import { templateIds, templateTree, type LayoutId } from '../../shared/templateTrees'
import { accepts, fillTree, findParent, mapTree, slotsInOrder, updateSlot } from '../../shared/tree'
import { blockSummary, type Align, type Block, type Edge, type LayoutNode, type Size, type SlotNode } from '../../shared/types'

export type SlideVariant = 'default' | 'inverted'
export type TreeSlide = { id: string; root: LayoutNode; variant?: SlideVariant; hidden?: boolean; notes?: string }
export type ShelfItem = { block: Block; sourceSlideId: string; sourceTitle: string }
export type Deck = { theme: ThemeId; slides: TreeSlide[]; shelf: ShelfItem[] }

export function slideFromTemplate(template: LayoutId, blocks: Block[] = []): TreeSlide {
  return { id: newId('slide'), root: fillTree(templateTree(template), blocks).root }
}

export const deckFromSample = (samples: SampleSlide[]): Deck => ({ slides: samples.map((s) => slideFromTemplate(s.layout, s.blocks)), shelf: [], theme: 'clear' })

const blocksOf = (slide: TreeSlide) => slotsInOrder(slide.root).flatMap((s) => (s.block ? [s.block] : []))

export function slideTitle(deck: Deck, slide: TreeSlide) {
  const heading = blocksOf(slide).find((b) => b.kind === 'heading')
  return (heading?.kind === 'heading' && blockSummary(heading)) || `Slide ${deck.slides.indexOf(slide) + 1}`
}

const toShelf = (deck: Deck, slide: TreeSlide, blocks: Block[]): ShelfItem[] =>
  blocks.map((block) => ({ block, sourceSlideId: slide.id, sourceTitle: slideTitle(deck, slide) }))

const shelfBlocksFrom = (deck: Deck, slideId: string) => deck.shelf.filter((t) => t.sourceSlideId === slideId).map((t) => t.block)

export const fitTemplate = (deck: Deck, slide: TreeSlide, template: LayoutId) =>
  fillTree(templateTree(template), [...blocksOf(slide), ...shelfBlocksFrom(deck, slide.id)])

export function applyTemplate(deck: Deck, slideId: string, template: LayoutId): Deck {
  const slide = deck.slides.find((s) => s.id === slideId)!
  const returning = new Set(shelfBlocksFrom(deck, slideId).map((b) => b.id))
  const { root, leftover } = fitTemplate(deck, slide, template)
  const leftoverIds = new Set(leftover.map((b) => b.id))
  return {
    ...deck,
    slides: deck.slides.map((s) => (s.id === slideId ? { ...s, root } : s)),
    shelf: [
      ...deck.shelf.filter((t) => !returning.has(t.block.id) || leftoverIds.has(t.block.id)),
      ...toShelf(deck, slide, leftover.filter((b) => !returning.has(b.id))),
    ],
  }
}

export function displacesContent(slide: TreeSlide, template: LayoutId) {
  const onSlide = blocksOf(slide)
  return fillTree(templateTree(template), onSlide).leftover.length > 0
}

export const emptySlotFor = (slide: TreeSlide, block: Block) => slotsInOrder(slide.root).find((s) => !s.block && accepts(s, block.kind))

export function placeFromShelf(deck: Deck, blockId: string, slideId: string, slotId?: string): Deck {
  const item = deck.shelf.find((t) => t.block.id === blockId)
  const slide = deck.slides.find((s) => s.id === slideId)
  const slot = slide && (slotId ? slotsInOrder(slide.root).find((s) => s.id === slotId) : emptySlotFor(slide, item!.block))
  if (!item || !slide || !slot || !accepts(slot, item.block.kind)) return deck
  return {
    ...deck,
    slides: deck.slides.map((s) => (s.id === slideId ? { ...s, root: setBlock(s.root, slot.id, item.block) } : s)),
    shelf: [...deck.shelf.filter((t) => t !== item), ...(slot.block ? toShelf(deck, slide, [slot.block]) : [])],
  }
}

export function moveToShelf(deck: Deck, slideId: string, slotId: string): Deck {
  const slide = deck.slides.find((s) => s.id === slideId)!
  const block = slotsInOrder(slide.root).find((s) => s.id === slotId)?.block
  if (!block) return deck
  return {
    ...deck,
    slides: deck.slides.map((s) => (s.id === slideId ? { ...s, root: setBlock(s.root, slotId, null) } : s)),
    shelf: [...deck.shelf, ...toShelf(deck, slide, [block])],
  }
}

export const discardFromShelf = (deck: Deck, blockId: string): Deck => ({ ...deck, shelf: deck.shelf.filter((t) => t.block.id !== blockId) })


export const updateSlide = (deck: Deck, slideId: string, fn: (s: TreeSlide) => TreeSlide): Deck => ({
  ...deck,
  slides: deck.slides.map((s) => (s.id === slideId ? fn(s) : s)),
})

function cloneSlide(source: TreeSlide, withContent: boolean): TreeSlide {
  const root = mapTree(source.root, (n) =>
    n.type === 'slot'
      ? { ...n, id: newId('s'), block: withContent && n.block ? { ...n.block, id: newId('b') } : null }
      : { ...n, id: newId('n') },
  )
  return withContent ? { ...source, id: newId('slide'), root } : { id: newId('slide'), root, variant: source.variant }
}

/** The same arrangement and colours, with every area empty. */
export const blankLike = (source: TreeSlide) => cloneSlide(source, false)
export const duplicateOf = (source: TreeSlide) => cloneSlide(source, true)

export function insertSlide(deck: Deck, index: number, slide: TreeSlide): Deck {
  const slides = [...deck.slides]
  slides.splice(index, 0, slide)
  return { ...deck, slides }
}

export const deleteSlide = (deck: Deck, slideId: string): Deck =>
  deck.slides.length > 1 ? { ...deck, slides: deck.slides.filter((s) => s.id !== slideId) } : deck

// Edge-to-edge is a per-area override, so it doesn't make a slide's layout custom.
function sameShape(a: LayoutNode, b: LayoutNode): boolean {
  if (a.type !== b.type) return false
  if (a.type === 'slot' && b.type === 'slot') return a.role === b.role && a.prefer === b.prefer && String(a.accepts) === String(b.accepts)
  if (a.type === 'slot' || b.type === 'slot' || a.children.length !== b.children.length) return false
  if (a.type === 'split' && b.type === 'split' && (a.dir !== b.dir || String(a.sizes) !== String(b.sizes))) return false
  return a.children.every((c, i) => sameShape(c, b.children[i]))
}

export const layoutOf = (slide: TreeSlide): LayoutId | null => templateIds.find((id) => sameShape(slide.root, templateTree(id))) ?? null

export const setAlign = (root: LayoutNode, slotId: string, align: Align) => updateSlot(root, slotId, (s) => ({ ...s, align }))

export const findSlot = (root: LayoutNode, slotId: string) => slotsInOrder(root).find((s) => s.id === slotId)

/** New areas are always content areas. They keep only the source's soft preference and edge default. */
const contentAreaLike = (source: SlotNode | undefined): SlotNode => ({
  id: newId('s'),
  type: 'slot',
  block: null,
  prefer: source?.role ? undefined : source?.prefer,
  edge: source?.edge,
})

export const canSwap = (from: SlotNode, to: SlotNode) =>
  from.id !== to.id && (!from.block || accepts(to, from.block.kind)) && (!to.block || accepts(from, to.block.kind))

export const setEdge = (root: LayoutNode, slotId: string, edge: Edge) => updateSlot(root, slotId, (s) => ({ ...s, edge }))

export type Edit = { root: LayoutNode; created: string }

export function subdivide(root: LayoutNode, slotId: string, dir: 'row' | 'col', fraction: number): Edit {
  const created = contentAreaLike(findSlot(root, slotId))
  const parent = findParent(root, slotId)
  if (parent?.type === 'split' && parent.dir === dir) {
    const index = parent.children.findIndex((c) => c.id === slotId)
    const size = parent.sizes[index]
    const sizes = [...parent.sizes]
    sizes.splice(index, 1, ...(typeof size === 'number' ? [size * fraction, size * (1 - fraction)] : [size, 1]))
    const children = [...parent.children]
    children.splice(index + 1, 0, created)
    return { root: mapTree(root, (n) => (n.id === parent.id ? { ...parent, sizes, children } : n)), created: created.id }
  }
  return {
    root: mapTree(root, (n) => (n.id === slotId ? { id: newId('n'), type: 'split', dir, sizes: [fraction, 1 - fraction], children: [n, created] } : n)),
    created: created.id,
  }
}

const isUniform = (sizes: Size[]) => sizes.every((s) => typeof s === 'number' && Math.abs(s - (sizes[0] as number)) < 1e-6)

function sizeForNewSibling(sizes: Size[]): { sizes: Size[]; added: Size } {
  if (isUniform(sizes)) return { sizes: sizes.map(() => 1), added: 1 }
  const numeric = sizes.filter((s): s is number => typeof s === 'number')
  if (!numeric.length) return { sizes, added: 1 }
  return { sizes, added: numeric.reduce((a, b) => a + b, 0) / numeric.length }
}

export function insertSibling(root: LayoutNode, splitId: string, index: number, likeSlotId: string | null): Edit {
  const created = contentAreaLike(likeSlotId ? findSlot(root, likeSlotId) : undefined)
  const next = mapTree(root, (n) => {
    if (n.id !== splitId || n.type !== 'split') return n
    const { sizes, added } = sizeForNewSibling(n.sizes)
    const nextSizes = [...sizes]
    nextSizes.splice(index, 0, added)
    const children = [...n.children]
    children.splice(index, 0, created)
    return { ...n, sizes: nextSizes, children }
  })
  return { root: next, created: created.id }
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

export function removeSlot(root: LayoutNode, slotId: string): LayoutNode {
  const parent = findParent(root, slotId)
  if (!parent) return updateSlot(root, slotId, (s) => ({ ...s, block: null }))
  const index = parent.children.findIndex((c) => c.id === slotId)
  const children = parent.children.filter((_, i) => i !== index)
  let replacement: LayoutNode = parent
  if (children.length === 1) replacement = children[0]
  else if (parent.type === 'split') replacement = { ...parent, children, sizes: sizesWithout(parent.sizes, index) }
  return mapTree(root, (n) => (n.id === parent.id ? replacement : n))
}

export const setSizes = (root: LayoutNode, splitId: string, sizes: Size[]) =>
  mapTree(root, (n) => (n.id === splitId && n.type === 'split' ? { ...n, sizes } : n))

export function swapBlocks(root: LayoutNode, fromId: string, toId: string): LayoutNode {
  const slots = slotsInOrder(root)
  const from = slots.find((s) => s.id === fromId)?.block ?? null
  const to = slots.find((s) => s.id === toId)?.block ?? null
  return mapTree(root, (n) => (n.type !== 'slot' ? n : n.id === fromId ? { ...n, block: to } : n.id === toId ? { ...n, block: from } : n))
}

export const setBlock = (root: LayoutNode, slotId: string, block: Block | null) => updateSlot(root, slotId, (s) => ({ ...s, block }))
