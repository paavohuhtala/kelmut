import { useEffect, useState, useSyncExternalStore } from 'react'
import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'
import { updateYFragment, yXmlFragmentToProseMirrorRootNode, ySyncPluginKey } from 'y-prosemirror'
import { Node as PMNode } from 'prosemirror-model'
import { schemaFor, type RichDoc } from '../../shared/richText'
import { mapTree } from '../../shared/tree'
import type { Block, LayoutNode } from '../../shared/types'
import type { ThemeId } from '../../shared/themes'
import type { Deck, ShelfItem, TreeSlide } from './model'

// Layout trees are small values, so a slide stores its tree whole and concurrent layout edits to one slide resolve to
// the last writer. Blocks live in one deck-wide map and slots reference them by id. Moving, swapping and shelving
// content then only rewrites references, and text keeps its own Y.XmlFragment (and edit history) wherever it goes.
type StoredSlot = Omit<Extract<LayoutNode, { type: 'slot' }>, 'block'> & { blockId?: string }
type StoredShelfItem = { blockId: string; sourceSlideId: string; sourceTitle: string }

const richKind = (kind: Block['kind']) => (kind === 'heading' || kind === 'quote' ? 'line' : 'flow')
const hasRichContent = (block: Block): block is Extract<Block, { content: RichDoc }> => 'content' in block

/** Deck ops. The undo manager tracks these and text edits, which arrive with y-prosemirror's origin. */
const DECK = Symbol('deck')

export class DeckStore {
  readonly doc = new Y.Doc()
  readonly undoManager: Y.UndoManager
  private readonly slides = this.doc.getArray<Y.Map<unknown>>('slides')
  private readonly blocks = this.doc.getMap<Y.Map<unknown>>('blocks')
  private readonly shelf = this.doc.getArray<StoredShelfItem>('shelf')
  private readonly meta = this.doc.getMap<unknown>('meta')

  private blockCache = new Map<string, Block>()
  private dirtyBlocks = new Set<string>()
  private slideCache = new WeakMap<Y.Map<unknown>, { root: unknown; refs: Block[]; slide: TreeSlide; fields: unknown[] }>()
  private snapshot: Deck | null = null
  private listeners = new Set<() => void>()
  ready = false

  constructor() {
    this.undoManager = new Y.UndoManager([this.slides, this.blocks, this.shelf, this.meta], { trackedOrigins: new Set([DECK, ySyncPluginKey]), captureTimeout: 1000 })
    this.blocks.observeDeep((events) => {
      for (const e of events) {
        if (e.path.length) this.dirtyBlocks.add(String(e.path[0]))
        else e.changes.keys.forEach((_, id) => this.dirtyBlocks.add(id))
      }
    })
    this.doc.on('afterTransaction', () => {
      this.snapshot = null
      this.listeners.forEach((l) => l())
    })
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): Deck | null => {
    if (!this.ready) return null
    return (this.snapshot ??= this.read())
  }

  fragment = (blockId: string) => this.blocks.get(blockId)?.get('content') as Y.XmlFragment | undefined

  /** One deck op is one transaction and one undo step, never merged with typing before or after it. */
  update = (fn: (deck: Deck) => Deck) => {
    const current = this.getSnapshot()
    if (!current) return
    const next = fn(current)
    if (next === current) return
    this.undoManager.stopCapturing()
    this.doc.transact(() => this.write(next), DECK)
    this.undoManager.stopCapturing()
  }

  seed(deck: Deck) {
    this.doc.transact(() => this.write(deck))
  }

  private readBlock(id: string): Block | undefined {
    if (!this.dirtyBlocks.has(id) && this.blockCache.has(id)) return this.blockCache.get(id)
    this.dirtyBlocks.delete(id)
    const map = this.blocks.get(id)
    if (!map) return void this.blockCache.delete(id)
    const fields = Object.fromEntries([...map.entries()].filter(([key]) => key !== 'content'))
    const fragment = map.get('content') as Y.XmlFragment | undefined
    const block = { id, ...fields } as Block
    if (fragment) (block as { content: RichDoc }).content = yXmlFragmentToProseMirrorRootNode(fragment, schemaFor(richKind(block.kind))).toJSON() as RichDoc
    this.blockCache.set(id, block)
    return block
  }

  private read(): Deck {
    const slides = this.slides.map((map) => {
      const root = map.get('root')
      const fields = ['variant', 'hidden', 'notes'].map((k) => map.get(k))
      const refs: Block[] = []
      const cached = this.slideCache.get(map)
      const resolved = mapTree(root as LayoutNode, (n) => {
        if (n.type !== 'slot') return n
        const { blockId, ...slot } = n as StoredSlot
        const block = blockId ? (this.readBlock(blockId) ?? null) : null
        if (block) refs.push(block)
        return { ...slot, block }
      })
      if (cached && cached.root === root && cached.fields.every((f, i) => f === fields[i]) && sameRefs(cached.refs, refs)) return cached.slide
      const [variant, hidden, notes] = fields as [TreeSlide['variant'], boolean | undefined, string | undefined]
      const slide: TreeSlide = { id: map.get('id') as string, root: resolved, variant, hidden, notes }
      this.slideCache.set(map, { root, refs, slide, fields })
      return slide
    })
    const shelf: ShelfItem[] = this.shelf.toArray().flatMap(({ blockId, ...rest }) => {
      const block = this.readBlock(blockId)
      return block ? [{ ...rest, block }] : []
    })
    return { theme: (this.meta.get('theme') as ThemeId | undefined) ?? 'clear', slides, shelf }
  }

  private write(next: Deck) {
    const referenced = new Map<string, Block>()
    next.slides.forEach((s) => mapTree(s.root, (n) => (n.type === 'slot' && n.block && referenced.set(n.block.id, n.block), n)))
    next.shelf.forEach((t) => referenced.set(t.block.id, t.block))

    for (const [id, block] of referenced) this.writeBlock(id, block)
    for (const id of [...this.blocks.keys()]) if (!referenced.has(id)) this.blocks.delete(id)

    this.writeSlides(next.slides)
    if (this.meta.get('theme') !== next.theme) this.meta.set('theme', next.theme)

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
      if (key === 'content') continue
      if (map.get(key) !== value) map.set(key, value)
    }
    for (const key of map.keys()) if (key !== 'content' && !(key in fields)) map.delete(key)
    if (!hasRichContent(block) || (known && hasRichContent(known) && known.content === block.content)) return
    let fragment = map.get('content') as Y.XmlFragment | undefined
    if (!fragment) map.set('content', (fragment = new Y.XmlFragment()))
    const schema = schemaFor(richKind(block.kind))
    updateYFragment(this.doc, fragment, PMNode.fromJSON(schema, block.content), { mapping: new Map(), isOMark: new Map() })
  }

  private writeSlides(slides: TreeSlide[]) {
    const wanted = new Set(slides.map((s) => s.id))
    for (let i = this.slides.length - 1; i >= 0; i--) if (!wanted.has(this.slides.get(i).get('id') as string)) this.slides.delete(i)
    slides.forEach((slide, i) => {
      const existing = i < this.slides.length ? this.slides.get(i) : undefined
      let map = existing?.get('id') === slide.id ? existing : undefined
      if (!map) {
        const at = this.slides.toArray().findIndex((m) => m.get('id') === slide.id)
        if (at >= 0) this.slides.delete(at)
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
      const fields = { variant: slide.variant, hidden: slide.hidden, notes: slide.notes }
      for (const [key, value] of Object.entries(fields)) {
        if (value === undefined) map.has(key) && map.delete(key)
        else if (map.get(key) !== value) map.set(key, value)
      }
    })
  }
}

const sameRefs = (a: Block[], b: Block[]) => a.length === b.length && a.every((x, i) => x === b[i])


/** A deck kept in IndexedDB. Open the page with ?reset to start again from the sample deck. */
export function useDeckStore(dbName: string, sample: () => Deck | Promise<Deck>) {
  const [store] = useState(() => new DeckStore())
  useEffect(() => {
    let persistence: IndexeddbPersistence | null = null
    let cancelled = false
    ;(async () => {
      const params = new URLSearchParams(location.search)
      if (params.has('reset')) {
        await new Promise((resolve) => Object.assign(indexedDB.deleteDatabase(dbName), { onsuccess: resolve, onerror: resolve }))
        params.delete('reset')
        history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash)
      }
      if (cancelled) return
      performance.mark('deck-open')
      persistence = new IndexeddbPersistence(dbName, store.doc)
      await persistence.whenSynced
      performance.mark('deck-synced')
      if (!store.doc.getArray('slides').length) {
        const deck = await sample()
        if (cancelled) return
        store.ready = true
        store.seed(deck)
      } else {
        store.ready = true
        store.doc.transact(() => {})
      }
    })()
    return () => {
      cancelled = true
      persistence?.destroy()
    }
  }, [store])
  const deck = useSyncExternalStore(store.subscribe, store.getSnapshot)
  return [deck, store] as const
}
