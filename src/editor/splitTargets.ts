import { nearestStep } from '../model/ratios'

export type Rect = { left: number; top: number; width: number; height: number }

/** Inserting adds an area between two others or at a split's end. Cutting divides one area in two. */
export type SplitTarget =
  | { kind: 'insert'; splitId: string; index: number; likeSlotId: string | null; line: Rect }
  | { kind: 'cut'; slotId: string; dir: 'row' | 'col'; fraction: number; label: string; line: Rect }

const INSERT_REACH = 14
const LINE = 3
// A centred box covering 10% of the area, where the cut direction would be a guess.
const DEADZONE_HALF_SIDE = Math.sqrt(0.1) / 2

const distanceToRect = (x: number, y: number, r: Rect) =>
  Math.hypot(Math.max(r.left - x, 0, x - (r.left + r.width)), Math.max(r.top - y, 0, y - (r.top + r.height)))

function insertTargets(container: Element) {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-split-id]')).flatMap((split) => {
    const row = split.dataset.dir === 'row'
    const box = split.getBoundingClientRect()
    const cellEls = Array.from(split.children).filter((c) => c.classList.contains('l-cell'))
    const cells = cellEls.map((c) => c.getBoundingClientRect())
    const start = (r: DOMRect) => (row ? r.left : r.top)
    const end = (r: DOMRect) => (row ? r.right : r.bottom)
    return Array.from({ length: cells.length + 1 }, (_, index) => {
      const pos =
        index === 0 ? start(cells[0]) : index === cells.length ? end(cells[index - 1]) : (end(cells[index - 1]) + start(cells[index])) / 2
      const line: Rect = row
        ? { left: pos - LINE / 2, top: box.top, width: LINE, height: box.height }
        : { left: box.left, top: pos - LINE / 2, width: box.width, height: LINE }
      const neighbours = [cellEls[index - 1], cellEls[index]].filter(Boolean)
      return { splitId: split.dataset.splitId ?? '', index, line, neighbours }
    })
  })
}

function nearestSlotId(scopes: Element[], x: number, y: number) {
  const slots = scopes.flatMap((scope) => Array.from(scope.querySelectorAll<HTMLElement>('[data-slot-id]')))
  const nearest = slots.map((el) => ({ el, d: distanceToRect(x, y, el.getBoundingClientRect()) })).toSorted((a, b) => a.d - b.d)[0]
  return nearest?.el.dataset.slotId ?? null
}

/**
 * How a click at a point inside an area, given as fractions of its width and height, would cut it. Null in the middle,
 * where the direction would be a guess.
 */
export function cutAt(fx: number, fy: number) {
  if (Math.abs(fx - 0.5) < DEADZONE_HALF_SIDE && Math.abs(fy - 0.5) < DEADZONE_HALF_SIDE) return null
  // Nearer the top or bottom edge than the sides, the pointer is pointing across the area, so the cut runs top to bottom.
  const dir: 'row' | 'col' = Math.min(fy, 1 - fy) < Math.min(fx, 1 - fx) ? 'row' : 'col'
  return { dir, step: nearestStep(dir === 'row' ? fx : fy) }
}

function cutTarget(container: Element, x: number, y: number): SplitTarget | null {
  const hit = Array.from(container.querySelectorAll<HTMLElement>('[data-slot-id]'))
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
    .toSorted((a, b) => a.r.width * a.r.height - b.r.width * b.r.height)[0]
  if (!hit) return null
  const { el, r } = hit
  const cut = cutAt((x - r.left) / r.width, (y - r.top) / r.height)
  if (!cut) return null
  const { dir, step } = cut
  const line: Rect =
    dir === 'row'
      ? { left: r.left + r.width * step.fraction - LINE / 2, top: r.top, width: LINE, height: r.height }
      : { left: r.left, top: r.top + r.height * step.fraction - LINE / 2, width: r.width, height: LINE }
  return { kind: 'cut', slotId: el.dataset.slotId ?? '', dir, fraction: step.fraction, label: step.label, line }
}

/** What a click at a viewport point would split. Near a boundary between areas it inserts, inside an area it cuts. */
export function findSplitTarget(container: Element, x: number, y: number): SplitTarget | null {
  const nearest = insertTargets(container)
    .map((target) => ({ target, d: distanceToRect(x, y, target.line) }))
    .filter(({ d }) => d <= INSERT_REACH)
    .toSorted((a, b) => a.d - b.d)[0]
  if (!nearest) return cutTarget(container, x, y)
  const { splitId, index, line, neighbours } = nearest.target
  return { kind: 'insert', splitId, index, line, likeSlotId: nearestSlotId(neighbours, x, y) }
}
