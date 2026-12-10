import { createContext, useContext } from 'react'
import type { UndoManager, XmlFragment } from 'yjs'
import type { Block, Size } from '../model/types'

/** What the editor lends the renderer in edit mode. Other modes never read it. */
export type Editing = {
  selectedSlotId: string | null
  selectSlot: (slotId: string) => void
  /** Puts a block in an area, or empties it. */
  setSlotBlock: (slotId: string, block: Block | null) => void
  /** Saves a changed block, such as a new caption. Rich text saves itself through its fragment. */
  updateBlock: (block: Block) => void
  /** Commits new sizes for a split's areas after a divider moves. */
  resizeSplit: (splitId: string, sizes: Size[]) => void
  /** Empties an area, or removes it when it is already empty. */
  clearArea: (slotId: string) => void
  /** The live text of a rich block. */
  fragment: (blockId: string) => XmlFragment | undefined
  undoManager: UndoManager
}

export const EditingContext = createContext<Editing | null>(null)

export function useEditing() {
  const editing = useContext(EditingContext)
  if (!editing) throw new Error('Edit mode needs an EditingContext.')
  return editing
}
