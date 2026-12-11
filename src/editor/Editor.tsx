import { PanelRight, SquareSplitHorizontal } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  applyLayout,
  blankLike,
  discardFromShelf,
  displacesContent,
  editLayout,
  emptySlotFor,
  insertSlide,
  moveToShelf,
  placeFromShelf,
  setSlideFields,
  setTheme,
  setTitle,
  updateBlock,
} from '../model/ops'
import { newId } from '../model/ids'
import {
  accepts,
  canSwap,
  findSlot,
  insertArea,
  removeArea,
  setAlign,
  setBlock,
  setEdge,
  setSizes,
  splitArea,
  swapBlocks,
} from '../model/tree'
import { sampleDeck } from '../model/sample'
import type { Deck, ShelfItem, Slide as SlideData, ThemeId } from '../model/types'
import { Presenter } from '../present/Presenter'
import { EditingContext, type Editing } from '../render/editing'
import { Slide } from '../render/Slide'
import type { DeckStore } from '../store/deckStore'
import { useDeckStore } from '../store/useDeckStore'
import { redo, undo } from '../text/undo'
import { ThemeContext } from '../themes'
import { DeckBar } from './DeckBar'
import type { Drag } from './drag'
import { isTyping } from './keys'
import { LayoutPicker } from './LayoutPicker'
import { Rail } from './Rail'
import { SettingsPanel } from './SettingsPanel'
import { BottomPanel, type PanelState } from './BottomPanel'
import { DraftTextarea } from './DraftTextarea'
import { Shelf } from './Shelf'
import { SplitSurface } from './SplitSurface'
import type { SplitTarget } from './splitTargets'
import { ThemeGallery } from './ThemeGallery'
import './editor.css'

export function EditorRoute() {
  const [deck, store] = useDeckStore('kelmut-deck', sampleDeck)
  useUndoKeys(store)
  return deck && <Editor deck={deck} store={store} />
}

function useUndoKeys(store: DeckStore) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if (!(e.ctrlKey || e.metaKey) || (key !== 'z' && key !== 'y') || isTyping(e.target)) return
      e.preventDefault()
      if (key === 'y' || e.shiftKey) redo(store.undoManager)
      else undo(store.undoManager)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store])
}

type Props = { deck: Deck; store: DeckStore }

function Editor({ deck, store }: Props) {
  const { update } = store
  const { slides } = deck
  const [currentId, setCurrentId] = useState(slides[0].id)
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null)
  const [previewTheme, setPreviewTheme] = useState<ThemeId | null>(null)
  const [previewSlide, setPreviewSlide] = useState<SlideData | null>(null)
  const [presenting, setPresenting] = useState(false)
  const [splitting, setSplitting] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(true)
  const [panel, setPanel] = useState<PanelState>({ open: false, tab: 'shelf' })
  const [drag, setDrag] = useState<Drag | null>(null)

  // Undo or another copy of the deck can remove the current slide. The nearest one before it takes over.
  const slide = slides.find((s) => s.id === currentId) ?? slides[0]

  useEffect(() => {
    document.title = deck.title || 'Untitled deck'
  }, [deck.title])

  // A press on the canvas around the slide clears the selection. Areas stop the press from reaching it.
  const canvas = useRef<HTMLElement>(null)
  useEffect(() => {
    const element = canvas.current
    const clear = () => setSelectedSlotId(null)
    element?.addEventListener('mousedown', clear)
    return () => element?.removeEventListener('mousedown', clear)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSplitting(false)
      else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target)) setSplitting((on) => !on)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const split = (target: SplitTarget) => {
    const created = newId('s')
    update((d) =>
      editLayout(d, slide.id, (root) =>
        target.kind === 'insert'
          ? insertArea(root, target.splitId, target.index, target.likeSlotId, created)
          : splitArea(root, target.slotId, target.dir, target.fraction, created),
      ),
    )
    setSelectedSlotId(created)
  }

  const selectedSlot = selectedSlotId ? findSlot(slide.root, selectedSlotId) : undefined

  // Shelved content goes to the selected area when it takes that kind, otherwise to the first empty area that does.
  const placeTarget = (item: ShelfItem) =>
    selectedSlot && accepts(selectedSlot, item.block.kind) ? selectedSlot : emptySlotFor(slide, item.block)

  const placeShelfItem = (item: ShelfItem) => {
    const target = placeTarget(item)
    if (!target) return
    update((d) => placeFromShelf(d, item.block.id, slide.id, target.id))
    setSelectedSlotId(target.id)
  }

  const editing = useMemo<Editing>(
    () => ({
      selectedSlotId,
      selectSlot: setSelectedSlotId,
      setSlotBlock: (slotId, block) => update((d) => editLayout(d, slide.id, (root) => setBlock(root, slotId, block))),
      updateBlock: (block) => update((d) => updateBlock(d, block)),
      resizeSplit: (splitId, sizes) => update((d) => editLayout(d, slide.id, (root) => setSizes(root, splitId, sizes))),
      clearArea: (slotId) => {
        const hasContent = !!findSlot(slide.root, slotId)?.block
        update((d) => editLayout(d, slide.id, (root) => (hasContent ? setBlock(root, slotId, null) : removeArea(root, slotId))))
        if (!hasContent) setSelectedSlotId(null)
      },
      draggingSlotId: drag?.kind === 'area' ? drag.slotId : null,
      startAreaDrag: (slotId) => setDrag({ kind: 'area', slotId }),
      endDrag: () => setDrag(null),
      canDrop: (slot) => {
        if (drag?.kind === 'shelf') return accepts(slot, drag.block.kind)
        const source = drag && findSlot(slide.root, drag.slotId)
        return !!source && source.id !== slot.id && canSwap(source, slot)
      },
      drop: (slot) => {
        if (drag?.kind === 'shelf') update((d) => placeFromShelf(d, drag.block.id, slide.id, slot.id))
        else if (drag) update((d) => editLayout(d, slide.id, (root) => swapBlocks(root, drag.slotId, slot.id)))
        setDrag(null)
        setSelectedSlotId(slot.id)
      },
      fragment: store.fragment,
      undoManager: store.undoManager,
    }),
    [drag, selectedSlotId, slide.id, slide.root, store, update],
  )

  const selectSlide = (slideId: string) => {
    setCurrentId(slideId)
    setSelectedSlotId(null)
  }

  const addSlide = () => {
    const added = blankLike(slides[slides.length - 1])
    update((d) => insertSlide(d, d.slides.length, added))
    selectSlide(added.id)
  }

  const gallerySamples = slides.slice(0, 2)

  return (
    <ThemeContext value={previewTheme ?? deck.theme}>
      <div className={settingsOpen ? 'editor has-settings' : 'editor'}>
        <DeckBar
          title={deck.title}
          onTitle={(title) => update((d) => setTitle(d, title))}
          theme={
            <ThemeGallery
              current={deck.theme}
              samples={gallerySamples}
              onPreview={setPreviewTheme}
              onPick={(theme) => {
                setPreviewTheme(null)
                update((d) => setTheme(d, theme))
              }}
            />
          }
          onPresent={() => setPresenting(true)}
        />
        <Rail
          slides={slides}
          currentId={slide.id}
          onSelect={selectSlide}
          onAdd={addSlide}
          canDropOn={(target) => drag?.kind === 'shelf' && !!emptySlotFor(target, drag.block)}
          onDropOn={(target) => {
            if (drag?.kind === 'shelf') update((d) => placeFromShelf(d, drag.block.id, target.id))
            setDrag(null)
          }}
        />
        <main className="canvas" ref={canvas}>
          <div className={splitting ? 'canvas-slide is-splitting' : 'canvas-slide'}>
            <div className="canvas-toolbar">
              <LayoutPicker
                deck={deck}
                slide={slide}
                onPreview={setPreviewSlide}
                onPick={(layout) => {
                  setPreviewSlide(null)
                  setSelectedSlotId(null)
                  if (displacesContent(slide, layout)) setPanel({ open: true, tab: 'shelf' })
                  update((d) => applyLayout(d, slide.id, layout))
                }}
              />
              <button
                type="button"
                className="toolbar-button"
                aria-pressed={splitting}
                title="Split (S)"
                onClick={() => setSplitting(!splitting)}
              >
                <SquareSplitHorizontal size={16} strokeWidth={1.75} aria-hidden />
                Split
              </button>
              <button
                type="button"
                className="toolbar-button toolbar-end"
                aria-label="Settings"
                title="Settings"
                aria-pressed={settingsOpen}
                onClick={() => setSettingsOpen(!settingsOpen)}
              >
                <PanelRight size={16} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
            {previewSlide ? (
              <Slide slide={previewSlide} mode="preview" />
            ) : (
              <EditingContext value={editing}>
                <Slide slide={slide} mode="edit" />
              </EditingContext>
            )}
            {splitting && !previewSlide && <SplitSurface onSplit={split} />}
          </div>
        </main>
        <BottomPanel
          state={panel}
          onState={setPanel}
          shelfCount={deck.shelf.length}
          accepting={drag?.kind === 'area'}
          onDrop={() => {
            if (drag?.kind === 'area') update((d) => moveToShelf(d, slide.id, drag.slotId))
            setDrag(null)
            setPanel({ open: true, tab: 'shelf' })
          }}
        >
          {(tab) =>
            tab === 'shelf' ? (
              <Shelf
                items={deck.shelf}
                onDrag={setDrag}
                canPlace={(item) => !!placeTarget(item)}
                onPlace={placeShelfItem}
                onDiscard={(item) => update((d) => discardFromShelf(d, item.block.id))}
              />
            ) : (
              <SpeakerNotes key={slide.id} slide={slide} onCommit={(notes) => update((d) => setSlideFields(d, slide.id, { notes }))} />
            )
          }
        </BottomPanel>
        {settingsOpen && (
          <SettingsPanel
            slide={slide}
            slot={selectedSlot ?? null}
            onSlide={(fields) => update((d) => setSlideFields(d, slide.id, fields))}
            onBlock={(block) => update((d) => updateBlock(d, block))}
            onEdge={(bleed) =>
              selectedSlotId && update((d) => editLayout(d, slide.id, (root) => setEdge(root, selectedSlotId, bleed ? 'bleed' : 'inset')))
            }
            onAlign={(align) => selectedSlotId && update((d) => editLayout(d, slide.id, (root) => setAlign(root, selectedSlotId, align)))}
          />
        )}
      </div>
      {presenting && (
        <ThemeContext value={deck.theme}>
          <Presenter
            slides={slides}
            startSlideId={slide.id}
            onExit={(slideId) => {
              setPresenting(false)
              selectSlide(slideId)
            }}
          />
        </ThemeContext>
      )}
    </ThemeContext>
  )
}

function SpeakerNotes({ slide, onCommit }: { slide: SlideData; onCommit: (notes: string) => void }) {
  return (
    <DraftTextarea
      className="notes"
      aria-label="Speaker notes"
      placeholder="What to say on this slide"
      value={slide.notes ?? ''}
      onCommit={onCommit}
    />
  )
}
