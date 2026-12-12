import { cropOf } from '../model/crop'
import { useId, type ReactNode } from 'react'
import { blockKindLabel, canBleed, type Align, type Block, type Slide, type SlideVariant, type SlotNode } from '../model/types'
import { CropPreview } from './CropPreview'
import { DraftTextarea } from './DraftTextarea'

type Props = {
  slide: Slide
  slot: SlotNode | null
  onSlide: (fields: Partial<Pick<Slide, 'variant' | 'hidden'>>) => void
  onBlock: (block: Block) => void
  onEdge: (bleed: boolean) => void
  onAlign: (align: Align) => void
  onCrop: () => void
}

/** Settings for the selected area, or for the slide when nothing is selected. */
export function SettingsPanel({ slide, slot, onSlide, onBlock, onEdge, onAlign, onCrop }: Props) {
  return (
    <aside className="settings" aria-label="Settings">
      {slot ? (
        <AreaSettings slot={slot} onBlock={onBlock} onEdge={onEdge} onAlign={onAlign} onCrop={onCrop} />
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

function AreaSettings({ slot, onBlock, onEdge, onAlign, onCrop }: Omit<Props, 'slide' | 'onSlide'> & { slot: SlotNode }) {
  const { block } = slot
  const edge = canBleed(block) && <Check label="Extend to edges" checked={slot.edge === 'bleed'} onChange={onEdge} />
  if (!block) return <Section title="Empty area">{edge}</Section>
  const reveal = (
    <Check label="Reveal on click" checked={!!block.reveal} onChange={(on) => onBlock({ ...block, reveal: on || undefined })} />
  )
  if (block.kind === 'image')
    return (
      <Section title="Image">
        <CropPreview slotId={slot.id} src={block.src} alt={block.alt} crop={cropOf(block)} onOpen={onCrop} />
        {edge}
        <Check
          label="Caption"
          checked={block.caption !== undefined}
          onChange={(on) => onBlock({ ...block, caption: on ? (block.caption ?? '') : undefined })}
        />
        {reveal}
        <AltText key={block.id} value={block.alt} onCommit={(alt) => onBlock({ ...block, alt })} />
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
      <Check
        label="Shrink text to fit"
        checked={!!block.shrinkToFit}
        onChange={(on) => onBlock({ ...block, shrinkToFit: on || undefined })}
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

function AltText({ value, onCommit }: { value: string; onCommit: (alt: string) => void }) {
  const id = useId()
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        Alt text
      </label>
      <DraftTextarea id={id} rows={3} value={value} onCommit={onCommit} />
    </div>
  )
}
