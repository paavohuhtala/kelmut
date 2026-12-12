import { Fragment, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'

export type MenuItem = { label: string; onSelect: () => void; shortcut?: string; disabled?: boolean }
export type Point = { x: number; y: number }

/** Where a menu opens. The menu key and Shift+F10 give no pointer position, so the menu opens at the element. */
export function menuPoint(e: MouseEvent): Point {
  if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY }
  const r = e.currentTarget.getBoundingClientRect()
  return { x: r.left + 12, y: r.top + 12 }
}

const MARGIN = 8

type Props = {
  at: Point
  /** Groups render in order with a line between them, so content actions and area actions stay apart. */
  groups: MenuItem[][]
  onClose: () => void
  /** The button that opened the menu. Pressing it leaves the closing to its own click, so it can toggle the menu. */
  anchor?: RefObject<HTMLElement | null>
}

/** A menu at a point, kept inside the window. Focus goes to its first item and returns to the opener on close. */
export function ContextMenu({ at, groups, onClose, anchor }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: at.x, top: at.y })
  // Read before the menu takes focus. An effect would read the menu's own item when React runs it a second time.
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null))
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const { width, height } = element.getBoundingClientRect()
    setPosition({
      left: Math.max(MARGIN, Math.min(at.x, innerWidth - width - MARGIN)),
      top: Math.max(MARGIN, Math.min(at.y, innerHeight - height - MARGIN)),
    })
  }, [at])

  useEffect(() => {
    const items = () => Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
    items()[0]?.focus()
    const close = () => onCloseRef.current()
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node
      if (!ref.current?.contains(target) && !anchor?.current?.contains(target)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault()
        e.stopPropagation()
        close()
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        e.preventDefault()
        const list = items()
        const i = list.indexOf(document.activeElement as HTMLButtonElement)
        const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key]
        list[(next + list.length) % list.length]?.focus()
      }
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
      // Back to where the keyboard was, unless an item moved focus on purpose, such as into new text.
      if (opener?.isConnected && (!document.activeElement || document.activeElement === document.body))
        opener.focus({ preventScroll: true })
    }
  }, [opener, anchor])

  return (
    <div ref={ref} className="context-menu" role="menu" style={position}>
      {groups
        .filter((group) => group.length)
        .map((group, i) => (
          <Fragment key={group[0].label}>
            {i > 0 && <hr />}
            {group.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  onClose()
                  item.onSelect()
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
