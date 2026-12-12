import { useEffect, useEffectEvent, type RefObject } from 'react'

/**
 * Closes a floating element on Escape or on a pointer down outside `inside`. Escape goes no further, so it closes only
 * the topmost thing and leaves the editor's own Escape alone.
 */
export function useDismiss(inside: RefObject<HTMLElement | null>[], onDismiss: (how: 'escape' | 'outside') => void, active = true) {
  const dismiss = useEffectEvent(onDismiss)
  const isInside = useEffectEvent((target: Node) => inside.some((ref) => ref.current?.contains(target)))
  useEffect(() => {
    if (!active) return
    const onPointer = (e: PointerEvent) => {
      if (!isInside(e.target as Node)) dismiss('outside')
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      dismiss('escape')
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [active])
}
