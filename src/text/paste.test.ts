import { Fragment, Slice } from 'prosemirror-model'
import { describe, expect, it } from 'vitest'
import { cleanSlice, sliceFromText } from './paste'
import { flowSchema, lineSchema } from './schema'

const flow = (json: unknown) => flowSchema.nodeFromJSON(json)
const p = (text = '', marks?: unknown[]) => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text, ...(marks ? { marks } : {}) }] : [],
})
const docOf = (...content: unknown[]) => ({ type: 'doc', content })
const json = (slice: Slice) => slice.content.toJSON()

describe('cleanSlice', () => {
  it('turns no-break spaces into spaces and drops zero-width ones', () => {
    const slice = new Slice(flow(docOf(p('a\u00a0b\u200bc'))).content, 1, 1)
    expect(json(cleanSlice(slice, flowSchema, 'flow'))).toEqual([p('a bc')])
  })

  it('drops empty paragraphs between paragraphs', () => {
    const lineBreak = { type: 'paragraph', content: [{ type: 'hard_break' }] }
    const slice = new Slice(flow(docOf(p('a'), p(), p('b'), lineBreak, p('c'))).content, 1, 1)
    expect(json(cleanSlice(slice, flowSchema, 'flow'))).toEqual([p('a'), p('b'), p('c')])
  })

  it('keeps an open slice open so pasting joins the paragraph', () => {
    const slice = new Slice(flow(docOf(p('a'), p('b'))).content, 1, 1)
    const cleaned = cleanSlice(slice, flowSchema, 'flow')
    expect([cleaned.openStart, cleaned.openEnd]).toEqual([1, 1])
  })

  it('joins pasted paragraphs into one line for headings', () => {
    const lines = [p('a', [{ type: 'strong' }]), p(), p('b'), p('c')].map((n) => lineSchema.nodeFromJSON(n))
    expect(json(cleanSlice(new Slice(Fragment.from(lines), 1, 1), lineSchema, 'line'))).toEqual([
      { type: 'text', text: 'a', marks: [{ type: 'strong' }] },
      { type: 'text', text: ' b c' },
    ])
  })
})

describe('sliceFromText', () => {
  it('makes lists from "- " and "1. " lines in body text', () => {
    const slice = sliceFromText('Intro\r\n- one\r\n- two', flowSchema, 'flow')
    expect(json(slice).map((n: { type: string }) => n.type)).toEqual(['paragraph', 'bullet_list'])
  })

  it('makes one line for headings', () => {
    expect(json(sliceFromText('Big\nnews', lineSchema, 'line'))).toEqual([p('Big news')])
  })
})
