import { layoutIds, layoutNames, layoutOf, type LayoutId } from '../model/layouts'
import { blankLike, duplicateOf, moveSlide, moveToShelf, setSlideFields } from '../model/ops'
import { removeArea, setBlock, setEdge, swapNeighbour } from '../model/tree'
import { canBleed, isRich, type Deck, type LayoutNode, type ShelfItem, type Slide, type SlotNode, type ThemeId } from '../model/types'
import { hasFormatting } from '../text/richDoc'
import { themes } from '../themes'
import type { PanelState } from './BottomPanel'
import type { Clip } from './clipboard'
import type { CommandGroup } from './CommandPalette'
import type { MenuItem } from './ContextMenu'
import { altKey, modKey } from './keys'

/** What the menus can do in the editor. Deck changes go through `update` with the typed ops. */
export type EditorActions = {
  update: (op: (deck: Deck) => Deck) => void
  editRoot: (edit: (root: LayoutNode) => LayoutNode) => void
  splitArea: (slotId: string, dir: 'row' | 'col') => void
  swapArea: (slotId: string, step: -1 | 1) => void
  clearFormatting: (slotId: string) => void
  selectArea: (slotId: string | null) => void
  insertSlideAt: (index: number, slide: Slide) => void
  removeSlide: (slide: Slide) => void
  discardShelved: (items: ShelfItem[]) => void
  place: (blockId: string) => void
  pickLayout: (layout: LayoutId) => void
  pickTheme: (theme: ThemeId) => void
  present: () => void
  setSplitting: (on: boolean) => void
  setSettingsOpen: (open: boolean) => void
  setPanel: (panel: PanelState) => void
  undo: () => void
  redo: () => void
  /** Cut, Copy and Paste for a clip, or Paste alone without one. */
  clipboardItems: (clip: Clip | null, slotId: string | null) => MenuItem[]
}

/** What the menus read from the editor. */
export type MenuContext = {
  deck: Deck
  slide: Slide
  selectedSlot: SlotNode | undefined
  shelfSelection: string[]
  splitting: boolean
  settingsOpen: boolean
  panel: PanelState
  canUndo: boolean
  canRedo: boolean
  actions: EditorActions
}

export function areaMenu(slot: SlotNode, { slide, actions }: MenuContext): MenuItem[][] {
  const { block } = slot
  const content: MenuItem[] = []
  if (block && isRich(block))
    content.push({ label: 'Clear formatting', disabled: !hasFormatting(block.content), onSelect: () => actions.clearFormatting(slot.id) })
  const area: MenuItem[] = [
    { label: 'Split into columns', onSelect: () => actions.splitArea(slot.id, 'row') },
    { label: 'Split into rows', onSelect: () => actions.splitArea(slot.id, 'col') },
  ]
  if (block) {
    area.push(
      {
        label: 'Swap with previous area',
        shortcut: `${altKey}↑`,
        disabled: !swapNeighbour(slide.root, slot.id, -1),
        onSelect: () => actions.swapArea(slot.id, -1),
      },
      {
        label: 'Swap with next area',
        shortcut: `${altKey}↓`,
        disabled: !swapNeighbour(slide.root, slot.id, 1),
        onSelect: () => actions.swapArea(slot.id, 1),
      },
      {
        label: 'Move to shelf',
        onSelect: () => {
          actions.update((d) => moveToShelf(d, slide.id, slot.id))
          actions.setPanel({ open: true, tab: 'shelf' })
        },
      },
      { label: 'Clear area', shortcut: 'Del', onSelect: () => actions.editRoot((root) => setBlock(root, slot.id, null)) },
    )
  }
  if (canBleed(block)) {
    const bleeding = slot.edge === 'bleed'
    area.push({
      label: bleeding ? 'Keep within margins' : 'Extend to edges',
      onSelect: () => actions.editRoot((root) => setEdge(root, slot.id, bleeding ? 'inset' : 'bleed')),
    })
  }
  area.push({
    label: 'Remove area',
    shortcut: block ? undefined : 'Del',
    onSelect: () => {
      actions.editRoot((root) => removeArea(root, slot.id))
      actions.selectArea(null)
    },
  })
  return [content, actions.clipboardItems(block ? { kind: 'block', block } : null, slot.id), area]
}

export function slideMenu(target: Slide, { deck: { slides }, actions }: MenuContext): MenuItem[][] {
  const index = slides.findIndex((s) => s.id === target.id)
  return [
    actions.clipboardItems({ kind: 'slide', slide: target }, null),
    [
      { label: 'New slide before', onSelect: () => actions.insertSlideAt(index, blankLike(target)) },
      { label: 'New slide after', onSelect: () => actions.insertSlideAt(index + 1, blankLike(target)) },
    ],
    [
      {
        label: 'Move up',
        shortcut: `${altKey}↑`,
        disabled: index === 0,
        onSelect: () => actions.update((d) => moveSlide(d, target.id, index - 1)),
      },
      {
        label: 'Move down',
        shortcut: `${altKey}↓`,
        disabled: index === slides.length - 1,
        onSelect: () => actions.update((d) => moveSlide(d, target.id, index + 1)),
      },
    ],
    [
      { label: 'Duplicate slide', onSelect: () => actions.insertSlideAt(index + 1, duplicateOf(target)) },
      {
        label: target.hidden ? 'Show slide' : 'Hide slide',
        onSelect: () => actions.update((d) => setSlideFields(d, target.id, { hidden: !target.hidden })),
      },
    ],
    [{ label: 'Delete slide', disabled: slides.length === 1, onSelect: () => actions.removeSlide(target) }],
  ]
}

/** Delete takes the whole shelf selection along when the item is part of it. */
export function shelfMenu(item: ShelfItem, { deck, shelfSelection, actions }: MenuContext): MenuItem[][] {
  const selection = deck.shelf.filter((i) => shelfSelection.includes(i.block.id))
  return [
    [{ label: 'Place', onSelect: () => actions.place(item.block.id) }],
    [{ label: 'Delete', shortcut: 'Del', onSelect: () => actions.discardShelved(selection.length ? selection : [item]) }],
  ]
}

/** The palette mirrors the menus and the toolbar, so every action keeps one definition. */
export function paletteGroups(ctx: MenuContext): CommandGroup[] {
  const { deck, slide, selectedSlot, splitting, settingsOpen, panel, actions } = ctx
  const currentLayout = layoutOf(slide.root)
  return [
    ...(selectedSlot ? [{ name: 'Area', commands: areaMenu(selectedSlot, ctx).flat() }] : []),
    { name: 'Slide', commands: slideMenu(slide, ctx).flat() },
    {
      name: 'Layout',
      commands: layoutIds
        .filter((id) => id !== currentLayout)
        .map((id) => ({ label: layoutNames[id], onSelect: () => actions.pickLayout(id) })),
    },
    {
      name: 'Theme',
      commands: themes.filter((t) => t.id !== deck.theme).map((t) => ({ label: t.name, onSelect: () => actions.pickTheme(t.id) })),
    },
    {
      name: 'View',
      commands: [
        { label: 'Present', onSelect: actions.present },
        splitting
          ? { label: 'Stop splitting', shortcut: 'Esc', onSelect: () => actions.setSplitting(false) }
          : { label: 'Split', shortcut: 'S', onSelect: () => actions.setSplitting(true) },
        { label: settingsOpen ? 'Hide settings' : 'Show settings', onSelect: () => actions.setSettingsOpen(!settingsOpen) },
        {
          label: 'Show shelf',
          disabled: panel.open && panel.tab === 'shelf',
          onSelect: () => actions.setPanel({ open: true, tab: 'shelf' }),
        },
        {
          label: 'Show speaker notes',
          disabled: panel.open && panel.tab === 'notes',
          onSelect: () => actions.setPanel({ open: true, tab: 'notes' }),
        },
        { label: 'Collapse panel', disabled: !panel.open, onSelect: () => actions.setPanel({ ...panel, open: false }) },
      ],
    },
    {
      name: 'Edit',
      commands: [
        { label: 'Undo', shortcut: `${modKey}Z`, disabled: !ctx.canUndo, onSelect: actions.undo },
        { label: 'Redo', shortcut: `${modKey}Y`, disabled: !ctx.canRedo, onSelect: actions.redo },
      ],
    },
  ]
}
