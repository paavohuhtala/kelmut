import { newId } from './ids'
import type { Align, BlockKind, Edge, LayoutNode, Size } from './types'

type AreaOptions = { emphasis?: boolean; align?: Align; edge?: Edge }

const title = (opts: AreaOptions = {}): LayoutNode => ({ id: newId('s'), type: 'slot', block: null, role: 'title', accepts: ['heading'], ...opts })
const content = (prefer?: BlockKind, opts: AreaOptions = {}): LayoutNode => ({ id: newId('s'), type: 'slot', block: null, prefer, ...opts })

const split = (dir: 'row' | 'col') => (sizes: Size[], children: LayoutNode[]): LayoutNode => ({ id: newId('n'), type: 'split', dir, sizes, children })
const col = split('col')
const row = split('row')

/** Layouts are named by arrangement. Any area takes any content, and `prefer` only steers layout switches and the first add button. */
export type LayoutId = 'title' | 'section' | 'heading-content' | 'two-columns' | 'three-columns' | 'side-by-side' | 'one-area' | 'title-background'

export const templateNames: Record<LayoutId, string> = {
  title: 'Title',
  section: 'Section',
  'heading-content': 'Heading and content',
  'two-columns': 'Two columns',
  'three-columns': 'Three columns',
  'side-by-side': 'Side by side',
  'one-area': 'One area',
  'title-background': 'Title over background',
}

const titlePair = () => [title({ emphasis: true, align: 'end' }), content(undefined, { emphasis: true })]
const underHeading = (body: LayoutNode) => col(['band', 1], [title(), body])
const columns = (n: number) => underHeading(row(Array(n).fill(1), Array.from({ length: n }, () => content())))

export function templateTree(id: LayoutId): LayoutNode {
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

export const templateIds = Object.keys(templateNames) as LayoutId[]
