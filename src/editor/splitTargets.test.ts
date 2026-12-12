import { describe, expect, it } from 'vitest'
import { cutAt } from './splitTargets'

describe('cutting an area', () => {
  it('cuts top to bottom when pointing near the top or bottom edge', () => {
    expect(cutAt(0.3, 0.05)).toMatchObject({ dir: 'row', step: { label: '1/3' } })
    expect(cutAt(0.74, 0.95)).toMatchObject({ dir: 'row', step: { label: '3/4' } })
  })

  it('cuts side to side when pointing near a side', () => {
    expect(cutAt(0.02, 0.5)).toMatchObject({ dir: 'col', step: { label: '1/2' } })
    expect(cutAt(0.9, 0.26)).toMatchObject({ dir: 'col', step: { label: '1/4' } })
  })

  it("doesn't guess in the middle", () => {
    expect(cutAt(0.5, 0.5)).toBeNull()
    expect(cutAt(0.6, 0.4)).toBeNull()
  })
})
