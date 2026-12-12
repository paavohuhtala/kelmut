import { describe, expect, it, vi } from 'vitest'
import { headingBlock } from '../model/blocks'
import { slideFromLayout } from '../model/ops'
import { perform, readShowKey } from './controls'

const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
})

describe('keys while presenting', () => {
  it('steps forward and back with the same keys in both windows', () => {
    for (const k of ['ArrowRight', 'PageDown', ' ', 'Enter']) expect(readShowKey(key(k), '', null).action?.kind).toBe('step')
    for (const k of ['ArrowLeft', 'PageUp', 'Backspace']) expect(readShowKey(key(k), '', null).action?.kind).toBe('step')
  })

  it('leaves keys with modifiers to the browser, and keeps a typed number', () => {
    expect(readShowKey(key('1', { ctrlKey: true }), '', null)).toEqual({ typed: '', handled: false })
    expect(readShowKey(key('ArrowRight', { altKey: true }), '3', null)).toEqual({ typed: '3', handled: false })
  })

  it('jumps to a typed number on Enter instead of stepping', () => {
    const read = readShowKey(key('Enter'), '2', null)
    const slides = [slideFromLayout('title', [headingBlock('a')]), slideFromLayout('title', [headingBlock('b')])]
    expect(read.action?.kind).toBe('move')
    expect(read.action?.kind === 'move' && read.action.plan(slides, { index: 0, step: 0 })?.to).toEqual({ index: 1, step: 0 })
  })

  it('drops a typed number on any other key', () => {
    expect(readShowKey(key('x'), '3', null)).toEqual({ typed: '', action: undefined, handled: false })
  })

  it('uncovers the audience screen on a step instead of moving', () => {
    const show = { blank: 'black' as const, move: vi.fn<() => void>(), cover: vi.fn<(blank: unknown) => void>(), end: vi.fn<() => void>() }
    const read = readShowKey(key('ArrowRight'), '', 'black')
    if (read.action) perform(read.action, show)
    expect(show.cover).toHaveBeenCalledWith(null)
    expect(show.move).not.toHaveBeenCalled()
  })
})
