import { SlideFrame } from '../../shared/layout'
import { sampleDeck } from '../../shared/sample'
import { renderStaticSlot } from '../../shared/SlotView'
import { ThemeContext, themes } from '../../shared/themes'
import { deckFromSample } from './model'

/** Every sample slide in every theme and colour variant, for reviewing themes side by side. Open with ?sheet. */
export function ThemeSheet() {
  const { slides } = deckFromSample(sampleDeck())
  return (
    <div className="theme-sheet">
      {themes.map((theme) => (
        <ThemeContext key={theme.id} value={theme.id}>
          {(['default', 'inverted'] as const).map((variant) => (
            <section key={variant} data-theme={theme.id} data-variant={variant}>
              <h2>
                {theme.name}, {variant}
              </h2>
              <div className="theme-sheet-row">
                {slides.map((slide) => (
                  <SlideFrame key={slide.id} node={slide.root} variant={variant} renderSlot={renderStaticSlot} />
                ))}
              </div>
            </section>
          ))}
        </ThemeContext>
      ))}
    </div>
  )
}
