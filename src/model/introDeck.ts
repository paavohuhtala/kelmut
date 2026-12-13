import { headingBlock, imageBlock, quoteBlock, textBlock } from './blocks'
import type { LayoutId } from './layouts'
import { slideFromLayout } from './ops'
import type { Block, Deck, SlideVariant } from './types'

const svg = (body: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

// A slide drawn as its areas, a heading band over two halves. The split sits in the middle, so any crop still shows it.
const layoutDrawing = svg(`
  <rect width="1600" height="1000" fill="#9aa7b1"/>
  <rect width="1600" height="230" fill="#f2f4f5"/>
  <rect x="380" y="95" width="840" height="40" rx="20" fill="#14171a"/>
  <rect y="270" width="780" height="730" fill="#dfe4e8"/>
  <rect x="820" y="270" width="780" height="730" fill="#4d6577"/>
  <rect x="380" y="360" width="340" height="28" rx="14" fill="#4d6577"/>
  <rect x="300" y="430" width="420" height="28" rx="14" fill="#4d6577"/>
  <rect x="440" y="500" width="280" height="28" rx="14" fill="#4d6577"/>
  <circle cx="1060" cy="520" r="90" fill="#f6d36b"/>
  <polygon points="880,1000 1140,640 1400,1000" fill="#2f4250"/>
  <polygon points="1180,1000 1360,760 1540,1000" fill="#3b5161"/>`)

type IntroSlide = { layout: LayoutId; blocks: Block[]; notes?: string; variant?: SlideVariant }

const slides = (): IntroSlide[] => [
  {
    layout: 'title',
    blocks: [headingBlock('Kelmut'), textBlock('Presentations as structured content')],
    notes: 'This deck is about Kelmut itself. Edit it, present it, or delete it from the home screen.',
  },
  {
    layout: 'heading-content',
    blocks: [
      headingBlock('You choose the content, the theme does the rest'),
      textBlock(
        'Each slide is a layout of areas, and each area holds one kind of content: a heading, text, an image, a quote or code. You decide what goes on the slide and roughly where. The theme decides the fonts, sizes, spacing and colours.\n- No boxes to drag into place\n- No fonts or colours to pick per slide\n- Change the theme and every slide follows',
      ),
    ],
  },
  {
    layout: 'one-area',
    blocks: [quoteBlock('A slide says what it contains. The theme decides how it looks.', 'Kelmut design principle')],
    variant: 'inverted',
  },
  {
    layout: 'side-by-side',
    blocks: [
      headingBlock('Layouts are splits, not positions'),
      textBlock(
        '- Press S and click an area to split it\n- Drag a divider to resize, and it snaps to halves, thirds and quarters\n- Drag content by its handle to another area or to the shelf',
      ),
      imageBlock(layoutDrawing, 'A slide drawn as its areas, a heading over a text half and a picture half'),
    ],
    notes: 'Changing the layout keeps the content. Whatever the new layout has no room for waits on the shelf.',
  },
  {
    layout: 'two-columns',
    blocks: [
      headingBlock('Motion without setup'),
      imageBlock(layoutDrawing, 'A slide drawn as its areas, a heading over a text half and a picture half'),
      {
        ...textBlock(
          'The drawing moved here from where it was on the slide before, instead of entering again. Content that appears on consecutive slides does that by itself.\nThis text waited for a press, because Reveal on click is on in its settings.',
        ),
        reveal: true,
      },
    ],
    notes: 'Present from the slide before this one to see both.',
  },
  {
    layout: 'two-columns',
    blocks: [
      headingBlock('Presenting'),
      textBlock(
        '- Click, the arrow keys or a clicker step through slides and reveals\n- Type a slide number and press Enter to jump to it\n- B or W blanks the screen, and the same key brings it back',
      ),
      textBlock(
        'The arrow next to Present opens the presenter view, with your notes, the next step and a timer. Either window moves both.',
      ),
    ],
    notes: 'These are your speaker notes. The presenter view shows them during the talk.',
  },
  {
    layout: 'heading-content',
    blocks: [
      headingBlock('Your decks stay on this device'),
      textBlock(
        'Decks save as you type and work offline. Nothing is sent anywhere. Export a deck to a file to keep a copy or open it in another browser.',
      ),
    ],
  },
  {
    layout: 'title',
    blocks: [headingBlock('Make it yours'), textBlock('Edit this deck, or start a new one from the home screen')],
    variant: 'inverted',
    notes: 'Press Ctrl+K, or ⌘K on a Mac, to find any command by name.',
  },
]

/** A deck about Kelmut, for first visits. */
export const introDeck = (): Deck => ({
  title: 'About Kelmut',
  theme: 'signal',
  slides: slides().map(({ layout, blocks, notes, variant }) => ({
    ...slideFromLayout(layout, blocks),
    ...(notes ? { notes } : {}),
    ...(variant ? { variant } : {}),
  })),
  shelf: [],
})
