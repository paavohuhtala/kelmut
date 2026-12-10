import { createContext, useContext } from 'react'

/** What the editor lends the renderer in edit mode. Other modes never read it. */
export type Editing = {
  selectedSlotId: string | null
  selectSlot: (slotId: string) => void
}

export const EditingContext = createContext<Editing | null>(null)

export function useEditing() {
  const editing = useContext(EditingContext)
  if (!editing) throw new Error('Edit mode needs an EditingContext.')
  return editing
}
