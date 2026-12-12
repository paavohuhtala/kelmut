import { newId } from './ids'
import { layoutTree, type LayoutId } from './layouts'
import { accepts, blocksIn, cloneTree, fillTree, findSlot, mapTree, setBlock, slotsInOrder } from './tree'
import { blockSummary, type Block, type Deck, type LayoutNode, type ShelfItem, type Slide, type ThemeId } from './types'

// Every deck change is a pure function from one deck to the next. The store writes the difference back in a single
// transaction, so each op is one undo step. Ops return the same deck when nothing changes.

const slideById = (deck: Deck, slideId: string) => deck.slides.find((s) => s.id === slideId)

export function slideTitle(deck: Deck, slide: Slide) {
  const heading = blocksIn(slide.root).find((b) => b.kind === 'heading')
  return (heading && blockSummary(heading)) || `Slide ${deck.slides.indexOf(slide) + 1}`
}

export const slideFromLayout = (layout: LayoutId, blocks: Block[] = []): Slide => ({
  id: newId('slide'),
  root: fillTree(layoutTree(layout), blocks).root,
})

/** The same arrangement and colours, with every area empty. */
export const blankDeck = (): Deck => ({ title: '', theme: 'clear', slides: [slideFromLayout('title')], shelf: [] })

export const blankLike = (source: Slide): Slide => ({
  id: newId('slide'),
  root: cloneTree(source.root, false),
  ...(source.variant ? { variant: source.variant } : {}),
})

export const duplicateOf = (source: Slide): Slide => ({ ...source, id: newId('slide'), root: cloneTree(source.root, true) })

export const setTheme = (deck: Deck, theme: ThemeId): Deck => (deck.theme === theme ? deck : { ...deck, theme })

export const setTitle = (deck: Deck, title: string): Deck => (deck.title === title ? deck : { ...deck, title })

/** No minutes, or a count that isn't positive, removes the target. */
export function setTargetMinutes(deck: Deck, minutes: number | undefined): Deck {
  const target = minutes && minutes > 0 ? minutes : undefined
  if (deck.targetMinutes === target) return deck
  const { targetMinutes: _, ...rest } = deck
  return target ? { ...rest, targetMinutes: target } : rest
}

export function insertSlide(deck: Deck, index: number, slide: Slide): Deck {
  const slides = [...deck.slides]
  slides.splice(index, 0, slide)
  return { ...deck, slides }
}

/** A deck always keeps at least one slide. */
export const deleteSlide = (deck: Deck, slideId: string): Deck =>
  deck.slides.length > 1 && slideById(deck, slideId) ? { ...deck, slides: deck.slides.filter((s) => s.id !== slideId) } : deck

export function moveSlide(deck: Deck, slideId: string, toIndex: number): Deck {
  const from = deck.slides.findIndex((s) => s.id === slideId)
  const to = Math.max(0, Math.min(toIndex, deck.slides.length - 1))
  if (from < 0 || from === to) return deck
  const slides = [...deck.slides]
  const [slide] = slides.splice(from, 1)
  slides.splice(to, 0, slide)
  return { ...deck, slides }
}

type SlideFields = Partial<Pick<Slide, 'variant' | 'hidden' | 'notes'>>

export function setSlideFields(deck: Deck, slideId: string, fields: SlideFields): Deck {
  const slide = slideById(deck, slideId)
  if (!slide || Object.entries(fields).every(([key, value]) => slide[key as keyof SlideFields] === value)) return deck
  return replaceSlide(deck, { ...slide, ...fields })
}

const replaceSlide = (deck: Deck, slide: Slide): Deck => ({ ...deck, slides: deck.slides.map((s) => (s.id === slide.id ? slide : s)) })

/** Applies a layout tree edit from `tree.ts` to one slide. */
export function editLayout(deck: Deck, slideId: string, edit: (root: LayoutNode) => LayoutNode): Deck {
  const slide = slideById(deck, slideId)
  if (!slide) return deck
  const root = edit(slide.root)
  return root === slide.root ? deck : replaceSlide(deck, { ...slide, root })
}

/** Replaces a block wherever it is, on a slide or on the shelf. */
export function updateBlock(deck: Deck, block: Block): Deck {
  const current = [...deck.slides.flatMap((s) => blocksIn(s.root)), ...deck.shelf.map((t) => t.block)].find((b) => b.id === block.id)
  if (!current || current === block) return deck
  const swap = (root: LayoutNode) => mapTree(root, (n) => (n.type === 'slot' && n.block?.id === block.id ? { ...n, block } : n))
  return {
    ...deck,
    slides: deck.slides.map((s) => (blocksIn(s.root).some((b) => b.id === block.id) ? { ...s, root: swap(s.root) } : s)),
    shelf: deck.shelf.map((t) => (t.block.id === block.id ? { ...t, block } : t)),
  }
}

const toShelf = (deck: Deck, slide: Slide, blocks: Block[]): ShelfItem[] =>
  blocks.map((block) => ({ block, sourceSlideId: slide.id, sourceTitle: slideTitle(deck, slide) }))

const shelvedFrom = (deck: Deck, slideId: string) => deck.shelf.filter((t) => t.sourceSlideId === slideId).map((t) => t.block)

/** What a slide would look like in another layout. Content set aside from this slide earlier gets a chance to return. */
export function fitLayout(deck: Deck, slide: Slide, layout: LayoutId) {
  return fillTree(layoutTree(layout), [...blocksIn(slide.root), ...shelvedFrom(deck, slide.id)])
}

export const displacesContent = (slide: Slide, layout: LayoutId) => fillTree(layoutTree(layout), blocksIn(slide.root)).leftover.length > 0

/** Switches a slide's layout. Content that has no place goes to the shelf, and shelved content from this slide comes back where it fits. */
export function applyLayout(deck: Deck, slideId: string, layout: LayoutId): Deck {
  const slide = slideById(deck, slideId)
  if (!slide) return deck
  const returning = new Set(shelvedFrom(deck, slideId).map((b) => b.id))
  const { root, leftover } = fitLayout(deck, slide, layout)
  const stillShelved = new Set(leftover.map((b) => b.id))
  return {
    ...replaceSlide(deck, { ...slide, root }),
    shelf: [
      ...deck.shelf.filter((t) => !returning.has(t.block.id) || stillShelved.has(t.block.id)),
      ...toShelf(
        deck,
        slide,
        leftover.filter((b) => !returning.has(b.id)),
      ),
    ],
  }
}

export const emptySlotFor = (slide: Slide, block: Block) => slotsInOrder(slide.root).find((s) => !s.block && accepts(s, block.kind))

/** Where new content goes: the given area when it is empty or holds the same kind, else the first empty area that takes it. */
export function placementFor(slide: Slide, block: Block, slotId?: string | null) {
  const slot = slotId ? findSlot(slide.root, slotId) : undefined
  if (slot && accepts(slot, block.kind) && (!slot.block || slot.block.kind === block.kind)) return slot
  return emptySlotFor(slide, block)
}

/** Adds new content to a slide where `placementFor` puts it, or to the shelf when no area takes it. Content it replaces goes to the shelf. */
export function addContent(deck: Deck, slideId: string, block: Block, slotId?: string | null): Deck {
  const slide = slideById(deck, slideId)
  if (!slide) return deck
  const target = placementFor(slide, block, slotId)
  if (!target) return addToShelf(deck, slideId, block)
  const replaced = target.block ? toShelf(deck, slide, [target.block]) : []
  return { ...replaceSlide(deck, { ...slide, root: setBlock(slide.root, target.id, block) }), shelf: [...deck.shelf, ...replaced] }
}

export function addToShelf(deck: Deck, slideId: string, block: Block): Deck {
  const slide = slideById(deck, slideId)
  return slide ? { ...deck, shelf: [...deck.shelf, ...toShelf(deck, slide, [block])] } : deck
}

export function moveToShelf(deck: Deck, slideId: string, slotId: string): Deck {
  const slide = slideById(deck, slideId)
  const block = slide && findSlot(slide.root, slotId)?.block
  if (!slide || !block) return deck
  return {
    ...replaceSlide(deck, { ...slide, root: setBlock(slide.root, slotId, null) }),
    shelf: [...deck.shelf, ...toShelf(deck, slide, [block])],
  }
}

/** Places shelved content in an area, or the first empty area that takes it. Content already there swaps onto the shelf. */
export function placeFromShelf(deck: Deck, blockId: string, slideId: string, slotId?: string): Deck {
  const item = deck.shelf.find((t) => t.block.id === blockId)
  const slide = slideById(deck, slideId)
  if (!item || !slide) return deck
  const slot = slotId ? findSlot(slide.root, slotId) : emptySlotFor(slide, item.block)
  if (!slot || !accepts(slot, item.block.kind)) return deck
  return {
    ...replaceSlide(deck, { ...slide, root: setBlock(slide.root, slot.id, item.block) }),
    shelf: [...deck.shelf.filter((t) => t !== item), ...(slot.block ? toShelf(deck, slide, [slot.block]) : [])],
  }
}

export const discardFromShelf = (deck: Deck, blockId: string): Deck =>
  deck.shelf.some((t) => t.block.id === blockId) ? { ...deck, shelf: deck.shelf.filter((t) => t.block.id !== blockId) } : deck
