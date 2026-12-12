import { useEffect, useEffectEvent } from 'react'
import type { Block, Slide } from '../model/types'
import { clipFormats, loneImageTypes, readClip, readClipboard, writeClipboard, type Clip } from './clipboard'
import type { MenuItem } from './ContextMenu'
import { isTyping, modKey } from './keys'

type Options = {
  slide: Slide
  selectedSlotId: string | null
  selectedBlock: Block | null
  /** Removes what was cut: an area's content, or a slide. */
  removeCut: (clip: Clip, slotId: string | null) => void
  paste: (pasted: Clip | Blob[]) => void | Promise<void>
  notify: (message: string) => void
}

/**
 * Copy, cut and paste of slides and areas, from the keyboard and from menus. Returns the menu items for a clip, or for
 * an empty area. Inside text the browser handles the clipboard itself.
 */
export function useEditorClipboard({ slide, selectedSlotId, selectedBlock, removeCut, paste, notify }: Options) {
  // The focused thumbnail copies its slide, and a selected area its content.
  const clipOfFocus = (): Clip | null => {
    const focused = document.activeElement
    if (focused?.closest('.rail .thumb')) return { kind: 'slide', slide }
    if (isTyping(focused) || !focused?.closest('.canvas-slide')) return null
    return selectedBlock ? { kind: 'block', block: selectedBlock } : null
  }

  const onCopy = useEffectEvent((e: ClipboardEvent, cut: boolean) => {
    const clip = e.clipboardData && clipOfFocus()
    if (!clip || !e.clipboardData) return
    e.preventDefault()
    for (const [type, value] of Object.entries(clipFormats(clip))) e.clipboardData.setData(type, value)
    if (cut) removeCut(clip, selectedSlotId)
  })

  const onPaste = useEffectEvent((e: ClipboardEvent) => {
    const data = e.clipboardData
    const focused = document.activeElement
    if (!data || focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) return
    const clip = readClip(data.getData('text/html'))
    if (clip) {
      if (isTyping(focused)) return
      e.preventDefault()
      void paste(clip)
      return
    }
    // A paste event lists files under one "Files" type, so their own types say which are images.
    const images = loneImageTypes([...data.types, ...Array.from(data.files, (file) => file.type)]).length
      ? Array.from(data.files).filter((file) => file.type.startsWith('image/'))
      : []
    if (!images.length) return
    e.preventDefault()
    void paste(images)
  })

  useEffect(() => {
    const copy = (e: ClipboardEvent) => onCopy(e, false)
    const cut = (e: ClipboardEvent) => onCopy(e, true)
    const pasted = (e: ClipboardEvent) => onPaste(e)
    window.addEventListener('copy', copy)
    window.addEventListener('cut', cut)
    window.addEventListener('paste', pasted)
    return () => {
      window.removeEventListener('copy', copy)
      window.removeEventListener('cut', cut)
      window.removeEventListener('paste', pasted)
    }
  }, [])

  const pasteFromClipboard = async () => {
    const pasted = await readClipboard()
    if (pasted) await paste(pasted)
  }

  return (clip: Clip | null, slotId: string | null): MenuItem[] => [
    ...(clip
      ? [
          {
            label: 'Cut',
            shortcut: `${modKey}X`,
            onSelect: () =>
              void writeClipboard(clip).then(
                () => removeCut(clip, slotId),
                () => notify(`Couldn't cut. Allow clipboard access for this site, or press ${modKey}X.`),
              ),
          },
          {
            label: 'Copy',
            shortcut: `${modKey}C`,
            onSelect: () =>
              void writeClipboard(clip).catch(() => notify(`Couldn't copy. Allow clipboard access for this site, or press ${modKey}C.`)),
          },
        ]
      : []),
    { label: 'Paste', shortcut: `${modKey}V`, onSelect: () => void pasteFromClipboard() },
  ]
}
