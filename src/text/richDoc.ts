/** ProseMirror document JSON. Blocks keep it in a Y.XmlFragment, and reads turn it back into this form. */
export type RichDoc = { type: 'doc'; content?: RichNode[] }
export type RichMark = { type: string; attrs?: Record<string, unknown> }
export type RichNode = { type: string; text?: string; marks?: RichMark[]; attrs?: Record<string, unknown>; content?: RichNode[] }

/** Headings and quotes are one line. Body text flows through paragraphs and lists. */
export type RichKind = 'flow' | 'line'

const textNode = (text: string): RichNode[] => (text ? [{ type: 'text', text }] : [])
const paragraph = (text: string): RichNode => ({ type: 'paragraph', content: textNode(text) })

/** Builds a document from plain text. In flow text, "- " and "1. " lines become lists. */
export function richFromPlain(text: string, kind: RichKind): RichDoc {
  if (kind === 'line') return { type: 'doc', content: [paragraph(text.replace(/\s*\n\s*/g, ' ').trim())] }
  const content: RichNode[] = []
  for (const line of text.split('\n')) {
    const item = line.match(/^\s*[-*•]\s+(.*)$/) ?? line.match(/^\s*\d+[.)]\s+(.*)$/)
    if (!item) {
      if (line.trim()) content.push(paragraph(line.trim()))
      continue
    }
    const listType = /^\s*\d/.test(line) ? 'ordered_list' : 'bullet_list'
    const listItem: RichNode = { type: 'list_item', content: [paragraph(item[1])] }
    const last = content.at(-1)
    if (last?.type === listType) last.content?.push(listItem)
    else content.push({ type: listType, content: [listItem] })
  }
  return { type: 'doc', content: content.length ? content : [paragraph('')] }
}

export function plainText(doc: RichDoc): string {
  const walk = (n: RichNode): string =>
    n.type === 'text'
      ? (n.text ?? '')
      : n.type === 'hard_break'
        ? ' '
        : (n.content ?? []).map(walk).join(n.type === 'paragraph' ? '' : '\n')
  return (doc.content ?? []).map(walk).join('\n').trim()
}

export const isEmptyDoc = (doc: RichDoc) => !plainText(doc)

export function hasFormatting(doc: RichDoc): boolean {
  const walk = (n: RichNode): boolean => !!n.marks?.length || (n.content ?? []).some(walk)
  return (doc.content ?? []).some(walk)
}
