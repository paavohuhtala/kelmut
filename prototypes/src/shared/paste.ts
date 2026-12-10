import { DOMParser as PMDOMParser, DOMSerializer, Fragment, Node as PMNode, Slice, type Schema } from 'prosemirror-model'
import type { EditorProps } from 'prosemirror-view'
import { flowSchema, richFromPlain, schemaFor, type RichDoc, type RichKind } from './richText'

// Office apps don't paste plain HTML lists. Classic Word pastes list items as paragraphs with an `mso-list` style and
// a typed bullet, Word Online and Google Docs paste flat lists with a level on each item. Both are rebuilt into nested
// lists before ProseMirror parses them, so the schema's own rules only ever see ordinary HTML.

type LevelledItem = { level: number; ordered: boolean; content: Node[] }

const wordLevel = (p: Element) => {
  const style = p.getAttribute('style') ?? ''
  const match = style.match(/mso-list:\s*l\d+\s+level(\d+)/)
  return match ? Number(match[1]) : null
}

function wordItem(p: Element): LevelledItem {
  const markers = [...p.querySelectorAll('span[style*="mso-list:Ignore"], span[style*="mso-list: Ignore"]')]
  const marker = markers.map((m) => m.textContent ?? '').join('').trim()
  markers.forEach((m) => m.remove())
  return { level: wordLevel(p)!, ordered: /^\(?[0-9a-z]{1,4}[.)]/i.test(marker), content: [...p.childNodes] }
}

const itemLevel = (li: Element) => Number(li.getAttribute('aria-level') ?? li.getAttribute('data-aria-level') ?? NaN)

/** A list (or a wrapper holding one) whose items each carry their own level. */
function levelledList(el: Element): Element | null {
  const list = el.matches('ul, ol') ? el : el.children.length === 1 && el.firstElementChild!.matches('ul, ol') ? el.firstElementChild! : null
  return list && [...list.querySelectorAll('li')].some((li) => !Number.isNaN(itemLevel(li))) ? list : null
}

function levelledItems(list: Element, out: LevelledItem[] = []) {
  const ordered = list.matches('ol')
  for (const child of [...list.children]) {
    if (child.matches('ul, ol')) levelledItems(child, out)
    else if (child.matches('li')) {
      const nested = [...child.children].filter((c) => c.matches('ul, ol'))
      nested.forEach((n) => n.remove())
      out.push({ level: itemLevel(child) || 1, ordered, content: [...child.childNodes] })
      nested.forEach((n) => levelledItems(n, out))
    }
  }
  return out
}

function buildList(doc: Document, items: LevelledItem[]) {
  const root = doc.createDocumentFragment()
  const stack: { level: number; list: Element }[] = []
  for (const item of items) {
    while (stack.length && (stack.at(-1)!.level > item.level || (stack.at(-1)!.level === item.level && stack.at(-1)!.list.matches('ol') !== item.ordered))) stack.pop()
    if (!stack.length || stack.at(-1)!.level < item.level) {
      const list = doc.createElement(item.ordered ? 'ol' : 'ul')
      const parentItem = stack.at(-1)?.list.lastElementChild
      ;(parentItem ?? root).appendChild(list)
      stack.push({ level: item.level, list })
    }
    const li = doc.createElement('li')
    li.append(...item.content)
    stack.at(-1)!.list.appendChild(li)
  }
  return root
}

/** Replaces each run of adjacent list paragraphs or levelled lists with one properly nested list. */
function rebuildLists(container: Element) {
  const doc = container.ownerDocument
  const children = [...container.childNodes]
  let run: { nodes: Node[]; items: LevelledItem[] } | null = null
  const flush = () => {
    if (!run) return
    run.nodes[0].parentNode!.insertBefore(buildList(doc, run.items), run.nodes[0])
    run.nodes.forEach((n) => n.parentNode?.removeChild(n))
    run = null
  }
  for (const node of children) {
    if (node.nodeType === Node.TEXT_NODE && !node.textContent!.trim()) {
      run?.nodes.push(node)
      continue
    }
    const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : null
    const word = el?.matches('p') && wordLevel(el) ? wordItem(el) : null
    const list = el && !word ? levelledList(el) : null
    if (word || list) {
      run ??= { nodes: [], items: [] }
      run.nodes.push(node)
      if (word) run.items.push(word)
      else levelledItems(list!, run.items)
      continue
    }
    flush()
    if (el && !el.matches('ul, ol, li, p')) rebuildLists(el)
  }
  flush()
}

/** Turns clipboard HTML from office apps and web pages into plain structural HTML. */
export function normalizePastedHTML(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  // Google Docs wraps the whole selection in a <b> that isn't bold.
  doc.querySelectorAll('b[id^="docs-internal-guid"]').forEach((b) => b.replaceWith(...b.childNodes))
  rebuildLists(doc.body)
  // An item is one line in the schema, so paragraphs inside an item join into one.
  doc.querySelectorAll('li').forEach((li) => {
    const [first, ...rest] = [...li.children].filter((c) => c.matches('p, div'))
    rest.forEach((p) => {
      first.append(' ', ...p.childNodes)
      p.remove()
    })
  })
  // A table row reads as one line rather than a paragraph per cell.
  doc.querySelectorAll('tr').forEach((row) => {
    const p = doc.createElement('p')
    const cells = [...row.querySelectorAll('td, th')]
    cells.forEach((cell, i) => p.append(...(i ? [', '] : []), ...cell.childNodes))
    row.closest('table')!.before(p)
  })
  doc.querySelectorAll('table, img, picture, video, svg, script, style, figure > :not(figcaption)').forEach((el) => el.remove())
  return doc.body.innerHTML
}

/** Office apps space text with empty paragraphs. The theme spaces it here. */
function dropEmptyParagraphs(slice: Slice): Slice {
  if (slice.content.childCount < 2) return slice
  const kept: PMNode[] = []
  slice.content.forEach((node) => {
    if (!(node.type.name === 'paragraph' && !node.textContent.trim())) kept.push(node)
  })
  return kept.length ? new Slice(Fragment.from(kept), slice.openStart, slice.openEnd) : slice
}

// Headings and quotes are one line, so pasted paragraphs join with spaces instead of being dropped.
function flattenToLine(slice: Slice, schema: Schema): Slice {
  const inline: PMNode[] = []
  slice.content.descendants((node) => {
    if (node.isTextblock) {
      if (inline.length) inline.push(schema.text(' '))
      node.forEach((child) => inline.push(child))
      return false
    }
    if (node.isInline) inline.push(node)
    return !node.isInline
  })
  return new Slice(Fragment.from(schema.nodes.paragraph.create(null, inline)), 1, 1)
}

export const pasteProps = (schema: Schema, kind: RichKind): Partial<EditorProps> => ({
  transformPastedHTML: normalizePastedHTML,
  clipboardTextParser: (text) => {
    const parsed = PMNode.fromJSON(schema, richFromPlain(text, kind))
    return kind === 'line' ? new Slice(parsed.content, 1, 1) : new Slice(parsed.content, 0, 0)
  },
  transformPasted: (slice) => (kind === 'line' ? flattenToLine(slice, schema) : dropEmptyParagraphs(slice)),
})

function clipboardDom(data: DataTransfer): HTMLElement | null {
  const html = data.getData('text/html')
  if (html) return new DOMParser().parseFromString(normalizePastedHTML(html), 'text/html').body
  const lines = data.getData('text/plain').split(/\r?\n/)
  while (lines.length && !lines[0].trim()) lines.shift()
  if (!lines.length) return null
  const dom = document.createElement('div')
  // A short first line above more text reads as a title in plain text outlines.
  const titled = lines.length > 1 && lines[0].trim().length < 100 && !/^\s*([-*•]|\d+[.)])\s/.test(lines[0])
  if (titled) dom.append(Object.assign(document.createElement('h1'), { textContent: lines.shift()!.trim() }))
  const body = PMNode.fromJSON(flowSchema, richFromPlain(lines.join('\n'), 'flow'))
  dom.append(DOMSerializer.fromSchema(flowSchema).serializeFragment(body.content))
  return dom
}

function docFrom(dom: Node, kind: RichKind): RichDoc | null {
  const flow = PMDOMParser.fromSchema(flowSchema).parse(dom)
  let json: RichDoc
  if (kind === 'flow') {
    json = { type: 'doc', content: dropEmptyParagraphs(new Slice(flow.content, 0, 0)).content.toJSON() }
  } else {
    const inline: unknown[] = []
    flow.descendants((node) => {
      if (!node.isTextblock) return true
      if (inline.length && node.childCount) inline.push({ type: 'text', text: ' ' })
      node.forEach((child) => inline.push(child.toJSON()))
      return false
    })
    json = { type: 'doc', content: [{ type: 'paragraph', content: inline as [] }] }
  }
  const doc = PMNode.fromJSON(schemaFor(kind), json)
  return doc.textContent.trim() ? json : null
}

/** Clipboard content for an empty area: as a whole, and split into a leading heading and the rest. */
export function pastedContent(data: DataTransfer) {
  const dom = clipboardDom(data)
  if (!dom) return null
  const first = [...dom.children].find((el) => el.textContent?.trim())
  const heading = first?.matches('h1, h2, h3, h4, h5, h6') ? first : null
  const whole = { heading: docFrom(dom, 'line'), text: docFrom(dom, 'flow') }
  if (!heading) return { ...whole, title: null, body: whole.text }
  const rest = dom.cloneNode(true) as HTMLElement
  rest.children[[...dom.children].indexOf(heading)].remove()
  return { ...whole, title: docFrom(heading, 'line'), body: docFrom(rest, 'flow') }
}
