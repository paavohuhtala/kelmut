import { Fragment, useEffect, useRef } from 'react'

/** Where a context menu opens. The menu key and Shift+F10 report no pointer position, so it opens at the element. */
export function menuPosition(e: React.MouseEvent) {
  if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY }
  const r = e.currentTarget.getBoundingClientRect()
  return { x: r.left + 12, y: r.top + 12 }
}

export type MenuItem = { label: string; onSelect: () => void; shortcut?: string; disabled?: boolean }

/** Groups render in order with a divider between them, so element actions and area actions stay apart. */
type Props = { x: number; y: number; groups: MenuItem[][]; onClose: () => void }

export function ContextMenu({ x, y, groups, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Focus returns to whatever opened the menu, so keyboard users stay where they were.
    const opener = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
        buttons[(i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', onClose)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onClose)
      if (opener?.isConnected && !ref.current?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [onClose])

  return (
    <div ref={ref} className="context-menu" role="menu" style={{ left: x, top: y }}>
      {groups
        .filter((group) => group.length)
        .map((group, i) => (
          <Fragment key={i}>
            {i > 0 && <hr role="separator" />}
            {group.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  item.onSelect()
                  onClose()
                }}
              >
                <span>{item.label}</span>
                {item.shortcut && <kbd>{item.shortcut}</kbd>}
              </button>
            ))}
          </Fragment>
        ))}
    </div>
  )
}
