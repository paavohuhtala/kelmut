import { useEffect, useRef, useState, type ReactNode } from 'react'

type Props = {
  /** The button that opens and closes the popover. */
  trigger: (props: { 'aria-expanded': boolean; 'aria-haspopup': 'dialog'; onClick: () => void }) => ReactNode
  label: string
  align?: 'start' | 'end'
  onClose?: () => void
  children: (close: () => void) => ReactNode
}

/** A panel under a toolbar button. A pointer down outside it or Escape closes it. */
export function Popover({ trigger, label, align = 'start', onClose, children }: Props) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const close = () => {
      setOpen(false)
      onCloseRef.current?.()
    }
    const onPointer = (e: PointerEvent) => {
      if (!anchor.current?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
      anchor.current?.querySelector('button')?.focus()
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const close = () => {
    setOpen(false)
    onClose?.()
  }

  return (
    <div ref={anchor} className="popover-anchor">
      {trigger({ 'aria-expanded': open, 'aria-haspopup': 'dialog', onClick: () => (open ? close() : setOpen(true)) })}
      {open && (
        <dialog open className={`popover is-${align}`} aria-label={label}>
          {children(close)}
        </dialog>
      )}
    </div>
  )
}
