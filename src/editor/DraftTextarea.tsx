import { useEffect, useRef, useState, type TextareaHTMLAttributes } from 'react'

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'onBlur'> & {
  value: string
  onCommit: (value: string) => void
}

/**
 * Plain text that saves once per stretch of typing, so each stretch is one undo step. It saves on blur, and on
 * unmount too, because selecting something else can remove the field before its blur arrives. Give it a key per
 * thing it edits, so a draft never saves onto the next thing.
 */
export function DraftTextarea({ value, onCommit, ...rest }: Props) {
  const [draft, setDraft] = useState(value)
  // Undo and other copies of the deck change the value from outside, and that wins over the draft.
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    setDraft(value)
  }
  const pending = useRef({ draft, value, onCommit })
  useEffect(() => {
    pending.current = { draft, value, onCommit }
  })
  useEffect(
    () => () => {
      const { draft: last, value: saved, onCommit: commit } = pending.current
      if (last !== saved) commit(last)
    },
    [],
  )
  return (
    <textarea
      {...rest}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== value) onCommit(draft)
      }}
    />
  )
}
