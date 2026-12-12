import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { blankDeck } from '../model/ops'
import type { Deck } from '../model/types'
import { kindIcon } from '../render/AddContent'
import { Slide } from '../render/Slide'
import type { DeckEntry } from '../storage/decks'
import { useDeckStore } from '../store/useDeckStore'
import { ThemeContext } from '../themes'
import { showLink, type ShowMessage } from './showLink'
import {
  back,
  forward,
  presentedSlides,
  revealsOf,
  startPosition,
  toFirst,
  toLast,
  upNext,
  type Move,
  type Position,
  type UpNext,
} from './steps'
import './present.css'

export function PresenterViewRoute({ entry, startSlideId }: { entry: DeckEntry; startSlideId: string }) {
  const [deck] = useDeckStore(entry.docName, blankDeck)
  return (
    deck && (
      <ThemeContext value={deck.theme}>
        <PresenterView deckId={entry.id} deck={deck} startSlideId={startSlideId} />
      </ThemeContext>
    )
  )
}

const noMoving: ReadonlyMap<string, string> = new Map()

function PresenterView({ deckId, deck, startSlideId }: { deckId: string; deck: Deck; startSlideId: string }) {
  const slides = useMemo(() => presentedSlides(deck.slides), [deck.slides])
  const [at, setAt] = useState<Position>(() => startPosition(deck.slides, slides, startSlideId))
  const link = useRef<ReturnType<typeof showLink>>(null)
  const index = Math.min(at.index, slides.length - 1)
  const slide = slides[index]

  const move = (plan: (slides: Deck['slides'], at: Position) => Move | null) => {
    const next = plan(slides, at)
    if (!next) return
    link.current?.send({ type: 'move', move: next })
    setAt(next.to)
  }
  const end = () => {
    link.current?.send({ type: 'end' })
    window.close()
  }

  const keys: Record<string, () => void> = {
    ArrowRight: () => move(forward),
    ArrowDown: () => move(forward),
    PageDown: () => move(forward),
    ' ': () => move(forward),
    ArrowLeft: () => move(back),
    ArrowUp: () => move(back),
    PageUp: () => move(back),
    Home: () => move(toFirst),
    End: () => move(toLast),
    Escape: end,
  }
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const action = keys[e.key]
    if (!action || e.target instanceof HTMLButtonElement) return
    e.preventDefault()
    action()
  })
  const onShowMessage = useEffectEvent((message: ShowMessage) => {
    if (message.type === 'move') setAt(message.move.to)
    else if (message.type === 'at') setAt(message.at)
    else if (message.type === 'end') window.close()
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
          <button type="button" className="icon-button" aria-label="Previous" title="Previous" onClick={() => move(back)}>
            <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
          </button>
          <span>
            Slide {index + 1} of {slides.length}
          </span>
          <button type="button" className="icon-button" aria-label="Next" title="Next" onClick={() => move(forward)}>
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        <button type="button" className="button" onClick={end}>
          End
        </button>
      </header>
      <div className="presenter-view-current">
        <div className="presenter-view-slide">
          <Slide slide={slide} mode="present" motion={{ held, moving: noMoving }} />
        </div>
      </div>
      <div className="presenter-view-side">
        <section className="presenter-view-notes" aria-label="Speaker notes">
          {slide.notes?.trim() ? slide.notes : <p className="presenter-view-empty">No notes for this slide</p>}
        </section>
        <section className="presenter-view-next" aria-labelledby="presenter-view-next">
          <h2 id="presenter-view-next">Next</h2>
          <NextUp next={upNext(slides, { index, step: at.step })} />
        </section>
      </div>
    </div>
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
