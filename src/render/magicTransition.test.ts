import { describe, expect, it } from 'vitest'
import { codeBlock, headingBlock, imageBlock, textBlock } from '../model/blocks'
import { duplicateOf, slideFromLayout } from '../model/ops'
import { blocksIn } from '../model/tree'
import { matchedBlocks } from './magicTransition'

describe('matchedBlocks', () => {
  it('pairs content that is the same on both slides, under one name per pair', () => {
    const from = slideFromLayout('title-background', [headingBlock('Next season'), imageBlock('coast.png', 'Coast')])
    const to = slideFromLayout('side-by-side', [headingBlock('Next season'), textBlock('Plans'), imageBlock('coast.png', 'Another alt')])
    const names = matchedBlocks(from, to)
    const [fromImage, fromHeading] = blocksIn(from.root)
    const [toHeading, , toImage] = blocksIn(to.root)
    expect(names.get(fromHeading.id)).toBe(names.get(toHeading.id))
    expect(names.get(fromImage.id)).toBe(names.get(toImage.id))
    expect(names.get(fromImage.id)).not.toBe(names.get(fromHeading.id))
    expect(names.size).toBe(4)
  })

  it('matches across duplicated slides, whose blocks have new ids', () => {
    const slide = slideFromLayout('two-columns', [headingBlock('Same'), codeBlock('x()'), textBlock('y')])
    expect(matchedBlocks(slide, duplicateOf(slide)).size).toBe(6)
  })

  it('needs the same kind, not just the same text', () => {
    const from = slideFromLayout('one-area', [textBlock('Same words')])
    const to = slideFromLayout('section', [headingBlock('Same words')])
    expect(matchedBlocks(from, to).size).toBe(0)
  })

  it('pairs repeated content once', () => {
    const from = slideFromLayout('two-columns', [textBlock('x'), textBlock('x')])
    const to = slideFromLayout('one-area', [textBlock('x')])
    expect(matchedBlocks(from, to).size).toBe(2)
  })
})
