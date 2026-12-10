import type { Size } from './types'

export type RatioStep = { fraction: number; label: string }

/** Where dividers and cuts snap. Free sizes would bring back the pixel fiddling layouts are meant to remove. */
export const ratioSteps: RatioStep[] = [
  { fraction: 1 / 4, label: '1/4' },
  { fraction: 1 / 3, label: '1/3' },
  { fraction: 1 / 2, label: '1/2' },
  { fraction: 2 / 3, label: '2/3' },
  { fraction: 3 / 4, label: '3/4' },
]

export const nearestStep = (fraction: number) =>
  ratioSteps.reduce((best, step) => (Math.abs(step.fraction - fraction) < Math.abs(best.fraction - fraction) ? step : best))

/** The two sizes either side of divider `index`, when both are ratios. A band has no divider. */
export function dividerPair(sizes: Size[], index: number): [number, number] | null {
  const [a, b] = [sizes[index], sizes[index + 1]]
  return typeof a === 'number' && typeof b === 'number' ? [a, b] : null
}

/** Moves divider `index` so the area before it takes `fraction` of the pair. Other areas keep their sizes. */
export function resizePair(sizes: Size[], index: number, fraction: number): Size[] {
  const pair = dividerPair(sizes, index)
  if (!pair) return sizes
  const total = pair[0] + pair[1]
  return sizes.map((size, i) => (i === index ? total * fraction : i === index + 1 ? total * (1 - fraction) : size))
}

/** The divider's current step and the sizes one step before or after it, or null at either end. */
export function stepPair(sizes: Size[], index: number, direction: 1 | -1): Size[] | null {
  const pair = dividerPair(sizes, index)
  if (!pair) return null
  const current = ratioSteps.indexOf(nearestStep(pair[0] / (pair[0] + pair[1])))
  const next = ratioSteps[current + direction]
  return next ? resizePair(sizes, index, next.fraction) : null
}
