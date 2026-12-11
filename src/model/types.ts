import { plainText, type RichDoc } from '../text/richDoc'

export type BlockKind = 'heading' | 'text' | 'image' | 'quote' | 'code'

/** Fill crops the image to cover its area. Fit shows all of it. */
export type ImageFit = 'cover' | 'contain'
/** Which part of the image stays in view when it's cropped, or where it sits when it's fitted. A CSS object-position. */
export type Anchor = `${'top' | 'center' | 'bottom'} ${'left' | 'center' | 'right'}`

/** `reveal` holds the block back in a presentation until the next click. */
type BlockBase = { id: string; reveal?: boolean }
/**
 * Text that doesn't fit steps down the theme's type scale and then overflows, which keeps sizes consistent across
 * slides. `shrinkToFit` lets it get as small as it needs to instead.
 */
type TextSizing = { shrinkToFit?: boolean }

export type Block = BlockBase &
  (
    | ({ kind: 'heading'; content: RichDoc } & TextSizing)
    | ({ kind: 'text'; content: RichDoc } & TextSizing)
    | { kind: 'image'; src: string; alt: string; caption?: string; fit?: ImageFit; anchor?: Anchor }
    | ({ kind: 'quote'; content: RichDoc; attribution: string } & TextSizing)
    | ({ kind: 'code'; code: string } & TextSizing)
  )

export type RichBlock = Extract<Block, { content: RichDoc }>
export const isRichKind = (kind: BlockKind): kind is RichBlock['kind'] => kind === 'heading' || kind === 'text' || kind === 'quote'
export const isRich = (block: Block): block is RichBlock => isRichKind(block.kind)
export const richKindOf = (kind: RichBlock['kind']) => (kind === 'text' ? 'flow' : 'line')

/** A ratio share of the split, or the theme's fixed band height for heading rows. Never sized by content. */
export type Size = number | 'band'
export type Align = 'start' | 'center' | 'end'
export type Edge = 'bleed' | 'inset'

/**
 * A slot with a role is a role area: it only takes the kinds in `accepts`. Any other slot is a content area that takes
 * any block. `prefer` is a soft hint for layout mapping and the empty state, never a restriction.
 */
export type SlotNode = {
  id: string
  type: 'slot'
  block: Block | null
  role?: 'title'
  accepts?: BlockKind[]
  prefer?: BlockKind
  edge?: Edge
  emphasis?: boolean
  align?: Align
}
export type SplitNode = { id: string; type: 'split'; dir: 'row' | 'col'; sizes: Size[]; children: LayoutNode[] }
export type LayersNode = { id: string; type: 'layers'; children: [background: LayoutNode, foreground: LayoutNode] }
export type LayoutNode = SplitNode | LayersNode | SlotNode

export type SlideVariant = 'default' | 'inverted'
export type Slide = { id: string; root: LayoutNode; variant?: SlideVariant; hidden?: boolean; notes?: string }
export type ShelfItem = { block: Block; sourceSlideId: string; sourceTitle: string }
export type ThemeId = 'clear' | 'editorial' | 'signal'
export type Deck = { title: string; theme: ThemeId; slides: Slide[]; shelf: ShelfItem[] }

export const blockKinds: BlockKind[] = ['heading', 'text', 'image', 'quote', 'code']

export const blockKindLabel: Record<BlockKind, string> = {
  heading: 'Heading',
  text: 'Text',
  image: 'Image',
  quote: 'Quote',
  code: 'Code',
}

/** Only images can reach the slide edge. Text always keeps the theme's margin. */
export const canBleed = (block: Block | null) => !block || block.kind === 'image'

/** First line of a block's text, for titles, outlines and shelf previews. */
/** All of a block's text: what it says, or for an image its alt text. */
export const blockText = (block: Block) =>
  block.kind === 'image' ? block.alt : block.kind === 'code' ? block.code : plainText(block.content)

export const blockSummary = (block: Block) => blockText(block).split('\n')[0]
