import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { findSplitTarget, type SplitTarget } from './splitTargets'

/** Covers the slide in split mode. Hovering shows where a click would split, and a click splits there. */
export function SplitSurface({ onSplit }: { onSplit: (target: SplitTarget) => void }) {
  const surface = useRef<HTMLDivElement>(null)
  const [target, setTarget] = useState<SplitTarget | null>(null)
  const onSplitRef = useRef(onSplit)
  useEffect(() => {
    onSplitRef.current = onSplit
  })

  // Listeners rather than props: this is a pointer-only surface, and split mode's keyboard path is the area menu.
  useEffect(() => {
    const element = surface.current
    const frame = element?.parentElement?.querySelector('.slide-frame')
    if (!element || !frame) return
    const find = (e: PointerEvent) => findSplitTarget(frame, e.clientX, e.clientY)
    // The line is drawn inside the surface, so it moves from viewport to surface coordinates.
    const move = (e: PointerEvent) => {
      const found = find(e)
      const origin = element.getBoundingClientRect()
      setTarget(found && { ...found, line: { ...found.line, left: found.line.left - origin.left, top: found.line.top - origin.top } })
    }
    const leave = () => setTarget(null)
    const down = (e: PointerEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const found = find(e)
      if (found) onSplitRef.current(found)
      // The tree just changed, so the next move finds the next target.
      setTarget(null)
    }
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerleave', leave)
    element.addEventListener('pointerdown', down)
    return () => {
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerleave', leave)
      element.removeEventListener('pointerdown', down)
    }
  }, [])

  return (
    <div ref={surface} className="split-surface">
      {target && (
        <div className={`split-line is-${target.kind}`} style={target.line}>
          <span className="split-line-label">{target.kind === 'insert' ? <Plus size={12} strokeWidth={2.5} /> : target.label}</span>
        </div>
      )}
    </div>
  )
}
