import { describe, expect, it } from 'vitest'
import { imageBlock, textBlock } from '../model/blocks'
import type { SlotNode, SplitNode } from '../model/types'
import { childEdges, paddingFor, slideEdges } from './edges'

const area = (extra: Partial<SlotNode> = {}): SlotNode => ({ id: 'a', type: 'slot', block: null, ...extra })
const bleedingImage = area({ edge: 'bleed', block: imageBlock('x.png', 'x') })

describe('paddingFor', () => {
  it('keeps the theme margin on slide edges unless the area bleeds', () => {
    expect(paddingFor(area(), 'slide')).toBe('var(--pad)')
    expect(paddingFor(bleedingImage, 'slide')).toBe('0px')
  })

  it('never lets text bleed', () => {
    expect(paddingFor(area({ edge: 'bleed', block: textBlock('x') }), 'slide')).toBe('var(--pad)')
  })

  it('splits the gap between inset neighbours and keeps the full gap toward a bleeding one', () => {
    expect(paddingFor(area(), 'inset')).toBe('calc(var(--gap) / 2)')
    expect(paddingFor(area(), 'bleed')).toBe('var(--gap)')
  })

  it('meets a bleeding neighbour at the seam', () => {
    expect(paddingFor(bleedingImage, 'bleed')).toBe('calc(var(--seam) / 2)')
    expect(paddingFor(bleedingImage, 'inset')).toBe('0px')
  })
})

describe('childEdges', () => {
  const split: SplitNode = { id: 'r', type: 'split', dir: 'row', sizes: [1, 1], children: [area(), { ...bleedingImage, id: 'b' }] }

  it('reports what lies beside each child along the split', () => {
    expect(childEdges(split, slideEdges, 0)).toEqual({ ...slideEdges, right: 'bleed' })
    expect(childEdges(split, slideEdges, 1)).toEqual({ ...slideEdges, left: 'inset' })
  })
})
