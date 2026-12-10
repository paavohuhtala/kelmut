import { useEffect, useRef } from 'react'
import { imageFromClipboard, type PickedImage } from './images'

type Handlers = {
  onPasteImage: (image: PickedImage) => void
  /** Text pasted while not typing. Returns whether it was placed. */
  onPasteContent?: (data: DataTransfer) => boolean
  onDelete?: () => void
}

/** Keys typed into a text field belong to the field, not the editor's shortcuts. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

export function useEditorEvents(handlers: Handlers) {
  const ref = useRef(handlers)
  ref.current = handlers

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const pending = imageFromClipboard(e)
      if (pending) {
        e.preventDefault()
        ref.current.onPasteImage(await pending)
      } else if (!isTyping(e.target) && e.clipboardData && ref.current.onPasteContent?.(e.clipboardData)) e.preventDefault()
    }
    const onKey = (e: KeyboardEvent) => {
      // The menu key and Shift+F10 open the focused element's context menu, wherever the browser leaves them.
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
        const target = document.activeElement
        if (!target || target === document.body) return
        e.preventDefault()
        target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
        return
      }
      if (isTyping(e.target)) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        ref.current.onDelete?.()
      }
    }
    window.addEventListener('paste', onPaste)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
}
