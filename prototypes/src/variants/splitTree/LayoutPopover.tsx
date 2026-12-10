import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, LayoutTemplate } from 'lucide-react'

type Props = { label: string; children: (close: () => void) => ReactNode; onClose: () => void }

export function LayoutPopover({ label, children, onClose }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const latestClose = useRef(onClose)
  latestClose.current = onClose

  useEffect(() => {
    if (!open) return
    const close = () => {
      setOpen(false)
      latestClose.current()
    }
    const onPointer = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="layout-popover-anchor" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <button type="button" className="toolbar-button" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        <LayoutTemplate size={16} strokeWidth={1.75} />
        {label}
        <ChevronDown size={14} strokeWidth={1.75} />
      </button>
      {open && (
        <div className="layout-popover" role="dialog" aria-label="Layout">
          {children(() => {
            setOpen(false)
            onClose()
          })}
        </div>
      )}
    </div>
  )
}
