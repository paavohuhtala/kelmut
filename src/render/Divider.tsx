import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { dividerPair, nearestStep, resizePair, stepPair } from '../model/ratios'
import type { Size, SplitNode } from '../model/types'
import { useEditing } from './editing'

const numeric = (size: Size) => (typeof size === 'number' ? size : 0)

/** The line between two areas of a split. Dragging snaps to the ratio steps, arrow keys step through them. */
export function Divider({ split, index }: { split: SplitNode; index: number }) {
  const { resizeSplit } = useEditing()
  const [dragLabel, setDragLabel] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const pair = dividerPair(split.sizes, index)
  if (!pair) return null
  const across = split.dir === 'row'
  const current = nearestStep(pair[0] / (pair[0] + pair[1]))

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const handle = e.currentTarget
    const cells = Array.from(handle.closest('.l-split')?.children ?? []) as HTMLElement[]
    const [before, after] = [cells[index], cells[index + 1]]
    if (!before || !after) return
    const start = across ? before.getBoundingClientRect().left : before.getBoundingClientRect().top
    const end = across ? after.getBoundingClientRect().right : after.getBoundingClientRect().bottom
    const total = split.sizes.reduce<number>((sum, size) => sum + numeric(size), 0) || 1
    const restore = [before.style.flexGrow, after.style.flexGrow]
    let latest = split.sizes

    // The cells are resized directly while dragging, so the deck changes once, on release. Release puts back what the
    // renderer set, because a drag back to the same ratio doesn't render again.
    const move = (ev: globalThis.PointerEvent) => {
      const step = nearestStep(((across ? ev.clientX : ev.clientY) - start) / (end - start))
      latest = resizePair(split.sizes, index, step.fraction)
      before.style.flexGrow = String(numeric(latest[index]) / total)
      after.style.flexGrow = String(numeric(latest[index + 1]) / total)
      setDragLabel(step.label)
    }
    const up = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', up)
      handle.removeEventListener('pointercancel', up)
      setDragLabel(null)
      ;[before.style.flexGrow, after.style.flexGrow] = restore
      if (latest.some((size, i) => size !== split.sizes[i])) resizeSplit(split.id, latest)
    }
    handle.setPointerCapture(e.pointerId)
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', up)
    handle.addEventListener('pointercancel', up)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const back = across ? 'ArrowLeft' : 'ArrowUp'
    const forward = across ? 'ArrowRight' : 'ArrowDown'
    if (e.key !== back && e.key !== forward) return
    e.preventDefault()
    e.stopPropagation()
    const next = stepPair(split.sizes, index, e.key === forward ? 1 : -1)
    if (next) resizeSplit(split.id, next)
  }

  const label = dragLabel ?? (focused ? current.label : null)
  return (
    <div
      // A focusable separator is a widget that holds its own label, which an <hr> can't.
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="separator"
      tabIndex={0}
      aria-label="Resize areas"
      aria-orientation={across ? 'vertical' : 'horizontal'}
      aria-valuemin={25}
      aria-valuemax={75}
      aria-valuenow={Math.round(current.fraction * 100)}
      aria-valuetext={current.label}
      className={`divider ${across ? 'divider-row' : 'divider-col'}${dragLabel ? ' is-dragging' : ''}`}
      onPointerDown={onPointerDown}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={onKeyDown}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      {label && <span className="divider-label">{label}</span>}
    </div>
  )
}
