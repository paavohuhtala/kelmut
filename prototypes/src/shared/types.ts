import { plainText, type RichDoc } from './richText'

export type BlockKind = 'heading' | 'text' | 'image' | 'quote' | 'code'

/** `reveal` holds the block back in a presentation until the next click. */
type BlockBase = { id: string; reveal?: boolean }

export type Block = BlockBase &
  (
    | { kind: 'heading'; content: RichDoc }
    | { kind: 'text'; content: RichDoc }
    | { kind: 'image'; src: string; alt: string; caption?: string; fit?: ImageFit; anchor?: Anchor }
    | { kind: 'quote'; content: RichDoc; attribution: string }
    | { kind: 'code'; code: string }
  )

/** A ratio share of the split, or the theme's fixed band height (used for heading rows). Never sized by content. */
export type Size = number | 'band'

export type Align = 'start' | 'center' | 'end'

/** Fill crops the image to cover its area. Fit shows all of it. */
export type ImageFit = 'cover' | 'contain'
/** Which part of the image stays in view when it's cropped, or where it sits when it's fitted. A CSS object-position. */
export type Anchor = `${'top' | 'center' | 'bottom'} ${'left' | 'center' | 'right'}`

export type Edge = 'bleed' | 'inset'

/**
 * A slot with a role is a role area: it only takes the kinds in `accepts`. Any other slot is a content area
 * that takes any block. `prefer` is a soft hint for layout mapping and the empty state, never a restriction.
 */
export type LayoutNode =
  | { id: string; type: 'split'; dir: 'row' | 'col'; sizes: Size[]; children: LayoutNode[] }
  | { id: string; type: 'layers'; children: [LayoutNode, LayoutNode] }
  | {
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

export const canBleed = (block: Block | null) => !block || block.kind === 'image'

export type SlotNode = Extract<LayoutNode, { type: 'slot' }>
export type SplitNode = Extract<LayoutNode, { type: 'split' }>

export const blockKinds: BlockKind[] = ['heading', 'text', 'image', 'quote', 'code']

export const blockKindLabel: Record<BlockKind, string> = {
  heading: 'Heading',
  text: 'Text',
  image: 'Image',
  quote: 'Quote',
  code: 'Code',
}

/** First line of a block's text, for titles, outlines and shelf previews. */
export function blockSummary(block: Block): string {
  const text = block.kind === 'image' ? block.alt : block.kind === 'code' ? block.code : plainText(block.content)
  return text.split('\n')[0]
}
