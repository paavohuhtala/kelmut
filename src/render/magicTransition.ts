import { slotsInOrder } from '../model/tree'
import type { Block, Slide } from '../model/types'
import { plainText } from '../text/richDoc'

// Block ids can't match content across slides, because a duplicated slide gets new ones. Content matches by what it is.
const signature = (block: Block) =>
  block.kind === 'image' ? `image:${block.src}` : block.kind === 'code' ? `code:${block.code}` : `${block.kind}:${plainText(block.content)}`

/**
 * Content that appears on both slides moves between them instead of entering again. Returns the block ids on either
 * slide mapped to a shared transition name, one name per matched pair.
 */
export function matchedBlocks(from: Slide, to: Slide) {
  const incoming = new Map(slotsInOrder(to.root).flatMap((s) => (s.block ? [[signature(s.block), s.block.id] as const] : [])))
  const names = new Map<string, string>()
  slotsInOrder(from.root).forEach((slot, i) => {
    const key = slot.block && signature(slot.block)
    const match = key && incoming.get(key)
    if (!slot.block || !key || !match) return
    incoming.delete(key)
    names.set(slot.block.id, `morph-${i}`)
    names.set(match, `morph-${i}`)
  })
  return names
}

/** How wide each moving picture is on a slide, by its transition name. */
export function measureMovingImages(root: HTMLElement) {
  const widths = new Map<string, number>()
  for (const img of root.querySelectorAll<HTMLElement>('.is-morphing.k-image .b-image-frame img')) {
    const name = getComputedStyle(img).viewTransitionName
    if (name && name !== 'none') widths.set(name, img.getBoundingClientRect().width)
  }
  return widths
}

/**
 * A snapshot is a picture at one size, and it blurs when enlarged. Only the larger of the two shows, so the picture
 * only ever shrinks. The new one is live, so it takes over at the end without a visible change. The animations fill
 * forwards, so cancel them when the transition ends.
 */
export function showSharperPictures(before: Map<string, number>, after: Map<string, number>): Animation[] {
  const html = document.documentElement
  const hidden: Animation[] = []
  for (const [name, oldWidth] of before) {
    const newWidth = after.get(name)
    if (newWidth === undefined) continue
    const group = html
      .getAnimations({ subtree: true })
      .find((a) => (a.effect as KeyframeEffect | null)?.pseudoElement === `::view-transition-group(${name})`)
    const { duration, delay } = group?.effect?.getTiming() ?? {}
    const smaller = oldWidth > newWidth ? 'new' : 'old'
    hidden.push(
      html.animate([{ opacity: 0 }, { opacity: 0 }], {
        duration,
        delay,
        fill: 'both',
        pseudoElement: `::view-transition-${smaller}(${name})`,
      }),
    )
  }
  return hidden
}
