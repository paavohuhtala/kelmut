import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  blockKindLabel,
  canBleed,
  type Align,
  type Anchor,
  type Block,
  type ImageFit,
  type Slide,
  type SlideVariant,
  type SlotNode,
} from '../model/types'

type Props = {
  slide: Slide
  slot: SlotNode | null
  onSlide: (fields: Partial<Pick<Slide, 'variant' | 'hidden'>>) => void
  onBlock: (block: Block) => void
  onEdge: (bleed: boolean) => void
  onAlign: (align: Align) => void
}

/** Settings for the selected area, or for the slide when nothing is selected. */
export function SettingsPanel({ slide, slot, onSlide, onBlock, onEdge, onAlign }: Props) {
  return (
    <aside className="settings" aria-label="Settings">
      {slot ? (
        <AreaSettings slot={slot} onBlock={onBlock} onEdge={onEdge} onAlign={onAlign} />
      ) : (
        <SlideSettings slide={slide} onSlide={onSlide} />
      )}
    </aside>
  )
}

function SlideSettings({ slide, onSlide }: Pick<Props, 'slide' | 'onSlide'>) {
  return (
    <Section title="Slide">
      <Choice<SlideVariant>
        label="Colours"
        value={slide.variant ?? 'default'}
        options={[
          ['default', 'Default'],
          ['inverted', 'Inverted'],
        ]}
        onChange={(variant) => onSlide({ variant })}
      />
      <Check label="Hide slide" checked={!!slide.hidden} onChange={(hidden) => onSlide({ hidden })} />
    </Section>
  )
}

function AreaSettings({ slot, onBlock, onEdge, onAlign }: Omit<Props, 'slide' | 'onSlide'> & { slot: SlotNode }) {
  const { block } = slot
  const edge = canBleed(block) && <Check label="Extend to edges" checked={slot.edge === 'bleed'} onChange={onEdge} />
  if (!block) return <Section title="Empty area">{edge}</Section>
  const reveal = (
    <Check label="Reveal on click" checked={!!block.reveal} onChange={(on) => onBlock({ ...block, reveal: on || undefined })} />
  )
  if (block.kind === 'image')
    return (
      <Section title="Image">
        <Choice<ImageFit>
          label="Size"
          value={block.fit ?? 'cover'}
          options={[
            ['cover', 'Fill'],
            ['contain', 'Fit'],
          ]}
          onChange={(fit) => onBlock({ ...block, fit })}
        />
        <AnchorGrid value={block.anchor ?? 'center center'} onChange={(anchor) => onBlock({ ...block, anchor })} />
        {edge}
        <Check
          label="Caption"
          checked={block.caption !== undefined}
          onChange={(on) => onBlock({ ...block, caption: on ? (block.caption ?? '') : undefined })}
        />
        {reveal}
        <AltText key={`${block.id}:${block.alt}`} value={block.alt} onCommit={(alt) => onBlock({ ...block, alt })} />
      </Section>
    )
  return (
    <Section title={blockKindLabel[block.kind]}>
      <Choice<Align>
        label="Alignment"
        value={slot.align ?? 'start'}
        options={[
          ['start', 'Top'],
          ['center', 'Middle'],
          ['end', 'Bottom'],
        ]}
        onChange={onAlign}
      />
      {reveal}
    </Section>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-section">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

type ChoiceProps<T extends string> = { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }

/** A segmented control built on radio buttons, so arrow keys move between options. */
function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  const name = useId()
  return (
    <fieldset className="field">
      <legend className="field-label">{label}</legend>
      <div className="segmented">
        {options.map(([id, text]) => (
          <label key={id}>
            <input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const rows = ['top', 'center', 'bottom'] as const
const columns = ['left', 'center', 'right'] as const
const words: Record<string, string> = { top: 'Top', bottom: 'Bottom', left: 'left', right: 'right', center: '' }
const anchorName = (row: string, column: string) =>
  row === 'center' && column === 'center'
    ? 'Centre'
    : row === 'center'
      ? column === 'left'
        ? 'Left'
        : 'Right'
      : `${words[row]} ${words[column]}`.trim()

function AnchorGrid({ value, onChange }: { value: Anchor; onChange: (anchor: Anchor) => void }) {
  const name = useId()
  return (
    <fieldset className="field">
      <legend className="field-label">Position</legend>
      <div className="anchor-grid">
        {rows.flatMap((row) =>
          columns.map((column) => {
            const anchor: Anchor = `${row} ${column}`
            const label = anchorName(row, column)
            return (
              <input
                key={anchor}
                type="radio"
                name={name}
                aria-label={label}
                title={label}
                checked={value === anchor}
                onChange={() => onChange(anchor)}
              />
            )
          }),
        )}
      </div>
    </fieldset>
  )
}

/** Saves on blur, and on unmount, because selecting another area can remove the field before its blur arrives. */
function AltText({ value, onCommit }: { value: string; onCommit: (alt: string) => void }) {
  const [draft, setDraft] = useState(value)
  const pending = useRef({ draft: value, value, onCommit })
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
    <label className="field">
      <span className="field-label">Alt text</span>
      <textarea
        rows={3}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== value) onCommit(draft)
        }}
      />
    </label>
  )
}
