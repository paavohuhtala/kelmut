import { describe, expect, it } from 'vitest'
import { headingBlock, imageBlock, textBlock } from '../model/blocks'
import { slideFromLayout } from '../model/ops'
import { blocksIn } from '../model/tree'
import { clipFormats, readClip } from './clipboard'

describe('clipboard', () => {
  it('round-trips a block with a new id', () => {
    const block = textBlock('Hyvää päivää <3')
    const clip = readClip(clipFormats({ kind: 'block', block })['text/html'])
    expect(clip?.kind === 'block' && clip.block).toEqual({ ...block, id: expect.not.stringMatching(block.id) })
  })

  it('round-trips a slide with new ids throughout', () => {
    const slide = slideFromLayout('title', [headingBlock('Title'), textBlock('Sub')])
    const formats = clipFormats({ kind: 'slide', slide })
    const clip = readClip(formats['text/html'])
    expect(clip?.kind).toBe('slide')
    if (clip?.kind !== 'slide') return
    expect(clip.slide.id).not.toBe(slide.id)
    expect(blocksIn(clip.slide.root).map((b) => b.id)).not.toContain(blocksIn(slide.root)[0].id)
    expect(formats['text/plain']).toBe('Title\n\nSub')
  })

  it('gives other apps readable text and HTML', () => {
    const formats = clipFormats({ kind: 'block', block: imageBlock('asset:x', 'Boats & <nets>') })
    expect(formats['text/plain']).toBe('Boats & <nets>')
    expect(formats['text/html']).toContain('<p>Boats &amp; &lt;nets&gt;</p>')
  })

  it('ignores HTML that carries no clip', () => {
    expect(readClip('<p>Hello</p>')).toBeNull()
    expect(readClip('<div data-kelmut-clip="bm90IGpzb24=">x</div>')).toBeNull()
  })
})
