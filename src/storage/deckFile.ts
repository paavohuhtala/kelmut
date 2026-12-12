import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { blocksIn } from '../model/tree'
import type { Deck } from '../model/types'

/**
 * A `.kelmut` file is a zip: a manifest, the deck as readable JSON, its Yjs document, and its images by hash.
 * The Yjs document carries the deck itself, and the JSON is there for people and other tools to read.
 */
export type DeckFile = { deck: Deck; update: Uint8Array; assets: Map<string, { type: string; bytes: Uint8Array }> }

const FORMAT = 'kelmut-deck'
const VERSION = 1

type Manifest = { format: string; version: number; assets: Record<string, string> }

export class DeckFileError extends Error {}

/** The image sources a deck uses, on its slides and shelf. */
export const imageSources = (deck: Deck) =>
  new Set(
    [...deck.slides.flatMap((s) => blocksIn(s.root)), ...deck.shelf.map((item) => item.block)].flatMap((b) =>
      b.kind === 'image' ? [b.src] : [],
    ),
  )

export function packDeck({ deck, update, assets }: DeckFile): Uint8Array {
  const manifest: Manifest = { format: FORMAT, version: VERSION, assets: {} }
  const files: Zippable = {}
  for (const [hash, asset] of assets) {
    manifest.assets[hash] = asset.type
    // Images are compressed already.
    files[`assets/${hash}`] = [asset.bytes, { level: 0 }]
  }
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2))
  files['deck.json'] = strToU8(JSON.stringify(deck, null, 2))
  files['deck.yjs'] = update
  return zipSync(files)
}

export function unpackDeck(bytes: Uint8Array): DeckFile {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch {
    throw new DeckFileError('Not a zip file')
  }
  const read = (name: string) => {
    const file = files[name]
    if (!file) throw new DeckFileError(`Missing ${name}`)
    return file
  }
  const json = <T>(name: string) => {
    try {
      return JSON.parse(strFromU8(read(name))) as T
    } catch (error) {
      throw error instanceof DeckFileError ? error : new DeckFileError(`Damaged ${name}`, { cause: error })
    }
  }
  const manifest = json<Partial<Manifest>>('manifest.json')
  if (manifest.format !== FORMAT) throw new DeckFileError('Not a Kelmut deck')
  if (manifest.version !== VERSION) throw new DeckFileError(`Unsupported version ${manifest.version}`)
  const assets: DeckFile['assets'] = new Map()
  for (const [hash, type] of Object.entries(manifest.assets ?? {})) assets.set(hash, { type, bytes: read(`assets/${hash}`) })
  return { deck: json<Deck>('deck.json'), update: read('deck.yjs'), assets }
}
