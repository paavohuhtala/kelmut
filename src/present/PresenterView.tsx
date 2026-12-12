import { ChevronLeft, ChevronRight, Eye, EyeOff, LayoutGrid, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { blankDeck, setTargetMinutes } from '../model/ops'
import type { Deck } from '../model/types'
import { kindIcon } from '../render/AddContent'
import { Slide } from '../render/Slide'
import type { DeckEntry } from '../storage/decks'
import { useDeckStore } from '../store/useDeckStore'
import { ThemeContext } from '../themes'
import { showLink, type ShowMessage } from './showLink'
import {
  back,
  blankFor,
  forward,
  jumpTo,
  revealsOf,
  shownLeft,
  startPosition,
  toFirst,
  toLast,
  typeSlideNumber,
  upNext,
  type Blank,
  type Move,
  type Position,
  type UpNext,
} from './steps'
import {
  elapsed,
  formatDuration,
  isRunning,
  pauseTimer,
  resetTimer,
  slidesLeft,
  startOnMove,
  startTimer,
  stoppedTimer,
  timeLeft,
  type Timer,
} from './timer'
import './present.css'

export function PresenterViewRoute({ entry, startSlideId }: { entry: DeckEntry; startSlideId: string }) {
  const [deck, store] = useDeckStore(entry.docName, blankDeck)
  return (
    deck && (
      <ThemeContext value={deck.theme}>
        <PresenterView
          deckId={entry.id}
          deck={deck}
          startSlideId={startSlideId}
          onTarget={(minutes) => store.update((d) => setTargetMinutes(d, minutes))}
        />
      </ThemeContext>
    )
  )
}

const noMoving: ReadonlyMap<string, string> = new Map()

type Props = { deckId: string; deck: Deck; startSlideId: string; onTarget: (minutes: number | undefined) => void }

function PresenterView({ deckId, deck, startSlideId, onTarget }: Props) {
  const [timer, setTimer] = useState<Timer>(stoppedTimer)
  const now = useNow()
  const { slides } = deck
  const [at, setAt] = useState<Position>(() => startPosition(slides, startSlideId))
  const [choosing, setChoosing] = useState(false)
  const [typed, setTyped] = useState('')
  const [blank, setBlank] = useState<Blank>(null)
  const link = useRef<ReturnType<typeof showLink>>(null)
  const index = Math.min(at.index, slides.length - 1)
  const slide = slides[index]

  const move = (plan: (slides: Deck['slides'], at: Position) => Move | null) => {
    const next = plan(slides, at)
    if (!next) return
    link.current?.send({ type: 'move', move: next })
    setAt(next.to)
    setTimer((t) => startOnMove(t, Date.now()))
  }
  const end = () => {
    link.current?.send({ type: 'end' })
    window.close()
  }

  const cover = (next: Blank) => {
    setBlank(next)
    link.current?.send({ type: 'blank', blank: next })
  }
  // A step while the audience screen is covered brings the slide back first, so nothing goes by unseen.
  const step = (plan: typeof forward) => (blank ? cover(null) : move(plan))

  const keys: Record<string, () => void> = {
    ArrowRight: () => step(forward),
    ArrowDown: () => step(forward),
    PageDown: () => step(forward),
    ' ': () => step(forward),
    ArrowLeft: () => step(back),
    ArrowUp: () => step(back),
    PageUp: () => step(back),
    Home: () => move(toFirst),
    End: () => move(toLast),
    Escape: end,
  }
  const jump = (slideNumber: number) => move((s, from) => jumpTo(s, from, slideNumber - 1))

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (choosing || e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return
    const number = typeSlideNumber(typed, e.key)
    if (number.typed !== typed) {
      link.current?.send({ type: 'typed', typed: number.typed })
      setTyped(number.typed)
    }
    const blankTo = blankFor(blank, e.key)
    const action = number.handled ? () => number.number && jump(number.number) : blankTo !== undefined ? () => cover(blankTo) : keys[e.key]
    if (!action || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    action()
  })
  const onShowMessage = useEffectEvent((message: ShowMessage) => {
    if (message.type === 'move') {
      setAt(message.move.to)
      setTimer((t) => startOnMove(t, Date.now()))
    } else if (message.type === 'at') {
      setAt(message.at)
      setBlank(message.blank)
    } else if (message.type === 'blank') setBlank(message.blank)
    else if (message.type === 'end') window.close()
    else if (message.type === 'typed') setTyped(message.typed)
  })

  useEffect(() => {
    const opened = showLink(deckId, (message) => onShowMessage(message))
    link.current = opened
    opened.send({ type: 'where' })
    window.addEventListener('keydown', onKey)
    return () => {
      opened.close()
      window.removeEventListener('keydown', onKey)
    }
  }, [deckId])

  useEffect(() => {
    document.title = deck.title ? `${deck.title} presenter view` : 'Presenter view'
  }, [deck.title])

  if (!slide) return null
  const reveals = revealsOf(slide)
  const held = new Set(reveals.slice(at.step).map((s) => s.id))

  return (
    <div className="presenter-view">
      <header className="presenter-view-bar">
        <div className="presenter-view-steps">
          <button type="button" className="toolbar-button" aria-haspopup="dialog" onClick={() => setChoosing(true)}>
            <LayoutGrid size={16} strokeWidth={1.75} aria-hidden />
            Slides
          </button>
          <button type="button" className="icon-button" aria-label="Previous" title="Previous" onClick={() => step(back)}>
            <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
          </button>
          <span>
            Slide {index + 1} of {slides.length}
          </span>
          <button type="button" className="icon-button" aria-label="Next" title="Next" onClick={() => step(forward)}>
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        <div className="presenter-view-steps">
          {blank && <output className="presenter-view-notice">Audience screen is {blank}</output>}
          {blank ? (
            <button type="button" className="button is-primary" onClick={() => cover(null)}>
              <Eye size={14} strokeWidth={2} aria-hidden />
              Show
            </button>
          ) : (
            <button type="button" className="toolbar-button" title="Blank the audience screen (B)" onClick={() => cover('black')}>
              <EyeOff size={16} strokeWidth={1.75} aria-hidden />
              Blank
            </button>
          )}
          <button type="button" className="button" onClick={end}>
            End
          </button>
        </div>
      </header>
      <div className="presenter-view-main">
        <div className={`presenter-view-slide${blank ? ' is-blanked' : ''}`}>
          <Slide slide={slide} mode="present" motion={{ held, moving: noMoving }} />
        </div>
        <div className="presenter-view-times">
          <span>{clock.format(now)}</span>
          <span className="presenter-view-timer">
            <span>{formatDuration(elapsed(timer, now))}</span>
            {isRunning(timer) ? (
              <button
                type="button"
                className="icon-button"
                aria-label="Pause timer"
                title="Pause timer"
                onClick={() => setTimer(pauseTimer(timer, Date.now()))}
              >
                <Pause size={16} strokeWidth={1.75} aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                className="icon-button"
                aria-label="Start timer"
                title="Start timer"
                onClick={() => setTimer(startTimer(timer, Date.now()))}
              >
                <Play size={16} strokeWidth={1.75} aria-hidden />
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label="Reset timer"
              title="Reset timer"
              onClick={() => setTimer(resetTimer(timer, Date.now()))}
            >
              <RotateCcw size={16} strokeWidth={1.75} aria-hidden />
            </button>
          </span>
          <TargetTime minutes={deck.targetMinutes} elapsedMs={elapsed(timer, now)} onChange={onTarget} />
          <span>{slidesLeft(shownLeft(slides, index))}</span>
        </div>
      </div>
      <div className="presenter-view-side">
        <section className="presenter-view-notes" aria-label="Speaker notes">
          {slide.notes?.trim() ? slide.notes : <p className="presenter-view-empty">No notes for this slide</p>}
        </section>
        <section className="presenter-view-next" aria-labelledby="presenter-view-next">
          {typed ? (
            <GoTo slides={slides} slideNumber={Number(typed)} />
          ) : (
            <>
              <h2 id="presenter-view-next">Next</h2>
              <NextUp next={upNext(slides, { index, step: at.step })} />
            </>
          )}
        </section>
      </div>
      {choosing && (
        <SlideGrid
          slides={slides}
          current={index}
          onPick={(i) => {
            setChoosing(false)
            jump(i + 1)
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  )
}

/** Where Enter goes with a slide number typed. */
function GoTo({ slides, slideNumber }: { slides: Deck['slides']; slideNumber: number }) {
  const slide = slides[slideNumber - 1]
  if (!slide)
    return (
      <h2 id="presenter-view-next" className="is-warning">
        No slide {slideNumber}
      </h2>
    )
  return (
    <>
      <h2 id="presenter-view-next" className="is-accent">
        Go to slide {slideNumber}
      </h2>
      <div className="presenter-view-next-slide">
        <Slide slide={slide} mode="thumbnail" />
      </div>
    </>
  )
}

function NextUp({ next }: { next: UpNext }) {
  if (next.kind === 'end') return <p className="presenter-view-empty">End of presentation</p>
  if (next.kind === 'slide')
    return (
      <div className="presenter-view-next-slide">
        <Slide slide={next.slide} mode="thumbnail" />
      </div>
    )
  const Icon = kindIcon[next.block]
  return (
    <div className="presenter-view-reveal">
      <p className="presenter-view-reveal-label">
        <Icon size={18} strokeWidth={1.75} aria-hidden />
        <span>{next.label}</span>
      </p>
      <p className="presenter-view-empty">{next.left} until next slide</p>
    </div>
  )
}

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/** The current time, updated every second. */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [])
  return now
}

type TargetProps = { minutes: number | undefined; elapsedMs: number; onChange: (minutes: number | undefined) => void }

/** The time left against the deck's target. Clicking it sets the target, and an empty one removes it. */
function TargetTime({ minutes, elapsedMs, onChange }: TargetProps) {
  const [editing, setEditing] = useState(false)
  if (editing)
    return (
      <input
        className="presenter-view-target"
        type="number"
        min={1}
        aria-label="Target time in minutes"
        placeholder="Minutes"
        defaultValue={minutes}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the field only appears because it was asked for
        autoFocus
        onBlur={(e) => {
          onChange(e.currentTarget.value ? Number(e.currentTarget.value) : undefined)
          setEditing(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.stopPropagation()
            setEditing(false)
          }
        }}
      />
    )
  // Matches timeLeft, which reads over once a whole second has passed the target.
  const over = minutes !== undefined && elapsedMs - minutes * 60_000 >= 1000
  return (
    <button type="button" className={`presenter-view-left${over ? ' is-over' : ''}`} title="Target time" onClick={() => setEditing(true)}>
      {minutes === undefined ? 'Set target' : timeLeft(minutes, elapsedMs)}
    </button>
  )
}

type GridProps = { slides: Deck['slides']; current: number; onPick: (index: number) => void; onClose: () => void }

/** Every slide, hidden ones faded, to jump to. Escape or a click outside the slides closes it. */
function SlideGrid({ slides, current, onPick, onClose }: GridProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    element?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus()
  }, [])
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape closes the dialog natively
    <dialog
      ref={dialog}
      className="presenter-view-grid"
      aria-label="Slides"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <ol>
        {slides.map((slide, i) => (
          <li key={slide.id}>
            <button
              type="button"
              aria-label={`Slide ${i + 1}${slide.hidden ? ', hidden' : ''}`}
              aria-current={i === current}
              className={slide.hidden ? 'is-hidden' : undefined}
              onClick={() => onPick(i)}
            >
              <span className="presenter-view-grid-number">{i + 1}</span>
              <Slide slide={slide} mode="thumbnail" />
            </button>
          </li>
        ))}
      </ol>
    </dialog>
  )
}
