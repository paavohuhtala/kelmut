import { Node as PMNode } from 'prosemirror-model'
import { updateYFragment, yXmlFragmentToProseMirrorRootNode, ySyncPluginKey } from 'y-prosemirror'
import * as Y from 'yjs'
import { mapTree } from '../model/tree'
import {
  isRich,
  richKindOf,
  type Block,
  type Deck,
  type LayoutNode,
  type ShelfItem,
  type Slide,
  type SlotNode,
  type ThemeId,
} from '../model/types'
import type { RichDoc } from '../text/richDoc'
import { schemaFor } from '../text/schema'

// A slide stores its layout tree as one value, so concurrent layout edits to one slide resolve to the last writer.
// Blocks live in one deck-wide map and slots reference them by id. Moving, swapping and shelving content then only
// rewrites references, and text keeps its own Y.XmlFragment (and edit history) wherever it goes.
type StoredSlot = Omit<SlotNode, 'block'> & { blockId?: string }
type StoredShelfItem = { blockId: string; sourceSlideId: string; sourceTitle: string }

const slideFields = ['variant', 'hidden', 'notes'] as const

/** The origin of deck op transactions. Text edits arrive with y-prosemirror's origin. Undo tracks both. */
export const DECK_ORIGIN = Symbol('deck')

/** How long typing merges into one undo step. */
const CAPTURE_MS = 1000

type CachedSlide = { root: unknown; fields: unknown[]; refs: Block[]; slide: Slide }

export class DeckStore {
  readonly doc: Y.Doc
  readonly undoManager: Y.UndoManager
  private readonly slides: Y.Array<Y.Map<unknown>>
  private readonly blocks: Y.Map<Y.Map<unknown>>
  private readonly shelf: Y.Array<StoredShelfItem>
  private readonly meta: Y.Map<unknown>

  private readonly blockCache = new Map<string, Block>()
  private readonly dirtyBlocks = new Set<string>()
  private readonly slideCache = new WeakMap<Y.Map<unknown>, CachedSlide>()
  private snapshot: Deck | null = null
  private readonly listeners = new Set<() => void>()
  private loaded = false

  constructor(doc = new Y.Doc()) {
    this.doc = doc
    this.slides = doc.getArray('slides')
    this.blocks = doc.getMap('blocks')
    this.shelf = doc.getArray('shelf')
    this.meta = doc.getMap('meta')
    this.undoManager = new Y.UndoManager([this.slides, this.blocks, this.shelf, this.meta], {
      trackedOrigins: new Set([DECK_ORIGIN, ySyncPluginKey]),
      captureTimeout: CAPTURE_MS,
    })
    this.blocks.observeDeep((events) => {
      for (const e of events) {
        if (e.path.length) this.dirtyBlocks.add(String(e.path[0]))
        else for (const id of e.changes.keys.keys()) this.dirtyBlocks.add(id)
      }
    })
    doc.on('afterTransaction', () => {
      this.snapshot = null
      for (const listener of this.listeners) listener()
    })
  }

  get isEmpty() {
    return this.slides.length === 0
  }

  /** Called once the document has loaded. Until then the snapshot is null, so nothing renders a half-loaded deck. */
  markLoaded() {
    this.loaded = true
    this.snapshot = null
    for (const listener of this.listeners) listener()
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  getSnapshot = (): Deck | null => {
    if (!this.loaded) return null
    this.snapshot ??= this.read()
    return this.snapshot
  }

  /** The live text of a rich block, for the editor to bind to. */
  fragment = (blockId: string) => this.blocks.get(blockId)?.get('content') as Y.XmlFragment | undefined

  /** One deck op is one transaction and one undo step, never merged with typing before or after it. */
  update = (op: (deck: Deck) => Deck) => {
    const current = this.getSnapshot()
    if (!current) return
    const next = op(current)
    if (next === current) return
    this.undoManager.stopCapturing()
    this.doc.transact(() => this.write(next), DECK_ORIGIN)
    this.undoManager.stopCapturing()
  }

  /** Writes a starting deck outside undo history. */
  seed(deck: Deck) {
    this.doc.transact(() => this.write(deck))
  }

  private readBlock(id: string): Block | undefined {
    if (!this.dirtyBlocks.has(id) && this.blockCache.has(id)) return this.blockCache.get(id)
    this.dirtyBlocks.delete(id)
    const map = this.blocks.get(id)
    if (!map) {
      this.blockCache.delete(id)
      return undefined
    }
    const fields = Object.fromEntries([...map.entries()].filter(([key]) => key !== 'content'))
    const block = { id, ...fields } as Block
    const fragment = map.get('content')
    if (fragment instanceof Y.XmlFragment && isRich(block)) {
      block.content = yXmlFragmentToProseMirrorRootNode(fragment, schemaFor(richKindOf(block.kind))).toJSON() as RichDoc
    }
    this.blockCache.set(id, block)
    return block
  }

  private readSlide(map: Y.Map<unknown>): Slide {
    const root = map.get('root') as LayoutNode
    const fields = slideFields.map((key) => map.get(key))
    const refs: Block[] = []
    const resolved = mapTree(root, (n) => {
      if (n.type !== 'slot') return n
      const { blockId, ...slot } = n as StoredSlot
      const block = blockId ? (this.readBlock(blockId) ?? null) : null
      if (block) refs.push(block)
      return { ...slot, block }
    })
    // Unchanged slides keep their identity, so memoised thumbnails skip them.
    const cached = this.slideCache.get(map)
    if (cached && cached.root === root && cached.fields.every((f, i) => f === fields[i]) && sameItems(cached.refs, refs))
      return cached.slide
    const slide: Slide = { id: map.get('id') as string, root: resolved }
    slideFields.forEach((key, i) => {
      if (fields[i] !== undefined) Object.assign(slide, { [key]: fields[i] })
    })
    this.slideCache.set(map, { root, fields, refs, slide })
    return slide
  }

  private read(): Deck {
    const slides = this.slides.map((map) => this.readSlide(map))
    const shelf: ShelfItem[] = this.shelf.toArray().flatMap(({ blockId, ...rest }) => {
      const block = this.readBlock(blockId)
      return block ? [{ ...rest, block }] : []
    })
    return {
      title: (this.meta.get('title') as string | undefined) ?? '',
      theme: (this.meta.get('theme') as ThemeId | undefined) ?? 'clear',
      slides,
      shelf,
      ...(typeof this.meta.get('targetMinutes') === 'number' ? { targetMinutes: this.meta.get('targetMinutes') as number } : {}),
    }
  }

  private write(next: Deck) {
    const referenced = new Map<string, Block>()
    for (const slide of next.slides) {
      mapTree(slide.root, (n) => {
        if (n.type === 'slot' && n.block) referenced.set(n.block.id, n.block)
        return n
      })
    }
    for (const item of next.shelf) referenced.set(item.block.id, item.block)

    for (const [id, block] of referenced) this.writeBlock(id, block)
    // Deleting while iterating a Y.Map skips keys, so the keys are copied first.
    for (const id of Array.from(this.blocks.keys())) if (!referenced.has(id)) this.blocks.delete(id)

    this.writeSlides(next.slides)
    if (this.meta.get('title') !== next.title) this.meta.set('title', next.title)
    if (this.meta.get('theme') !== next.theme) this.meta.set('theme', next.theme)
    if (this.meta.get('targetMinutes') !== next.targetMinutes) {
      if (next.targetMinutes === undefined) this.meta.delete('targetMinutes')
      else this.meta.set('targetMinutes', next.targetMinutes)
    }

    const shelf: StoredShelfItem[] = next.shelf.map(({ block, ...rest }) => ({ blockId: block.id, ...rest }))
    if (JSON.stringify(shelf) !== JSON.stringify(this.shelf.toArray())) {
      this.shelf.delete(0, this.shelf.length)
      this.shelf.push(shelf)
    }
  }

  private writeBlock(id: string, block: Block) {
    const known = this.blockCache.get(id)
    if (known === block) return
    let map = this.blocks.get(id)
    if (!map) {
      map = new Y.Map()
      this.blocks.set(id, map)
    }
    const { id: _, ...fields } = block
    for (const [key, value] of Object.entries(fields)) {
      if (key !== 'content' && map.get(key) !== value) map.set(key, value)
    }
    for (const key of Array.from(map.keys())) if (key !== 'content' && !(key in fields)) map.delete(key)
    if (!isRich(block) || (known && isRich(known) && known.content === block.content)) return
    let fragment = map.get('content') as Y.XmlFragment | undefined
    if (!fragment) {
      fragment = new Y.XmlFragment()
      map.set('content', fragment)
    }
    const node = PMNode.fromJSON(schemaFor(richKindOf(block.kind)), block.content)
    updateYFragment(this.doc, fragment, node, { mapping: new Map(), isOMark: new Map() })
  }

  private writeSlides(slides: Slide[]) {
    const wanted = new Set(slides.map((s) => s.id))
    for (let i = this.slides.length - 1; i >= 0; i--) if (!wanted.has(this.slides.get(i).get('id') as string)) this.slides.delete(i)
    // The slides already in order stay put. Only the others are written again, as new maps at their new index, so a move
    // leaves concurrent edits to the slides it passes alone.
    const order = new Map(slides.map((s, i) => [s.id, i]))
    const stay = longestInOrder(this.slides.map((m) => order.get(m.get('id') as string) ?? -1))
    for (let i = this.slides.length - 1; i >= 0; i--) if (!stay.has(i)) this.slides.delete(i)
    slides.forEach((slide, i) => {
      let map = i < this.slides.length ? this.slides.get(i) : undefined
      if (map?.get('id') !== slide.id) {
        map = new Y.Map()
        this.slides.insert(i, [map])
        map.set('id', slide.id)
      }
      const root = mapTree(slide.root, (n) => {
        if (n.type !== 'slot') return n
        const { block, ...slot } = n
        return (block ? { ...slot, blockId: block.id } : slot) as unknown as LayoutNode
      })
      if (JSON.stringify(root) !== JSON.stringify(map.get('root'))) map.set('root', root)
      for (const key of slideFields) {
        const value = slide[key]
        if (value === undefined) {
          if (map.has(key)) map.delete(key)
        } else if (map.get(key) !== value) map.set(key, value)
      }
    })
  }
}

/** The indexes of the longest run of values that are already in increasing order. */
export function longestInOrder(values: number[]): Set<number> {
  // Patience sorting: `tails[k]` ends the best increasing run of length k + 1 found so far.
  const tails: number[] = []
  const previous: number[] = []
  values.forEach((value, i) => {
    let low = 0
    let high = tails.length
    while (low < high) {
      const mid = (low + high) >> 1
      if (values[tails[mid]] < value) low = mid + 1
      else high = mid
    }
    previous[i] = low > 0 ? tails[low - 1] : -1
    tails[low] = i
  })
  const kept = new Set<number>()
  for (let i = tails.at(-1) ?? -1; i >= 0; i = previous[i]) kept.add(i)
  return kept
}

const sameItems = <T>(a: T[], b: T[]) => a.length === b.length && a.every((x, i) => x === b[i])
