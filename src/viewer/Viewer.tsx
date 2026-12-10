import type { Deck } from '../model/types'
import { Slide } from '../render/Slide'
import { ThemeContext } from '../themes'

/** Every slide of a deck, one under another, as it will print. */
export function Viewer({ deck }: { deck: Deck }) {
  return (
    <ThemeContext value={deck.theme}>
      <div className="viewer">
        {deck.slides.map((slide) => (
          <Slide key={slide.id} slide={slide} mode="print" />
        ))}
      </div>
    </ThemeContext>
  )
}
