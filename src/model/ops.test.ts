import { describe, expect, it } from 'vitest'
import { headingBlock, imageBlock, quoteBlock, textBlock } from './blocks'
import { layoutOf } from './layouts'
import {
  addContent,
  applyLayout,
  blankLike,
  deleteSlide,
  discardFromShelf,
  displacesContent,
  duplicateOf,
  editLayout,
  insertSlide,
  moveSlide,
  moveToShelf,
  placeFromShelf,
  setSlideFields,
  setTargetMinutes,
  setTheme,
  setTitle,
  slideFromLayout,
  slideTitle,
  updateBlock,
} from './ops'
import { blocksIn, setEdge, slotsInOrder } from './tree'
import type { Deck, Slide } from './types'

const deckOf = (...slides: Slide[]): Deck => ({ title: '', theme: 'clear', slides, shelf: [] })
const slideIds = (deck: Deck) => deck.slides.map((s) => s.id)

describe('slides', () => {
  const [a, b, c] = [slideFromLayout('title'), slideFromLayout('title'), slideFromLayout('title')]
  const deck = deckOf(a, b, c)

  it('inserts at an index', () => {
    const d = slideFromLayout('section')
    expect(slideIds(insertSlide(deck, 1, d))).toEqual([a.id, d.id, b.id, c.id])
  })

  it('moves a slide and clamps the target', () => {
    expect(slideIds(moveSlide(deck, a.id, 2))).toEqual([b.id, c.id, a.id])
    expect(slideIds(moveSlide(deck, c.id, -5))).toEqual([c.id, a.id, b.id])
    expect(moveSlide(deck, a.id, 0)).toBe(deck)
  })

  it('never deletes the last slide', () => {
    expect(slideIds(deleteSlide(deck, b.id))).toEqual([a.id, c.id])
    const single = deckOf(a)
    expect(deleteSlide(single, a.id)).toBe(single)
  })

  it('changes slide fields only when they differ', () => {
    expect(setSlideFields(deck, a.id, { hidden: true }).slides[0].hidden).toBe(true)
    expect(setSlideFields(deck, a.id, { variant: undefined })).toBe(deck)
  })

  it('changes the title only when it differs', () => {
    expect(setTitle(deck, '')).toBe(deck)
    expect(setTitle(deck, 'Talk').title).toBe('Talk')
  })

  it('sets and removes the target time', () => {
    const timed = setTargetMinutes(deck, 20)
    expect(timed.targetMinutes).toBe(20)
    expect(setTargetMinutes(timed, 20)).toBe(timed)
    expect('targetMinutes' in setTargetMinutes(timed, undefined)).toBe(false)
    expect('targetMinutes' in setTargetMinutes(timed, 0)).toBe(false)
  })

  it('changes the theme only when it differs', () => {
    expect(setTheme(deck, 'clear')).toBe(deck)
    expect(setTheme(deck, 'signal').theme).toBe('signal')
  })
})

describe('copies', () => {
  const source: Slide = {
    ...slideFromLayout('heading-content', [headingBlock('Title'), textBlock('Body')]),
    variant: 'inverted',
    notes: 'Say hi',
  }

  it('duplicates content under new ids', () => {
    const copy = duplicateOf(source)
    expect(copy.id).not.toBe(source.id)
    expect(copy.notes).toBe('Say hi')
    expect(blocksIn(copy.root).map((b) => b.kind)).toEqual(['heading', 'text'])
    expect(blocksIn(copy.root).map((b) => b.id)).not.toContain(blocksIn(source.root)[0].id)
  })

  it('makes a blank slide with the same arrangement and colours', () => {
    const blank = blankLike(source)
    expect(blocksIn(blank.root)).toEqual([])
    expect(layoutOf(blank.root)).toBe('heading-content')
    expect(blank.variant).toBe('inverted')
    expect(blank.notes).toBeUndefined()
  })
})

describe('slideTitle', () => {
  it('uses the first heading, or the slide number', () => {
    const titled = slideFromLayout('title', [headingBlock('Hello')])
    const untitled = slideFromLayout('one-area', [textBlock('x')])
    const deck = deckOf(titled, untitled)
    expect(slideTitle(deck, titled)).toBe('Hello')
    expect(slideTitle(deck, untitled)).toBe('Slide 2')
  })
})

describe('applyLayout', () => {
  const heading = headingBlock('Title')
  const left = textBlock('Left')
  const right = textBlock('Right')
  const slide = slideFromLayout('two-columns', [heading, left, right])
  const deck = deckOf(slide)

  it('shelves content that has no place, labelled with its slide', () => {
    const next = applyLayout(deck, slide.id, 'heading-content')
    expect(blocksIn(next.slides[0].root)).toEqual([heading, left])
    expect(next.shelf).toEqual([{ block: right, sourceSlideId: slide.id, sourceTitle: 'Title' }])
    expect(displacesContent(slide, 'heading-content')).toBe(true)
    expect(displacesContent(slide, 'three-columns')).toBe(false)
  })

  it('brings shelved content back when switching back', () => {
    const there = applyLayout(deck, slide.id, 'heading-content')
    const back = applyLayout(there, slide.id, 'two-columns')
    expect(blocksIn(back.slides[0].root)).toEqual([heading, left, right])
    expect(back.shelf).toEqual([])
  })

  it('does not shelve returning content twice', () => {
    const there = applyLayout(deck, slide.id, 'heading-content')
    expect(applyLayout(there, slide.id, 'section').shelf.map((t) => t.block)).toEqual([right, left])
  })
})

describe('shelf', () => {
  const quote = quoteBlock('Q', 'A')
  const slide = slideFromLayout('one-area', [quote])
  const area = slotsInOrder(slide.root)[0]
  const deck = deckOf(slide)

  it('moves content to the shelf and back', () => {
    const shelved = moveToShelf(deck, slide.id, area.id)
    expect(blocksIn(shelved.slides[0].root)).toEqual([])
    expect(shelved.shelf.map((t) => t.block)).toEqual([quote])
    const placed = placeFromShelf(shelved, quote.id, slide.id)
    expect(blocksIn(placed.slides[0].root)).toEqual([quote])
    expect(placed.shelf).toEqual([])
  })

  it('swaps content already in the target area onto the shelf', () => {
    const image = imageBlock('a.png', 'A')
    const withImage = { ...deck, shelf: [{ block: image, sourceSlideId: 'other', sourceTitle: 'Other' }] }
    const placed = placeFromShelf(withImage, image.id, slide.id, area.id)
    expect(blocksIn(placed.slides[0].root)).toEqual([image])
    expect(placed.shelf.map((t) => t.block)).toEqual([quote])
  })

  it('refuses an area that does not take the kind', () => {
    const titled = slideFromLayout('section')
    const withText = { ...deckOf(titled), shelf: [{ block: textBlock('x'), sourceSlideId: 'o', sourceTitle: 'O' }] }
    expect(placeFromShelf(withText, withText.shelf[0].block.id, titled.id, slotsInOrder(titled.root)[0].id)).toBe(withText)
  })

  it('discards shelved content', () => {
    const shelved = moveToShelf(deck, slide.id, area.id)
    expect(discardFromShelf(shelved, quote.id).shelf).toEqual([])
    expect(discardFromShelf(deck, 'missing')).toBe(deck)
  })
})

describe('edits', () => {
  const image = imageBlock('a.png', 'A')
  const slide = slideFromLayout('side-by-side', [image])
  const deck = deckOf(slide)

  it('applies a layout tree edit to one slide', () => {
    const area = slotsInOrder(slide.root).find((s) => s.block === image)
    const next = area ? editLayout(deck, slide.id, (r) => setEdge(r, area.id, 'inset')) : deck
    expect(slotsInOrder(next.slides[0].root).find((s) => s.block === image)?.edge).toBe('inset')
    expect(editLayout(deck, slide.id, (r) => r)).toBe(deck)
  })

  it('updates a block wherever it is', () => {
    const next = updateBlock(deck, { ...image, alt: 'B' })
    expect(blocksIn(next.slides[0].root)[0]).toMatchObject({ alt: 'B' })
    expect(updateBlock(deck, image)).toBe(deck)
    expect(updateBlock(deck, imageBlock('missing.png', 'x'))).toBe(deck)
  })
})

describe('addContent', () => {
  const slide = slideFromLayout('side-by-side')
  const deck = deckOf(slide)
  const [, text, image] = slotsInOrder(slide.root)
  const picture = imageBlock('asset:a', 'A')

  it('fills the given area when it is empty', () => {
    const next = addContent(deck, slide.id, picture, text.id)
    expect(slotsInOrder(next.slides[0].root)[1].block).toBe(picture)
  })

  it('goes to the first empty area that takes it when the given one holds other content', () => {
    const withText = addContent(deck, slide.id, textBlock('words'), text.id)
    const next = addContent(withText, slide.id, picture, text.id)
    expect(slotsInOrder(next.slides[0].root)[2].block).toBe(picture)
    expect(next.shelf).toEqual([])
  })

  it('replaces an image and keeps the old one on the shelf', () => {
    const first = addContent(deck, slide.id, picture, image.id)
    const second = imageBlock('asset:b', 'B')
    const next = addContent(first, slide.id, second, image.id)
    expect(slotsInOrder(next.slides[0].root)[2].block).toBe(second)
    expect(next.shelf.map((t) => t.block)).toEqual([picture])
  })

  it('goes to the shelf when no area takes it', () => {
    const titleOnly = slideFromLayout('section')
    const next = addContent(deckOf(titleOnly), titleOnly.id, picture)
    expect(next.shelf.map((t) => t.block)).toEqual([picture])
  })
})
