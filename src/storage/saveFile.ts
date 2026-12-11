import { exportDeck, type DeckEntry } from './decks'

/** A file name from a deck title, without the characters file systems refuse. */
export const deckFileName = (title: string) => `${title.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Untitled deck'}.kelmut`

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url))
}

export const downloadDeck = async (entry: DeckEntry) => saveFile(await exportDeck(entry), deckFileName(entry.title))
