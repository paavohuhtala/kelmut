import { ChevronDown, LayoutTemplate, TriangleAlert } from 'lucide-react'
import { useId, useMemo } from 'react'
import { layoutIds, layoutNames, layoutOf, type LayoutId } from '../model/layouts'
import { displacesContent, fitLayout } from '../model/ops'
import type { Deck, Slide as SlideData } from '../model/types'
import { Slide } from '../render/Slide'
import { Popover } from './Popover'

type Props = {
  deck: Deck
  slide: SlideData
  onPreview: (slide: SlideData | null) => void
  onPick: (layout: LayoutId) => void
}

/** The current slide's layout. Each option shows this slide's content in that layout, and hovering shows it on the canvas. */
export function LayoutPicker({ deck, slide, onPreview, onPick }: Props) {
  const current = layoutOf(slide.root)
  const name = current ? layoutNames[current] : 'Custom'
  return (
    <Popover
      label="Layout"
      onClose={() => onPreview(null)}
      trigger={(props) => (
        <button type="button" className="toolbar-button" aria-label={`Layout, ${name}`} {...props}>
          <LayoutTemplate size={16} strokeWidth={1.75} aria-hidden />
          {name}
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden />
        </button>
      )}
    >
      {(close) => (
        <LayoutOptions
          deck={deck}
          slide={slide}
          current={current}
          onPreview={onPreview}
          onPick={(layout) => {
            onPick(layout)
            close()
          }}
        />
      )}
    </Popover>
  )
}

function LayoutOptions({ deck, slide, current, onPreview, onPick }: Props & { current: LayoutId | null }) {
  const warningId = useId()
  // Fitting makes new area ids, so each option is built once per open popover and the canvas preview reuses it.
  const options = useMemo(
    () =>
      layoutIds.map((id) => ({
        id,
        preview: { ...slide, root: fitLayout(deck, slide, id).root },
        displaces: displacesContent(slide, id),
      })),
    [deck, slide],
  )
  return (
    <div className="layout-picker" onPointerLeave={() => onPreview(null)}>
      {options.map(({ id, preview, displaces }) => (
        <button
          key={id}
          type="button"
          className={displaces ? 'layout-option is-displacing' : 'layout-option'}
          aria-label={layoutNames[id]}
          aria-pressed={id === current}
          aria-describedby={displaces ? `${warningId}-${id}` : undefined}
          onPointerEnter={() => onPreview(preview)}
          onFocus={() => onPreview(preview)}
          onClick={() => onPick(id)}
        >
          <span className="layout-option-slide" inert>
            <Slide slide={preview} mode="preview" />
          </span>
          {displaces && (
            <span className="layout-option-warning" id={`${warningId}-${id}`} title="Some content won't fit" aria-hidden>
              <TriangleAlert size={12} strokeWidth={2} aria-hidden />
              <span className="visually-hidden">Some content won't fit</span>
            </span>
          )}
          <span className="layout-option-name">{layoutNames[id]}</span>
        </button>
      ))}
    </div>
  )
}
