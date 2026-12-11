import { richFromPlain } from '../text/richDoc'
import { newId } from './ids'
import type { Block, RichBlock } from './types'

type Of<K extends Block['kind']> = Extract<Block, { kind: K }>

/** A copy that can sit beside the original. */
export const withNewId = <B extends Block>(block: B): B => ({ ...block, id: newId('b') })

export const headingBlock = (text = ''): Of<'heading'> => ({ id: newId('b'), kind: 'heading', content: richFromPlain(text, 'line') })
export const textBlock = (text = ''): Of<'text'> => ({ id: newId('b'), kind: 'text', content: richFromPlain(text, 'flow') })
export const quoteBlock = (text = '', attribution = ''): Of<'quote'> => ({
  id: newId('b'),
  kind: 'quote',
  content: richFromPlain(text, 'line'),
  attribution,
})
export const codeBlock = (code = ''): Of<'code'> => ({ id: newId('b'), kind: 'code', code })
export const imageBlock = (src: string, alt: string, caption?: string): Of<'image'> => ({
  id: newId('b'),
  kind: 'image',
  src,
  alt,
  ...(caption === undefined ? {} : { caption }),
})

/** An empty block of a text kind, ready to type into. */
export function emptyBlock(kind: RichBlock['kind'] | 'code'): Block {
  switch (kind) {
    case 'heading':
      return headingBlock()
    case 'text':
      return textBlock()
    case 'quote':
      return quoteBlock()
    case 'code':
      return codeBlock()
  }
}
