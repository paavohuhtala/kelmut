import { Schema, type MarkSpec, type NodeSpec } from 'prosemirror-model'
import type { RichKind } from './richDoc'

// Google Docs wraps a whole copy in <b style="font-weight: normal">, which isn't bold.
const unlessNormalWeight = (dom: HTMLElement) => dom.style.fontWeight !== 'normal' && null

const marks: Record<string, MarkSpec> = {
  strong: {
    parseDOM: [
      { tag: 'strong', getAttrs: unlessNormalWeight },
      { tag: 'b', getAttrs: unlessNormalWeight },
      { style: 'font-weight', getAttrs: (value) => /^(bold|bolder|[6-9]00)$/.test(value) && null },
    ],
    toDOM: () => ['strong', 0],
  },
  em: { parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
  code: {
    parseDOM: [{ tag: 'code' }, { style: 'font-family', getAttrs: (value) => /mono|courier|consolas|menlo/i.test(value) && null }],
    toDOM: () => ['code', 0],
  },
  link: {
    attrs: { href: {} },
    inclusive: false,
    parseDOM: [{ tag: 'a[href]', getAttrs: (dom) => linkAttrs(dom.getAttribute('href') ?? '') }],
    toDOM: (mark) => ['a', { href: mark.attrs.href, rel: 'noopener noreferrer' }, 0],
  },
}

/** Only links that work outside the page they came from, and never scripts. */
export const linkAttrs = (href: string) => (/^(https?:|mailto:)/i.test(href) ? { href } : false)

/**
 * A typed address as a link: `example.com` gets https and `name@example.com` gets mailto. Null for anything a link
 * can't safely point to, such as a script.
 */
export function linkFromTyped(typed: string): string | null {
  const text = typed.trim()
  if (/^[a-z][a-z\d+.-]*:/i.test(text)) return linkAttrs(text) ? text : null
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(text)) return `mailto:${text}`
  return /^[^\s/]+\.[^\s/]+/.test(text) ? `https://${text}` : null
}

const inlineNodes: Record<string, NodeSpec> = {
  text: { group: 'inline' },
  hard_break: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
}

// Pasted headings, divs and table cells all become plain paragraphs. The theme decides how text looks.
const paragraph: NodeSpec = {
  content: 'inline*',
  group: 'block',
  parseDOM: ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'td', 'th'].map((tag) => ({ tag })),
  toDOM: () => ['p', 0],
}

export const flowSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph,
    bullet_list: { content: 'list_item+', group: 'block', parseDOM: [{ tag: 'ul' }], toDOM: () => ['ul', 0] },
    ordered_list: {
      content: 'list_item+',
      group: 'block',
      attrs: { order: { default: 1 } },
      parseDOM: [{ tag: 'ol', getAttrs: (dom) => ({ order: Number(dom.getAttribute('start') ?? 1) }) }],
      toDOM: (node) => (node.attrs.order === 1 ? ['ol', 0] : ['ol', { start: node.attrs.order }, 0]),
    },
    // One paragraph per item keeps every item a single bulleted line. Nesting goes in the optional list after it.
    list_item: { content: 'paragraph (bullet_list | ordered_list)?', defining: true, parseDOM: [{ tag: 'li' }], toDOM: () => ['li', 0] },
    ...inlineNodes,
  },
  marks,
})

export const lineSchema = new Schema({
  nodes: { doc: { content: 'paragraph' }, paragraph, ...inlineNodes },
  marks,
})

export const schemaFor = (kind: RichKind) => (kind === 'flow' ? flowSchema : lineSchema)
