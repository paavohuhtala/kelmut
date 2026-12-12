const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)
/** How shortcut labels write the platform's command and option keys. */
export const modKey = isMac ? '⌘' : 'Ctrl+'
export const altKey = isMac ? '⌥' : 'Alt+'

// Inputs that take typed text. Checkboxes, radios and buttons leave shortcuts to the editor.
const textInputTypes = new Set(['text', 'search', 'url', 'email', 'tel', 'password', 'number'])

/** Whether a key press asks to undo or redo, and which. */
export function undoKey(e: KeyboardEvent): 'undo' | 'redo' | null {
  const key = e.key.toLowerCase()
  if (!(e.ctrlKey || e.metaKey) || (key !== 'z' && key !== 'y')) return null
  return key === 'y' || e.shiftKey ? 'redo' : 'undo'
}

/** Whether a key press belongs to a text field rather than to the editor's own shortcuts. */
export function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement) return textInputTypes.has(target.type)
  return target.isContentEditable || target instanceof HTMLTextAreaElement
}
