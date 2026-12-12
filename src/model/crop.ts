import type { Block } from './types'

/**
 * How an image sits in its area, independent of the area's shape. `x` and `y` run from 0 to 1 and line up that point
 * of the image with the same point of the area, so 0 is the left or top edge and 0.5 the middle. `zoom` runs from 0,
 * the whole image, through 1, just covering the area, to `MAX_ZOOM` times that.
 */
export type Crop = { x: number; y: number; zoom: number }
type Size = { w: number; h: number }

export const DEFAULT_CROP: Crop = { x: 0.5, y: 0.5, zoom: 1 }
export const MAX_ZOOM = 5

const anchorShare = { top: 0, left: 0, center: 0.5, bottom: 1, right: 1 } as const

type ImageBlock = Extract<Block, { kind: 'image' }>

/** The image's crop, read from the older Fill or Fit and position settings when it has none. */
export function cropOf(block: ImageBlock): Crop {
  if (block.crop) return block.crop
  const [row, column] = (block.anchor ?? 'center center').split(' ') as [keyof typeof anchorShare, keyof typeof anchorShare]
  return { x: anchorShare[column], y: anchorShare[row], zoom: block.fit === 'contain' ? 0 : 1 }
}

/** The block with a new crop, dropping the older settings it replaces. */
export function withCrop({ fit: _fit, anchor: _anchor, ...block }: ImageBlock, crop: Crop): ImageBlock {
  return { ...block, crop }
}

export const isDefaultCrop = (crop: Crop) => crop.x === DEFAULT_CROP.x && crop.y === DEFAULT_CROP.y && crop.zoom === DEFAULT_CROP.zoom

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** The image's width in the area. The same sum as the stylesheet, so pointer maths and rendering agree. */
export function imageWidth(frame: Size, ratio: number, zoom: number) {
  const cover = Math.max(frame.w, frame.h * ratio)
  const contain = Math.min(frame.w, frame.h * ratio)
  return contain + (cover - contain) * Math.min(zoom, 1) + cover * (Math.max(zoom, 1) - 1)
}

/** The zoom that makes the image `width` wide in the area. */
export function zoomForWidth(frame: Size, ratio: number, width: number) {
  const cover = Math.max(frame.w, frame.h * ratio)
  const contain = Math.min(frame.w, frame.h * ratio)
  if (width > cover) return clamp(width / cover, 1, MAX_ZOOM)
  return cover === contain ? 1 : clamp((width - contain) / (cover - contain), 0, 1)
}

/** Where the image sits in the area, in the area's own coordinates. */
export function placement(frame: Size, ratio: number, crop: Crop) {
  const w = imageWidth(frame, ratio, crop.zoom)
  const h = w / ratio
  return { left: (frame.w - w) * crop.x, top: (frame.h - h) * crop.y, w, h }
}

const shareFor = (left: number, free: number, fallback: number) => (Math.abs(free) < 0.5 ? fallback : clamp(left / free, 0, 1))

/** Moves the image by a distance in the area's coordinates. It stops at its own edges. */
export function panBy(crop: Crop, frame: Size, ratio: number, dx: number, dy: number): Crop {
  const at = placement(frame, ratio, crop)
  return {
    ...crop,
    x: shareFor(at.left + dx, frame.w - at.w, crop.x),
    y: shareFor(at.top + dy, frame.h - at.h, crop.y),
  }
}

/** Zooms keeping the image point under `point` in place, as far as the image's edges allow. */
export function zoomAt(crop: Crop, frame: Size, ratio: number, zoom: number, point: { x: number; y: number }): Crop {
  const next = clamp(zoom, 0, MAX_ZOOM)
  const at = placement(frame, ratio, crop)
  const u = (point.x - at.left) / at.w
  const v = (point.y - at.top) / at.h
  const w = imageWidth(frame, ratio, next)
  const h = w / ratio
  return { zoom: next, x: shareFor(point.x - u * w, frame.w - w, crop.x), y: shareFor(point.y - v * h, frame.h - h, crop.y) }
}

/** Snaps the image's edges and middle to the area's within `distance`, in the area's coordinates. */
export function snapCrop(crop: Crop, frame: Size, ratio: number, distance: number): Crop {
  const at = placement(frame, ratio, crop)
  const snap = (share: number, free: number) => {
    for (const target of [0, 0.5, 1]) if (Math.abs((share - target) * free) <= distance) return target
    return share
  }
  return { ...crop, x: snap(crop.x, frame.w - at.w), y: snap(crop.y, frame.h - at.h) }
}
