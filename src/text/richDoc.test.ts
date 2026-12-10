import { describe, expect, it } from 'vitest'
import { hasFormatting, isEmptyDoc, plainText, richFromPlain } from './richDoc'

describe('richFromPlain', () => {
  it('joins lines into one paragraph for line text', () => {
    expect(richFromPlain(' Two\n lines ', 'line')).toEqual({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Two lines' }] }],
    })
  })

  it('turns dash and number lines into lists and keeps paragraphs between them', () => {
    const doc = richFromPlain('Intro\n- one\n- two\n1. first\nOutro', 'flow')
    expect(doc.content?.map((n) => n.type)).toEqual(['paragraph', 'bullet_list', 'ordered_list', 'paragraph'])
    expect(doc.content?.[1].content).toHaveLength(2)
  })

  it('always produces a valid document', () => {
    expect(richFromPlain('', 'flow').content).toEqual([{ type: 'paragraph', content: [] }])
  })
})

describe('plainText', () => {
  it('reads paragraphs and list items as lines', () => {
    expect(plainText(richFromPlain('Intro\n- one\n- two', 'flow'))).toBe('Intro\none\ntwo')
  })

  it('treats hard breaks as spaces', () => {
    const doc = {
      type: 'doc' as const,
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }, { type: 'hard_break' }, { type: 'text', text: 'b' }] }],
    }
    expect(plainText(doc)).toBe('a b')
  })
})

it('isEmptyDoc ignores whitespace', () => {
  expect(isEmptyDoc(richFromPlain('  ', 'flow'))).toBe(true)
  expect(isEmptyDoc(richFromPlain('x', 'flow'))).toBe(false)
})

it('hasFormatting finds marks at any depth', () => {
  const doc = richFromPlain('- item', 'flow')
  expect(hasFormatting(doc)).toBe(false)
  const text = doc.content?.[0].content?.[0].content?.[0].content?.[0]
  if (text) text.marks = [{ type: 'strong' }]
  expect(hasFormatting(doc)).toBe(true)
})
