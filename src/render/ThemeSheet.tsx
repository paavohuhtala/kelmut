import { layoutNames, layoutOf } from '../model/layouts'
import { introDeck } from '../model/introDeck'
import { sampleDeck } from '../model/sample'
import type { SlideVariant } from '../model/types'
import { Slide } from './Slide'
import { ThemeContext, themes } from '../themes'

const variants: SlideVariant[] = ['default', 'inverted']
const slides = [...sampleDeck().slides, ...introDeck().slides]

/** The built-in decks in every theme and variant, for checking themes side by side and for screenshot tests. */
export function ThemeSheet() {
  return (
    <div className="theme-sheet">
      {themes.map((theme) =>
        variants.map((variant) => (
          <section key={`${theme.id}-${variant}`} data-theme={theme.id} data-variant={variant}>
            <h2>
              {theme.name}, {variant}
            </h2>
            <ThemeContext value={theme.id}>
              <div className="theme-sheet-grid">
                {slides.map((slide) => (
                  <figure key={slide.id}>
                    <Slide slide={{ ...slide, variant }} mode="print" />
                    <figcaption>{layoutNames[layoutOf(slide.root) ?? 'one-area']}</figcaption>
                  </figure>
                ))}
              </div>
            </ThemeContext>
          </section>
        )),
      )}
    </div>
  )
}
