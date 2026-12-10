import type { Node as PMNode, ResolvedPos, Schema } from 'prosemirror-model'
import { Plugin, TextSelection, type Command, type EditorState } from 'prosemirror-state'
import { canJoin } from 'prosemirror-transform'
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list'

// Rules: Tab and Shift+Tab only change the nesting level. Enter and Backspace step out of structure one level per press.
// Text merges only from a plain paragraph, or with Delete at the end of an item.

const isList = (node: PMNode) => node.type.name === 'bullet_list' || node.type.name === 'ordered_list'

/** The cursor's paragraph when it is an item's text, with a collapsed selection. */
function itemText(state: EditorState): ResolvedPos | null {
  const { $cursor } = state.selection as TextSelection
  if (!$cursor || $cursor.depth < 2 || $cursor.node(-1).type.name !== 'list_item') return null
  return $cursor
}

const isNested = ($cursor: ResolvedPos) => $cursor.depth >= 4 && $cursor.node(-3).type.name === 'list_item'

/** Delete at the end of an item pulls the next item's text up into it. */
const deleteForward: Command = (state, dispatch) => {
  const $cursor = itemText(state)
  if (!$cursor || $cursor.parentOffset < $cursor.parent.content.size) return false
  const next = TextSelection.findFrom(state.doc.resolve($cursor.after()), 1, true)
  if (!next || next.$from.node(-1).type.name !== 'list_item') return false
  dispatch?.(state.tr.delete($cursor.pos, next.from).scrollIntoView())
  return true
}

export function listBindings(schema: Schema): Record<string, Command> {
  const { list_item, bullet_list, ordered_list } = schema.nodes
  const outdentOrUnwrap = liftListItem(list_item)

  const tab: Command = (state, dispatch) => (itemText(state) ? sinkListItem(list_item)(state, dispatch) || true : true)

  const shiftTab: Command = (state, dispatch) => {
    const $cursor = itemText(state)
    if (!$cursor || !isNested($cursor)) return true
    return outdentOrUnwrap(state, dispatch)
  }

  const enter: Command = (state, dispatch) => {
    const $cursor = itemText(state)
    if (!$cursor) return false
    if ($cursor.parent.content.size === 0) return outdentOrUnwrap(state, dispatch)
    return splitListItem(list_item)(state, dispatch)
  }

  const backspace: Command = (state, dispatch) => {
    const $cursor = itemText(state)
    if ($cursor) return $cursor.parentOffset === 0 ? outdentOrUnwrap(state, dispatch) : false
    return joinParagraphOntoList(state, dispatch)
  }

  return {
    Enter: enter,
    Backspace: backspace,
    Delete: deleteForward,
    Tab: tab,
    'Shift-Tab': shiftTab,
    'Mod-Shift-8': wrapInList(bullet_list),
    'Mod-Shift-7': wrapInList(ordered_list),
  }
}

/** Backspace at the start of a paragraph that follows a list joins its text onto the end of the list's last item. */
const joinParagraphOntoList: Command = (state, dispatch) => {
  const { $cursor } = state.selection as TextSelection
  if (!$cursor || $cursor.parentOffset > 0) return false
  const before = $cursor.index(-1) > 0 ? $cursor.node(-1).child($cursor.index(-1) - 1) : null
  if (!before || !isList(before)) return false
  const target = TextSelection.findFrom(state.doc.resolve($cursor.before()), -1, true)
  if (!target) return false
  const tr = state.tr.delete(target.from, $cursor.pos)
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, target.from)).scrollIntoView())
  return true
}

/** Lists of the same kind that end up next to each other become one list, so a list never splits silently. */
export const mergeAdjacentLists = new Plugin({
  appendTransaction(transactions, _, state) {
    if (!transactions.some((t) => t.docChanged)) return null
    const joins: number[] = []
    const collect = (node: PMNode, contentStart: number) => {
      let previous: PMNode | null = null
      node.forEach((child, offset) => {
        const pos = contentStart + offset
        if (previous && isList(child) && previous.type === child.type) joins.push(pos)
        if (!child.isLeaf) collect(child, pos + 1)
        previous = child
      })
    }
    collect(state.doc, 0)
    if (!joins.length) return null
    const tr = state.tr
    for (const pos of joins.toSorted((a, b) => b - a)) if (canJoin(tr.doc, pos)) tr.join(pos)
    return tr.docChanged ? tr : null
  },
})
