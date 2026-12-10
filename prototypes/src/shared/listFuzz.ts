// Dev harness: drives the body text key bindings without a browser view. Run in the page console with
// (await import('/src/shared/listFuzz.ts')).report()
import { baseKeymap } from 'prosemirror-commands'
import { Node as PMNode } from 'prosemirror-model'
import { EditorState, TextSelection, type Command } from 'prosemirror-state'
import { listBindings, mergeAdjacentLists } from './listCommands'
import { flowSchema } from './richText'

type Key = 'Enter' | 'Backspace' | 'Delete' | 'Tab' | 'Shift-Tab' | 'x'
const keys: Key[] = ['Enter', 'Backspace', 'Delete', 'Tab', 'Shift-Tab', 'x']
const bindings = listBindings(flowSchema)

function press(state: EditorState, key: Key): EditorState {
  let next = state
  const dispatch = (tr: Parameters<NonNullable<Parameters<Command>[1]>>[0]) => (next = next.apply(tr))
  if (key === 'x') return state.apply(state.tr.insertText('x'))
  if (bindings[key]?.(state, dispatch)) return next
  if (baseKeymap[key]?.(state, dispatch)) return next
  // The browser's own deletion when no command handles the key.
  const { $from } = state.selection
  if (key === 'Backspace' && $from.parentOffset > 0) return state.apply(state.tr.delete($from.pos - 1, $from.pos))
  if (key === 'Delete' && $from.parentOffset < $from.parent.content.size) return state.apply(state.tr.delete($from.pos, $from.pos + 1))
  return state
}

const p = (text: string) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })
const li = (text: string, nested?: object) => ({ type: 'list_item', content: nested ? [p(text), nested] : [p(text)] })
const ul = (...items: object[]) => ({ type: 'bullet_list', content: items })
const doc = (...content: object[]) => PMNode.fromJSON(flowSchema, { type: 'doc', content })

export const fixtures = {
  'three bullets': doc(ul(li('alpha'), li('bravo'), li('charlie'))),
  'empty middle bullet': doc(ul(li('alpha'), li(''), li('charlie'))),
  'nested middle bullet': doc(ul(li('alpha', ul(li('bravo'))), li('charlie'))),
  'paragraph after list': doc(ul(li('alpha'), li('bravo')), p('after')),
}

/** One line per block. "•" item, "⏎" a second paragraph inside an item, "¶" a plain paragraph, "|" a list boundary. */
export function describe(node: PMNode): string {
  const out: string[] = []
  const blocks = (parent: PMNode, depth: number) => {
    let previous: string | null = null
    parent.forEach((block) => {
      const pad = '  '.repeat(depth)
      if (block.type.name === 'paragraph') out.push(`${pad}¶ ${block.textContent || '∅'}`)
      else {
        if (previous && previous !== 'paragraph') out.push(`${pad}|`)
        block.forEach((item) =>
          item.forEach((part, _, i) => {
            if (part.type.name === 'paragraph') out.push(`${pad}${i === 0 ? '•' : '⏎'} ${part.textContent || '∅'}`)
            else blocks(item.type.schema.node('doc', null, [part]), depth + 1)
          }),
        )
      }
      previous = block.type.name
    })
  }
  blocks(node, 0)
  return out.join(' / ')
}

type Spot = { label: string; pos: number }

function spots(node: PMNode): Spot[] {
  const result: Spot[] = []
  node.descendants((child, pos) => {
    if (child.type.name !== 'paragraph') return true
    const name = child.textContent || 'empty'
    const start = pos + 1
    result.push({ label: `start of ${name}`, pos: start })
    if (child.content.size > 1) result.push({ label: `middle of ${name}`, pos: start + Math.floor(child.content.size / 2) })
    if (child.content.size > 0) result.push({ label: `end of ${name}`, pos: start + child.content.size })
    return false
  })
  return result
}

const at = (node: PMNode, pos: number) => EditorState.create({ doc: node, selection: TextSelection.create(node, pos), plugins: [mergeAdjacentLists] })

/** Every structural key from every cursor spot in every fixture. */
export function table() {
  const rows: { fixture: string; spot: string; key: Key; before: string; after: string }[] = []
  for (const [fixture, node] of Object.entries(fixtures))
    for (const spot of spots(node))
      for (const key of keys.filter((k) => k !== 'x')) {
        const after = press(at(node, spot.pos), key).doc
        rows.push({ fixture, spot: spot.label, key, before: describe(node), after: after.eq(node) ? 'no change' : describe(after) })
      }
  return rows
}

const valid = (node: PMNode) => {
  try {
    node.check()
    return true
  } catch {
    return false
  }
}

const problems: Record<string, (node: PMNode, shape: string) => boolean> = {
  'invalid document': (node) => !valid(node),
  'item with a second paragraph': (_, d) => d.includes('⏎'),
  'two lists next to each other': (_, d) => / \| /.test(` ${d} `),
  'empty paragraph between lists': (_, d) => /• [^/]+ \/ ¶ ∅ \/ +•/.test(d),
}

/** Random key sequences from random spots. Returns the shortest reproduction of each structural problem. */
export function fuzz(runs = 20000, maxLength = 5, seed = 1) {
  let s = seed
  const random = (n: number) => ((s = (s * 1103515245 + 12345) % 2 ** 31), s % n)
  const found: Record<string, { fixture: string; spot: string; sequence: Key[]; result: string }> = {}
  for (let run = 0; run < runs; run++) {
    const names = Object.keys(fixtures) as (keyof typeof fixtures)[]
    const fixture = names[random(names.length)]
    const node = fixtures[fixture]
    const all = spots(node)
    const spot = all[random(all.length)]
    let state = at(node, spot.pos)
    const sequence: Key[] = []
    for (let i = 0; i < 1 + random(maxLength); i++) {
      const key = keys[random(keys.length)]
      sequence.push(key)
      state = press(state, key)
      const result = describe(state.doc)
      for (const [problem, test] of Object.entries(problems)) {
        if (test(node, describe(node))) continue
        if (test(state.doc, result) && (!found[problem] || found[problem].sequence.length > sequence.length))
          found[problem] = { fixture, spot: spot.label, sequence: [...sequence], result }
      }
    }
  }
  return found
}

/** The agreed rules, as single key presses with their expected result. */
export function expectations() {
  const cases: [keyof typeof fixtures, string, Key, string][] = [
    ['three bullets', 'start of alpha', 'Tab', 'no change'],
    ['three bullets', 'start of bravo', 'Tab', '• alpha /   • bravo / • charlie'],
    ['three bullets', 'middle of bravo', 'Shift-Tab', 'no change'],
    ['nested middle bullet', 'start of bravo', 'Shift-Tab', '• alpha / • bravo / • charlie'],
    ['three bullets', 'middle of bravo', 'Enter', '• alpha / • br / • avo / • charlie'],
    ['three bullets', 'start of bravo', 'Enter', '• alpha / • ∅ / • bravo / • charlie'],
    ['empty middle bullet', 'start of empty', 'Enter', '• alpha / ¶ ∅ / • charlie'],
    ['nested middle bullet', 'end of bravo', 'Enter', '• alpha /   • bravo /   • ∅ / • charlie'],
    ['three bullets', 'start of bravo', 'Backspace', '• alpha / ¶ bravo / • charlie'],
    ['nested middle bullet', 'start of bravo', 'Backspace', '• alpha / • bravo / • charlie'],
    ['empty middle bullet', 'start of empty', 'Backspace', '• alpha / ¶ ∅ / • charlie'],
    ['paragraph after list', 'start of after', 'Backspace', '• alpha / • bravoafter'],
    ['three bullets', 'end of bravo', 'Delete', '• alpha / • bravocharlie'],
    ['nested middle bullet', 'end of alpha', 'Delete', '• alphabravo / • charlie'],
  ]
  return cases.map(([fixture, spotLabel, key, expected]) => {
    const node = fixtures[fixture]
    const spot = spots(node).find((s) => s.label === spotLabel)!
    const after = press(at(node, spot.pos), key).doc
    const actual = after.eq(node) ? 'no change' : describe(after)
    return { case: `${fixture}, ${spotLabel}, ${key}`, pass: actual === expected, actual }
  })
}

export const report = () => ({ expectations: expectations(), fuzz: fuzz() })
