import { describe, expect, it } from 'vitest'
import { layoutIds, layoutOf, layoutTree } from './layouts'
import { setEdge, slotsInOrder, splitArea } from './tree'

describe('layouts', () => {
  it.each(layoutIds)('%s is recognised from its own tree', (id) => {
    expect(layoutOf(layoutTree(id))).toBe(id)
  })

  it('uses fresh ids every time', () => {
    const a = slotsInOrder(layoutTree('two-columns')).map((s) => s.id)
    const b = slotsInOrder(layoutTree('two-columns')).map((s) => s.id)
    expect(a.some((id) => b.includes(id))).toBe(false)
  })

  it('gives every layout with a heading exactly one title area', () => {
    for (const id of layoutIds.filter((l) => l !== 'one-area')) {
      expect(slotsInOrder(layoutTree(id)).filter((s) => s.role === 'title')).toHaveLength(1)
    }
  })

  it('is still the same layout after a per-area edge change', () => {
    const root = layoutTree('side-by-side')
    const image = slotsInOrder(root).find((s) => s.prefer === 'image')
    expect(image && layoutOf(setEdge(root, image.id, 'inset'))).toBe('side-by-side')
  })

  it('becomes custom after a split', () => {
    const root = layoutTree('heading-content')
    const body = slotsInOrder(root)[1]
    expect(layoutOf(splitArea(root, body.id, 'row', 0.5, 'new'))).toBeNull()
  })
})
