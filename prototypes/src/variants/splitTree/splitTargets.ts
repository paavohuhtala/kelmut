import { nearestStep } from './Divider'

type Rect = { left: number; top: number; width: number; height: number }

export type SplitTarget =
  | { kind: 'insert'; splitId: string; index: number; likeSlotId: string | null; line: Rect }
  | { kind: 'cut'; slotId: string; dir: 'row' | 'col'; fraction: number; label: string; line: Rect }

const INSERT_REACH = 14
const LINE = 3
// A centered square-ish box covering 10% of the area, where the cut axis would be ambiguous.
const DEADZONE_HALF_SIDE = Math.sqrt(0.1) / 2

function insertTargets(container: Element) {
  return [...container.querySelectorAll<HTMLElement>('[data-split-id]')].flatMap((el) => {
    const row = el.dataset.dir === 'row'
    const box = el.getBoundingClientRect()
    const cellEls = [...el.children].filter((c) => c.classList.contains('l-cell'))
    const cells = cellEls.map((c) => c.getBoundingClientRect())
    const start = (r: DOMRect) => (row ? r.left : r.top)
    const end = (r: DOMRect) => (row ? r.right : r.bottom)
    return cells.map((_, i) => i).concat(cells.length).map((index) => {
      const neighbours = [cellEls[index - 1], cellEls[index]].filter(Boolean)
      const pos =
        index === 0 ? start(cells[0]) : index === cells.length ? end(cells[index - 1]) : (end(cells[index - 1]) + start(cells[index])) / 2
      const line: Rect = row
        ? { left: pos - LINE / 2, top: box.top, width: LINE, height: box.height }
        : { left: box.left, top: pos - LINE / 2, width: box.width, height: LINE }
      return { splitId: el.dataset.splitId!, index, line, neighbours }
    })
  })
}

const distanceToRect = (x: number, y: number, r: Rect) =>
  Math.hypot(Math.max(r.left - x, 0, x - (r.left + r.width)), Math.max(r.top - y, 0, y - (r.top + r.height)))

function cutTarget(container: Element, x: number, y: number): SplitTarget | null {
  const hits = [...container.querySelectorAll<HTMLElement>('[data-slot-id]')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
    .sort((a, b) => a.r.width * a.r.height - b.r.width * b.r.height)
  const hit = hits[0]
  if (!hit) return null
  const { r } = hit
  const fx = (x - r.left) / r.width
  const fy = (y - r.top) / r.height
  if (Math.abs(fx - 0.5) < DEADZONE_HALF_SIDE && Math.abs(fy - 0.5) < DEADZONE_HALF_SIDE) return null
  const nearHorizontalEdge = Math.min(y - r.top, r.bottom - y) / r.height < Math.min(x - r.left, r.right - x) / r.width
  const dir = nearHorizontalEdge ? 'row' : 'col'
  const step = nearestStep(dir === 'row' ? (x - r.left) / r.width : (y - r.top) / r.height)
  const line: Rect =
    dir === 'row'
      ? { left: r.left + r.width * step.f - LINE / 2, top: r.top, width: LINE, height: r.height }
      : { left: r.left, top: r.top + r.height * step.f - LINE / 2, width: r.width, height: LINE }
  return { kind: 'cut', slotId: hit.el.dataset.slotId!, dir, fraction: step.f, label: step.label, line }
}

export function findSplitTarget(container: Element, x: number, y: number): SplitTarget | null {
  const nearestInsert = insertTargets(container)
    .map((t) => ({ t, d: distanceToRect(x, y, t.line) }))
    .filter(({ d }) => d <= INSERT_REACH)
    .sort((a, b) => a.d - b.d)[0]
  if (!nearestInsert) return cutTarget(container, x, y)
  const { splitId, index, line, neighbours } = nearestInsert.t
  return { kind: 'insert', splitId, index, line, likeSlotId: nearestSlotId(neighbours, x, y) }
}

function nearestSlotId(scopes: Element[], x: number, y: number) {
  const slots = scopes.flatMap((scope) => [...scope.querySelectorAll<HTMLElement>('[data-slot-id]')])
  const nearest = slots.map((el) => ({ el, d: distanceToRect(x, y, el.getBoundingClientRect()) })).sort((a, b) => a.d - b.d)[0]
  return nearest?.el.dataset.slotId ?? null
}
