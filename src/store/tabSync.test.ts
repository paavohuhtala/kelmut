import { afterEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import { syncTabs } from './tabSync'

vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} })

const stops: (() => void)[] = []
afterEach(() => stops.splice(0).forEach((stop) => stop()))

function tab(name: string, text = '') {
  const doc = new Y.Doc()
  if (text) doc.getText('t').insert(0, text)
  stops.push(syncTabs(name, doc))
  return doc
}

const text = (doc: Y.Doc) => doc.getText('t').toString()

describe('syncing tabs', () => {
  it('carries changes to the other open tabs', async () => {
    const a = tab('carry')
    const b = tab('carry')
    a.getText('t').insert(0, 'Harbour')
    await vi.waitFor(() => expect(text(b)).toBe('Harbour'))
    b.getText('t').insert(7, ' light')
    await vi.waitFor(() => expect(text(a)).toBe('Harbour light'))
  })

  it('brings a tab that opens later up to date, both ways', async () => {
    const a = tab('late', 'Old')
    const b = tab('late')
    await vi.waitFor(() => expect(text(b)).toBe('Old'))
    const c = new Y.Doc()
    c.getText('t').insert(0, 'New ')
    stops.push(syncTabs('late', c))
    await vi.waitFor(() => expect(text(a)).toBe(text(c)))
    expect(text(a)).toContain('New')
    expect(text(a)).toContain('Old')
  })

  it('keeps documents with different names apart', async () => {
    const a = tab('one')
    const b = tab('two')
    a.getText('t').insert(0, 'Mine')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(text(b)).toBe('')
  })
})
