import type { ReactNode } from 'react'
import { Schema, type MarkSpec, type NodeSpec } from 'prosemirror-model'

/** ProseMirror document JSON. Stored as-is in blocks so it can later move into a Yjs XML fragment unchanged. */
export type RichDoc = { type: 'doc'; content?: RichNode[] }
type RichMark = { type: string; attrs?: Record<string, unknown> }
type RichNode = { type: string; text?: string; marks?: RichMark[]; attrs?: Record<string, unknown>; content?: RichNode[] }

const marks: Record<string, MarkSpec> = {
  strong: {
    parseDOM: [{ tag: 'strong' }, { tag: 'b' }, { style: 'font-weight', getAttrs: (value) => /^(bold|bolder|[6-9]00)$/.test(value as string) && null }],
    toDOM: () => ['strong', 0],
  },
  em: { parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
  code: { parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
  link: {
    attrs: { href: {} },
    inclusive: false,
    // Only links that work outside the page they came from, and never scripts.
    parseDOM: [
      {
        tag: 'a[href]',
        getAttrs: (dom) => {
          const href = (dom as HTMLElement).getAttribute('href') ?? ''
          return /^(https?:|mailto:)/i.test(href) ? { href } : false
        },
      },
    ],
    toDOM: (mark) => ['a', { href: mark.attrs.href, rel: 'noopener noreferrer' }, 0],
  },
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

/** Body text: paragraphs and nested lists. */
export const flowSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph,
    bullet_list: { content: 'list_item+', group: 'block', parseDOM: [{ tag: 'ul' }], toDOM: () => ['ul', 0] },
    ordered_list: {
      content: 'list_item+',
      group: 'block',
      attrs: { order: { default: 1 } },
      parseDOM: [{ tag: 'ol', getAttrs: (dom) => ({ order: Number((dom as HTMLElement).getAttribute('start') ?? 1) }) }],
      toDOM: (node) => (node.attrs.order === 1 ? ['ol', 0] : ['ol', { start: node.attrs.order }, 0]),
    },
    // One paragraph per item keeps every item a single bulleted line. Nesting goes in the optional list after it.
    list_item: { content: 'paragraph (bullet_list | ordered_list)?', defining: true, parseDOM: [{ tag: 'li' }], toDOM: () => ['li', 0] },
    ...inlineNodes,
  },
  marks,
})

/** Headings and quotes: a single paragraph with inline formatting and manual line breaks. */
export const lineSchema = new Schema({
  nodes: { doc: { content: 'paragraph' }, paragraph, ...inlineNodes },
  marks,
})

export type RichKind = 'flow' | 'line'
export const schemaFor = (kind: RichKind) => (kind === 'flow' ? flowSchema : lineSchema)

const textNode = (text: string): RichNode[] => (text ? [{ type: 'text', text }] : [])
const para = (text: string): RichNode => ({ type: 'paragraph', content: textNode(text) })

/** Builds a document from plain text. In flow text, "- " and "1. " lines become lists. */
export function richFromPlain(text: string, kind: RichKind): RichDoc {
  if (kind === 'line') return { type: 'doc', content: [para(text.replace(/\s*\n\s*/g, ' ').trim())] }
  const content: RichNode[] = []
  for (const line of text.split('\n')) {
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/)
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/)
    const listType = bullet ? 'bullet_list' : numbered ? 'ordered_list' : null
    if (!listType) {
      if (line.trim()) content.push(para(line.trim()))
      continue
    }
    const item: RichNode = { type: 'list_item', content: [para((bullet ?? numbered)![1])] }
    const last = content.at(-1)
    if (last?.type === listType) last.content!.push(item)
    else content.push({ type: listType, content: [item] })
  }
  return { type: 'doc', content: content.length ? content : [para('')] }
}

export function plainText(doc: RichDoc): string {
  const walk = (n: RichNode): string =>
    n.type === 'text' ? (n.text ?? '') : n.type === 'hard_break' ? ' ' : (n.content ?? []).map(walk).join(n.type === 'paragraph' ? '' : '\n')
  return (doc.content ?? []).map(walk).join('\n').trim()
}

export const isEmptyDoc = (doc: RichDoc) => !plainText(doc)

export function hasFormatting(doc: RichDoc): boolean {
  const walk = (n: RichNode): boolean => !!n.marks?.length || (n.content ?? []).some(walk)
  return (doc.content ?? []).some(walk)
}

const markWrappers: Record<string, (children: ReactNode, mark: RichMark, key: number) => ReactNode> = {
  strong: (c, _, k) => <strong key={k}>{c}</strong>,
  em: (c, _, k) => <em key={k}>{c}</em>,
  code: (c, _, k) => <code key={k}>{c}</code>,
  link: (c, m, k) => (
    <a key={k} href={String(m.attrs?.href ?? '')} rel="noopener noreferrer">
      {c}
    </a>
  ),
}

const tags: Record<string, string> = { paragraph: 'p', bullet_list: 'ul', ordered_list: 'ol', list_item: 'li' }

function renderNode(node: RichNode, key: number): ReactNode {
  if (node.type === 'text') return (node.marks ?? []).reduceRight<ReactNode>((acc, m) => markWrappers[m.type]?.(acc, m, key) ?? acc, node.text)
  if (node.type === 'hard_break') return <br key={key} />
  const Tag = (tags[node.type] ?? 'div') as 'ol'
  const start = node.type === 'ordered_list' && node.attrs?.order !== 1 ? Number(node.attrs?.order) : undefined
  return (
    <Tag key={key} start={start}>
      {(node.content ?? []).map(renderNode)}
    </Tag>
  )
}

/** Static rendering for thumbnails, presenting and print, matching the editor's DOM so fitting measures the same. */
export const renderRich = (doc: RichDoc) => (doc.content ?? []).map(renderNode)
