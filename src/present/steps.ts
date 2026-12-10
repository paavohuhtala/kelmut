import { slotsInOrder } from '../model/tree'
import type { Slide } from '../model/types'

/** A place in a presentation: a slide, and how many of its held-back elements have been revealed. */
export type Position = { index: number; step: number }

/**
 * What a move does. Entrances play when a slide is entered going forward and when an element is revealed. Stepping back
 * never replays them.
 */
export type Move = { to: Position; kind: 'reveal' | 'hide' | 'slide'; direction: 'forward' | 'back' }

export const revealsOf = (slide: Slide) => slotsInOrder(slide.root).filter((s) => s.block?.reveal)

export const presentedSlides = (slides: Slide[]) => slides.filter((s) => !s.hidden)

/** Starts on the given slide, or the next one shown when it is hidden. */
export function startPosition(all: Slide[], shown: Slide[], slideId: string): Position {
  const from = all.findIndex((s) => s.id === slideId)
  const index = shown.findIndex((s) => all.indexOf(s) >= from)
  return { index: Math.max(0, index), step: 0 }
}

export function forward(slides: Slide[], at: Position): Move | null {
  if (at.step < revealsOf(slides[at.index]).length) return { to: { ...at, step: at.step + 1 }, kind: 'reveal', direction: 'forward' }
  if (at.index + 1 >= slides.length) return null
  return { to: { index: at.index + 1, step: 0 }, kind: 'slide', direction: 'forward' }
}

/** Going back to a slide shows it as it was left, with everything revealed. */
export function back(slides: Slide[], at: Position): Move | null {
  if (at.step > 0) return { to: { ...at, step: at.step - 1 }, kind: 'hide', direction: 'back' }
  if (at.index === 0) return null
  return { to: { index: at.index - 1, step: revealsOf(slides[at.index - 1]).length }, kind: 'slide', direction: 'back' }
}

export const toFirst = (_slides: Slide[], at: Position): Move | null =>
  at.index === 0 && at.step === 0 ? null : { to: { index: 0, step: 0 }, kind: 'slide', direction: 'back' }

export function toLast(slides: Slide[], at: Position): Move | null {
  const index = slides.length - 1
  const step = revealsOf(slides[index]).length
  return at.index === index && at.step === step ? null : { to: { index, step }, kind: 'slide', direction: 'back' }
}
