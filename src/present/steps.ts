import { slotsInOrder } from '../model/tree'
import { blockKindLabel, isRich, type Block, type BlockKind, type Slide } from '../model/types'
import { plainText } from '../text/richDoc'

/** A place in a presentation: a slide, and how many of its held-back elements have been revealed. */
export type Position = { index: number; step: number }

/**
 * What a move does. Entrances play when a slide is entered going forward and when an element is revealed. Stepping back
 * never replays them.
 */
export type Move = { to: Position; kind: 'reveal' | 'hide' | 'slide'; direction: 'forward' | 'back' }

/** Works out a move from a place in the slides, or null when there is nowhere to go. */
export type Plan = (slides: Slide[], at: Position) => Move | null

/**
 * A position that holds while slides are added, moved or removed under a running presentation, and that both windows
 * read the same way. `index` is where the slide was, for when it is gone.
 */
export type Place = Position & { slideId: string }

export const placeOf = (slides: Slide[], at: Position): Place => ({ ...at, slideId: slides[at.index]?.id ?? '' })

/** Where a place is in the slides now. A removed slide gives way to the one that took its place. */
export function resolvePlace(slides: Slide[], place: Place): Position {
  const found = slides.findIndex((s) => s.id === place.slideId)
  const index = found >= 0 ? found : Math.max(0, Math.min(place.index, slides.length - 1))
  const step = found >= 0 ? Math.max(0, Math.min(place.step, revealsOf(slides[index]).length)) : 0
  return { index, step }
}

export const revealsOf = (slide: Slide) => slotsInOrder(slide.root).filter((s) => s.block?.reveal)

/** The next shown slide after `index`, or -1. Hidden slides are only reached by jumping to them. */
const shownAfter = (slides: Slide[], index: number) => slides.findIndex((s, i) => i > index && !s.hidden)
const shownBefore = (slides: Slide[], index: number) => slides.findLastIndex((s, i) => i < index && !s.hidden)

/** Starts on the given slide, or the next one shown when it is hidden. */
export function startPosition(slides: Slide[], slideId: string): Position {
  const from = slides.findIndex((s) => s.id === slideId)
  const index = from >= 0 && !slides[from].hidden ? from : shownAfter(slides, from)
  return { index: index >= 0 ? index : Math.max(0, shownAfter(slides, -1)), step: 0 }
}

export function forward(slides: Slide[], at: Position): Move | null {
  if (at.step < revealsOf(slides[at.index]).length) return { to: { ...at, step: at.step + 1 }, kind: 'reveal', direction: 'forward' }
  const index = shownAfter(slides, at.index)
  return index < 0 ? null : { to: { index, step: 0 }, kind: 'slide', direction: 'forward' }
}

/** Going back to a slide shows it as it was left, with everything revealed. */
export function back(slides: Slide[], at: Position): Move | null {
  if (at.step > 0) return { to: { ...at, step: at.step - 1 }, kind: 'hide', direction: 'back' }
  const index = shownBefore(slides, at.index)
  return index < 0 ? null : { to: { index, step: revealsOf(slides[index]).length }, kind: 'slide', direction: 'back' }
}

/** Jumps land on a slide with nothing revealed yet, hidden slides included. */
export function jumpTo(slides: Slide[], at: Position, index: number): Move | null {
  if (!slides[index] || (index === at.index && at.step === 0)) return null
  return { to: { index, step: 0 }, kind: 'slide', direction: index < at.index ? 'back' : 'forward' }
}

export const toFirst = (slides: Slide[], at: Position): Move | null => jumpTo(slides, at, shownAfter(slides, -1))

export function toLast(slides: Slide[], at: Position): Move | null {
  const index = shownBefore(slides, slides.length)
  if (index < 0) return null
  const step = revealsOf(slides[index]).length
  return at.index === index && at.step === step ? null : { to: { index, step }, kind: 'slide', direction: 'back' }
}

/** Shown slides after the current one. */
export const shownLeft = (slides: Slide[], index: number) => slides.filter((s, i) => i > index && !s.hidden).length

/** What the next press does, for the presenter. `left` counts the reveals before the next slide, this one included. */
export type UpNext = { kind: 'reveal'; block: BlockKind; label: string; left: number } | { kind: 'slide'; slide: Slide } | { kind: 'end' }

export function upNext(slides: Slide[], at: Position): UpNext {
  const reveals = revealsOf(slides[at.index])
  const block = reveals[at.step]?.block
  if (block) return { kind: 'reveal', block: block.kind, label: revealLabel(block), left: reveals.length - at.step }
  const next = slides[shownAfter(slides, at.index)]
  return next ? { kind: 'slide', slide: next } : { kind: 'end' }
}

const firstLine = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean) ?? ''

/** A short name for a revealed element: its first line of text, or an image's alt text. */
export function revealLabel(block: Block): string {
  const text = isRich(block) ? plainText(block.content) : block.kind === 'code' ? block.code : block.alt
  return firstLine(text) || blockKindLabel[block.kind]
}

/**
 * Typing a slide number and pressing Enter jumps to it. While a number is typed, Backspace takes off a digit and Escape
 * drops it, rather than going back or ending the presentation. Any other key drops it and does its usual action.
 * `handled` says the key went to the number.
 */
export function typeSlideNumber(typed: string, key: string): { typed: string; handled: boolean; number?: number } {
  if (/^\d$/.test(key)) return { typed: typed + key, handled: true }
  if (!typed) return { typed, handled: false }
  if (key === 'Enter') return { typed: '', handled: true, number: Number(typed) }
  if (key === 'Backspace') return { typed: typed.slice(0, -1), handled: true }
  if (key === 'Escape') return { typed: '', handled: true }
  return { typed: '', handled: false }
}

/** The audience screen covered in black or white, or showing the slide. */
export type Blank = 'black' | 'white' | null

const blankKeys: Record<string, Exclude<Blank, null>> = { b: 'black', B: 'black', w: 'white', W: 'white' }

/** B and W cover the audience screen, and the same key uncovers it. Undefined for any other key. */
export function blankFor(current: Blank, key: string): Blank | undefined {
  const color = blankKeys[key]
  if (!color) return undefined
  return current === color ? null : color
}
