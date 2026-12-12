import { back, forward, jumpTo, toFirst, toLast, typeSlideNumber, blankFor, type Blank, type Plan } from './steps'

/** What a key does while presenting. Both windows read keys the same way. */
export type ShowAction =
  /** Forward and back uncover a covered audience screen instead of moving, so nothing goes by unseen. */
  { kind: 'step'; plan: Plan } | { kind: 'move'; plan: Plan } | { kind: 'cover'; blank: Blank } | { kind: 'end' }

const keyActions: Record<string, ShowAction> = {
  ArrowRight: { kind: 'step', plan: forward },
  ArrowDown: { kind: 'step', plan: forward },
  PageDown: { kind: 'step', plan: forward },
  ' ': { kind: 'step', plan: forward },
  Enter: { kind: 'step', plan: forward },
  ArrowLeft: { kind: 'step', plan: back },
  ArrowUp: { kind: 'step', plan: back },
  PageUp: { kind: 'step', plan: back },
  Backspace: { kind: 'step', plan: back },
  Home: { kind: 'move', plan: toFirst },
  End: { kind: 'move', plan: toLast },
  Escape: { kind: 'end' },
}

type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>

/**
 * Reads a key press: the slide number being typed after it, and the action it takes, if any. A key the number takes
 * has no other action. Keys with Ctrl, Alt or Meta belong to the browser and leave everything as it was.
 */
export function readShowKey(e: Key, typed: string, blank: Blank): { typed: string; action?: ShowAction; handled: boolean } {
  if (e.ctrlKey || e.metaKey || e.altKey) return { typed, handled: false }
  const number = typeSlideNumber(typed, e.key)
  if (number.handled) {
    const slideNumber = number.number
    const action: ShowAction | undefined = slideNumber
      ? { kind: 'move', plan: (slides, at) => jumpTo(slides, at, slideNumber - 1) }
      : undefined
    return { typed: number.typed, action, handled: true }
  }
  const blankTo = blankFor(blank, e.key)
  const action: ShowAction | undefined = blankTo === undefined ? keyActions[e.key] : { kind: 'cover', blank: blankTo }
  return { typed: number.typed, action, handled: !!action }
}

type Window = { blank: Blank; move: (plan: Plan) => void; cover: (blank: Blank) => void; end: () => void }

export function perform(action: ShowAction, show: Window) {
  if (action.kind === 'step') {
    if (show.blank) show.cover(null)
    else show.move(action.plan)
  } else if (action.kind === 'move') show.move(action.plan)
  else if (action.kind === 'cover') show.cover(action.blank)
  else show.end()
}
