import { Plugin } from 'prosemirror-state'
import { getRelativeSelection, ySyncPluginKey } from 'y-prosemirror'
import type { UndoManager } from 'yjs'

type Binding = { beforeTransactionSelection: unknown }
type StackItem = { meta: Map<unknown, unknown> }

// y-prosemirror's own undo plugin can't share an undo manager with deck ops, so this one replaces it.
// The editor restores the selection captured before a Yjs transaction, and Yjs reports a popped step only after its
// transaction. So the remembered selection is handed to each editor before the step runs.
function step(stack: StackItem[], run: () => void) {
  stack.at(-1)?.meta.forEach((selection, binding) => {
    ;(binding as Binding).beforeTransactionSelection = selection
  })
  run()
}

export const undo = (undoManager: UndoManager) => step(undoManager.undoStack as StackItem[], () => undoManager.undo())
export const redo = (undoManager: UndoManager) => step(undoManager.redoStack as StackItem[], () => undoManager.redo())

/** Remembers where the cursor was around each text change, so undo and redo put it back there. */
export function undoSelection(undoManager: UndoManager): Plugin {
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
