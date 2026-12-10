import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ElementType } from 'react'
import { createPortal } from 'react-dom'
import { Bold, Code, Italic, Link, Unlink } from 'lucide-react'
import type { MarkType, Schema } from 'prosemirror-model'
import { EditorState, Plugin, type Command } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { keymap } from 'prosemirror-keymap'
import { baseKeymap, chainCommands, exitCode, toggleMark } from 'prosemirror-commands'
import type { UndoManager, XmlFragment } from 'yjs'
import { getRelativeSelection, initProseMirrorDoc, ySyncPlugin, ySyncPluginKey } from 'y-prosemirror'
import { inputRules, wrappingInputRule } from 'prosemirror-inputrules'
import { listBindings, mergeAdjacentLists } from './listCommands'
import { pasteProps } from './paste'
import { schemaFor, type RichKind } from './richText'

/** Where editable text lives. Text edits go straight into the shared document, and one undo manager covers them and deck ops. */
export type RichSource = { fragment: (blockId: string) => XmlFragment | undefined; undoManager: UndoManager }
export const RichSourceContext = createContext<RichSource | null>(null)
export const useRichSource = () => useContext(RichSourceContext)

type Props = {
  fragment: XmlFragment
  undoManager: UndoManager
  kind: RichKind
  as?: ElementType
  className?: string
  placeholder: string
  onInput?: () => void
}

const blur: Command = (_, __, view) => {
  view?.dom.blur()
  return true
}

const insertBreak = (schema: Schema): Command =>
  chainCommands(exitCode, (state, dispatch) => {
    dispatch?.(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView())
    return true
  })

type Binding = { beforeTransactionSelection: unknown }
type StackItem = { meta: Map<unknown, unknown> }

// The editor restores the selection captured before a Yjs transaction, and Yjs reports a popped step only after its
// transaction. So the remembered selection is handed to each editor before the step runs.
const step = (stack: StackItem[], run: () => void) => {
  stack.at(-1)?.meta.forEach((selection, binding) => ((binding as Binding).beforeTransactionSelection = selection))
  run()
}
export const undo = (undoManager: UndoManager) => step(undoManager.undoStack, () => undoManager.undo())
export const redo = (undoManager: UndoManager) => step(undoManager.redoStack, () => undoManager.redo())

/** Remembers where the cursor was around each text change, so undo and redo put it back there. */
function undoSelection(undoManager: UndoManager): Plugin {
  let before: ReturnType<typeof getRelativeSelection> | null = null
  return new Plugin({
    state: {
      init: () => null,
      apply: (_, value, oldState, state) => {
        const binding = ySyncPluginKey.getState(state)?.binding
        if (binding) before = getRelativeSelection(binding, oldState)
        return value
      },
    },
    view: (view) => {
      const binding = ySyncPluginKey.getState(view.state).binding
      const added = ({ stackItem, type }: { stackItem: StackItem; type: 'undo' | 'redo' }) => {
        if (view.hasFocus()) stackItem.meta.set(binding, type === 'undo' ? before : binding.beforeTransactionSelection)
      }
      undoManager.on('stack-item-added', added)
      return { destroy: () => undoManager.off('stack-item-added', added) }
    },
  })
}

function plugins(schema: Schema, kind: RichKind, fragment: XmlFragment, mapping: unknown, undoManager: UndoManager, openLink: () => void): Plugin[] {
  const { strong, em, code } = schema.marks
  const sync = [ySyncPlugin(fragment, { mapping } as Parameters<typeof ySyncPlugin>[1]), undoSelection(undoManager)]
  const shared: Record<string, Command> = {
    'Mod-z': () => (undo(undoManager), true),
    'Mod-y': () => (redo(undoManager), true),
    'Mod-Shift-z': () => (redo(undoManager), true),
    'Mod-b': toggleMark(strong),
    'Mod-i': toggleMark(em),
    'Mod-e': toggleMark(code),
    'Mod-k': () => (openLink(), true),
    'Shift-Enter': insertBreak(schema),
    Escape: blur,
  }
  if (kind === 'line') return [...sync, keymap({ ...shared, Enter: blur }), keymap(baseKeymap)]
  const { bullet_list, ordered_list } = schema.nodes
  return [
    ...sync,
    inputRules({
      rules: [
        wrappingInputRule(/^\s*[-*•]\s$/, bullet_list),
        wrappingInputRule(/^(\d+)[.)]\s$/, ordered_list, (m) => ({ order: Number(m[1]) }), (m, node) => node.childCount + node.attrs.order === Number(m[1])),
      ],
    }),
    mergeAdjacentLists,
    keymap({ ...shared, ...listBindings(schema) }),
    keymap(baseKeymap),
  ]
}

const CLEAR_FORMATTING = 'kelmut-clear-formatting'

export const clearFormatting = (slotId: string) =>
  document.querySelectorAll(`[data-slot-id="${slotId}"] .rich`).forEach((el) => el.dispatchEvent(new Event(CLEAR_FORMATTING)))

export function RichEditor({ fragment, undoManager, kind, as: Tag = 'div', className, placeholder, onInput }: Props) {
  const mount = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<EditorView | null>(null)
  const [, rerender] = useState(0)
  const [linking, setLinking] = useState(false)
  const latest = useRef({ onInput })
  latest.current = { onInput }

  useLayoutEffect(() => {
    const schema = schemaFor(kind)
    const { doc, mapping } = initProseMirrorDoc(fragment, schema)
    const editor = new EditorView(mount.current, {
      state: EditorState.create({ doc, plugins: plugins(schema, kind, fragment, mapping, undoManager, () => setLinking(true)) }),
      dispatchTransaction(tr) {
        editor.updateState(editor.state.apply(tr))
        if (tr.docChanged) latest.current.onInput?.()
        rerender((n) => n + 1)
      },
      handleDOMEvents: {
        focus: () => (rerender((n) => n + 1), false),
        // Leaving the text ends its undo step, so the next edit elsewhere starts a new one.
        blur: () => (undoManager.stopCapturing(), rerender((n) => n + 1), false),
      },
      ...pasteProps(schema, kind),
      // The area is the tab stop. Enter goes into the text.
      attributes: { tabindex: '-1' },
    })
    // Clears the selection's formatting, or the whole text when nothing is selected. The selection survives the menu
    // taking focus, so a right-click on selected text clears just that.
    const host = mount.current!.parentElement!
    const onClear = () => {
      const { from, to, empty } = editor.state.selection
      const [start, end] = empty ? [0, editor.state.doc.content.size] : [from, to]
      // Focus first: an unfocused editor leaves the page selection alone, the changed text nodes then drag it along,
      // and the editor would read that stale selection back when focus returns from the menu.
      editor.focus()
      undoManager.stopCapturing()
      editor.dispatch(editor.state.tr.removeMark(start, end))
      undoManager.stopCapturing()
    }
    host.addEventListener(CLEAR_FORMATTING, onClear)
    setView(editor)
    return () => {
      host.removeEventListener(CLEAR_FORMATTING, onClear)
      editor.destroy()
    }
  }, [kind, fragment, undoManager])

  const empty = !view || (view.state.doc.childCount <= 1 && view.state.doc.textContent === '' && view.state.doc.firstChild?.type.name === 'paragraph')
  return (
    <>
      <Tag
        className={[className, 'rich', empty ? 'is-empty' : ''].join(' ')}
        style={{ '--placeholder': JSON.stringify(placeholder) } as CSSProperties}
        onKeyDown={(e: React.KeyboardEvent) => e.stopPropagation()}
      >
        <div ref={mount} />
      </Tag>
      {view && <SelectionToolbar view={view} linking={linking} onLinkingChange={setLinking} />}
    </>
  )
}

const markActive = (view: EditorView, type: MarkType) => {
  const { from, to, empty, $from } = view.state.selection
  return empty ? !!type.isInSet(view.state.storedMarks ?? $from.marks()) : view.state.doc.rangeHasMark(from, to, type)
}

function SelectionToolbar({ view, linking, onLinkingChange }: { view: EditorView; linking: boolean; onLinkingChange: (open: boolean) => void }) {
  const [href, setHref] = useState('')
  const range = useRef<{ from: number; to: number } | null>(null)
  const { selection, schema } = view.state

  useEffect(() => {
    if (!linking) return
    const { from, to } = view.state.selection
    range.current = { from, to }
    const existing = schema.marks.link.isInSet(view.state.doc.resolve(from).marks())
    setHref(existing ? String(existing.attrs.href) : '')
  }, [linking])

  if (!linking && (selection.empty || !view.hasFocus())) return null
  const { from, to } = range.current && linking ? range.current : selection
  const start = view.coordsAtPos(from)
  const end = view.coordsAtPos(to)
  const position: CSSProperties = { left: (start.left + end.right) / 2, top: Math.min(start.top, end.top) - 8 }

  const apply = (command: Command) => {
    command(view.state, view.dispatch, view)
    view.focus()
  }
  const finishLink = (next: string | null) => {
    const r = range.current
    onLinkingChange(false)
    if (r && next !== null) {
      const tr = view.state.tr.removeMark(r.from, r.to, schema.marks.link)
      if (next.trim()) tr.addMark(r.from, r.to, schema.marks.link.create({ href: next.trim() }))
      view.dispatch(tr)
    }
    view.focus()
  }

  const linked = markActive(view, schema.marks.link)
  const buttons = [
    { label: 'Bold', shortcut: 'Ctrl+B', Icon: Bold, mark: schema.marks.strong },
    { label: 'Italic', shortcut: 'Ctrl+I', Icon: Italic, mark: schema.marks.em },
    { label: 'Inline code', shortcut: 'Ctrl+E', Icon: Code, mark: schema.marks.code },
  ]

  return createPortal(
    <div className="format-bar" style={position} role="toolbar" aria-label="Text format" onMouseDown={(e) => linking || e.preventDefault()}>
      {linking ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            finishLink(href)
          }}
        >
          <input
            autoFocus
            aria-label="Link address"
            placeholder="Paste a link"
            value={href}
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Escape') finishLink(null)
            }}
            onBlur={() => onLinkingChange(false)}
          />
        </form>
      ) : (
        <>
          {buttons.map(({ label, shortcut, Icon, mark }) => (
            <button key={label} type="button" className="icon-button" aria-label={label} title={`${label} (${shortcut})`} aria-pressed={markActive(view, mark)} onClick={() => apply(toggleMark(mark))}>
              <Icon size={15} strokeWidth={2} />
            </button>
          ))}
          {linked ? (
            <button type="button" className="icon-button" aria-label="Remove link" title="Remove link" onClick={() => apply((s, d) => (d?.(s.tr.removeMark(s.selection.from, s.selection.to, schema.marks.link)), true))}>
              <Unlink size={15} strokeWidth={2} />
            </button>
          ) : (
            <button type="button" className="icon-button" aria-label="Link" title="Link (Ctrl+K)" onClick={() => onLinkingChange(true)}>
              <Link size={15} strokeWidth={2} />
            </button>
          )}
        </>
      )}
    </div>,
    document.body,
  )
}
