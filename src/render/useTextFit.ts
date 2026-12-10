import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** How many steps down the theme's type scale text may go before it counts as not fitting. */
const FIT_STEPS = 2

/**
 * Steps text down the theme's type scale until it fits its area, then reports overflow. Areas never grow to fit text,
 * so this is the only response to too much content.
 */
export function useTextFit(content: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)
  const fit = useCallback(() => {
    const el = ref.current
    const box = el?.closest<HTMLElement>('.slot')
    // Measuring a slide the browser is skipping (an off-screen thumbnail) would force its layout. It fits once shown.
    if (!el || !box || !el.checkVisibility({ contentVisibilityAuto: true })) return
    let step = 0
    for (; step <= FIT_STEPS; step++) {
      el.dataset.fit = String(step)
      if (el.scrollHeight <= box.clientHeight + 1 && el.scrollWidth <= box.clientWidth + 1) break
    }
    setOverflow(step > FIT_STEPS)
  }, [])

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
