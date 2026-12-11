import { describe, expect, it } from 'vitest'
import { headingBlock, imageBlock, textBlock } from './blocks'
import { layoutTree } from './layouts'
import {
  blocksIn,
  canSwap,
  cloneTree,
  fillTree,
  findSlot,
  insertArea,
  removeArea,
  setBlock,
  slotsInOrder,
  splitArea,
  swapBlocks,
  swapNeighbour,
} from './tree'
import type { LayoutNode, SlotNode, SplitNode } from './types'

const slot = (id: string, extra: Partial<SlotNode> = {}): SlotNode => ({ id, type: 'slot', block: null, ...extra })
const row = (id: string, sizes: SplitNode['sizes'], children: LayoutNode[]): SplitNode => ({
  id,
  type: 'split',
  dir: 'row',
  sizes,
  children,
})
const sizesOf = (node: LayoutNode) => (node.type === 'split' ? node.sizes : null)

describe('fillTree', () => {
  it('puts headings only in the title area', () => {
    const heading = headingBlock('Title')
    const body = textBlock('Body')
    const { root, leftover } = fillTree(layoutTree('heading-content'), [body, heading])
    const [title, content] = slotsInOrder(root)
    expect(title.block).toBe(heading)
    expect(content.block).toBe(body)
    expect(leftover).toEqual([])
  })

  it('sends an extra heading to the leftovers rather than a content area', () => {
    const second = headingBlock('Second')
    const { leftover } = fillTree(layoutTree('heading-content'), [headingBlock('First'), second])
    expect(leftover).toEqual([second])
  })

  it('lets preferences claim before free areas', () => {
    const image = imageBlock('a.png', 'A')
    const text = textBlock('Text')
    const { root } = fillTree(layoutTree('side-by-side'), [image, text])
    const slots = slotsInOrder(root)
    expect(slots.find((s) => s.prefer === 'image')?.block).toBe(image)
    expect(slots.find((s) => !s.role && !s.prefer)?.block).toBe(text)
  })

  it('keeps blocks in order when nothing prefers them', () => {
    const blocks = [textBlock('1'), textBlock('2'), textBlock('3'), textBlock('4')]
    const { root, leftover } = fillTree(layoutTree('three-columns'), blocks)
    expect(blocksIn(root)).toEqual(blocks.slice(0, 3))
    expect(leftover).toEqual([blocks[3]])
  })
})

describe('splitArea', () => {
  it('nests a new split across the parent direction', () => {
    const root = splitArea(row('r', [1, 1], [slot('a'), slot('b')]), 'a', 'col', 0.5, 'new')
    expect(root.type === 'split' && root.children[0].type).toBe('split')
    expect(slotsInOrder(root).map((s) => s.id)).toEqual(['a', 'new', 'b'])
  })

  it('adds a sibling along the parent direction and splits only that share', () => {
    const root = splitArea(row('r', [2, 1], [slot('a'), slot('b')]), 'a', 'row', 0.25, 'new')
    expect(sizesOf(root)).toEqual([0.5, 1.5, 1])
  })

  it('creates a content area that keeps only the soft preference and edge', () => {
    const root = splitArea(row('r', [1], [slot('a', { prefer: 'image', edge: 'bleed', align: 'center' })]), 'a', 'row', 0.5, 'new')
    expect(findSlot(root, 'new')).toEqual({ id: 'new', type: 'slot', block: null, prefer: 'image', edge: 'bleed' })
  })

  it('never copies a role to the new area', () => {
    const root = splitArea(row('r', [1], [slot('a', { role: 'title', accepts: ['heading'], prefer: 'heading' })]), 'a', 'row', 0.5, 'new')
    expect(findSlot(root, 'new')).toEqual({ id: 'new', type: 'slot', block: null })
  })
})

describe('insertArea', () => {
  it('keeps equal splits equal', () => {
    expect(sizesOf(insertArea(row('r', [1, 1], [slot('a'), slot('b')]), 'r', 1, null, 'new'))).toEqual([1, 1, 1])
  })

  it('gives the new area the average share of an unequal split', () => {
    expect(sizesOf(insertArea(row('r', [3, 1], [slot('a'), slot('b')]), 'r', 2, null, 'new'))).toEqual([3, 1, 2])
  })
})

describe('removeArea', () => {
  it('gives the removed share to the neighbour before it', () => {
    expect(sizesOf(removeArea(row('r', [1, 2, 1], [slot('a'), slot('b'), slot('c')]), 'b'))).toEqual([3, 1])
  })

  it('collapses a split left with one child', () => {
    expect(removeArea(row('r', [1, 1], [slot('a'), slot('b')]), 'a')).toEqual(slot('b'))
  })

  it('empties the last area instead of removing it', () => {
    const block = textBlock('x')
    expect(removeArea(slot('a', { block }), 'a')).toEqual(slot('a'))
  })

  it('keeps a band when removing a ratio area', () => {
    const root: LayoutNode = { id: 'c', type: 'split', dir: 'col', sizes: ['band', 1, 1], children: [slot('t'), slot('a'), slot('b')] }
    expect(sizesOf(removeArea(root, 'a'))).toEqual(['band', 2])
  })
})

describe('swapNeighbour', () => {
  const title = slot('t', { role: 'title', accepts: ['heading'], block: headingBlock() })
  const root = row('r', [1, 1, 1], [title, slot('x', { block: textBlock() }), slot('y')])

  it('finds the next area in reading order', () => {
    expect(swapNeighbour(root, 'x', 1)?.id).toBe('y')
    expect(swapNeighbour(root, 'y', 1)).toBeUndefined()
  })

  it('skips areas that would refuse the content', () => {
    expect(swapNeighbour(root, 'x', -1)).toBeUndefined()
    expect(swapNeighbour(root, 'y', -1)?.id).toBe('x')
  })
})

describe('swapBlocks', () => {
  it('exchanges the content of two areas', () => {
    const a = textBlock('a')
    const root = swapBlocks(row('r', [1, 1], [slot('x', { block: a }), slot('y')]), 'x', 'y')
    expect(slotsInOrder(root).map((s) => s.block)).toEqual([null, a])
  })

  it('is refused when a role area would get the wrong kind', () => {
    const title = slot('t', { role: 'title', accepts: ['heading'] })
    expect(canSwap(slot('x', { block: textBlock() }), title)).toBe(false)
    expect(canSwap(slot('x', { block: headingBlock() }), title)).toBe(true)
    expect(canSwap(slot('x'), slot('x'))).toBe(false)
  })
})

describe('cloneTree', () => {
  const layout = layoutTree('heading-content')
  const root = setBlock(layout, slotsInOrder(layout)[0].id, headingBlock('x'))
  const ids = (node: LayoutNode): string[] => [node.id, ...(node.type === 'slot' ? [] : node.children.flatMap(ids))]

  it('gives every node a new id', () => {
    const copy = cloneTree(root, true)
    expect(ids(copy).filter((id) => ids(root).includes(id))).toEqual([])
  })

  it('copies content with new block ids, or leaves areas empty', () => {
    const original = blocksIn(root)
    const copied = blocksIn(cloneTree(root, true))
    expect(copied.map((b) => b.kind)).toEqual(original.map((b) => b.kind))
    expect(copied).toHaveLength(1)
    expect(copied[0].id).not.toBe(original[0].id)
    expect(blocksIn(cloneTree(root, false))).toEqual([])
  })
})
