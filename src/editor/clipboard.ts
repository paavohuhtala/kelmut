import { withNewId } from '../model/blocks'
import { duplicateOf } from '../model/ops'
import { blocksIn } from '../model/tree'
import { blockText, type Block, type Slide } from '../model/types'

/** Content copied inside the app. Other apps get its plain text. */
export type Clip = { kind: 'block'; block: Block } | { kind: 'slide'; slide: Slide }

const TYPE = 'application/x-kelmut-clip'
const VERSION = 1

type ClipboardData = Pick<DataTransfer, 'getData' | 'setData'>

export const clipText = (clip: Clip) =>
  clip.kind === 'block' ? blockText(clip.block) : blocksIn(clip.slide.root).map(blockText).filter(Boolean).join('\n\n')

export function writeClip(data: ClipboardData, clip: Clip) {
  data.setData(TYPE, JSON.stringify({ version: VERSION, ...clip }))
  data.setData('text/plain', clipText(clip))
}

/** Reads a clip with fresh ids, so pasting the same clip twice never makes two things with one id. */
export function readClip(data: ClipboardData): Clip | null {
  const raw = data.getData(TYPE)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { version?: number } & Partial<Clip>
    if (parsed.version !== VERSION) return null
    if (parsed.kind === 'block' && parsed.block) return { kind: 'block', block: withNewId(parsed.block) }
    if (parsed.kind === 'slide' && parsed.slide) return { kind: 'slide', slide: duplicateOf(parsed.slide) }
  } catch {
    // Not ours after all.
  }
  return null
}
