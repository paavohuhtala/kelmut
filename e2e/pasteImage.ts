import type { Page } from '@playwright/test'

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

type Pasted = { data?: Record<string, string>; image?: { base64: string; name: string } }

/**
 * Fires a paste on the focused element. Firefox drops the clipboard data given to a page-made event, so it is set on
 * the event afterwards.
 */
async function paste(page: Page, pasted: Pasted) {
  await page.evaluate(({ data, image }) => {
    const transfer = new DataTransfer()
    for (const [type, value] of Object.entries(data ?? {})) transfer.setData(type, value)
    if (image) {
      const bytes = Uint8Array.from(atob(image.base64), (c) => c.charCodeAt(0))
      transfer.items.add(new File([bytes], image.name, { type: 'image/png' }))
    }
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: transfer })
    ;(document.activeElement ?? document.body).dispatchEvent(event)
  }, pasted)
}

/** Pastes a PNG named `name`, as a screenshot tool would put it on the clipboard. */
export const pasteImage = (page: Page, name: string) => paste(page, { image: { base64: PIXEL, name } })

/** Pastes text in the given formats, such as `text/html` and `text/plain`. */
export const pasteData = (page: Page, data: Record<string, string>) => paste(page, { data })
