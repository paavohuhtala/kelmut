import { Fragment, Mark, Slice, type Node, type Schema } from 'prosemirror-model'
import { Plugin } from 'prosemirror-state'
import { richFromPlain, type RichKind } from './richDoc'

// Word processors pad text with no-break and zero-width spaces that would otherwise stop lines wrapping.
const cleanText = (text: string) => text.replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff]/g, '')

function mapText(fragment: Fragment): Fragment {
  const nodes: Node[] = []
  fragment.forEach((node) => {
    if (node.isText) {
      const text = cleanText(node.text ?? '')
      if (text) nodes.push(node.type.schema.text(text, node.marks))
    } else nodes.push(node.copy(mapText(node.content)))
  })
  return Fragment.from(nodes)
}

// Copied documents put empty paragraphs between real ones for spacing. The theme spaces paragraphs already.
function dropInnerEmptyParagraphs(fragment: Fragment): Fragment {
  const nodes: Node[] = []
  fragment.forEach((node, _offset, index) => {
    const inner = index > 0 && index < fragment.childCount - 1
    // A stray <br> between blocks arrives as a paragraph holding only a line break.
    if (!(inner && node.isTextblock && !node.textContent.trim())) nodes.push(node)
  })
  return Fragment.from(nodes)
}

/** Every line of a pasted slice, joined by spaces into one run of text. */
function joinLines(fragment: Fragment, schema: Schema): Fragment {
  const inline: Node[] = []
  fragment.descendants((node) => {
    if (!node.isTextblock) return true
    if (!node.content.size) return false
    if (inline.length) add(schema.text(' '))
    node.content.forEach(add)
    return false
  })
  return Fragment.from(inline)

  function add(node: Node) {
    const last = inline.at(-1)
    if (last?.isText && node.isText && Mark.sameSet(node.marks, last.marks))
      inline[inline.length - 1] = schema.text(`${last.text}${node.text}`, last.marks)
    else inline.push(node)
  }
}

/** Fits pasted content to the area: one line for headings and quotes, and no spacing hacks or invisible characters. */
export function cleanSlice(slice: Slice, schema: Schema, kind: RichKind): Slice {
  const content = mapText(slice.content)
  if (kind === 'line') return content.firstChild?.isInline ? new Slice(content, 0, 0) : new Slice(joinLines(content, schema), 0, 0)
  return new Slice(dropInnerEmptyParagraphs(content), slice.openStart, slice.openEnd)
}

/** Plain text gets the same treatment as typing: "- " and "1. " lines become lists in body text. */
export function sliceFromText(text: string, schema: Schema, kind: RichKind): Slice {
  const doc = schema.nodeFromJSON(richFromPlain(cleanText(text.replace(/\r\n?/g, '\n')), kind))
  return Slice.maxOpen(doc.content)
}

export const pastePlugin = (schema: Schema, kind: RichKind) =>
  new Plugin({
    props: {
      transformPasted: (slice) => cleanSlice(slice, schema, kind),
      clipboardTextParser: (text) => sliceFromText(text, schema, kind),
    },
  })
