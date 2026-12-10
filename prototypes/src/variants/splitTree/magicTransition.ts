import { plainText } from '../../shared/richText'
import { slotsInOrder } from '../../shared/tree'
import type { Block } from '../../shared/types'
import type { TreeSlide } from './model'

/** Content that appears on consecutive slides moves between them instead of entering again. */
const signature = (block: Block) =>
  block.kind === 'image' ? `image:${block.src}` : block.kind === 'code' ? `code:${block.code}` : `${block.kind}:${plainText(block.content)}`

/** Block ids on either slide mapped to a shared transition name, one pair per matched piece of content. */
export function matchedBlocks(from: TreeSlide, to: TreeSlide) {
  const incoming = new Map(slotsInOrder(to.root).flatMap((s) => (s.block ? [[signature(s.block), s.block.id] as const] : [])))
  const names = new Map<string, string>()
  slotsInOrder(from.root).forEach((s, i) => {
    const key = s.block && signature(s.block)
    const match = key && incoming.get(key)
    if (!s.block || !key || !match) return
    incoming.delete(key)
    names.set(s.block.id, `morph-${i}`)
    names.set(match, `morph-${i}`)
  })
  return names
}

type Rect = { x: number; y: number; w: number; h: number }
/** Where an image element sits, and where its whole picture would sit once fit and position are applied. */
type Placement = { box: Rect; picture: Rect }

const offset = (value: string, free: number) => (value.endsWith('%') ? (parseFloat(value) / 100) * free : parseFloat(value) || 0)

function placementOf(img: HTMLImageElement): Placement {
  const r = img.getBoundingClientRect()
  const box = { x: r.left, y: r.top, w: r.width, h: r.height }
  const style = getComputedStyle(img)
  const naturalW = img.naturalWidth || box.w
  const naturalH = img.naturalHeight || box.h
  const scale = (style.objectFit === 'contain' ? Math.min : Math.max)(box.w / naturalW, box.h / naturalH)
  const w = naturalW * scale
  const h = naturalH * scale
  const [px = '50%', py = '50%'] = style.objectPosition.split(' ')
  return { box, picture: { x: box.x + offset(px, box.w - w), y: box.y + offset(py, box.h - h), w, h } }
}

export function measureMovingImages(root: HTMLElement) {
  const placements = new Map<string, Placement>()
  root.querySelectorAll<HTMLImageElement>('.is-morphing.k-image img').forEach((img) => {
    placements.set(getComputedStyle(img).viewTransitionName, placementOf(img))
  })
  return placements
}

/**
 * Both snapshots are crops of the same picture. Each is pinned to that picture, which moves from its old to its new
 * placement while the moving box clips it, so the visible pixels never jump and no crossfade is needed.
 */
export function animateMovingImages(before: Map<string, Placement>, after: Map<string, Placement>) {
  const html = document.documentElement
  for (const [name, from] of before) {
    const to = after.get(name)
    if (!to) continue
    const group = html.getAnimations({ subtree: true }).find((a) => (a.effect as KeyframeEffect | null)?.pseudoElement === `::view-transition-group(${name})`)
    const { duration, easing, delay } = group?.effect?.getTiming() ?? {}
    const pin = (snapshot: Placement, at: Placement): Keyframe => {
      const scale = at.picture.w / snapshot.picture.w
      return {
        left: `${at.picture.x + (snapshot.box.x - snapshot.picture.x) * scale - at.box.x}px`,
        top: `${at.picture.y + (snapshot.box.y - snapshot.picture.y) * scale - at.box.y}px`,
        width: `${snapshot.box.w * scale}px`,
        height: `${snapshot.box.h * scale}px`,
      }
    }
    for (const [pseudo, snapshot] of [['old', from], ['new', to]] as const) {
      html.animate([pin(snapshot, from), pin(snapshot, to)], {
        duration,
        easing,
        delay,
        fill: 'both',
        pseudoElement: `::view-transition-${pseudo}(${name})`,
      })
    }
  }
}
