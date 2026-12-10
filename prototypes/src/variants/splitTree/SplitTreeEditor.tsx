import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { GripVertical, PanelRight, Play, Plus, SquareSplitHorizontal, WandSparkles } from 'lucide-react'
import { ContextMenu, menuPosition, type MenuItem } from '../../shared/ContextMenu'
import { clearFormatting, redo, RichSourceContext, undo } from '../../shared/RichEditor'
import { hasFormatting, type RichDoc } from '../../shared/richText'
import { pastedContent } from '../../shared/paste'
import { EditorShell } from '../../shared/EditorShell'
import { newId } from '../../shared/ids'
import { readImageFile } from '../../shared/images'
import { SlideFrame } from '../../shared/layout'
import { sampleDeck } from '../../shared/sample'
import { SlotView, renderPreviewSlot, renderStaticSlot } from '../../shared/SlotView'
import { TemplatePicker } from '../../shared/TemplatePicker'
import { templateIds, templateNames, templateTree, type LayoutId } from '../../shared/templateTrees'
import { accepts, mapTree, slotsInOrder } from '../../shared/tree'
import { canBleed, type Block, type LayoutNode, type Size, type SlotNode } from '../../shared/types'
import { isTyping, useEditorEvents } from '../../shared/useEditorEvents'
import { Divider, dividerKey, nearestDivider } from './Divider'
import {
  blankLike,
  duplicateOf,
  insertSlide,
  slideFromTemplate,
  deleteSlide,
  applyTemplate,
  layoutOf,
  setAlign,
  updateSlide,
  deckFromSample,
  discardFromShelf,
  displacesContent,
  emptySlotFor,
  fitTemplate,
  moveToShelf,
  placeFromShelf,
  removeSlot,
  setBlock,
  setSizes,
  slideTitle,
  canSwap,
  findSlot,
  setEdge,
  subdivide,
  insertSibling,
  swapBlocks,
  type Deck,
  type TreeSlide,
} from './model'
import { findSplitTarget, type SplitTarget } from './splitTargets'
import { BottomPanel, SHELF_TYPE } from './BottomPanel'
import { LayoutPopover } from './LayoutPopover'
import { SettingsPanel } from './SettingsPanel'
import { Presenter } from './Presenter'
import { matchedBlocks } from './magicTransition'
import { ThemeContext } from '../../shared/themes'
import { useDeckStore } from './store'
import { perfDeck, perfParams } from './perfDeck'

const perf = perfParams()

const DRAG_TYPE = 'application/x-kelmut-slot'

export function SplitTreeEditor() {
  const [deck, store] = useDeckStore(perf ? 'kelmut-prototype-perf' : 'kelmut-prototype', () =>
    perf ? perfDeck(perf.slides, perf.images) : deckFromSample(sampleDeck()),
  )
  const source = useMemo(() => ({ fragment: store.fragment, undoManager: store.undoManager }), [store])
  if (perf) Object.assign(window, { deckStore: store })
  const loaded = !!deck
  useLayoutEffect(() => {
    if (!loaded) return
    performance.mark('deck-committed')
    requestAnimationFrame(() => setTimeout(() => performance.mark('deck-painted')))
  }, [loaded])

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

  if (!deck) return null
  return (
    <ThemeContext value={deck.theme}>
      <RichSourceContext value={source}>
        <Editor deck={deck} update={store.update} />
      </RichSourceContext>
    </ThemeContext>
  )
}

/** Slides unchanged by an edit keep their snapshot object, so their thumbnails skip rendering. */
const Thumbnail = memo(({ slide }: { slide: TreeSlide }) => <SlideFrame node={slide.root} variant={slide.variant} renderSlot={renderStaticSlot} />)

function Editor({ deck, update }: { deck: Deck; update: (fn: (d: Deck) => Deck) => void }) {
  const [current, setCurrent] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ splitId: string; sizes: Size[] } | null>(null)
  const [nearDivider, setNearDivider] = useState<string | null>(null)
  const [dragSource, setDragSource] = useState<string | null>(null)
  const [draggingShelfItem, setDraggingShelfItem] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [splitMode, setSplitMode] = useState(false)
  const [splitTarget, setSplitTarget] = useState<SplitTarget | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; groups: MenuItem[][] } | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(true)
  const [presenting, setPresenting] = useState(false)
  const [layoutPreview, setLayoutPreview] = useState<LayoutId | null>(null)

  const { slides } = deck
  const slide = slides[Math.min(current, slides.length - 1)]
  const selectedSlot = selected ? (slotsInOrder(slide.root).find((s) => s.id === selected) ?? null) : null
  const shelfBlock = draggingShelfItem ? deck.shelf.find((t) => t.block.id === draggingShelfItem)?.block : undefined

  const updateRoot = (fn: (root: LayoutNode) => LayoutNode) => update((d) => updateSlide(d, slide.id, (s) => ({ ...s, root: fn(s.root) })))
  const currentLayout = layoutOf(slide)

  const placeImage = (image: { src: string; alt: string }, slotId?: string) => {
    const block: Block = { id: newId('b'), kind: 'image', ...image }
    const preferred = slotId ? findSlot(slide.root, slotId) : selectedSlot
    const target = preferred && accepts(preferred, 'image') ? preferred : emptySlotFor(slide, block)
    if (target) updateRoot((r) => setBlock(r, target.id, block))
    else update((d) => ({ ...d, shelf: [...d.shelf, { block, sourceSlideId: slide.id, sourceTitle: slideTitle(d, slide) }] }))
  }

  // Pasted text fills the selected empty area. With nothing selected, a leading heading fills an empty title area
  // and the rest the first empty content area, so a pasted outline lands as a slide.
  const pasteContent = (data: DataTransfer) => {
    const pasted = pastedContent(data)
    if (!pasted) return false
    const make = (kind: 'heading' | 'text', content: RichDoc): Block => ({ id: newId('b'), kind, content })
    const placements: [string, Block][] = []
    if (selectedSlot) {
      if (selectedSlot.block) return false
      const kind = selectedSlot.role === 'title' || selectedSlot.prefer === 'heading' ? 'heading' : 'text'
      const content = kind === 'heading' ? pasted.heading : pasted.text
      if (content && accepts(selectedSlot, kind)) placements.push([selectedSlot.id, make(kind, content)])
    } else {
      const empty = slotsInOrder(slide.root).filter((s) => !s.block)
      const titleSlot = pasted.title && empty.find((s) => s.role === 'title')
      if (titleSlot) placements.push([titleSlot.id, make('heading', pasted.title!)])
      const body = titleSlot ? pasted.body : pasted.text
      const bodySlot = empty.find((s) => !s.role && accepts(s, 'text'))
      if (body && bodySlot) placements.push([bodySlot.id, make('text', body)])
    }
    if (!placements.length) return false
    updateRoot((r) => placements.reduce((root, [slotId, block]) => setBlock(root, slotId, block), r))
    return true
  }

  useEditorEvents({
    onPasteImage: (image) => placeImage(image),
    onPasteContent: pasteContent,
    onDelete: () => {
      if (!selectedSlot) return
      if (selectedSlot.block) updateRoot((r) => setBlock(r, selectedSlot.id, null))
      else {
        updateRoot((r) => removeSlot(r, selectedSlot.id))
        setSelected(null)
      }
    },
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return setSplitMode(false)
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 's' || e.key === 'S') setSplitMode((m) => !m)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!splitMode) setSplitTarget(null)
  }, [splitMode])

  const applySplit = (target: SplitTarget) => {
    const result = target.kind === 'insert' ? insertSibling(slide.root, target.splitId, target.index, target.likeSlotId) : subdivide(slide.root, target.slotId, target.dir, target.fraction)
    updateRoot(() => result.root)
    setSelected(result.created)
    setSplitTarget(null)
  }

  const closeMenu = useCallback(() => setMenu(null), [])

  const openAreaMenu = (e: React.MouseEvent, slot: SlotNode) => {
    e.preventDefault()
    setSelected(slot.id)
    const block = slot.block
    const element: MenuItem[] = []
    if (block && block.kind !== 'image' && block.kind !== 'code')
      element.push({ label: 'Clear formatting', disabled: !hasFormatting(block.content), onSelect: () => clearFormatting(slot.id) })
    const area: MenuItem[] = []
    if (block) {
      area.push({ label: 'Move to shelf', onSelect: () => update((d) => moveToShelf(d, slide.id, slot.id)) })
      area.push({ label: 'Clear area', shortcut: 'Del', onSelect: () => updateRoot((r) => setBlock(r, slot.id, null)) })
    }
    if (canBleed(block)) {
      const bleeding = slot.edge === 'bleed'
      area.push({
        label: bleeding ? 'Keep within margins' : 'Extend to edges',
        onSelect: () => updateRoot((r) => setEdge(r, slot.id, bleeding ? 'inset' : 'bleed')),
      })
    }
    area.push({
      label: 'Remove area',
      shortcut: block ? undefined : 'Del',
      onSelect: () => {
        updateRoot((r) => removeSlot(r, slot.id))
        setSelected(null)
      },
    })
    setMenu({ ...menuPosition(e), groups: [element, area] })
  }

  const addSlide = (index: number, added: TreeSlide) => {
    update((d) => insertSlide(d, index, added))
    setCurrent(index)
    setSelected(null)
  }

  const openSlideMenu = (e: React.MouseEvent, index: number) => {
    e.preventDefault()
    const target = slides[index]
    setCurrent(index)
    setSelected(null)
    const insertAt = (at: number, make: () => TreeSlide) => () => addSlide(at, make())
    setMenu({
      ...menuPosition(e),
      groups: [
        [
          { label: 'New slide before', onSelect: insertAt(index, () => blankLike(target)) },
          { label: 'New slide after', onSelect: insertAt(index + 1, () => blankLike(target)) },
        ],
        [
          { label: 'Duplicate slide', onSelect: insertAt(index + 1, () => duplicateOf(target)) },
          {
            label: target.hidden ? 'Show slide' : 'Hide slide',
            onSelect: () => update((d) => updateSlide(d, target.id, (s) => ({ ...s, hidden: !s.hidden }))),
          },
        ],
        [
          {
            label: 'Delete slide',
            disabled: slides.length === 1,
            onSelect: () => {
              update((d) => deleteSlide(d, target.id))
              setCurrent(Math.max(0, index - 1))
            },
          },
        ],
      ],
    })
  }

  const withPreview = (root: LayoutNode) =>
    preview ? mapTree(root, (n) => (n.id === preview.splitId && n.type === 'split' ? { ...n, sizes: preview.sizes } : n)) : root

  const endDrag = () => {
    setDragSource(null)
    setDraggingShelfItem(null)
    setDropTarget(null)
  }

  const canDropOnSlot = (slot: SlotNode, types: readonly string[]) => {
    if (types.includes(DRAG_TYPE)) {
      const source = dragSource ? findSlot(slide.root, dragSource) : undefined
      return !!source && canSwap(source, slot)
    }
    if (types.includes(SHELF_TYPE)) return !!shelfBlock && accepts(slot, shelfBlock.kind)
    return types.includes('Files') && accepts(slot, 'image')
  }

  const transitions = useMemo(() => {
    const visible = slides.filter((s) => !s.hidden)
    const at = visible.indexOf(slide)
    return {
      previous: at > 0 ? matchedBlocks(visible[at - 1], slide) : new Map<string, string>(),
      next: at >= 0 && at < visible.length - 1 ? matchedBlocks(slide, visible[at + 1]) : new Map<string, string>(),
    }
  }, [slides, slide])

  const transitionLabel = (blockId: string | undefined) => {
    const previous = !!blockId && transitions.previous.has(blockId)
    const next = !!blockId && transitions.next.has(blockId)
    if (previous && next) return 'Moves from the previous slide and to the next'
    if (previous) return 'Moves from the previous slide'
    if (next) return 'Moves to the next slide'
  }

  const renderEditableSlot = (slot: SlotNode) => (
    <SlotView
      slot={slot}
      editable
      selected={slot.id === selected}
      className={[slot.id === dragSource ? 'is-drag-source' : '', slot.id === dropTarget ? 'is-drop-target' : ''].join(' ')}
      onSelect={() => setSelected(slot.id)}
      onChange={(block) => updateRoot((r) => setBlock(r, slot.id, block))}
      onContextMenu={(e) => openAreaMenu(e, slot)}
      onDragOver={(e) => {
        if (!canDropOnSlot(slot, e.dataTransfer.types)) return
        e.preventDefault()
        if (dropTarget !== slot.id) setDropTarget(slot.id)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTarget(null)
      }}
      onDrop={async (e) => {
        e.preventDefault()
        endDrag()
        const from = e.dataTransfer.getData(DRAG_TYPE)
        if (from && from !== slot.id) {
          updateRoot((r) => swapBlocks(r, from, slot.id))
          setSelected(slot.id)
          return
        }
        const shelfItem = e.dataTransfer.getData(SHELF_TYPE)
        if (shelfItem) {
          update((d) => placeFromShelf(d, shelfItem, slide.id, slot.id))
          setSelected(slot.id)
          return
        }
        const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'))
        if (file) placeImage(await readImageFile(file), slot.id)
      }}
    >
      {slot.block && (
        <span
          className="drag-handle"
          draggable
          aria-label="Swap with another area"
          title="Swap with another area"
          onMouseDown={(e) => e.stopPropagation()}
          onDragStart={(e) => {
            const area = e.currentTarget.parentElement!
            const rect = area.getBoundingClientRect()
            e.dataTransfer.setData(DRAG_TYPE, slot.id)
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setDragImage(area, e.clientX - rect.left, e.clientY - rect.top)
            setDragSource(slot.id)
          }}
          onDragEnd={endDrag}
        >
          <GripVertical size={14} />
        </span>
      )}
      {transitionLabel(slot.block?.id) && (
        <span className="slot-transition" role="img" aria-label={transitionLabel(slot.block?.id)} title={transitionLabel(slot.block?.id)}>
          <WandSparkles size={13} strokeWidth={1.75} />
        </span>
      )}
    </SlotView>
  )

  const bottomPanel = (
    <BottomPanel
      items={deck.shelf}
      acceptsAreaDrop={!!dragSource && !!findSlot(slide.root, dragSource)?.block}
      onDropArea={() => {
        if (dragSource) update((d) => moveToShelf(d, slide.id, dragSource))
        endDrag()
      }}
      onDragItem={(id) => (id ? setDraggingShelfItem(id) : endDrag())}
      onDiscard={(id) => update((d) => discardFromShelf(d, id))}
      notes={slide.notes ?? ''}
      notesKey={`${slide.id}:${slide.notes ?? ''}`}
      onNotes={(notes) => update((d) => updateSlide(d, slide.id, (s) => ({ ...s, notes })))}
    />
  )

  return (
    <EditorShell
      slideIds={slides.map((s) => s.id)}
      current={current}
      onSelectSlide={(i) => {
        setCurrent(i)
        setSelected(null)
      }}
      onAddSlide={() => addSlide(slides.length, blankLike(slides[slides.length - 1]))}
      newSlideLayouts={(close) => (
        <TemplatePicker
          current={null}
          options={templateIds.map((id) => ({
            id,
            name: templateNames[id],
            preview: <SlideFrame node={templateTree(id)} renderSlot={renderPreviewSlot} />,
          }))}
          onPick={(id) => {
            addSlide(slides.length, slideFromTemplate(id))
            close()
          }}
        />
      )}
      renderThumb={(i) => <Thumbnail slide={slides[i]} />}
      thumbProps={(i) => {
        const target = slides[i]
        const base = { isHidden: target.hidden, onContextMenu: (e: React.MouseEvent) => openSlideMenu(e, i) }
        if (!shelfBlock || !emptySlotFor(target, shelfBlock)) return base
        return {
          ...base,
          isDropTarget: dropTarget === target.id,
          onDragOver: (e) => {
            e.preventDefault()
            if (dropTarget !== target.id) setDropTarget(target.id)
          },
          onDragLeave: () => setDropTarget(null),
          onDrop: (e) => {
            e.preventDefault()
            update((d) => placeFromShelf(d, shelfBlock.id, target.id))
            endDrag()
          },
        }
      }}
      onCanvasMouseDown={() => setSelected(null)}
      canvas={
        <div
          className={`hover-zone${splitMode ? ' is-splitting' : ''}`}
          onPointerMove={(e) => {
            if (splitMode) {
              const origin = e.currentTarget.parentElement!.getBoundingClientRect()
              const target = findSplitTarget(e.currentTarget, e.clientX, e.clientY)
              setSplitTarget(target && { ...target, line: { ...target.line, left: target.line.left - origin.left, top: target.line.top - origin.top } })
              return
            }
            if (preview) return
            const next = nearestDivider(e.currentTarget, e.clientX, e.clientY)
            if (next !== nearDivider) setNearDivider(next)
          }}
          onPointerLeave={() => {
            setSplitTarget(null)
            if (!preview) setNearDivider(null)
          }}
          onMouseDownCapture={(e) => {
            if (!splitMode) return
            e.preventDefault()
            e.stopPropagation()
          }}
          onClick={() => splitMode && splitTarget && applySplit(splitTarget)}
        >
          <div className="canvas-toolbar">
            <button
              type="button"
              className="toolbar-button"
              aria-pressed={splitMode}
              title="Split (S)"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                setSplitMode(!splitMode)
              }}
            >
              <SquareSplitHorizontal size={16} strokeWidth={1.75} />
              Split
            </button>
            <LayoutPopover label={currentLayout ? templateNames[currentLayout] : 'Custom'} onClose={() => setLayoutPreview(null)}>
              {(close) => (
                <TemplatePicker
                  current={currentLayout}
                  options={templateIds.map((id) => ({
                    id,
                    name: templateNames[id],
                    incompatible: displacesContent(slide, id),
                    preview: <SlideFrame node={fitTemplate(deck, slide, id).root} variant={slide.variant} renderSlot={renderPreviewSlot} />,
                  }))}
                  onPreview={setLayoutPreview}
                  onPick={(id) => {
                    update((d) => applyTemplate(d, slide.id, id))
                    setSelected(null)
                    close()
                  }}
                />
              )}
            </LayoutPopover>
            <button
              type="button"
              className="toolbar-button toolbar-end"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                setSelected(null)
                setPresenting(true)
              }}
            >
              <Play size={16} strokeWidth={1.75} />
              Present
            </button>
            <button
              type="button"
              className="toolbar-button"
              aria-pressed={settingsOpen}
              aria-label="Settings"
              title="Settings"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                setSettingsOpen(!settingsOpen)
              }}
            >
              <PanelRight size={16} strokeWidth={1.75} />
            </button>
          </div>
          {splitTarget && (
            <div className={`split-line is-${splitTarget.kind}`} style={splitTarget.line}>
              <span className="split-line-label">{splitTarget.kind === 'insert' ? <Plus size={12} strokeWidth={2.5} /> : splitTarget.label}</span>
            </div>
          )}
          {presenting && (
            <Presenter
              slides={slides}
              start={slides.indexOf(slide)}
              onExit={(id) => {
                setPresenting(false)
                setCurrent(Math.max(0, slides.findIndex((s) => s.id === id)))
              }}
            />
          )}
          {menu && <ContextMenu x={menu.x} y={menu.y} groups={menu.groups} onClose={closeMenu} />}
          {layoutPreview ? (
            <SlideFrame node={fitTemplate(deck, slide, layoutPreview).root} variant={slide.variant} renderSlot={renderPreviewSlot} />
          ) : (
          <SlideFrame
            className="is-editing"
            variant={slide.variant}
            node={withPreview(slide.root)}
            renderSlot={renderEditableSlot}
            renderDivider={(s, i) => (
              <Divider
                split={s}
                index={i}
                near={dividerKey(s, i) === nearDivider}
                onPreview={(sizes) => setPreview(sizes && { splitId: s.id, sizes })}
                onCommit={(sizes) => updateRoot((r) => setSizes(r, s.id, sizes))}
              />
            )}
          />
          )}
        </div>
      }
      bottomPanel={bottomPanel}
      inspector={
        settingsOpen && (
          <SettingsPanel
            theme={deck.theme}
            onTheme={(theme) => update((d) => ({ ...d, theme }))}
            slide={slide}
            slot={selectedSlot}
            onSlide={(fn) => update((d) => updateSlide(d, slide.id, fn))}
            onBlock={(block) => selectedSlot && updateRoot((r) => setBlock(r, selectedSlot.id, block))}
            onEdge={(bleed) => selectedSlot && updateRoot((r) => setEdge(r, selectedSlot.id, bleed ? 'bleed' : 'inset'))}
            onAlign={(align) => selectedSlot && updateRoot((r) => setAlign(r, selectedSlot.id, align))}
          />
        )
      }
    />
  )
}
