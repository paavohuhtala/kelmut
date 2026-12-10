import type { SlotNode } from '../model/types'

const lines = (widths: number[]) => widths.map((width, i) => <span key={i} className="ph-line" style={{ width: `${width}%` }} />)

/** Stands in for an empty area in layout previews, shaped like the content the area is for. */
export function Silhouette({ slot }: { slot: SlotNode }) {
  const emphasis = slot.emphasis ? ' is-emphasis' : ''
  switch (slot.accepts?.[0] ?? slot.prefer) {
    case 'heading':
      return <div className={`ph ph-heading${emphasis}`}>{lines([70])}</div>
    case 'text':
      return <div className="ph ph-text">{lines([92, 84, 88, 60])}</div>
    case 'quote':
      return <div className="ph ph-quote">{lines([80, 86, 50])}</div>
    case 'code':
      return <div className="ph ph-code">{lines([50, 70, 40, 62])}</div>
    case 'image':
      return <div className="ph ph-image" />
    default:
      return <div className={`ph ph-any${emphasis}`}>{lines([88, 76, 52])}</div>
  }
}
