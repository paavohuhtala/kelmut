import type { ElementType, FocusEvent, FormEvent, KeyboardEvent } from 'react'

type Props = {
  as?: ElementType
  value: string
  className?: string
  placeholder: string
  onCommit: (value: string) => void
}

/** Plain text that saves when focus leaves it: captions, attributions and code. */
export function PlainField({ as: Tag = 'div', value, className, placeholder, onCommit }: Props) {
  return (
    <Tag
      className={[className, 'plain-field', !value && 'is-empty'].filter(Boolean).join(' ')}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      tabIndex={-1}
      aria-label={placeholder}
      data-placeholder={placeholder}
      // The value only commits on blur, so the placeholder follows the live text instead.
      onInput={(e: FormEvent<HTMLElement>) => e.currentTarget.classList.toggle('is-empty', !e.currentTarget.textContent)}
      onBlur={(e: FocusEvent<HTMLElement>) => {
        const next = e.currentTarget.innerText.replace(/\n$/, '')
        if (next !== value) onCommit(next)
      }}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
        if (e.key === 'Escape') e.currentTarget.blur()
      }}
    >
      {value}
    </Tag>
  )
}
