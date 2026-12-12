import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { cropOf, DEFAULT_CROP, imageWidth, MAX_ZOOM, panBy, snapCrop, zoomAt, zoomForWidth, type Crop } from '../model/crop'
import type { Block } from '../model/types'
import { CroppedImage } from './BlockView'

type ImageBlock = Extract<Block, { kind: 'image' }>

/** Screen pixels within which a dragged image snaps to the area's edges or middle. */
const SNAP_DISTANCE = 6
const WHEEL_ZOOM = 0.0015
const KEY_PAN = 10
const KEY_ZOOM = 1.1
/** The zoom slider settles on just covering the area when it comes this close. */
const FILL_SNAP = 0.04

/**
 * Crop mode. The whole image shows, dimmed outside its area. Drag to pan, scroll or pinch to zoom around the pointer.
 * Leaving saves the crop as one change.
 */
export function ImageCropper({ block, onCommit, onDone }: { block: ImageBlock; onCommit: (crop: Crop) => void; onDone: () => void }) {
  const [crop, setCrop] = useState(() => cropOf(block))
  const root = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const latest = useRef(crop)
  useEffect(() => {
    latest.current = crop
  })
  const finished = useRef(false)

  const geometry = () => {
    const frame = root.current?.getBoundingClientRect()
    const img = image.current
    if (!frame || !img?.naturalWidth) return null
    return { frame: { w: frame.width, h: frame.height }, origin: frame, ratio: img.naturalWidth / img.naturalHeight }
  }

  const finish = () => {
    if (finished.current) return
    finished.current = true
    onCommit(latest.current)
    onDone()
  }

  const zoomTo = (zoom: number, point?: { x: number; y: number }) => {
    const g = geometry()
    if (!g) return
    setCrop((c) => zoomAt(c, g.frame, g.ratio, zoom, point ?? { x: g.frame.w / 2, y: g.frame.h / 2 }))
  }

  useEffect(() => {
    const element = root.current
    if (!element) return
    element.focus({ preventScroll: true })
    // Wheel zooming has to cancel the page's own scroll, which a passive React listener can't.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const frame = element.getBoundingClientRect()
      const img = image.current
      if (!img?.naturalWidth) return
      const size = { w: frame.width, h: frame.height }
      const ratio = img.naturalWidth / img.naturalHeight
      setCrop((c) => {
        const width = imageWidth(size, ratio, c.zoom) * Math.exp(-e.deltaY * WHEEL_ZOOM)
        return zoomAt(c, size, ratio, zoomForWidth(size, ratio, width), { x: e.clientX - frame.left, y: e.clientY - frame.top })
      })
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  const onKeyDown = (e: KeyboardEvent) => {
    const g = geometry()
    const step = e.shiftKey ? KEY_PAN * 5 : KEY_PAN
    const pans: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      finish()
    } else if (e.key in pans && g && e.target === e.currentTarget) {
      e.preventDefault()
      e.stopPropagation()
      const [dx, dy] = pans[e.key]
      setCrop((c) => panBy(c, g.frame, g.ratio, dx, dy))
    } else if ((e.key === '+' || e.key === '=') && g) {
      e.preventDefault()
      zoomTo(zoomForWidth(g.frame, g.ratio, imageWidth(g.frame, g.ratio, crop.zoom) * KEY_ZOOM))
    } else if (e.key === '-' && g) {
      e.preventDefault()
      zoomTo(zoomForWidth(g.frame, g.ratio, imageWidth(g.frame, g.ratio, crop.zoom) / KEY_ZOOM))
    }
  }

  // The crop surface takes drags, the wheel and arrow keys. No native element or widget role fits it.
  /* oxlint-disable jsx-a11y/no-noninteractive-tabindex, jsx-a11y/no-static-element-interactions */
  return (
    <div
      ref={root}
      className="crop-editor"
      tabIndex={0}
      aria-label="Crop image. Drag or use the arrow keys to move it, scroll or use plus and minus to zoom."
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) finish()
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.stopPropagation()
        const g = geometry()
        if (!g) return
        const start = { x: e.clientX, y: e.clientY, crop }
        const surface = e.currentTarget
        surface.setPointerCapture(e.pointerId)
        surface.focus({ preventScroll: true })
        const move = (m: PointerEvent) => {
          const panned = panBy(start.crop, g.frame, g.ratio, m.clientX - start.x, m.clientY - start.y)
          setCrop(m.altKey ? panned : snapCrop(panned, g.frame, g.ratio, SNAP_DISTANCE))
        }
        const up = () => {
          surface.removeEventListener('pointermove', move)
          surface.removeEventListener('pointerup', up)
          surface.removeEventListener('pointercancel', up)
        }
        surface.addEventListener('pointermove', move)
        surface.addEventListener('pointerup', up)
        surface.addEventListener('pointercancel', up)
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <CroppedImage ref={image} src={block.src} alt={block.alt} crop={crop} />
      <div className="crop-shade" />
      <div className="crop-toolbar" onPointerDown={(e) => e.stopPropagation()}>
        <label>
          Zoom
          <input
            type="range"
            min={0}
            max={MAX_ZOOM}
            step={0.01}
            value={crop.zoom}
            onChange={(e) => {
              const zoom = Number(e.target.value)
              zoomTo(Math.abs(zoom - 1) < FILL_SNAP ? 1 : zoom)
            }}
          />
        </label>
        <button type="button" onClick={() => setCrop(DEFAULT_CROP)}>
          Reset
        </button>
        <button type="button" className="is-primary" onClick={finish}>
          Done
        </button>
      </div>
    </div>
  )
  /* oxlint-enable jsx-a11y/no-noninteractive-tabindex, jsx-a11y/no-static-element-interactions */
}
