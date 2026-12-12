import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { placement, type Crop } from '../model/crop'
import { useAssetUrl } from '../storage/assets'
import { areaSelector } from '../render/areaSelector'

const PREVIEW_HEIGHT = 140

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** The whole image with the part its area shows left bright. Clicking it opens crop mode. */
export function CropPreview({
  slotId,
  src,
  alt,
  crop,
  onOpen,
}: {
  slotId: string
  src: string
  alt: string
  crop: Crop
  onOpen: () => void
}) {
  const url = useAssetUrl(src)
  const image = useRef<HTMLImageElement>(null)
  const shownRef = useRef<HTMLSpanElement>(null)
  const frameOf = useCallback(() => document.querySelector(`.canvas-slide ${areaSelector(slotId)} .b-image-frame`), [slotId])

  // The area's shape decides what the crop shows, so its size comes from the canvas. The result goes straight to the
  // page, since nothing else renders from it.
  const measure = useCallback(() => {
    const img = image.current
    const frame = frameOf()?.getBoundingClientRect()
    const shown = shownRef.current
    if (!img?.naturalWidth || !frame?.width || !shown) return
    const ratio = img.naturalWidth / img.naturalHeight
    const at = placement({ w: frame.width, h: frame.height }, ratio, crop)
    const left = clamp01(-at.left / at.w)
    const top = clamp01(-at.top / at.h)
    shown.style.left = `${left * 100}%`
    shown.style.top = `${top * 100}%`
    shown.style.width = `${(clamp01((frame.width - at.left) / at.w) - left) * 100}%`
    shown.style.height = `${(clamp01((frame.height - at.top) / at.h) - top) * 100}%`
  }, [crop, frameOf])

  useLayoutEffect(measure, [measure])

  useEffect(() => {
    const frame = frameOf()
    if (!frame) return
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [frameOf, measure])

  return (
    <div className="field">
      <span className="field-label">Crop</span>
      <button type="button" className="crop-preview" aria-label="Crop image" title="Crop image" onClick={onOpen}>
        {url && (
          <span className="crop-preview-image">
            <img
              ref={image}
              src={url}
              alt={alt}
              draggable={false}
              onLoad={(e) => {
                // Drawn images have proportions but no size of their own, so the preview is sized from them.
                const img = e.currentTarget
                const wrapper = img.parentElement
                if (wrapper && img.naturalWidth && img.naturalHeight) {
                  const ratio = img.naturalWidth / img.naturalHeight
                  wrapper.style.aspectRatio = String(ratio)
                  wrapper.style.width = `min(100%, ${PREVIEW_HEIGHT * ratio}px)`
                }
                measure()
              }}
            />
            <span ref={shownRef} className="crop-preview-window" />
          </span>
        )}
      </button>
    </div>
  )
}
