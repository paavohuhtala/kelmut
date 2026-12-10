import { useState } from 'react'
import type { Size, SplitNode } from '../../shared/types'

const steps = [
  { f: 1 / 4, label: '1/4' },
  { f: 1 / 3, label: '1/3' },
  { f: 1 / 2, label: '1/2' },
  { f: 2 / 3, label: '2/3' },
  { f: 3 / 4, label: '3/4' },
]

export const nearestStep = (f: number) => steps.reduce((best, s) => (Math.abs(s.f - f) < Math.abs(best.f - f) ? s : best))

type Props = {
  split: SplitNode
  index: number
  near: boolean
  onPreview: (sizes: Size[] | null) => void
  onCommit: (sizes: Size[]) => void
}

export const dividerKey = (split: SplitNode, index: number) => `${split.id}:${index}`

export function nearestDivider(container: HTMLElement, x: number, y: number) {
  let nearest: string | null = null
  let nearestDistance = Infinity
  for (const el of container.querySelectorAll<HTMLElement>('[data-divider]')) {
    const r = el.getBoundingClientRect()
    const distance = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
    if (distance < nearestDistance) {
      nearestDistance = distance
      nearest = el.dataset.divider!
    }
  }
  return nearest
}

export function Divider({ split, index, near, onPreview, onCommit }: Props) {
  const [label, setLabel] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const a = split.sizes[index]
  const b = split.sizes[index + 1]
  if (typeof a !== 'number' || typeof b !== 'number') return null
  const horizontal = split.dir === 'row'

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const handle = e.currentTarget
    const cells = handle.parentElement!.parentElement!.children
    const rectA = cells[index].getBoundingClientRect()
    const rectB = cells[index + 1].getBoundingClientRect()
    const start = horizontal ? rectA.left : rectA.top
    const end = horizontal ? rectB.right : rectB.bottom
    const total = a + b
    let latest: Size[] = split.sizes

    handle.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const step = nearestStep(((horizontal ? ev.clientX : ev.clientY) - start) / (end - start))
      latest = split.sizes.map((s, i) => (i === index ? total * step.f : i === index + 1 ? total * (1 - step.f) : s))
      setLabel(step.label)
      onPreview(latest)
    }
    const up = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', up)
      setLabel(null)
      onPreview(null)
      onCommit(latest)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', up)
  }

  const current = nearestStep(a / (a + b))
  const onKeyDown = (e: React.KeyboardEvent) => {
    const back = horizontal ? 'ArrowLeft' : 'ArrowUp'
    const forward = horizontal ? 'ArrowRight' : 'ArrowDown'
    if (e.key !== back && e.key !== forward) return
    e.preventDefault()
    e.stopPropagation()
    const next = steps[steps.indexOf(current) + (e.key === forward ? 1 : -1)]
    if (next) onCommit(split.sizes.map((s, i) => (i === index ? (a + b) * next.f : i === index + 1 ? (a + b) * (1 - next.f) : s)))
  }

  return (
    <div
      tabIndex={0}
      aria-label="Resize areas"
      aria-valuetext={current.label}
      onKeyDown={onKeyDown}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className={`divider ${horizontal ? 'divider-row' : 'divider-col'}${label ? ' is-dragging' : ''}${near ? ' is-near' : ''}`}
      data-divider={dividerKey(split, index)}
      role="separator"
      aria-orientation={horizontal ? 'vertical' : 'horizontal'}
      onPointerDown={onPointerDown}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {(label ?? (focused && current.label)) && <span className="divider-label">{label ?? current.label}</span>}
    </div>
  )
}
