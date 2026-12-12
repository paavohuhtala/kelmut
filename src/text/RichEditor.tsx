import { Bold, Code, Italic, Link, Unlink } from 'lucide-react'
import { baseKeymap, chainCommands, exitCode, toggleMark } from 'prosemirror-commands'
import { inputRules, wrappingInputRule } from 'prosemirror-inputrules'
import { keymap } from 'prosemirror-keymap'
import type { MarkType, Schema } from 'prosemirror-model'
import { EditorState, type Command, type Plugin } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ElementType } from 'react'
import { createPortal } from 'react-dom'
import { initProseMirrorDoc, ySyncPlugin } from 'y-prosemirror'
import type { UndoManager, XmlFragment } from 'yjs'
import { listBindings, mergeAdjacentLists } from './listCommands'
import { pastePlugin } from './paste'
import type { RichKind } from './richDoc'
import { modKey } from '../editor/keys'
import { linkFromTyped, schemaFor } from './schema'
import { redo, undo, undoSelection } from './undo'
import { areaSelector } from '../render/areaSelector'

const CLEAR_FORMATTING = 'kelmut-clear-formatting'

/** Clears formatting in an area's text from outside the editor: the selection's, or all of it with nothing selected. */
export const clearFormatting = (slotId: string) =>
  document.querySelectorAll(`${areaSelector(slotId)} .rich`).forEach((el) => el.dispatchEvent(new Event(CLEAR_FORMATTING)))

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

function plugins(
  schema: Schema,
  kind: RichKind,
  fragment: XmlFragment,
  mapping: unknown,
  undoManager: UndoManager,
  openLink: () => void,
): Plugin[] {
  const { strong, em, code } = schema.marks
  const sync = [
    ySyncPlugin(fragment, { mapping } as Parameters<typeof ySyncPlugin>[1]),
    undoSelection(undoManager),
    pastePlugin(schema, kind),
  ]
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
        wrappingInputRule(
          /^(\d+)[.)]\s$/,
          ordered_list,
          (m) => ({ order: Number(m[1]) }),
          (m, node) => node.childCount + node.attrs.order === Number(m[1]),
        ),
      ],
    }),
    mergeAdjacentLists,
    keymap({ ...shared, ...listBindings(schema) }),
    keymap(baseKeymap),
  ]
}

const isEmpty = (view: EditorView | null) => {
  const doc = view?.state.doc
  return !doc || (doc.childCount <= 1 && doc.textContent === '' && doc.firstChild?.type.name === 'paragraph')
}

/** Rich text bound to a block's shared text. Edits go straight into the deck document. */
export function RichEditor({ fragment, undoManager, kind, as: Tag = 'div', className, placeholder, onInput }: Props) {
  const mount = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<EditorView | null>(null)
  const [, rerender] = useState(0)
  const [linking, setLinking] = useState(false)
  const onInputRef = useRef(onInput)
  useEffect(() => {
    onInputRef.current = onInput
  })

  useLayoutEffect(() => {
    const element = mount.current
    if (!element) return
    const schema = schemaFor(kind)
    const { doc, mapping } = initProseMirrorDoc(fragment, schema)
    const editor = new EditorView(element, {
      state: EditorState.create({ doc, plugins: plugins(schema, kind, fragment, mapping, undoManager, () => setLinking(true)) }),
      dispatchTransaction(tr) {
        editor.updateState(editor.state.apply(tr))
        if (tr.docChanged) onInputRef.current?.()
        rerender((n) => n + 1)
      },
      handleDOMEvents: {
        focus: () => {
          rerender((n) => n + 1)
          return false
        },
        // Leaving the text ends its undo step, so the next edit elsewhere starts a new one.
        blur: () => {
          undoManager.stopCapturing()
          rerender((n) => n + 1)
          return false
        },
      },
      // The area is the tab stop. Enter goes into the text.
      attributes: { tabindex: '-1' },
    })
    // Clears the selection's formatting, or the whole text when nothing is selected. The selection survives the menu
    // taking focus, so a right-click on selected text clears just that.
    const host = element.parentElement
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
    host?.addEventListener(CLEAR_FORMATTING, onClear)
    setView(editor)
    return () => {
      host?.removeEventListener(CLEAR_FORMATTING, onClear)
      editor.destroy()
    }
  }, [kind, fragment, undoManager])

  return (
    <>
      <Tag
        className={[className, 'rich', isEmpty(view) && 'is-empty'].filter(Boolean).join(' ')}
        style={{ '--placeholder': JSON.stringify(placeholder) } as CSSProperties}
      >
        <div ref={mount} />
      </Tag>
      {view && <FormatBar view={view} linking={linking} onLinkingChange={setLinking} />}
    </>
  )
}

const markActive = (view: EditorView, type: MarkType) => {
  const { from, to, empty, $from } = view.state.selection
  return empty ? !!type.isInSet(view.state.storedMarks ?? $from.marks()) : view.state.doc.rangeHasMark(from, to, type)
}

type FormatBarProps = { view: EditorView; linking: boolean; onLinkingChange: (open: boolean) => void }

/** Formatting for selected text. It doesn't take focus, so the selection stays. */
function FormatBar({ view, linking, onLinkingChange }: FormatBarProps) {
  const { selection, schema } = view.state
  if (!linking && (selection.empty || !view.hasFocus())) return null
  const start = view.coordsAtPos(selection.from)
  const end = view.coordsAtPos(selection.to)
  const position: CSSProperties = { left: (start.left + end.right) / 2, top: Math.min(start.top, end.top) - 8 }

  const apply = (command: Command) => {
    command(view.state, view.dispatch, view)
    view.focus()
  }

  const buttons = [
    { label: 'Bold', shortcut: `${modKey}B`, Icon: Bold, mark: schema.marks.strong },
    { label: 'Italic', shortcut: `${modKey}I`, Icon: Italic, mark: schema.marks.em },
    { label: 'Inline code', shortcut: `${modKey}E`, Icon: Code, mark: schema.marks.code },
  ]

  return createPortal(
    <div
      className="format-bar"
      style={position}
      role="toolbar"
      tabIndex={-1}
      aria-label="Text format"
      onMouseDown={(e) => {
        if (!linking) e.preventDefault()
      }}
    >
      {linking ? (
        <LinkField view={view} onDone={() => onLinkingChange(false)} />
      ) : (
        <>
          {buttons.map(({ label, shortcut, Icon, mark }) => (
            <button
              key={label}
              type="button"
              className="icon-button"
              aria-label={label}
              title={`${label} (${shortcut})`}
              aria-pressed={markActive(view, mark)}
              onClick={() => apply(toggleMark(mark))}
            >
              <Icon size={15} strokeWidth={2} />
            </button>
          ))}
          {markActive(view, schema.marks.link) ? (
            <button
              type="button"
              className="icon-button"
              aria-label="Remove link"
              title="Remove link"
              onClick={() =>
                apply((state, dispatch) => {
                  dispatch?.(state.tr.removeMark(state.selection.from, state.selection.to, schema.marks.link))
                  return true
                })
              }
            >
              <Unlink size={15} strokeWidth={2} />
            </button>
          ) : (
            <button
              type="button"
              className="icon-button"
              aria-label="Link"
              title={`Link (${modKey}K)`}
              onClick={() => onLinkingChange(true)}
            >
              <Link size={15} strokeWidth={2} />
            </button>
          )}
        </>
      )}
    </div>,
    document.body,
  )
}

/** Links the text selected when it opened. Enter applies, an empty address removes the link, Escape cancels. */
function LinkField({ view, onDone }: { view: EditorView; onDone: () => void }) {
  const { schema } = view.state
  const [range] = useState(() => ({ from: view.state.selection.from, to: view.state.selection.to }))
  const [href, setHref] = useState(() => String(schema.marks.link.isInSet(view.state.doc.resolve(range.from).marks())?.attrs.href ?? ''))
  const [invalid, setInvalid] = useState(false)

  const finish = (next: string | null) => {
    onDone()
    if (next !== null) {
      const tr = view.state.tr.removeMark(range.from, range.to, schema.marks.link)
      if (next.trim()) tr.addMark(range.from, range.to, schema.marks.link.create({ href: next.trim() }))
      view.dispatch(tr)
    }
    view.focus()
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const link = href.trim() ? linkFromTyped(href) : ''
        if (link === null) setInvalid(true)
        else finish(link)
      }}
    >
      <input
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the field opens from Ctrl+K or the Link button, to be typed into
        autoFocus
        aria-label="Link address"
        placeholder="Paste a link"
        value={href}
        aria-invalid={invalid}
        onChange={(e) => {
          setHref(e.target.value)
          setInvalid(false)
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') finish(null)
        }}
        onBlur={onDone}
      />
      {invalid && <span className="format-bar-error">Use a web or email address</span>}
    </form>
  )
}
