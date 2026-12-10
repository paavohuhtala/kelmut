import { newId } from '../../shared/ids'
import type { SampleSlide, TemplateId } from '../../shared/sample'
import { fitBlocks } from '../../shared/tree'
import type { Block, BlockKind } from '../../shared/types'

import type { Ratio } from '../../shared/controls'

export type Region = { name: string; accepts: BlockKind[]; emphasis?: boolean; bleed?: boolean; overlay?: string }

export type RegionTemplate = {
  id: TemplateId
  name: string
  areas: string[]
  rows: string
  columns?: string
  regions: Region[]
  center?: boolean
  mirrorable?: boolean
  defaultRatio?: Ratio
}

export type Options = { mirror: boolean; ratio: Ratio | null }

export type RegionSlide = { id: string; template: TemplateId; options: Options; content: Record<string, Block>; unplaced: Block[] }

const prose: BlockKind[] = ['text', 'quote', 'code']
const media: BlockKind[] = ['image', 'quote', 'code']

export const regionTemplates: RegionTemplate[] = [
  {
    id: 'title',
    name: 'Title',
    areas: ['h', 't'],
    rows: 'auto auto',
    center: true,
    regions: [
      { name: 'h', accepts: ['heading'], emphasis: true },
      { name: 't', accepts: ['text'], emphasis: true },
    ],
  },
  { id: 'section', name: 'Section', areas: ['h'], rows: 'auto', center: true, regions: [{ name: 'h', accepts: ['heading'], emphasis: true }] },
  {
    id: 'title-body',
    name: 'Heading and text',
    areas: ['h', 'b'],
    rows: 'var(--band) 1fr',
    regions: [
      { name: 'h', accepts: ['heading'] },
      { name: 'b', accepts: prose },
    ],
  },
  {
    id: 'media-text',
    name: 'Text and image',
    areas: ['h m', 'b m'],
    rows: 'var(--band) 1fr',
    mirrorable: true,
    defaultRatio: '1/2',
    regions: [
      { name: 'h', accepts: ['heading'] },
      { name: 'b', accepts: prose },
      { name: 'm', accepts: ['image'], bleed: true },
    ],
  },
  {
    id: 'two-media',
    name: 'Two images',
    areas: ['h h', 'a b'],
    rows: 'var(--band) 1fr',
    defaultRatio: '1/2',
    regions: [
      { name: 'h', accepts: ['heading'] },
      { name: 'a', accepts: media },
      { name: 'b', accepts: media },
    ],
  },
  { id: 'quote', name: 'Quote', areas: ['q'], rows: 'auto', center: true, regions: [{ name: 'q', accepts: ['quote'] }] },
  {
    id: 'code',
    name: 'Code',
    areas: ['h h', 'c t'],
    rows: 'var(--band) 1fr',
    mirrorable: true,
    defaultRatio: '2/3',
    regions: [
      { name: 'h', accepts: ['heading'] },
      { name: 'c', accepts: ['code'] },
      { name: 't', accepts: ['text'] },
    ],
  },
  {
    id: 'cover',
    name: 'Cover image',
    areas: ['m'],
    rows: '1fr',
    regions: [
      { name: 'm', accepts: ['image'], bleed: true },
      { name: 'h', accepts: ['heading'], emphasis: true, overlay: 'm' },
      { name: 't', accepts: ['text'], overlay: 'm' },
    ],
  },
]

export const templateById = (id: TemplateId) => regionTemplates.find((t) => t.id === id)!

const slotsOf = (t: RegionTemplate) => t.regions.map((r) => ({ id: r.name, accepts: r.accepts }))

function fill(template: RegionTemplate, blocks: Block[]) {
  const { placed, leftover } = fitBlocks(blocks, slotsOf(template))
  return { content: Object.fromEntries(placed), unplaced: leftover }
}

const defaultOptions = (t: RegionTemplate): Options => ({ mirror: false, ratio: t.defaultRatio ?? null })

export function slideFromTemplate(id: TemplateId, blocks: Block[] = []): RegionSlide {
  const t = templateById(id)
  return { id: newId('slide'), template: id, options: defaultOptions(t), ...fill(t, blocks) }
}

export const fromSample = (s: SampleSlide) => slideFromTemplate(s.template, s.blocks)

export function blocksInOrder(slide: RegionSlide) {
  const t = templateById(slide.template)
  return [...t.regions.flatMap((r) => (slide.content[r.name] ? [slide.content[r.name]] : [])), ...slide.unplaced]
}

export function switchTemplate(slide: RegionSlide, id: TemplateId): RegionSlide {
  const t = templateById(id)
  const keepOptions = slide.template === id
  return { ...slide, template: id, options: keepOptions ? slide.options : defaultOptions(t), ...fill(t, blocksInOrder(slide)) }
}

export function displacesContent(slide: RegionSlide, id: TemplateId) {
  const onSlide = new Set(Object.values(slide.content).map((b) => b.id))
  return switchTemplate(slide, id).unplaced.some((b) => onSlide.has(b.id))
}

const ratioColumns: Record<Ratio, string> = { '1/3': '1fr 2fr', '1/2': '1fr 1fr', '2/3': '2fr 1fr' }

export function gridStyle(t: RegionTemplate, options: Options) {
  const areas = options.mirror ? t.areas.map((r) => r.split(' ').reverse().join(' ')) : t.areas
  let columns = t.columns ?? (options.ratio ? ratioColumns[options.ratio] : '1fr')
  if (options.mirror) columns = columns.split(' ').reverse().join(' ')
  return { areas, style: { gridTemplateAreas: areas.map((r) => `"${r}"`).join(' '), gridTemplateColumns: columns, gridTemplateRows: t.rows } }
}

export function bleedMargins(areas: string[], name: string) {
  const grid = areas.map((r) => r.split(' '))
  const cells = grid.flatMap((row, y) => row.flatMap((n, x) => (n === name ? [{ x, y }] : [])))
  const edge = 'calc(-1 * var(--pad))'
  return {
    marginTop: cells.some((c) => c.y === 0) ? edge : undefined,
    marginBottom: cells.some((c) => c.y === grid.length - 1) ? edge : undefined,
    marginLeft: cells.some((c) => c.x === 0) ? edge : undefined,
    marginRight: cells.some((c) => c.x === grid[0].length - 1) ? edge : undefined,
  }
}
