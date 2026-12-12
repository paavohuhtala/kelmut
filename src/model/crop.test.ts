import { describe, expect, it } from 'vitest'
import { imageBlock } from './blocks'
import { cropOf, imageWidth, MAX_ZOOM, panBy, placement, snapCrop, withCrop, zoomAt, zoomForWidth } from './crop'

const frame = { w: 400, h: 200 }

describe('crops', () => {
  it('reads older Fill or Fit and position settings', () => {
    expect(cropOf({ ...imageBlock('a', 'A'), fit: 'contain', anchor: 'top right' })).toEqual({ x: 1, y: 0, zoom: 0 })
    expect(cropOf(imageBlock('a', 'A'))).toEqual({ x: 0.5, y: 0.5, zoom: 1 })
  })

  it('drops the older settings when the crop changes', () => {
    const block = withCrop({ ...imageBlock('a', 'A'), fit: 'contain', anchor: 'top right' }, { x: 0, y: 0, zoom: 2 })
    expect(block).not.toHaveProperty('fit')
    expect(block).not.toHaveProperty('anchor')
    expect(block.crop).toEqual({ x: 0, y: 0, zoom: 2 })
  })

  it('covers the area at zoom 1 and shows the whole image at zoom 0', () => {
    expect(placement(frame, 1, { x: 0.5, y: 0.5, zoom: 1 })).toEqual({ left: 0, top: -100, w: 400, h: 400 })
    expect(placement(frame, 1, { x: 0.5, y: 0.5, zoom: 0 })).toEqual({ left: 100, top: 0, w: 200, h: 200 })
    expect(placement(frame, 1, { x: 0, y: 0, zoom: 2 }).w).toBe(800)
  })

  it('pans within the image edges', () => {
    const crop = { x: 0.5, y: 0.5, zoom: 1 }
    expect(panBy(crop, frame, 1, 0, 50)).toEqual({ x: 0.5, y: 0.25, zoom: 1 })
    expect(panBy(crop, frame, 1, 0, 500).y).toBe(0)
    // A square image covering a wide area has no room to move sideways.
    expect(panBy(crop, frame, 1, 80, 0).x).toBe(0.5)
  })

  it('zooms around the pointer', () => {
    const crop = { x: 0.5, y: 0.5, zoom: 1 }
    const point = { x: 100, y: 100 }
    const before = placement(frame, 1, crop)
    const after = placement(frame, 1, zoomAt(crop, frame, 1, 2, point))
    const u = (point.x - before.left) / before.w
    expect(point.x - after.left).toBeCloseTo(u * after.w)
    expect(zoomAt(crop, frame, 1, 99, point).zoom).toBe(MAX_ZOOM)
  })

  it('snaps to the middle and edges', () => {
    expect(snapCrop({ x: 0.5, y: 0.52, zoom: 1 }, frame, 1, 6).y).toBe(0.5)
    expect(snapCrop({ x: 0.5, y: 0.6, zoom: 1 }, frame, 1, 6).y).toBe(0.6)
  })

  it('finds the zoom for a width', () => {
    for (const zoom of [0, 0.4, 1, 2.5]) expect(zoomForWidth(frame, 1.5, imageWidth(frame, 1.5, zoom))).toBeCloseTo(zoom)
  })
})
