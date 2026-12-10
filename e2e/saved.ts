import type { Page } from '@playwright/test'

/** Reloads once every change is in IndexedDB. A read on the updates store queues behind the pending writes. */
export async function reloadWhenSaved(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('kelmut-deck')
        open.addEventListener('error', () => reject(open.error))
        open.addEventListener('success', () => {
          const db = open.result
          const tx = db.transaction('updates', 'readonly')
          tx.objectStore('updates').count()
          tx.addEventListener('complete', () => {
            db.close()
            resolve()
          })
        })
      }),
  )
  await page.reload()
}
