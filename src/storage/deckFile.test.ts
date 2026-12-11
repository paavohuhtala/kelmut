import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { imageBlock, textBlock } from '../model/blocks'
import { slideFromLayout } from '../model/ops'
import type { Deck } from '../model/types'
import { DeckFileError, imageSources, packDeck, unpackDeck } from './deckFile'

const deck: Deck = {
  title: 'Harbour',
  theme: 'clear',
  slides: [slideFromLayout('side-by-side', [textBlock('Hi'), imageBlock('asset:abc', 'Boats')])],
  shelf: [{ block: imageBlock('asset:def', 'Nets'), sourceSlideId: 's', sourceTitle: 'S' }],
}

describe('deck files', () => {
  it('round-trips the deck, its document and its images', () => {
    const assets = new Map([['abc', { type: 'image/png', bytes: new Uint8Array([1, 2, 3]) }]])
    const file = unpackDeck(packDeck({ deck, update: new Uint8Array([9, 8]), assets }))
    expect(file.deck).toEqual(deck)
    expect([...file.update]).toEqual([9, 8])
    expect(file.assets.get('abc')?.type).toBe('image/png')
    expect([...(file.assets.get('abc')?.bytes ?? [])]).toEqual([1, 2, 3])
  })

  it('finds images on slides and on the shelf', () => {
    expect([...imageSources(deck)]).toEqual(['asset:abc', 'asset:def'])
  })

  it('refuses files that are not Kelmut decks', () => {
    expect(() => unpackDeck(strToU8('hello'))).toThrow(DeckFileError)
    const other = zipSync({ 'manifest.json': strToU8(JSON.stringify({ format: 'other', version: 1 })) })
    expect(() => unpackDeck(other)).toThrow('Not a Kelmut deck')
    const newer = zipSync({ 'manifest.json': strToU8(JSON.stringify({ format: 'kelmut-deck', version: 2 })) })
    expect(() => unpackDeck(newer)).toThrow('Unsupported version 2')
  })
})
