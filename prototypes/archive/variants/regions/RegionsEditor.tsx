import { useState } from 'react'
import { EditorShell, InspectorSection } from '../../shared/EditorShell'
import { useHistory } from '../../shared/history'
import { newId } from '../../shared/ids'
import { readImageFile, type PickedImage } from '../../shared/images'
import { sampleDeck } from '../../shared/sample'
import { SlotView, renderStaticSlot } from '../../shared/SlotView'
import { TemplatePicker } from '../../shared/TemplatePicker'
import type { Block } from '../../shared/types'
import { Unplaced } from '../../shared/Unplaced'
import { useEditorEvents } from '../../shared/useEditorEvents'
import { MirrorControl, RatioControl } from '../../shared/controls'
import { displacesContent, fromSample,regionTemplates, slideFromTemplate, switchTemplate, templateById, type RegionSlide } from './model'
import { RegionSlideView } from './RegionSlideView'

export function RegionsEditor({ active }: { active: boolean }) {
  const [slides, update] = useHistory<RegionSlide[]>(() => sampleDeck().map(fromSample), active)
  const [current, setCurrent] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)

  const slide = slides[Math.min(current, slides.length - 1)]
  const template = templateById(slide.template)
  const selectedRegion = template.regions.find((r) => r.name === selected) ?? null

  const updateSlide = (fn: (s: RegionSlide) => RegionSlide) => update((all) => all.map((s) => (s.id === slide.id ? fn(s) : s)))
  const setContent = (region: string, block: Block | null) =>
    updateSlide((s) => {
      const content = { ...s.content }
      if (block) content[region] = block
      else delete content[region]
      return { ...s, content }
    })

  const placeImage = (image: PickedImage, regionName?: string) => {
    const block: Block = { id: newId('b'), kind: 'image', ...image }
    const target =
      template.regions.find((r) => r.name === (regionName ?? selected) && r.accepts.includes('image')) ??
      template.regions.find((r) => !slide.content[r.name] && r.accepts.includes('image'))
    if (target) setContent(target.name, block)
    else updateSlide((s) => ({ ...s, unplaced: [...s.unplaced, block] }))
  }

  useEditorEvents({
    active,
    onPasteImage: (image) => placeImage(image),
    onDelete: () => selected && setContent(selected, null),
  })

  return (
    <EditorShell
      slideCount={slides.length}
      current={current}
      onSelectSlide={(i) => {
        setCurrent(i)
        setSelected(null)
      }}
      onAddSlide={() => {
        update((all) => [...all, slideFromTemplate('title-body')])
        setCurrent(slides.length)
        setSelected(null)
      }}
      renderThumb={(i) => <RegionSlideView slide={slides[i]} renderSlot={renderStaticSlot} />}
      onCanvasMouseDown={() => setSelected(null)}
      canvas={
        <RegionSlideView
          className="is-editing"
          slide={slide}
          renderSlot={(slot) => (
            <SlotView
              slot={slot}
              editable
              selected={slot.id === selected}
              onSelect={() => setSelected(slot.id)}
              onChange={(block) => setContent(slot.id, block)}
              onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault()
                const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'))
                if (file) placeImage(await readImageFile(file), slot.id)
              }}
            />
          )}
        />
      }
      inspector={
        <>
          {slide.unplaced.length > 0 && (
            <InspectorSection title="Not on the slide">
              <Unplaced
                blocks={slide.unplaced}
                canPlace={(b) => !!selectedRegion && !slide.content[selectedRegion.name] && selectedRegion.accepts.includes(b.kind)}
                onPlace={(b) =>
                  updateSlide((s) => ({ ...s, content: { ...s.content, [selected!]: b }, unplaced: s.unplaced.filter((x) => x.id !== b.id) }))
                }
              />
            </InspectorSection>
          )}
          <InspectorSection title="Layout">
            <TemplatePicker
              current={slide.template}
              options={regionTemplates.map((t) => ({
                id: t.id,
                name: t.name,
                incompatible: displacesContent(slide, t.id),
                preview: <RegionSlideView slide={switchTemplate(slide, t.id)} renderSlot={renderStaticSlot} />,
              }))}
              onPick={(id) => {
                updateSlide((s) => switchTemplate(s, id))
                setSelected(null)
              }}
            />
          </InspectorSection>
          {(template.defaultRatio || template.mirrorable) && (
            <InspectorSection title="Arrangement">
              {template.defaultRatio && (
                <RatioControl value={slide.options.ratio} onChange={(ratio) => updateSlide((s) => ({ ...s, options: { ...s.options, ratio } }))} />
              )}
              {template.mirrorable && (
                <MirrorControl value={slide.options.mirror} onChange={(mirror) => updateSlide((s) => ({ ...s, options: { ...s.options, mirror } }))} />
              )}
            </InspectorSection>
          )}
        </>
      }
    />
  )
}
