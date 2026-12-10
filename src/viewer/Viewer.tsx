import { Play } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Deck } from '../model/types'
import { Presenter } from '../present/Presenter'
import { Slide } from '../render/Slide'
import { ThemeContext } from '../themes'

/** Every slide of a deck, one under another, with a way to present it. */
export function Viewer({ deck }: { deck: Deck }) {
  const [presenting, setPresenting] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  const endPresenting = (slideId: string) => {
    setPresenting(false)
    list.current?.querySelector(`[data-slide-id="${slideId}"]`)?.scrollIntoView({ block: 'center' })
  }

  return (
    <ThemeContext value={deck.theme}>
      <header className="viewer-bar">
        <button type="button" className="button is-primary" onClick={() => setPresenting(true)}>
          <Play size={14} strokeWidth={2} aria-hidden />
          Present
        </button>
      </header>
      <div className="viewer" ref={list}>
        {deck.slides.map((slide) => (
          <div key={slide.id} data-slide-id={slide.id}>
            <Slide slide={slide} mode="print" />
          </div>
        ))}
      </div>
      {presenting && <Presenter slides={deck.slides} startSlideId={deck.slides[0].id} onExit={endPresenting} />}
    </ThemeContext>
  )
}
