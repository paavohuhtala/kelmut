import { describe, expect, it, vi, type Mock } from 'vitest'
import { headingBlock, imageBlock, textBlock } from '../model/blocks'
import { slideFromLayout } from '../model/ops'
import { slotsInOrder } from '../model/tree'
import type { Deck } from '../model/types'
import type { MenuItem } from './ContextMenu'
import { areaMenu, paletteGroups, shelfMenu, slideMenu, type EditorActions, type MenuContext } from './menus'

const slides = [
  slideFromLayout('title', [headingBlock('Harbour'), textBlock('Field report')]),
  slideFromLayout('two-columns', [headingBlock('Boats'), textBlock('Nets')]),
]
const deck: Deck = {
  title: 'Survey',
  theme: 'clear',
  slides,
  shelf: [
    { block: imageBlock('a.png', 'Pier'), sourceSlideId: slides[0].id, sourceTitle: 'Harbour' },
    { block: imageBlock('b.png', 'Crane'), sourceSlideId: slides[0].id, sourceTitle: 'Harbour' },
  ],
}

function context(overrides: Partial<MenuContext> = {}) {
  // Every action is a mock, made when first used. Clipboard items are an empty group.
  const actions = new Proxy({} as Record<string, Mock>, {
    get: (target, name: string) =>
      (target[name] ??= name === 'clipboardItems' ? vi.fn<() => MenuItem[]>(() => []) : vi.fn<(...args: unknown[]) => void>()),
  }) as unknown as Record<keyof EditorActions, Mock>
  const ctx: MenuContext = {
    deck,
    slide: slides[0],
    selectedSlot: undefined,
    shelfSelection: [],
    splitting: false,
    settingsOpen: true,
    panel: { open: false, tab: 'shelf' },
    canUndo: false,
    canRedo: false,
    actions: actions as unknown as EditorActions,
    ...overrides,
  }
  return { ctx, actions }
}

const item = (groups: MenuItem[][], label: string) => groups.flat().find((i) => i.label === label)
const labels = (groups: MenuItem[][]) => groups.flat().map((i) => i.label)

describe('area menu', () => {
  const [heading, text] = slotsInOrder(slides[0].root)

  it('offers content actions only for an area with content', () => {
    const { ctx } = context()
    const empty = { ...text, block: null }
    expect(labels(areaMenu(empty, ctx))).not.toContain('Move to shelf')
    expect(item(areaMenu(empty, ctx), 'Remove area')?.shortcut).toBe('Del')
    expect(labels(areaMenu(text, ctx))).toContain('Move to shelf')
    expect(item(areaMenu(text, ctx), 'Remove area')?.shortcut).toBeUndefined()
  })

  it('offers clearing formatting only when there is some', () => {
    const { ctx } = context()
    expect(item(areaMenu(text, ctx), 'Clear formatting')?.disabled).toBe(true)
  })

  it("can't swap the first area with a previous one", () => {
    const { ctx, actions } = context()
    expect(item(areaMenu(heading, ctx), 'Swap with previous area')?.disabled).toBe(true)
    item(areaMenu(heading, ctx), 'Swap with next area')?.onSelect()
    expect(actions.swapArea).toHaveBeenCalledWith(heading.id, 1)
  })
})

describe('slide menu', () => {
  it('keeps the first slide from moving up and the last from moving down', () => {
    const { ctx } = context()
    expect(item(slideMenu(slides[0], ctx), 'Move up')?.disabled).toBe(true)
    expect(item(slideMenu(slides[1], ctx), 'Move down')?.disabled).toBe(true)
  })

  it('moves a slide through the deck ops', () => {
    const { ctx, actions } = context()
    item(slideMenu(slides[0], ctx), 'Move down')?.onSelect()
    const op = actions.update.mock.calls[0][0] as (d: Deck) => Deck
    expect(op(deck).slides.map((s) => s.id)).toEqual([slides[1].id, slides[0].id])
  })

  it("can't delete the only slide", () => {
    const { ctx } = context({ deck: { ...deck, slides: [slides[0]] } })
    expect(item(slideMenu(slides[0], ctx), 'Delete slide')?.disabled).toBe(true)
  })
})

describe('shelf menu', () => {
  it('deletes the whole selection when the item is in it, and the item alone otherwise', () => {
    const [pier, crane] = deck.shelf
    const { ctx, actions } = context({ shelfSelection: [pier.block.id, crane.block.id] })
    item(shelfMenu(pier, ctx), 'Delete')?.onSelect()
    expect(actions.discardShelved).toHaveBeenCalledWith([pier, crane])
    const alone = context()
    item(shelfMenu(crane, alone.ctx), 'Delete')?.onSelect()
    expect(alone.actions.discardShelved).toHaveBeenCalledWith([crane])
  })
})

const groupNames = (ctx: MenuContext) => paletteGroups(ctx).map((g) => g.name)

describe('command palette', () => {
  it('lists area commands only with an area selected', () => {
    expect(groupNames(context().ctx)).not.toContain('Area')
    expect(groupNames(context({ selectedSlot: slotsInOrder(slides[0].root)[0] }).ctx)).toContain('Area')
  })

  it('leaves out the current theme and layout, and undo with nothing to undo', () => {
    const groups = paletteGroups(context().ctx)
    const commands = (name: string) => groups.find((g) => g.name === name)?.commands ?? []
    expect(commands('Theme').map((c) => c.label)).not.toContain('Clear')
    expect(commands('Edit').find((c) => c.label === 'Undo')?.disabled).toBe(true)
  })
})
