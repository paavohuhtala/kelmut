import { describe, expect, it } from 'vitest'
import { headingBlock, textBlock } from '../model/blocks'
import { slideFromLayout } from '../model/ops'
import type { Slide } from '../model/types'
import { back, forward, presentedSlides, startPosition, toFirst, toLast } from './steps'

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
