import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { headingBlock, imageBlock, textBlock } from '../model/blocks'
import {
  applyLayout,
  insertSlide,
  moveSlide,
  setSlideFields,
  setTargetMinutes,
  setTheme,
  setTitle,
  slideFromLayout,
  updateBlock,
} from '../model/ops'
import { blocksIn } from '../model/tree'
import type { Deck } from '../model/types'
import { richFromPlain } from '../text/richDoc'
import { DeckStore, longestInOrder } from './deckStore'

function deck(): Deck {
  return {
    title: 'Field report',
    theme: 'editorial',
    slides: [
      slideFromLayout('title', [headingBlock('Hello'), textBlock('Subtitle')]),
      {
        ...slideFromLayout('two-columns', [headingBlock('Two'), textBlock('- a\n- b'), imageBlock('x.png', 'X', 'Caption')]),
        notes: 'Notes',
      },
    ],
    shelf: [],
  }
}

function storeWith(initial = deck()) {
  const store = new DeckStore()
  store.seed(initial)
  store.markLoaded()
  return store
}

const current = (store: DeckStore) => {
  const snapshot = store.getSnapshot()
  if (!snapshot) throw new Error('not loaded')
  return snapshot
}

describe('DeckStore', () => {
  it('has no snapshot until loaded', () => {
    const store = new DeckStore()
    store.seed(deck())
    expect(store.getSnapshot()).toBeNull()
  })

  it('reads back what was written', () => {
    const initial = deck()
    expect(current(storeWith(initial))).toEqual(initial)
  })

  it('stores and removes the target time', () => {
    const store = storeWith()
    store.update((d) => setTargetMinutes(d, 20))
    expect(current(store).targetMinutes).toBe(20)
    store.update((d) => setTargetMinutes(d, undefined))
    expect('targetMinutes' in current(store)).toBe(false)
  })

  it('keeps the snapshot until something changes', () => {
    const store = storeWith()
    expect(current(store)).toBe(current(store))
  })

  it('makes each op one undo step', () => {
    const store = storeWith()
    const before = current(store)
    store.update((d) => setTheme(d, 'signal'))
    store.update((d) => setTitle(d, 'Renamed'))
    expect(current(store).title).toBe('Renamed')
    store.undoManager.undo()
    store.update((d) => setSlideFields(d, d.slides[0].id, { hidden: true }))
    expect(current(store).theme).toBe('signal')
    store.undoManager.undo()
    expect(current(store).slides[0].hidden).toBeUndefined()
    expect(current(store).theme).toBe('signal')
    store.undoManager.undo()
    expect(current(store)).toEqual(before)
    store.undoManager.redo()
    expect(current(store).theme).toBe('signal')
  })

  it('does not record the seed or a no-op as undo steps', () => {
    const store = storeWith()
    store.update((d) => d)
    expect(store.undoManager.canUndo()).toBe(false)
  })

  it('keeps unchanged slides and blocks identical across reads', () => {
    const store = storeWith()
    const [first, second] = current(store).slides
    store.update((d) => setSlideFields(d, second.id, { hidden: true }))
    const next = current(store)
    expect(next.slides[0]).toBe(first)
    expect(next.slides[1]).not.toBe(second)
    expect(blocksIn(next.slides[1].root)).toEqual(blocksIn(second.root))
  })

  it('updates a block and only its slide', () => {
    const store = storeWith()
    const [first, second] = current(store).slides
    const image = blocksIn(second.root).find((b) => b.kind === 'image')
    if (!image) throw new Error('no image')
    store.update((d) => updateBlock(d, { ...image, alt: 'Changed' }))
    const next = current(store)
    expect(next.slides[0]).toBe(first)
    expect(blocksIn(next.slides[1].root).find((b) => b.id === image.id)).toMatchObject({ alt: 'Changed' })
  })

  it('moves blocks to the shelf and back by reference', () => {
    const store = storeWith()
    const slide = current(store).slides[1]
    const textId = blocksIn(slide.root)[1].id
    const fragment = store.fragment(textId)
    store.update((d) => applyLayout(d, slide.id, 'section'))
    expect(current(store).shelf.map((t) => t.block.kind)).toEqual(['text', 'image'])
    expect(store.fragment(textId)).toBe(fragment)
    store.update((d) => applyLayout(d, slide.id, 'two-columns'))
    expect(current(store).shelf).toEqual([])
    expect(blocksIn(current(store).slides[1].root).map((b) => b.id)).toContain(textId)
  })

  it('deletes blocks nothing refers to', () => {
    const store = storeWith()
    const slide = current(store).slides[0]
    store.update((d) => ({ ...d, slides: d.slides.filter((s) => s.id !== slide.id) }))
    expect(blocksIn(slide.root).map((b) => store.fragment(b.id))).toEqual([undefined, undefined])
  })

  it('reorders slides', () => {
    const store = storeWith()
    const [first, second] = current(store).slides
    store.update((d) => moveSlide(d, first.id, 1))
    expect(current(store).slides).toEqual([second, first])
  })

  it('undoes a slide move in one step, and keeps the moved slide whole', () => {
    const store = storeWith()
    const before = current(store).slides
    const last = before[before.length - 1]
    store.update((d) => moveSlide(d, last.id, 0))
    expect(current(store).slides[0]).toEqual(last)
    store.undoManager.undo()
    expect(current(store).slides).toEqual(before)
  })

  it('finds the longest run already in order', () => {
    expect([...longestInOrder([2, 0, 1, 3])].toSorted()).toEqual([1, 2, 3])
    expect(longestInOrder([]).size).toBe(0)
  })

  it('moves a slide without writing the slides it passes', () => {
    const store = storeWith()
    const slides = store.doc.getArray<Y.Map<unknown>>('slides')
    const [first, ...rest] = slides.toArray()
    const ids = [...rest, first].map((m) => m.get('id'))
    store.update((d) => moveSlide(d, d.slides[0].id, d.slides.length - 1))
    rest.forEach((map, i) => expect(slides.get(i)).toBe(map))
    expect(slides.toArray().map((m) => m.get('id'))).toEqual(ids)
  })

  it('reads text edits made directly in a fragment', () => {
    const store = storeWith()
    const heading = blocksIn(current(store).slides[0].root)[0]
    const paragraph = store.fragment(heading.id)?.get(0) as Y.XmlElement
    store.doc.transact(() => (paragraph.get(0) as Y.XmlText).insert(5, ', world'))
    expect(blocksIn(current(store).slides[0].root)[0]).toMatchObject({ content: richFromPlain('Hello, world', 'line') })
  })

  it('stays in sync with another copy of the deck', () => {
    const a = storeWith()
    const b = new DeckStore()
    a.doc.on('update', (update: Uint8Array) => Y.applyUpdate(b.doc, update))
    Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc))
    b.markLoaded()
    a.update((d) => insertSlide(d, 2, slideFromLayout('section', [headingBlock('New')])))
    expect(current(b)).toEqual(current(a))
  })
})
