import { Palette } from 'lucide-react'
import type { Slide, ThemeId } from '../model/types'
import { ThemeContext, themes } from '../themes'
import { Popover } from './Popover'
import { Thumbnail } from './Thumbnail'

type Props = {
  current: ThemeId
  /** Shown in each theme: the deck's first slide and its first slide after that. */
  samples: Slide[]
  onPreview: (theme: ThemeId | null) => void
  onPick: (theme: ThemeId) => void
}

export function ThemeGallery({ current, samples, onPreview, onPick }: Props) {
  return (
    <Popover
      label="Theme"
      align="end"
      onClose={() => onPreview(null)}
      trigger={(props) => (
        <button type="button" className="toolbar-button" {...props}>
          <Palette size={16} strokeWidth={1.75} aria-hidden />
          Theme
        </button>
      )}
    >
      {(close) => (
        <div className="theme-gallery" onPointerLeave={() => onPreview(null)}>
          {themes.map((theme) => (
            <button
              key={theme.id}
              type="button"
              aria-label={theme.name}
              aria-pressed={theme.id === current}
              className="theme-option"
              onPointerEnter={() => onPreview(theme.id)}
              onFocus={() => onPreview(theme.id)}
              onClick={() => {
                onPick(theme.id)
                close()
              }}
            >
              <span className="theme-option-slides" inert>
                <ThemeContext value={theme.id}>
                  {samples.map((slide) => (
                    <span key={slide.id} className="theme-option-slide">
                      <Thumbnail slide={slide} />
                    </span>
                  ))}
                </ThemeContext>
              </span>
              <span className="theme-option-name">{theme.name}</span>
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}
