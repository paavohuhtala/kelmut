import { useRef, useState, type ReactNode } from 'react'
import { useDismiss } from './useDismiss'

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
  const close = () => {
    setOpen(false)
    onClose?.()
  }
  useDismiss(
    [anchor],
    (how) => {
      close()
      if (how === 'escape') anchor.current?.querySelector('button')?.focus()
    },
    open,
  )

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
