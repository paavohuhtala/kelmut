import { createContext, useContext, type MouseEvent } from 'react'
import type { UndoManager, XmlFragment } from 'yjs'
import type { Block, Size, SlotNode } from '../model/types'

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
  /** The area whose content is being dragged, if any. */
  draggingSlotId: string | null
  startAreaDrag: (slotId: string) => void
  endDrag: () => void
  /** Whether shelf content is waiting for an area to be clicked. Areas that take it are highlighted. */
  placing: boolean
  /** Whether what is being dragged or placed can land in this area. */
  canDrop: (slot: SlotNode) => boolean
  drop: (slot: SlotNode) => void
  /** Swaps the area's content with the nearest area before or after it that takes it. */
  swapWithNeighbour: (slotId: string, step: 1 | -1) => void
  /** The image area being cropped, if any. */
  croppingSlotId: string | null
  startCrop: (slotId: string) => void
  endCrop: () => void
  /** Opens the area's context menu. */
  openAreaMenu: (e: MouseEvent, slot: SlotNode) => void
  /** The live text of a rich block. */
  fragment: (blockId: string) => XmlFragment | undefined
  undoManager: UndoManager
}

/** A private type so drags from other pages or apps are never read as ours. */
export const DRAG_TYPE = 'application/x-kelmut'

export const EditingContext = createContext<Editing | null>(null)

export function useEditing() {
  const editing = useContext(EditingContext)
  if (!editing) throw new Error('Edit mode needs an EditingContext.')
  return editing
}
