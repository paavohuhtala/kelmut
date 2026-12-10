import { newId } from './ids'
import type { Align, BlockKind, Edge, LayoutNode, Size } from './types'

type AreaOptions = { emphasis?: boolean; align?: Align; edge?: Edge }

const title = (opts: AreaOptions = {}): LayoutNode => ({
  id: newId('s'),
  type: 'slot',
  block: null,
  role: 'title',
  accepts: ['heading'],
  ...opts,
})
const content = (prefer?: BlockKind, opts: AreaOptions = {}): LayoutNode => ({
  id: newId('s'),
  type: 'slot',
  block: null,
  ...(prefer ? { prefer } : {}),
  ...opts,
})

const split =
  (dir: 'row' | 'col') =>
  (sizes: Size[], children: LayoutNode[]): LayoutNode => ({ id: newId('n'), type: 'split', dir, sizes, children })
const col = split('col')
const row = split('row')

/** Layouts are named by arrangement. Any area takes any content, and `prefer` only steers layout switches and the first add button. */
export type LayoutId =
  | 'title'
  | 'section'
  | 'heading-content'
  | 'two-columns'
  | 'three-columns'
  | 'side-by-side'
  | 'one-area'
  | 'title-background'

export const layoutNames: Record<LayoutId, string> = {
  title: 'Title',
  section: 'Section',
  'heading-content': 'Heading and content',
  'two-columns': 'Two columns',
  'three-columns': 'Three columns',
  'side-by-side': 'Side by side',
  'one-area': 'One area',
  'title-background': 'Title over background',
}

export const layoutIds = Object.keys(layoutNames) as LayoutId[]

const titlePair = () => [title({ emphasis: true, align: 'end' }), content(undefined, { emphasis: true })]
const underHeading = (body: LayoutNode) => col(['band', 1], [title(), body])
const columns = (n: number) =>
  underHeading(
    row(
      Array.from({ length: n }, () => 1),
      Array.from({ length: n }, () => content()),
    ),
  )

export function layoutTree(id: LayoutId): LayoutNode {
  switch (id) {
    case 'title':
      return col([3, 2], titlePair())
    case 'section':
      return col([1], [title({ emphasis: true, align: 'center' })])
    case 'heading-content':
      return underHeading(content())
    case 'two-columns':
      return columns(2)
    case 'three-columns':
      return columns(3)
    case 'side-by-side':
      return row([1, 1], [underHeading(content()), content('image', { edge: 'bleed' })])
    case 'one-area':
      return col([1], [content(undefined, { align: 'center' })])
    case 'title-background':
      return { id: newId('n'), type: 'layers', children: [content('image', { edge: 'bleed' }), col([2, 1], titlePair())] }
  }
}

// Edge-to-edge and alignment are per-area choices, so they don't make a slide's layout custom.
function sameShape(a: LayoutNode, b: LayoutNode): boolean {
  if (a.type === 'slot' || b.type === 'slot') {
    return a.type === 'slot' && b.type === 'slot' && a.role === b.role && a.prefer === b.prefer && String(a.accepts) === String(b.accepts)
  }
  if (a.type !== b.type || a.children.length !== b.children.length) return false
  if (a.type === 'split' && b.type === 'split' && (a.dir !== b.dir || String(a.sizes) !== String(b.sizes))) return false
  return a.children.every((c, i) => sameShape(c, b.children[i]))
}

/** The layout a tree was made from, or null once its shape has been changed. */
export const layoutOf = (root: LayoutNode): LayoutId | null => layoutIds.find((id) => sameShape(root, layoutTree(id))) ?? null
