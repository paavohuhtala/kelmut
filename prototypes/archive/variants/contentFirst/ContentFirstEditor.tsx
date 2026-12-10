import { useState } from 'react'
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { MirrorControl, RatioControl, kindIcon } from '../../shared/controls'
import { EditorShell, InspectorSection } from '../../shared/EditorShell'
import { useHistory } from '../../shared/history'
import { newId } from '../../shared/ids'
import { readImageFile, type PickedImage } from '../../shared/images'
import { SlideFrame, type SlotRenderer } from '../../shared/layout'
import { sampleDeck } from '../../shared/sample'
import { SlotView, createBlock, renderStaticSlot } from '../../shared/SlotView'
import { TemplatePicker } from '../../shared/TemplatePicker'
import { richFromPlain } from '../../shared/richText'
import { blockKindLabel, blockKinds, blockSummary, type Block } from '../../shared/types'
import { useEditorEvents } from '../../shared/useEditorEvents'
import { arrangements, buildLayout, resolveArrangement, type ArrangementId, type ArrangementOptions } from './arrangements'

type ContentSlide = { id: string; blocks: Block[]; arrangement: ArrangementId | null; options: ArrangementOptions }

const defaultOptions: ArrangementOptions = { mirror: false, ratio: '1/2' }
const newSlide = (blocks: Block[] = []): ContentSlide => ({ id: newId('slide'), blocks, arrangement: null, options: defaultOptions })

const summary = (b: Block) => blockSummary(b) || 'Empty'

const SlideView = ({ slide, className, renderSlot = renderStaticSlot }: { slide: ContentSlide; className?: string; renderSlot?: SlotRenderer }) => (
  <SlideFrame className={className} node={buildLayout(slide.blocks, slide.arrangement, slide.options)} renderSlot={renderSlot} />
)

export function ContentFirstEditor({ active }: { active: boolean }) {
  const [slides, update] = useHistory<ContentSlide[]>(() => sampleDeck().map((s) => newSlide(s.blocks)), active)
  const [current, setCurrent] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)

  const slide = slides[Math.min(current, slides.length - 1)]
  const resolved = slide.blocks.length ? resolveArrangement(slide.blocks, slide.arrangement) : null

  const updateSlide = (fn: (s: ContentSlide) => ContentSlide) => update((all) => all.map((s) => (s.id === slide.id ? fn(s) : s)))
  const setBlocks = (fn: (blocks: Block[]) => Block[]) => updateSlide((s) => ({ ...s, blocks: fn(s.blocks) }))
  const replaceBlock = (block: Block) => setBlocks((bs) => bs.map((b) => (b.id === block.id ? block : b)))
  const removeBlock = (id: string) => {
    setBlocks((bs) => bs.filter((b) => b.id !== id))
    if (selected === id) setSelected(null)
  }
  const moveBlock = (id: string, delta: number) =>
    setBlocks((bs) => {
      const i = bs.findIndex((b) => b.id === id)
      const j = i + delta
      if (j < 0 || j >= bs.length) return bs
      const next = [...bs]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  const addBlock = (block: Block) => {
    setBlocks((bs) => [...bs, block])
    setSelected(block.id)
  }
  const addImage = (image: PickedImage) => addBlock({ id: newId('b'), kind: 'image', ...image })

  useEditorEvents({
    active,
    onPasteImage: addImage,
    onDelete: () => selected && removeBlock(selected),
  })

  const fitting = arrangements.filter((a) => a.fits(slide.blocks))

  return (
    <EditorShell
      slideCount={slides.length}
      current={current}
      onSelectSlide={(i) => {
        setCurrent(i)
        setSelected(null)
      }}
      onAddSlide={() => {
        update((all) => [...all, newSlide([{ id: newId('b'), kind: 'heading', content: richFromPlain('', 'line') }])])
        setCurrent(slides.length)
        setSelected(null)
      }}
      renderThumb={(i) => <SlideView slide={slides[i]} />}
      onCanvasMouseDown={() => setSelected(null)}
      canvas={
        <div
          className="drop-target"
          onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
          onDrop={async (e) => {
            e.preventDefault()
            const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'))
            if (file) addImage(await readImageFile(file))
          }}
        >
          <SlideView
            className="is-editing"
            slide={slide}
            renderSlot={(slot) =>
              slot.block ? (
                <SlotView
                  slot={slot}
                  editable
                  selected={slot.block.id === selected}
                  onSelect={() => setSelected(slot.block!.id)}
                  onChange={(block) => (block ? replaceBlock(block) : removeBlock(slot.block!.id))}
                />
              ) : null
            }
          />
        </div>
      }
      inspector={
        <>
          <InspectorSection title="Content">
            <ol className="content-list">
              {slide.blocks.map((b, i) => {
                const Icon = kindIcon[b.kind]
                return (
                  <li key={b.id} className={b.id === selected ? 'is-selected' : ''}>
                    <button type="button" className="content-item" onClick={() => setSelected(b.id)}>
                      <Icon size={16} strokeWidth={1.75} aria-hidden />
                      <span>{summary(b)}</span>
                    </button>
                    <span className="content-actions">
                      <button type="button" className="icon-button" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => moveBlock(b.id, -1)}>
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="Move down"
                        title="Move down"
                        disabled={i === slide.blocks.length - 1}
                        onClick={() => moveBlock(b.id, 1)}
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button type="button" className="icon-button" aria-label="Delete" title="Delete" onClick={() => removeBlock(b.id)}>
                        <Trash2 size={14} />
                      </button>
                    </span>
                  </li>
                )
              })}
            </ol>
            <div className="add-row">
              {blockKinds.map((kind) => {
                const Icon = kindIcon[kind]
                return (
                  <button
                    key={kind}
                    type="button"
                    className="icon-button"
                    aria-label={`Add ${blockKindLabel[kind].toLowerCase()}`}
                    title={`Add ${blockKindLabel[kind].toLowerCase()}`}
                    onClick={async () => {
                      const block = await createBlock(kind)
                      if (block) addBlock(block)
                    }}
                  >
                    <Icon size={16} strokeWidth={1.75} />
                  </button>
                )
              })}
            </div>
          </InspectorSection>
          {fitting.length > 1 && (
            <InspectorSection title="Layout">
              <TemplatePicker
                current={resolved?.id ?? null}
                options={fitting.map((a) => ({ id: a.id, name: a.name, preview: <SlideView slide={{ ...slide, arrangement: a.id }} /> }))}
                onPick={(id) => updateSlide((s) => ({ ...s, arrangement: id }))}
              />
            </InspectorSection>
          )}
          {resolved?.options && (
            <InspectorSection title="Arrangement">
              <RatioControl value={slide.options.ratio} onChange={(ratio) => updateSlide((s) => ({ ...s, options: { ...s.options, ratio } }))} />
              <MirrorControl value={slide.options.mirror} onChange={(mirror) => updateSlide((s) => ({ ...s, options: { ...s.options, mirror } }))} />
            </InspectorSection>
          )}
        </>
      }
    />
  )
}
