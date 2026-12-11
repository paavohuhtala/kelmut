import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** How many steps down the theme's type scale text may go before it counts as not fitting. */
const FIT_STEPS = 2
/** Shrinking text searches for its size to within this fraction of the theme's size. */
const SHRINK_PRECISION = 0.005
const SHRINK_MIN = 0.05

const fits = (el: HTMLElement, box: HTMLElement) => el.scrollHeight <= box.clientHeight + 1 && el.scrollWidth <= box.clientWidth + 1

/** Sizes the text in `el` to its area. Returns whether it fits. */
function fitText(el: HTMLElement, box: HTMLElement, shrink: boolean) {
  for (let step = 0; step <= FIT_STEPS; step++) {
    el.dataset.fit = String(step)
    if (fits(el, box)) return true
  }
  if (!shrink) return false
  // Below the theme's last step, the largest size that fits.
  let [low, high] = [SHRINK_MIN, Number(getComputedStyle(el).getPropertyValue('--fit')) || 1]
  while (high - low > SHRINK_PRECISION) {
    const scale = (low + high) / 2
    el.style.setProperty('--fit', String(scale))
    if (fits(el, box)) low = scale
    else high = scale
  }
  el.style.setProperty('--fit', String(low))
  return fits(el, box)
}

/**
 * Steps text down the theme's type scale until it fits its area, then reports overflow. With `shrink`, text that still
 * doesn't fit gets as small as it needs. Areas never grow to fit text, so this is the only response to too much content.
 */
export function useTextFit(content: unknown, shrink: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)
  const fit = useCallback(() => {
    const el = ref.current
    const box = el?.closest<HTMLElement>('.slot')
    // Measuring a slide the browser is skipping (an off-screen thumbnail) would force its layout. It fits once shown.
    if (!el || !box || !el.checkVisibility({ contentVisibilityAuto: true })) return
    el.style.removeProperty('--fit')
    setOverflow(!fitText(el, box, shrink))
  }, [shrink])

  // oxlint-disable-next-line react/exhaustive-deps -- content is the trigger, fit reads the DOM
  useLayoutEffect(fit, [content, fit])

  useEffect(() => {
    const box = ref.current?.closest('.slot')
    if (!box) return
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    document.fonts.ready.then(fit)
    const frame = box.closest('.slide-frame')
    const onShown = (e: Event) => {
      if (!(e as ContentVisibilityAutoStateChangeEvent).skipped) fit()
    }
    frame?.addEventListener('contentvisibilityautostatechange', onShown)
    return () => {
      observer.disconnect()
      frame?.removeEventListener('contentvisibilityautostatechange', onShown)
    }
  }, [fit])

  return { ref, overflow, fit }
}
