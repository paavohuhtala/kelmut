import type { Ratio } from '../../shared/controls'
import type { Align, Block, Edge, LayoutNode, Size } from '../../shared/types'

export type ArrangementId = 'statement' | 'stack' | 'side' | 'gallery' | 'cover'
export type ArrangementOptions = { mirror: boolean; ratio: Ratio }

type Arrangement = {
  id: ArrangementId
  name: string
  fits: (blocks: Block[]) => boolean
  build: (blocks: Block[], options: ArrangementOptions) => LayoutNode
  options?: ('ratio' | 'mirror')[]
}

const isMedia = (b: Block) => b.kind === 'image' || b.kind === 'code' || b.kind === 'quote'
const count = (blocks: Block[], kind: Block['kind']) => blocks.filter((b) => b.kind === kind).length

const slot = (block: Block, opts: { emphasis?: boolean; align?: Align; edge?: Edge } = {}): LayoutNode => ({
  id: `slot-${block.id}`,
  type: 'slot',
  block,
  role: block.kind === 'heading' ? 'title' : undefined,
  ...opts,
})

function column(id: string, blocks: Block[]): LayoutNode {
  if (blocks.length === 1) return slot(blocks[0])
  const sizes: Size[] = blocks.map((b) => (b.kind === 'heading' ? 'band' : 1))
  return { id, type: 'split', dir: 'col', sizes, children: blocks.map((b) => slot(b)) }
}

function titleStack(id: string, blocks: Block[], single: Align): LayoutNode {
  const heading = blocks.find((b) => b.kind === 'heading')
  const rest = blocks.filter((b) => b !== heading)
  if (!heading || !rest.length) return { id, type: 'split', dir: 'col', sizes: [1], children: [slot(blocks[0], { emphasis: blocks[0].kind !== 'quote', align: single })] }
  const restNode = rest.length === 1 ? slot(rest[0], { emphasis: rest[0].kind === 'text' }) : column(`${id}-rest`, rest)
  return { id, type: 'split', dir: 'col', sizes: [3, 2], children: [slot(heading, { emphasis: true, align: 'end' }), restNode] }
}

const ratioSizes: Record<Ratio, [number, number]> = { '1/3': [1, 2], '1/2': [1, 1], '2/3': [2, 1] }

export const arrangements: Arrangement[] = [
  {
    id: 'statement',
    name: 'Statement',
    fits: (bs) =>
      (bs.length === 1 && (bs[0].kind === 'heading' || bs[0].kind === 'quote')) ||
      (bs.length === 2 && count(bs, 'heading') === 1 && count(bs, 'text') === 1),
    build: (bs) => titleStack('statement', bs, 'center'),
  },
  {
    id: 'cover',
    name: 'Cover image',
    fits: (bs) => count(bs, 'image') === 1 && bs.every((b) => b.kind === 'image' || b.kind === 'heading' || b.kind === 'text'),
    build: (bs) => {
      const image = bs.find((b) => b.kind === 'image')!
      const rest = bs.filter((b) => b !== image)
      return { id: 'cover', type: 'layers', children: [slot(image, { edge: 'bleed' }), titleStack('cover-fg', rest, 'end')] }
    },
  },
  {
    id: 'side',
    name: 'Side by side',
    options: ['ratio', 'mirror'],
    fits: (bs) => bs.some(isMedia) && bs.some((b) => !isMedia(b)),
    build: (bs, { ratio, mirror }) => {
      const prose = bs.filter((b) => !isMedia(b))
      const media = bs.filter(isMedia)
      const mediaNode = media.length === 1 && media[0].kind === 'image' ? slot(media[0], { edge: 'bleed' }) : column('side-media', media)
      const children = [column('side-prose', prose), mediaNode]
      const sizes: Size[] = [...ratioSizes[ratio]]
      return { id: 'side', type: 'split', dir: 'row', sizes: mirror ? sizes.reverse() : sizes, children: mirror ? children.reverse() : children }
    },
  },
  {
    id: 'gallery',
    name: 'Gallery',
    fits: (bs) => bs.filter(isMedia).length >= 2,
    build: (bs) => {
      const media = bs.filter(isMedia)
      const prose = bs.filter((b) => !isMedia(b))
      const row: LayoutNode = { id: 'gallery-row', type: 'split', dir: 'row', sizes: media.map(() => 1), children: media.map((b) => slot(b)) }
      if (!prose.length) return row
      const proseSizes = prose.map((b): Size => (b.kind === 'heading' ? 'band' : 1))
      return { id: 'gallery', type: 'split', dir: 'col', sizes: [...proseSizes, 4], children: [...prose.map((b) => slot(b)), row] }
    },
  },
  {
    id: 'stack',
    name: 'Stack',
    fits: (bs) => bs.length > 0,
    build: (bs) => column('stack', bs),
  },
]

const byId = (id: ArrangementId) => arrangements.find((a) => a.id === id)!

export function autoArrangement(blocks: Block[]): ArrangementId {
  const media = blocks.filter(isMedia).length
  if (byId('statement').fits(blocks)) return 'statement'
  if (byId('cover').fits(blocks) && count(blocks, 'text') === 0) return 'cover'
  if (media === 1 && byId('side').fits(blocks)) return 'side'
  if (media >= 2) return 'gallery'
  return 'stack'
}

export const resolveArrangement = (blocks: Block[], chosen: ArrangementId | null) =>
  byId(chosen && byId(chosen).fits(blocks) ? chosen : autoArrangement(blocks))

const emptyLayout: LayoutNode = { id: 'empty', type: 'slot', block: null }

export function buildLayout(blocks: Block[], chosen: ArrangementId | null, options: ArrangementOptions): LayoutNode {
  if (!blocks.length) return emptyLayout
  return resolveArrangement(blocks, chosen).build(blocks, options)
}
