import { useEffect, useState, type ReactNode } from 'react'
import { InspectorSection } from '../../shared/EditorShell'
import { canBleed, blockKindLabel, type Align, type Anchor, type Block, type ImageFit, type SlotNode } from '../../shared/types'
import { themes, type ThemeId } from '../../shared/themes'
import type { SlideVariant, TreeSlide } from './model'

type Props = {
  theme: ThemeId
  onTheme: (theme: ThemeId) => void
  slide: TreeSlide
  slot: SlotNode | null
  onSlide: (fn: (s: TreeSlide) => TreeSlide) => void
  onBlock: (block: Block) => void
  onEdge: (bleed: boolean) => void
  onAlign: (align: Align) => void
}

/** Settings for what is selected, or for the slide when nothing is. The panel keeps its width either way. */
export function SettingsPanel({ theme, onTheme, slide, slot, onSlide, onBlock, onEdge, onAlign }: Props) {
  if (!slot)
    return (
      <>
        <InspectorSection title="Theme">
          <Segmented<ThemeId> label="Theme" value={theme} options={themes.map((t) => [t.id, t.name])} onChange={onTheme} />
        </InspectorSection>
        <SlideSettings slide={slide} onSlide={onSlide} />
      </>
    )
  const { block } = slot
  const edge = canBleed(block) && (
    <label className="checkbox">
      <input type="checkbox" checked={slot.edge === 'bleed'} onChange={(e) => onEdge(e.target.checked)} />
      Extend to edges
    </label>
  )
  if (!block) return <InspectorSection title="Empty area">{edge}</InspectorSection>
  if (block.kind === 'image')
    return (
      <InspectorSection title="Image">
        <Field label="Size">
          <Segmented<ImageFit>
            label="Size"
            value={block.fit ?? 'cover'}
            options={[
              ['cover', 'Fill'],
              ['contain', 'Fit'],
            ]}
            onChange={(fit) => onBlock({ ...block, fit })}
          />
        </Field>
        <Field label="Position">
          <AnchorGrid value={block.anchor ?? 'center center'} onChange={(anchor) => onBlock({ ...block, anchor })} />
        </Field>
        {edge}
        <label className="checkbox">
          <input
            type="checkbox"
            checked={block.caption !== undefined}
            onChange={(e) => onBlock({ ...block, caption: e.target.checked ? (block.caption ?? '') : undefined })}
          />
          Caption
        </label>
        <Reveal block={block} onBlock={onBlock} />
        <AltText key={block.id} value={block.alt} onCommit={(alt) => onBlock({ ...block, alt })} />
      </InspectorSection>
    )
  return (
    <InspectorSection title={blockKindLabel[block.kind]}>
      <Field label="Alignment">
        <Segmented<Align>
          label="Alignment"
          value={slot.align ?? 'start'}
          options={[
            ['start', 'Top'],
            ['center', 'Middle'],
            ['end', 'Bottom'],
          ]}
          onChange={onAlign}
        />
      </Field>
      <Reveal block={block} onBlock={onBlock} />
    </InspectorSection>
  )
}

function SlideSettings({ slide, onSlide }: Pick<Props, 'slide' | 'onSlide'>) {
  return (
    <InspectorSection title="Slide">
      <Field label="Colours">
        <Segmented<SlideVariant>
          label="Colours"
          value={slide.variant ?? 'default'}
          options={[
            ['default', 'Default'],
            ['inverted', 'Inverted'],
          ]}
          onChange={(variant) => onSlide((s) => ({ ...s, variant }))}
        />
      </Field>
      <label className="checkbox">
        <input type="checkbox" checked={!!slide.hidden} onChange={(e) => onSlide((s) => ({ ...s, hidden: e.target.checked }))} />
        Hide slide
      </label>
    </InspectorSection>
  )
}

const Reveal = ({ block, onBlock }: { block: Block; onBlock: (b: Block) => void }) => (
  <label className="checkbox">
    <input type="checkbox" checked={!!block.reveal} onChange={(e) => onBlock({ ...block, reveal: e.target.checked || undefined })} />
    Reveal on click
  </label>
)

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="field">
    <span className="field-label">{label}</span>
    {children}
  </div>
)

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  )
}

const rows = ['top', 'center', 'bottom'] as const
const columns = ['left', 'center', 'right'] as const
const words: Record<string, string> = { top: 'Top', bottom: 'Bottom', left: 'left', right: 'right', center: '' }
const anchorName = (row: string, column: string) =>
  row === 'center' && column === 'center' ? 'Center' : row === 'center' ? (column === 'left' ? 'Left' : 'Right') : `${words[row]} ${words[column]}`.trim()

function AnchorGrid({ value, onChange }: { value: Anchor; onChange: (a: Anchor) => void }) {
  return (
    <div className="anchor-grid" role="radiogroup" aria-label="Position">
      {rows.flatMap((row) =>
        columns.map((column) => {
          const anchor: Anchor = `${row} ${column}`
          const name = anchorName(row, column)
          return <button key={anchor} type="button" role="radio" aria-checked={value === anchor} aria-label={name} title={name} onClick={() => onChange(anchor)} />
        }),
      )}
    </div>
  )
}

function AltText({ value, onCommit }: { value: string; onCommit: (alt: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return (
    <label className="field">
      <span className="field-label">Alt text</span>
      <textarea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => draft !== value && onCommit(draft)} />
    </label>
  )
}
