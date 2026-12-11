import { EyeOff, Plus } from 'lucide-react'
import { useState, type MouseEvent } from 'react'
import type { Slide } from '../model/types'
import { Thumbnail } from './Thumbnail'

type Props = {
  slides: Slide[]
  currentId: string
  onSelect: (slideId: string) => void
  onAdd: () => void
  /** Whether what is being dragged can land on this slide. */
  canDropOn: (slide: Slide) => boolean
  onDropOn: (slide: Slide) => void
  onContextMenu: (e: MouseEvent, slide: Slide) => void
  onMove: (slideId: string, toIndex: number) => void
}

export function Rail({ slides, currentId, onSelect, onAdd, canDropOn, onDropOn, onContextMenu, onMove }: Props) {
  const [dropTarget, setDropTarget] = useState<string | null>(null)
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
              className={['thumb', i === current && 'is-current', slide.hidden && 'is-hidden', dropTarget === slide.id && 'is-drop-target']
                .filter(Boolean)
                .join(' ')}
              onDragOver={(e) => {
                if (!canDropOn(slide)) return
                e.preventDefault()
                setDropTarget(slide.id)
              }}
              onDragLeave={() => setDropTarget(null)}
              onDrop={(e) => {
                e.preventDefault()
                setDropTarget(null)
                onDropOn(slide)
              }}
              aria-current={i === current}
              tabIndex={i === current ? 0 : -1}
              aria-label={`Slide ${i + 1}${slide.hidden ? ', hidden' : ''}`}
              onClick={() => onSelect(slide.id)}
              onContextMenu={(e) => onContextMenu(e, slide)}
              onKeyDown={(e) => {
                const thumbs = e.currentTarget.closest('ol')
                const focusThumb = (index: number) =>
                  requestAnimationFrame(() => thumbs?.querySelectorAll<HTMLButtonElement>('.thumb')[index]?.focus())
                if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                  e.preventDefault()
                  const to = Math.max(0, Math.min(slides.length - 1, i + (e.key === 'ArrowUp' ? -1 : 1)))
                  onMove(slide.id, to)
                  focusThumb(to)
                  return
                }
                const last = slides.length - 1
                const next = { ArrowUp: current - 1, ArrowDown: current + 1, Home: 0, End: last }[e.key]
                if (next === undefined || e.altKey || e.ctrlKey || e.metaKey) return
                e.preventDefault()
                const index = Math.max(0, Math.min(last, next))
                onSelect(slides[index].id)
                thumbs?.querySelectorAll<HTMLButtonElement>('.thumb')[index]?.focus()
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
