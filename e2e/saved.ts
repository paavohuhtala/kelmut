import type { Page } from '@playwright/test'

/** Resolves once every change is in IndexedDB. A read on the deck's updates store queues behind the pending writes. */
export async function whenSaved(page: Page) {
  await page.evaluate(async () => {
    // The page runs this function on its own, so helpers have to live inside it.
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    const opened = (name: string) =>
      new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name)
        request.addEventListener('success', () => resolve(request.result))
        request.addEventListener('error', () => reject(request.error))
      })
    const id = new URLSearchParams(location.search).get('deck') ?? ''
    const index = await opened('kelmut-decks')
    const entry = await new Promise<{ docName: string }>((resolve) => {
      const request = index.transaction('decks').objectStore('decks').get(id)
      request.addEventListener('success', () => resolve(request.result))
    })
    index.close()
    const db = await opened(entry.docName)
    const tx = db.transaction('updates', 'readonly')
    tx.objectStore('updates').count()
    await new Promise((resolve) => tx.addEventListener('complete', resolve))
    db.close()
  })
}

export async function reloadWhenSaved(page: Page) {
  await whenSaved(page)
  await page.reload()
}
