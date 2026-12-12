import { describe, expect, it } from 'vitest'
import { codeBlock, headingBlock, imageBlock, textBlock } from '../model/blocks'
import { slideFromLayout } from '../model/ops'
import type { Slide } from '../model/types'
import { back, forward, presentedSlides, revealLabel, startPosition, toFirst, toLast, upNext } from './steps'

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
  const [a, b, c]: Slide[] = [plain(), { ...plain(), hidden: true }, plain()]
  const shown = presentedSlides([a, b, c])

  it('are left out', () => {
    expect(shown).toEqual([a, c])
  })

  it('start the presentation at the next shown slide', () => {
    expect(startPosition([a, b, c], shown, b.id)).toEqual({ index: 1, step: 0 })
    expect(startPosition([a, b, c], shown, a.id)).toEqual({ index: 0, step: 0 })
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
