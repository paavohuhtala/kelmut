import { describe, expect, it } from 'vitest'
import { richFromPlain } from './richDoc'
import { flowSchema, lineSchema, linkAttrs } from './schema'

describe('linkAttrs', () => {
  it.each(['https://example.com', 'http://example.com', 'mailto:a@example.com'])('keeps %s', (href) => {
    expect(linkAttrs(href)).toEqual({ href })
  })

  it.each(['javascript:alert(1)', '/relative', '#anchor', 'file:///c:/x'])('drops %s', (href) => {
    expect(linkAttrs(href)).toBe(false)
  })
})

describe('schemas', () => {
  it('accept documents built from plain text', () => {
    expect(() => flowSchema.nodeFromJSON(richFromPlain('a\n- b\n1. c', 'flow')).check()).not.toThrow()
    expect(() => lineSchema.nodeFromJSON(richFromPlain('a', 'line')).check()).not.toThrow()
  })
})
