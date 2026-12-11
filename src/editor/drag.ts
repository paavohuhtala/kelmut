import type { Block } from '../model/types'

/** What is being dragged. Drop targets need it during dragover, when the browser hides the drag data. */
export type Drag = { kind: 'area'; slotId: string } | { kind: 'shelf'; block: Block }
