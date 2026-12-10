import { EyeOff, Plus } from 'lucide-react'
import type { Slide } from '../model/types'
import { Thumbnail } from './Thumbnail'

type Props = {
  slides: Slide[]
  currentId: string
  onSelect: (slideId: string) => void
  onAdd: () => void
}

export function Rail({ slides, currentId, onSelect, onAdd }: Props) {
  const current = Math.max(
    0,
    slides.findIndex((s) => s.id === currentId),
  )
  return (
    <nav className="rail" aria-label="Slides">
      {/* One tab stop for the whole rail. Arrow keys move between slides, so long decks don't trap Tab. */}
      <ol>
        {slides.map((slide, i) => (
          <li key={slide.id}>
            <button
              type="button"
              className={['thumb', i === current && 'is-current', slide.hidden && 'is-hidden'].filter(Boolean).join(' ')}
              aria-current={i === current}
              tabIndex={i === current ? 0 : -1}
              aria-label={`Slide ${i + 1}${slide.hidden ? ', hidden' : ''}`}
              onClick={() => onSelect(slide.id)}
              onKeyDown={(e) => {
                const last = slides.length - 1
                const next = { ArrowUp: current - 1, ArrowDown: current + 1, Home: 0, End: last }[e.key]
                if (next === undefined || e.altKey || e.ctrlKey || e.metaKey) return
                e.preventDefault()
                const index = Math.max(0, Math.min(last, next))
                onSelect(slides[index].id)
                e.currentTarget.closest('ol')?.querySelectorAll<HTMLButtonElement>('.thumb')[index]?.focus()
              }}
            >
              <span className="thumb-number">{i + 1}</span>
              <span className="thumb-slide" inert>
                <Thumbnail slide={slide} />
                {slide.hidden && (
                  <span className="thumb-hidden">
                    <EyeOff size={12} strokeWidth={2} />
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="rail-new-slide" aria-label="New slide" title="New slide" onClick={onAdd}>
        <Plus size={18} strokeWidth={1.75} />
      </button>
    </nav>
  )
}
