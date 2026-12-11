import { withNewId } from '../model/blocks'
import { duplicateOf } from '../model/ops'
import { blocksIn } from '../model/tree'
import { blockText, type Block, type Slide } from '../model/types'

/** Content copied inside the app. Other apps get its text. */
export type Clip = { kind: 'block'; block: Block } | { kind: 'slide'; slide: Slide }

// The clip rides in the HTML as an attribute. Custom clipboard types differ between copy events and the async
// clipboard, while HTML reaches both, so keyboard shortcuts and menu items share one format.
const ATTRIBUTE = 'data-kelmut-clip'
const VERSION = 1

const encode = (json: string) => btoa(Array.from(new TextEncoder().encode(json), (b) => String.fromCharCode(b)).join(''))
const decode = (base64: string) => new TextDecoder().decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)))
const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const clipText = (clip: Clip) =>
  clip.kind === 'block' ? blockText(clip.block) : blocksIn(clip.slide.root).map(blockText).filter(Boolean).join('\n\n')

export function clipFormats(clip: Clip) {
  const text = clipText(clip)
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('')
  const html = `<div ${ATTRIBUTE}="${encode(JSON.stringify({ version: VERSION, ...clip }))}">${paragraphs}</div>`
  return { 'text/html': html, 'text/plain': text }
}

/** Reads a clip from copied HTML, with fresh ids, so pasting one clip twice never makes two things with one id. */
export function readClip(html: string): Clip | null {
  const encoded = html.match(new RegExp(`${ATTRIBUTE}="([A-Za-z0-9+/=]+)"`))?.[1]
  if (!encoded) return null
  try {
    const parsed = JSON.parse(decode(encoded)) as { version?: number } & Partial<Clip>
    if (parsed.version !== VERSION) return null
    if (parsed.kind === 'block' && parsed.block) return { kind: 'block', block: withNewId(parsed.block) }
    if (parsed.kind === 'slide' && parsed.slide) return { kind: 'slide', slide: duplicateOf(parsed.slide) }
  } catch {
    // Someone else's attribute after all.
  }
  return null
}

/** Image types to paste, which count only when they come alone, as from screenshots and image files. With text alongside, the text is what was copied. */
export const loneImageTypes = (types: readonly string[]) =>
  types.includes('text/plain') ? [] : types.filter((t) => t.startsWith('image/'))

// Menu items have no clipboard event to write into, so they use the async clipboard. Reading it may ask the user
// for permission the first time.
export async function writeClipboard(clip: Clip) {
  const formats = Object.entries(clipFormats(clip)).map(([type, value]) => [type, new Blob([value], { type })])
  await navigator.clipboard.write([new ClipboardItem(Object.fromEntries(formats))])
}

/** A clip, or images, from the clipboard. Nothing when it holds neither or the user declines access. */
export async function readClipboard(): Promise<Clip | Blob[] | null> {
  // The clip rides in an HTML attribute, which sanitizing could drop.
  const read = navigator.clipboard.read as (options?: { unsanitized?: string[] }) => Promise<ClipboardItems>
  const items = await read.call(navigator.clipboard, { unsanitized: ['text/html'] }).catch(() => [])
  for (const item of items) {
    const clip = item.types.includes('text/html') ? readClip(await (await item.getType('text/html')).text()) : null
    if (clip) return clip
    const images = loneImageTypes(item.types)
    if (images.length) return Promise.all(images.map((type) => item.getType(type)))
  }
  return null
}
