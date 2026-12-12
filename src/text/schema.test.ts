import { describe, expect, it } from 'vitest'
import { richFromPlain } from './richDoc'
import { flowSchema, lineSchema, linkAttrs, linkFromTyped } from './schema'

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

describe('typed links', () => {
  it('adds https or mailto to a bare address', () => {
    expect(linkFromTyped(' example.com/talk ')).toBe('https://example.com/talk')
    expect(linkFromTyped('name@example.com')).toBe('mailto:name@example.com')
    expect(linkFromTyped('http://example.com')).toBe('http://example.com')
  })

  it('refuses scripts, other schemes and text that is not an address', () => {
    expect(linkFromTyped('javascript:alert(1)')).toBeNull()
    expect(linkFromTyped('file:///etc/passwd')).toBeNull()
    expect(linkFromTyped('lighthouse')).toBeNull()
  })
})
