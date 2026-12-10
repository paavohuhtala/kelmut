import { useEffect, useState } from 'react'

// Images live outside the deck document as blobs keyed by their SHA-256, so the same image placed twice is stored
// once, the document stays small, and two blocks with the same picture share a reference.
const PREFIX = 'asset:'
const STORE = 'blobs'

let database: Promise<IDBDatabase> | null = null
const open = () =>
  (database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('kelmut-assets', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }))

const run = async <T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>) => {
  const store = (await open()).transaction(STORE, mode).objectStore(STORE)
  return new Promise<T>((resolve, reject) => {
    const request = fn(store)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function putAsset(blob: Blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  if (!(await run('readonly', (s) => s.getKey(hash)))) await run('readwrite', (s) => s.put(blob, hash))
  return PREFIX + hash
}

const urls = new Map<string, Promise<string>>()

/** Resolves an `asset:` reference to an object URL. Other sources, such as the bundled sample images, pass through. */
export function useAssetUrl(src: string) {
  const isAsset = src.startsWith(PREFIX)
  const [resolved, setResolved] = useState<{ src: string; url: string } | null>(null)
  useEffect(() => {
    if (!isAsset) return
    let cancelled = false
    if (!urls.has(src)) {
      urls.set(
        src,
        run<Blob | undefined>('readonly', (s) => s.get(src.slice(PREFIX.length))).then((blob) => (blob ? URL.createObjectURL(blob) : '')),
      )
    }
    urls.get(src)!.then((url) => !cancelled && setResolved({ src, url }))
    return () => {
      cancelled = true
    }
  }, [src, isAsset])
  if (!isAsset) return src
  return resolved?.src === src ? resolved.url : undefined
}
