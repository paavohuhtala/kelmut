import { describe, expect, it } from 'vitest'
import { headingBlock, imageBlock, textBlock } from '../model/blocks'
import { slideFromLayout } from '../model/ops'
import { blocksIn } from '../model/tree'
import { clipText, readClip, writeClip } from './clipboard'

function fakeClipboard() {
  const data = new Map<string, string>()
  return { getData: (type: string) => data.get(type) ?? '', setData: (type: string, value: string) => void data.set(type, value), data }
}

describe('clipboard', () => {
  it('round-trips a block with a new id', () => {
    const clipboard = fakeClipboard()
    const block = textBlock('Hello')
    writeClip(clipboard, { kind: 'block', block })
    const clip = readClip(clipboard)
    expect(clip?.kind === 'block' && clip.block).toEqual({ ...block, id: expect.not.stringMatching(block.id) })
  })

  it('round-trips a slide with new ids throughout', () => {
    const clipboard = fakeClipboard()
    const slide = slideFromLayout('title', [headingBlock('Title'), textBlock('Sub')])
    writeClip(clipboard, { kind: 'slide', slide })
    const clip = readClip(clipboard)
    expect(clip?.kind).toBe('slide')
    if (clip?.kind !== 'slide') return
    expect(clip.slide.id).not.toBe(slide.id)
    expect(blocksIn(clip.slide.root).map((b) => b.id)).not.toContain(blocksIn(slide.root)[0].id)
    expect(clipText(clip)).toBe('Title\n\nSub')
  })

  it('gives other apps plain text', () => {
    const clipboard = fakeClipboard()
    writeClip(clipboard, { kind: 'block', block: imageBlock('asset:x', 'A harbour at dawn') })
    expect(clipboard.getData('text/plain')).toBe('A harbour at dawn')
  })

  it('ignores clipboard content that is not a clip', () => {
    const clipboard = fakeClipboard()
    clipboard.setData('application/x-kelmut-clip', '{broken')
    expect(readClip(clipboard)).toBeNull()
    clipboard.setData('application/x-kelmut-clip', JSON.stringify({ version: 99, kind: 'block', block: textBlock() }))
    expect(readClip(clipboard)).toBeNull()
  })
})
