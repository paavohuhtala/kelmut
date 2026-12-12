import { slotsInOrder } from '../model/tree'
import type { LayoutNode, SlotNode } from '../model/types'
import { areaSelector } from './areaSelector'

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// Themes name an entrance per kind of content (`--enter-heading: rise`). These are the effects they can name.
const effects: Record<string, Keyframe[]> = {
  fade: [{ opacity: 0 }, { opacity: 1 }],
  rise: [
    { opacity: 0, transform: 'translateY(3cqh)' },
    { opacity: 1, transform: 'none' },
  ],
  zoom: [
    { opacity: 0, transform: 'scale(1.06)' },
    { opacity: 1, transform: 'none' },
  ],
  wipe: [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
}

/** Plays the theme's entrance for each area, staggered in the given order. */
export function playEntrances(slide: HTMLElement, slots: SlotNode[]) {
  const style = getComputedStyle(slide)
  const duration = parseFloat(style.getPropertyValue('--motion-duration')) || 0
  const stagger = parseFloat(style.getPropertyValue('--motion-stagger')) || 0
  const easing = style.getPropertyValue('--motion-ease').trim() || 'ease-out'
  slots.forEach((slot, i) => {
    const el = slide.querySelector<HTMLElement>(`${areaSelector(slot.id)} > :first-child`)
    const effect = slot.block && effects[style.getPropertyValue(`--enter-${slot.block.kind}`).trim()]
    if (el && effect) el.animate(effect, { duration, easing, delay: i * stagger, fill: 'backwards' })
  })
}

/** Everything on a slide that enters with it: shown content, except what is held back or moving in from the previous slide. */
export const enteringWith = (root: LayoutNode, moving: ReadonlyMap<string, string>) =>
  slotsInOrder(root).filter((s) => s.block && !s.block.reveal && !moving.has(s.block.id))
