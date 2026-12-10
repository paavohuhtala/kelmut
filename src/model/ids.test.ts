import { describe, expect, it } from 'vitest'
import { newId } from './ids'

describe('newId', () => {
  it('starts with the prefix and has a fixed length', () => {
    expect(newId('slide')).toMatch(/^slide[0-9a-z]{12}$/)
  })

  it('does not repeat', () => {
    const ids = new Set(Array.from({ length: 10_000 }, () => newId('b')))
    expect(ids.size).toBe(10_000)
  })
})
