import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { EyeOff, Plus } from 'lucide-react'

type Props = {
  slideIds: string[]
  current: number
  onSelectSlide: (index: number) => void
  onAddSlide: () => void
  /** Layouts offered on hover over New slide. The callback closes the popup. */
  newSlideLayouts?: (close: () => void) => ReactNode
  renderThumb: (index: number) => ReactNode
  thumbProps?: (index: number) => HTMLAttributes<HTMLButtonElement> & { isDropTarget?: boolean; isHidden?: boolean }
  canvas: ReactNode
  bottomPanel?: ReactNode
  /** Leave out to give the canvas the panel's width. */
  inspector?: ReactNode
  onCanvasMouseDown?: () => void
}

export function EditorShell(props: Props) {
  const { slideIds, current, onSelectSlide, onAddSlide, newSlideLayouts, renderThumb, thumbProps, canvas, bottomPanel, inspector, onCanvasMouseDown } = props
  return (
    <div className={`shell${inspector ? '' : ' no-inspector'}`}>
      <nav className="rail" aria-label="Slides">
        {/* One tab stop for the whole rail. Arrow keys move between slides, so long decks don't trap Tab. */}
        <ol
          onKeyDown={(e) => {
            const last = slideIds.length - 1
            const next = { ArrowUp: current - 1, ArrowDown: current + 1, Home: 0, End: last }[e.key]
            if (next === undefined || e.altKey || e.ctrlKey || e.metaKey) return
            e.preventDefault()
            const index = Math.max(0, Math.min(last, next))
            onSelectSlide(index)
            e.currentTarget.querySelectorAll<HTMLButtonElement>('.thumb')[index]?.focus()
          }}
        >
          {slideIds.map((id, i) => {
            const { isDropTarget, isHidden, ...extra } = thumbProps?.(i) ?? {}
            return (
              <li key={id}>
                <button
                  type="button"
                  {...extra}
                  className={`thumb${i === current ? ' is-current' : ''}${isDropTarget ? ' is-drop-target' : ''}${isHidden ? ' is-hidden' : ''}`}
                  aria-current={i === current}
                  tabIndex={i === current ? 0 : -1}
                  aria-label={`Slide ${i + 1}${isHidden ? ', hidden' : ''}`}
                  onClick={() => onSelectSlide(i)}
                >
                  <span className="thumb-number">{i + 1}</span>
                  <span className="thumb-slide" inert>
                    {renderThumb(i)}
                    {isHidden && (
                      <span className="thumb-hidden">
                        <EyeOff size={12} strokeWidth={2} />
                      </span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        <NewSlideButton onAdd={onAddSlide} layouts={newSlideLayouts} />
      </nav>
      <div className="workspace">
        <main className="canvas" onMouseDown={onCanvasMouseDown}>
          <div className="canvas-slide">{canvas}</div>
        </main>
        {bottomPanel}
      </div>
      {inspector && <aside className="inspector">{inspector}</aside>}
    </div>
  )
}

export function InspectorSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="inspector-section">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

/** A blank slide in the rail. Clicking adds one like the last slide. Hovering offers the other layouts. */
function NewSlideButton({ onAdd, layouts }: { onAdd: () => void; layouts?: (close: () => void) => ReactNode }) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const closing = useRef<number>(undefined)

  const open = () => {
    window.clearTimeout(closing.current)
    if (layouts && button.current) setAnchor(button.current.getBoundingClientRect())
  }
  const close = () => setAnchor(null)
  const closeSoon = () => (closing.current = window.setTimeout(close, 200))

  useEffect(() => {
    if (!anchor) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [anchor])

  return (
    <div className="rail-new" onPointerEnter={open} onPointerLeave={closeSoon}>
      <button ref={button} type="button" className="rail-new-slide" aria-label="New slide" title="New slide" onClick={onAdd}>
        <Plus size={18} strokeWidth={1.75} />
      </button>
      {anchor &&
        createPortal(
          <div
            className="new-slide-popup"
            role="dialog"
            aria-label="New slide layout"
            style={{ left: anchor.right + 8, top: Math.max(8, Math.min(anchor.top - 40, window.innerHeight - 440)) }}
            onPointerEnter={open}
            onPointerLeave={closeSoon}
          >
            {layouts?.(close)}
          </div>,
          document.body,
        )}
    </div>
  )
}
