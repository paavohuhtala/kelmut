import { describe, expect, it } from 'vitest'
import { codeBlock, headingBlock, imageBlock, textBlock } from '../model/blocks'
import { slideFromLayout } from '../model/ops'
import type { Slide } from '../model/types'
import {
  back,
  blankFor,
  forward,
  jumpTo,
  placeOf,
  resolvePlace,
  revealLabel,
  shownLeft,
  startPosition,
  toFirst,
  toLast,
  typeSlideNumber,
  upNext,
} from './steps'

const plain = () => slideFromLayout('title', [headingBlock('Plain')])
const withReveals = () =>
  slideFromLayout('two-columns', [headingBlock('Reveals'), { ...textBlock('a'), reveal: true }, { ...textBlock('b'), reveal: true }])

describe('moving through a presentation', () => {
  const slides = [plain(), withReveals(), plain()]

  it('reveals held-back elements before moving on', () => {
    expect(forward(slides, { index: 1, step: 0 })).toEqual({ to: { index: 1, step: 1 }, kind: 'reveal', direction: 'forward' })
    expect(forward(slides, { index: 1, step: 2 })).toEqual({ to: { index: 2, step: 0 }, kind: 'slide', direction: 'forward' })
  })

  it('stops at the end', () => {
    expect(forward(slides, { index: 2, step: 0 })).toBeNull()
    expect(back(slides, { index: 0, step: 0 })).toBeNull()
  })

  it('hides reveals one at a time going back', () => {
    expect(back(slides, { index: 1, step: 2 })).toEqual({ to: { index: 1, step: 1 }, kind: 'hide', direction: 'back' })
  })

  it('returns to a previous slide with everything revealed', () => {
    expect(back(slides, { index: 2, step: 0 })).toEqual({ to: { index: 1, step: 2 }, kind: 'slide', direction: 'back' })
  })

  it('jumps to the first and last slide', () => {
    expect(toFirst(slides, { index: 2, step: 0 })?.to).toEqual({ index: 0, step: 0 })
    expect(toFirst(slides, { index: 0, step: 0 })).toBeNull()
    expect(toLast([plain(), withReveals()], { index: 0, step: 0 })?.to).toEqual({ index: 1, step: 2 })
  })
})

describe('hidden slides', () => {
  const [a, b, c]: Slide[] = [plain(), { ...plain(), hidden: true }, withReveals()]
  const slides = [a, b, c]

  it('are skipped moving forward and back', () => {
    expect(forward(slides, { index: 0, step: 0 })?.to).toEqual({ index: 2, step: 0 })
    expect(back(slides, { index: 2, step: 0 })?.to).toEqual({ index: 0, step: 0 })
  })

  it('start the presentation at the next shown slide', () => {
    expect(startPosition(slides, b.id)).toEqual({ index: 2, step: 0 })
    expect(startPosition(slides, a.id)).toEqual({ index: 0, step: 0 })
  })

  it('can be jumped to, and moving on from one continues with the shown slides', () => {
    expect(jumpTo(slides, { index: 0, step: 0 }, 1)).toEqual({ to: { index: 1, step: 0 }, kind: 'slide', direction: 'forward' })
    expect(forward(slides, { index: 1, step: 0 })?.to).toEqual({ index: 2, step: 0 })
  })

  it('are not counted as slides left', () => {
    expect(shownLeft(slides, 0)).toBe(1)
  })
})

describe('jumping', () => {
  const slides = [plain(), withReveals(), plain()]

  it('lands on a slide with nothing revealed, in the direction of the slide', () => {
    expect(jumpTo(slides, { index: 2, step: 0 }, 1)).toEqual({ to: { index: 1, step: 0 }, kind: 'slide', direction: 'back' })
    expect(jumpTo(slides, { index: 1, step: 2 }, 1)?.to).toEqual({ index: 1, step: 0 })
  })

  it('goes nowhere when already there or past the end', () => {
    expect(jumpTo(slides, { index: 1, step: 0 }, 1)).toBeNull()
    expect(jumpTo(slides, { index: 1, step: 0 }, 3)).toBeNull()
  })

  it('reads a typed slide number on Enter', () => {
    const one = typeSlideNumber('', '1')
    const twelve = typeSlideNumber(one.typed, '2')
    expect(typeSlideNumber(twelve.typed, 'Enter')).toEqual({ typed: '', handled: true, number: 12 })
    expect(typeSlideNumber('', 'Enter').handled).toBe(false)
    expect(typeSlideNumber('3', 'ArrowRight')).toEqual({ typed: '', handled: false })
  })

  it('takes off digits and drops the number without its usual action', () => {
    expect(typeSlideNumber('12', 'Backspace')).toEqual({ typed: '1', handled: true })
    expect(typeSlideNumber('12', 'Escape')).toEqual({ typed: '', handled: true })
    expect(typeSlideNumber('', 'Escape').handled).toBe(false)
    expect(typeSlideNumber('', 'Backspace').handled).toBe(false)
  })
})

describe('what the next press does', () => {
  const slides = [withReveals(), plain()]

  it('names the next reveal and counts the reveals left on the slide', () => {
    expect(upNext(slides, { index: 0, step: 0 })).toEqual({ kind: 'reveal', block: 'text', label: 'a', left: 2 })
    expect(upNext(slides, { index: 0, step: 1 })).toEqual({ kind: 'reveal', block: 'text', label: 'b', left: 1 })
  })

  it('moves to the next slide once everything is revealed, and ends after the last', () => {
    expect(upNext(slides, { index: 0, step: 2 })).toEqual({ kind: 'slide', slide: slides[1] })
    expect(upNext(slides, { index: 1, step: 0 })).toEqual({ kind: 'end' })
  })

  it('labels a reveal with its first line, alt text, or kind', () => {
    expect(revealLabel(textBlock('\n- Rebuild the landing steps\n- Open the tower'))).toBe('Rebuild the landing steps')
    expect(revealLabel(codeBlock('\nconst light = on'))).toBe('const light = on')
    expect(revealLabel(imageBlock('x.png', 'Coastline'))).toBe('Coastline')
    expect(revealLabel(imageBlock('x.png', ''))).toBe('Image')
    expect(revealLabel(textBlock(''))).toBe('Text')
  })
})

describe('blanking the audience screen', () => {
  it('covers it in black or white, and the same key uncovers it', () => {
    expect(blankFor(null, 'b')).toBe('black')
    expect(blankFor('black', 'B')).toBeNull()
    expect(blankFor('black', 'w')).toBe('white')
    expect(blankFor(null, 'x')).toBeUndefined()
  })
})

describe('places that hold while slides change', () => {
  const [a, b, c] = [plain(), withReveals(), plain()]

  it('follows a slide that moved', () => {
    const place = placeOf([a, b, c], { index: 1, step: 2 })
    expect(resolvePlace([b, a, c], place)).toEqual({ index: 0, step: 2 })
  })

  it("gives way to the slide that took a removed one's place", () => {
    const place = placeOf([a, b, c], { index: 1, step: 2 })
    expect(resolvePlace([a, c], place)).toEqual({ index: 1, step: 0 })
    expect(resolvePlace([a], place)).toEqual({ index: 0, step: 0 })
  })

  it('keeps steps within the reveals a slide still has', () => {
    const place = placeOf([a, b, c], { index: 1, step: 2 })
    expect(resolvePlace([a, { ...plain(), id: b.id }], place)).toEqual({ index: 1, step: 0 })
  })
})
