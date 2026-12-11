import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { MenuItem } from './ContextMenu'

export type CommandGroup = { name: string; commands: MenuItem[] }

/** Every query word must appear in the command's group or label, so "layout two" finds "Two columns". */
function matches(group: string, label: string, query: string) {
  const text = `${group} ${label}`.toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}

type Props = { groups: CommandGroup[]; onClose: () => void }

/** Searches the editor's actions. It mirrors menus and buttons, and never has actions of its own. */
export function CommandPalette({ groups, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const id = useId()

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    // A press on the backdrop lands on the dialog itself, since its content fills it.
    const onBackdrop = (e: MouseEvent) => {
      if (e.target === element) element.close()
    }
    element.addEventListener('click', onBackdrop)
    return () => element.removeEventListener('click', onBackdrop)
  }, [])

  const { visible, flat } = useMemo(() => {
    const all: MenuItem[] = []
    const shown = groups
      .map((group) => ({
        name: group.name,
        commands: group.commands
          .filter((command) => !command.disabled && matches(group.name, command.label, query))
          .map((command) => ({ command, index: all.push(command) - 1 })),
      }))
      .filter((group) => group.commands.length)
    return { visible: shown, flat: all }
  }, [groups, query])
  const current = Math.min(active, flat.length - 1)

  useEffect(() => {
    document.getElementById(`${id}-${current}`)?.scrollIntoView({ block: 'nearest' })
  }, [id, current])

  const run = (command: MenuItem | undefined) => {
    if (!command) return
    dialog.current?.close()
    command.onSelect()
  }

  return (
    <dialog ref={dialog} className="palette" aria-label="Commands" onClose={onClose}>
      <input
        className="palette-input"
        role="combobox"
        aria-expanded
        aria-controls={`${id}-list`}
        aria-activedescendant={flat.length ? `${id}-${current}` : undefined}
        aria-label="Search commands"
        placeholder="Search commands"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (flat.length) setActive((current + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            run(flat[current])
          }
        }}
      />
      {/* A select can't be driven from a search field, so this is a listbox. */}
      <div
        id={`${id}-list`}
        className="palette-list"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="listbox"
        aria-label="Commands"
      >
        {visible.map((group) => (
          <div
            key={group.name}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
            role="group"
            aria-labelledby={`${id}-${group.name}`}
          >
            <div id={`${id}-${group.name}`} className="palette-group" aria-hidden>
              {group.name}
            </div>
            {group.commands.map(({ command, index }) => (
              // Keys reach the options through the search field, which keeps focus.
              // oxlint-disable-next-line jsx-a11y/click-events-have-key-events
              <div
                key={command.label}
                id={`${id}-${index}`}
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
                role="option"
                tabIndex={-1}
                aria-selected={index === current}
                className="palette-option"
                onPointerMove={() => setActive(index)}
                onClick={() => run(command)}
              >
                <span>{command.label}</span>
                {command.shortcut && <kbd>{command.shortcut}</kbd>}
              </div>
            ))}
          </div>
        ))}
        {!flat.length && <p className="palette-empty">No commands match</p>}
      </div>
    </dialog>
  )
}
