import { PanelRight, SquareSplitHorizontal } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { imageBlock } from '../model/blocks'
import {
  addContent,
  applyLayout,
  blankLike,
  deleteSlide,
  discardFromShelf,
  displacesContent,
  editLayout,
  emptySlotFor,
  insertSlide,
  moveSlide,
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
  slotsInOrder,
  swapNeighbour,
} from '../model/tree'
import type { LayoutId } from '../model/layouts'
import { type Block, type Deck, type LayoutNode, type ShelfItem, type Slide as SlideData, type ThemeId } from '../model/types'
import { Presenter } from '../present/Presenter'
import { openPresenterView } from '../present/showLink'
import { EditingContext, type Editing } from '../render/editing'
import { Slide } from '../render/Slide'
import type { DeckStore } from '../store/deckStore'
import { readImageFile } from '../storage/pickImage'
import { clearFormatting } from '../text/RichEditor'
import { redo, undo } from '../text/undo'
import { ThemeContext } from '../themes'
import { CommandPalette } from './CommandPalette'
import type { Clip } from './clipboard'
import { ContextMenu, menuPoint, type Point } from './ContextMenu'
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
import { areaMenu, paletteGroups, shelfMenu, slideMenu, type MenuContext } from './menus'
import { useEditorClipboard } from './useEditorClipboard'
import { useNotice } from './useNotice'
import './editor.css'
import { areaSelector } from '../render/areaSelector'

const focusArea = (slotId: string) =>
  requestAnimationFrame(() => document.querySelector<HTMLElement>(`.canvas-slide ${areaSelector(slotId)}`)?.focus())

/** Swaps an area's content with its nearest neighbour that takes it, and follows the content there. */
function swapToNeighbour(
  update: DeckStore['update'],
  slideId: string,
  root: LayoutNode,
  slotId: string,
  step: 1 | -1,
  select: (slotId: string) => void,
) {
  const target = swapNeighbour(root, slotId, step)
  if (!target) return
  update((d) => editLayout(d, slideId, (r) => swapBlocks(r, slotId, target.id)))
  select(target.id)
  focusArea(target.id)
}

type Props = { deckId: string; deck: Deck; store: DeckStore; onHome: () => void; onExport: () => void }

export function Editor({ deckId, deck, store, onHome, onExport }: Props) {
  const { update } = store
  const { slides } = deck
  const [current, setCurrent] = useState({ id: slides[0].id, index: 0 })
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null)
  const [previewTheme, setPreviewTheme] = useState<ThemeId | null>(null)
  const [previewSlide, setPreviewSlide] = useState<SlideData | null>(null)
  const [presenting, setPresenting] = useState<{ fullscreen: boolean } | null>(null)
  const [splitting, setSplitting] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(true)
  const [panel, setPanel] = useState<PanelState>({ open: false, tab: 'shelf' })
  const [drag, setDrag] = useState<Drag | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [menu, setMenu] = useState<
    (Point & ({ kind: 'area'; slotId: string } | { kind: 'slide'; slideId: string } | { kind: 'shelf'; blockId: string })) | null
  >(null)
  const [shelfSelection, setShelfSelection] = useState<string[]>([])
  // Shelf content waiting for an area to be clicked.
  const [placingId, setPlacingId] = useState<string | null>(null)
  const [croppingSlotId, setCroppingSlotId] = useState<string | null>(null)
  const [notice, setNotice] = useNotice()
  const placing = deck.shelf.find((item) => item.block.id === placingId) ?? null

  // Undo or another copy of the deck can remove the current slide. The one before where it was takes over, and stays
  // current, so a redo that brings the slide back doesn't jump to it.
  const found = slides.findIndex((s) => s.id === current.id)
  const slideIndex = found >= 0 ? found : Math.max(0, Math.min(current.index - 1, slides.length - 1))
  const slide = slides[slideIndex]
  if (slide.id !== current.id || slideIndex !== current.index) setCurrent({ id: slide.id, index: slideIndex })

  useEffect(() => {
    document.title = deck.title || 'Untitled deck'
  }, [deck.title])

  // A press on the canvas around the slide clears the selection and stops placing. Presses on areas are theirs.
  const canvas = useRef<HTMLElement>(null)
  useEffect(() => {
    const element = canvas.current
    const clear = (e: globalThis.MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('.slot')) return
      setSelectedSlotId(null)
      if (e.button === 0) setPlacingId(null)
    }
    element?.addEventListener('mousedown', clear)
    return () => element?.removeEventListener('mousedown', clear)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      // Rich text takes Ctrl+K for links and marks the event as handled.
      if ((e.ctrlKey || e.metaKey) && key === 'k' && !e.defaultPrevented) {
        e.preventDefault()
        setPaletteOpen(true)
      } else if (e.key === 'Escape') {
        setSplitting(false)
        setPlacingId(null)
      } else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target)) setSplitting((on) => !on)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const editRoot = (edit: Parameters<typeof editLayout>[2]) => update((d) => editLayout(d, slide.id, edit))

  /** Adds an area through `edit`, which places it under the id it is given, and selects it. */
  const addArea = (edit: (root: LayoutNode, created: string) => LayoutNode) => {
    const created = newId('s')
    editRoot((root) => edit(root, created))
    setSelectedSlotId(created)
    return created
  }

  const split = (target: SplitTarget) =>
    addArea((root, created) =>
      target.kind === 'insert'
        ? insertArea(root, target.splitId, target.index, target.likeSlotId, created)
        : splitArea(root, target.slotId, target.dir, target.fraction, created),
    )

  const selectedSlot = selectedSlotId ? findSlot(slide.root, selectedSlotId) : undefined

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
      placing: !!placing,
      canDrop: (slot) => {
        const shelved = drag?.kind === 'shelf' ? drag.block : placing?.block
        if (shelved) return accepts(slot, shelved.kind)
        const source = drag?.kind === 'area' && findSlot(slide.root, drag.slotId)
        return !!source && source.id !== slot.id && canSwap(source, slot)
      },
      drop: (slot) => {
        const shelved = drag?.kind === 'shelf' ? drag.block : placing?.block
        if (shelved) update((d) => placeFromShelf(d, shelved.id, slide.id, slot.id))
        else if (drag?.kind === 'area') update((d) => editLayout(d, slide.id, (root) => swapBlocks(root, drag.slotId, slot.id)))
        setDrag(null)
        setPlacingId(null)
        setSelectedSlotId(slot.id)
        focusArea(slot.id)
      },
      swapWithNeighbour: (slotId, step) => swapToNeighbour(update, slide.id, slide.root, slotId, step, setSelectedSlotId),
      openAreaMenu: (e, slot) => setMenu({ ...menuPoint(e), kind: 'area', slotId: slot.id }),
      // Cropping ends with the selection, so it never carries over to another area or slide.
      croppingSlotId: croppingSlotId === selectedSlotId ? croppingSlotId : null,
      startCrop: (slotId) => {
        setSelectedSlotId(slotId)
        setCroppingSlotId(slotId)
      },
      endCrop: () => setCroppingSlotId(null),
      fragment: store.fragment,
      undoManager: store.undoManager,
    }),
    [croppingSlotId, drag, placing, selectedSlotId, slide.id, slide.root, store, update],
  )

  const selectSlide = (slideId: string) => {
    setCurrent({
      id: slideId,
      index: Math.max(
        0,
        slides.findIndex((s) => s.id === slideId),
      ),
    })
    setSelectedSlotId(null)
  }

  const insertSlideAt = (index: number, added: SlideData) => {
    update((d) => insertSlide(d, index, added))
    selectSlide(added.id)
  }

  const addSlide = () => insertSlideAt(slides.length, blankLike(slides[slides.length - 1]))

  /** Adds blocks to the current slide in one undo step, selects where the first landed, and shows the shelf if it grew. */
  const addBlocks = (blocks: Block[]) => {
    const slideId = slide.id
    const slotId = selectedSlotId
    const place = (d: Deck) => blocks.reduce((next, block, i) => addContent(next, slideId, block, i === 0 ? slotId : null), d)
    const placed = place(deck)
    update(place)
    const landed = slotsInOrder(placed.slides.find((s) => s.id === slideId)?.root ?? slide.root).find((s) => s.block === blocks[0])
    if (landed) {
      setSelectedSlotId(landed.id)
      focusArea(landed.id)
    }
    if (placed.shelf.length > deck.shelf.length) setPanel({ open: true, tab: 'shelf' })
  }

  const removeSlide = (target: SlideData) => {
    const index = slides.findIndex((s) => s.id === target.id)
    update((d) => deleteSlide(d, target.id))
    selectSlide(slides[index === 0 ? 1 : index - 1].id)
  }

  /** Removes what was cut: an area's content, or a slide unless it is the last one. */
  const removeCut = (clip: Clip, slotId: string | null) => {
    if (clip.kind === 'block' && slotId) editRoot((root) => setBlock(root, slotId, null))
    else if (clip.kind === 'slide' && slides.length > 1) removeSlide(clip.slide)
  }

  const paste = async (pasted: Clip | Blob[]) => {
    if (!Array.isArray(pasted)) {
      if (pasted.kind === 'slide') insertSlideAt(slides.findIndex((s) => s.id === slide.id) + 1, pasted.slide)
      else addBlocks([pasted.block])
      return
    }
    const picked = await Promise.all(pasted.map(readImageFile))
    addBlocks(picked.map((p) => imageBlock(p.src, p.alt)))
  }

  const clipboardItems = useEditorClipboard({
    slide,
    selectedSlotId,
    selectedBlock: selectedSlot?.block ?? null,
    removeCut,
    paste,
    notify: setNotice,
  })

  const openSlideMenu = (e: MouseEvent, target: SlideData) => {
    e.preventDefault()
    selectSlide(target.id)
    setMenu({ ...menuPoint(e), kind: 'slide', slideId: target.id })
  }

  const discardShelved = (items: ShelfItem[]) => update((d) => items.reduce((next, item) => discardFromShelf(next, item.block.id), d))

  const pickLayout = (layout: LayoutId) => {
    setSelectedSlotId(null)
    if (displacesContent(slide, layout)) setPanel({ open: true, tab: 'shelf' })
    update((d) => applyLayout(d, slide.id, layout))
  }

  const pickTheme = (theme: ThemeId) => update((d) => setTheme(d, theme))

  const menuContext = (): MenuContext => ({
    deck,
    slide,
    selectedSlot,
    shelfSelection,
    splitting,
    settingsOpen,
    panel,
    canUndo: store.undoManager.canUndo(),
    canRedo: store.undoManager.canRedo(),
    actions: {
      update,
      editRoot,
      splitArea: (slotId, dir) => focusArea(addArea((root, created) => splitArea(root, slotId, dir, 0.5, created))),
      swapArea: (slotId, step) => swapToNeighbour(update, slide.id, slide.root, slotId, step, setSelectedSlotId),
      clearFormatting,
      selectArea: setSelectedSlotId,
      insertSlideAt,
      removeSlide,
      discardShelved,
      place: (blockId) => {
        setPlacingId(blockId)
        setSelectedSlotId(null)
      },
      pickLayout,
      pickTheme,
      present: () => setPresenting({ fullscreen: true }),
      setSplitting,
      setSettingsOpen,
      setPanel,
      undo: () => undo(store.undoManager),
      redo: () => redo(store.undoManager),
      clipboardItems,
    },
  })
  // Menus are built only while one is open.
  const menuGroups = (() => {
    if (!menu) return null
    if (menu.kind === 'area') {
      const slot = findSlot(slide.root, menu.slotId)
      return slot ? areaMenu(slot, menuContext()) : null
    }
    if (menu.kind === 'slide') {
      const target = slides.find((s) => s.id === menu.slideId)
      return target ? slideMenu(target, menuContext()) : null
    }
    const item = deck.shelf.find((i) => i.block.id === menu.blockId)
    return item ? shelfMenu(item, menuContext()) : null
  })()

  const gallerySamples = slides.slice(0, 2)

  return (
    <ThemeContext value={previewTheme ?? deck.theme}>
      <div className={settingsOpen ? 'editor has-settings' : 'editor'}>
        <DeckBar
          onHome={onHome}
          onExport={onExport}
          title={deck.title}
          onTitle={(title) => update((d) => setTitle(d, title))}
          theme={
            <ThemeGallery
              current={deck.theme}
              samples={gallerySamples}
              onPreview={setPreviewTheme}
              onPick={(theme) => {
                setPreviewTheme(null)
                pickTheme(theme)
              }}
            />
          }
          onPresent={({ presenterView = false, fullscreen = true } = {}) => {
            if (presenterView) openPresenterView(deckId, slide.id)
            setPresenting({ fullscreen })
          }}
          onPresenterView={() => openPresenterView(deckId, slide.id)}
        />
        <Rail
          slides={slides}
          currentId={slide.id}
          onSelect={selectSlide}
          onAdd={addSlide}
          onContextMenu={openSlideMenu}
          onMove={(slideId, toIndex) => update((d) => moveSlide(d, slideId, toIndex))}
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
                  pickLayout(layout)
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
              {placing && (
                <div className="placing-bar">
                  <output>Choose an area</output>
                  <button type="button" className="toolbar-button" title="Cancel (Esc)" onClick={() => setPlacingId(null)}>
                    Cancel
                  </button>
                </div>
              )}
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
                selected={shelfSelection}
                onSelect={setShelfSelection}
                onDrag={setDrag}
                onContextMenu={(e, item) => setMenu({ ...menuPoint(e), kind: 'shelf', blockId: item.block.id })}
                onDiscard={discardShelved}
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
            onCrop={() => selectedSlotId && setCroppingSlotId(selectedSlotId)}
          />
        )}
      </div>
      {notice && <output className="notice">{notice}</output>}
      {paletteOpen && <CommandPalette groups={paletteGroups(menuContext())} onClose={() => setPaletteOpen(false)} />}
      {menu && menuGroups && <ContextMenu at={menu} groups={menuGroups} onClose={() => setMenu(null)} />}
      {presenting && (
        <ThemeContext value={deck.theme}>
          <Presenter
            deckId={deckId}
            fullscreen={presenting.fullscreen}
            slides={slides}
            startSlideId={slide.id}
            onExit={(slideId) => {
              setPresenting(null)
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
