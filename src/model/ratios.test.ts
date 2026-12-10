import { describe, expect, it } from 'vitest'
import { dividerPair, nearestStep, resizePair, stepPair } from './ratios'

describe('ratios', () => {
  it('snaps to the nearest step and clamps outside the range', () => {
    expect(nearestStep(0.3).label).toBe('1/3')
    expect(nearestStep(0.05).label).toBe('1/4')
    expect(nearestStep(0.99).label).toBe('3/4')
  })

  it('resizes only the pair around a divider', () => {
    expect(resizePair([1, 1, 2], 0, 0.25)).toEqual([0.5, 1.5, 2])
  })

  it('has no divider next to a band', () => {
    expect(dividerPair(['band', 1], 0)).toBeNull()
    expect(resizePair(['band', 1], 0, 0.5)).toEqual(['band', 1])
  })

  it('steps through the snaps and stops at the ends', () => {
    const [a, b] = stepPair([1, 1], 0, 1) as number[]
    expect(a / (a + b)).toBeCloseTo(2 / 3)
    expect(stepPair([3, 1], 0, 1)).toBeNull()
    expect(stepPair([1, 3], 0, -1)).toBeNull()
  })
})
