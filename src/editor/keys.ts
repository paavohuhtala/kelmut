// Inputs that take typed text. Checkboxes, radios and buttons leave shortcuts to the editor.
const textInputTypes = new Set(['text', 'search', 'url', 'email', 'tel', 'password', 'number'])

/** Whether a key press belongs to a text field rather than to the editor's own shortcuts. */
export function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement) return textInputTypes.has(target.type)
  return target.isContentEditable || target instanceof HTMLTextAreaElement
}
