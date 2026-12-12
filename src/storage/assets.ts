import { useEffect, useState } from 'react'

// Images live outside the deck document as blobs keyed by their SHA-256, so the same image placed twice is stored
// once, the document stays small, and two blocks with the same picture share a reference.
const PREFIX = 'asset:'
const STORE = 'blobs'

export const isAssetRef = (src: string) => src.startsWith(PREFIX)

let database: Promise<IDBDatabase> | null = null
function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('kelmut-assets', 1)
    request.addEventListener('upgradeneeded', () => request.result.createObjectStore(STORE))
    request.addEventListener('success', () => resolve(request.result))
    request.addEventListener('error', () => reject(request.error))
  })
  return database
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>) {
  const store = (await open()).transaction(STORE, mode).objectStore(STORE)
  return new Promise<T>((resolve, reject) => {
    const request = fn(store)
    request.addEventListener('success', () => resolve(request.result))
    request.addEventListener('error', () => reject(request.error))
  })
}

export async function putAsset(blob: Blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  if (!(await run('readonly', (s) => s.getKey(hash)))) await run('readwrite', (s) => s.put(blob, hash))
  return PREFIX + hash
}

export const getAsset = (src: string) => run<Blob | undefined>('readonly', (s) => s.get(src.slice(PREFIX.length)))

// Object URLs keep their blob in memory, so each is released once nothing shows it.
// `ready` holds the URL once known, so a slide that mounts while another shows the image renders it at once. A view
// transition captures that first render, so a URL that arrived later would pop in after the move.
const urls = new Map<string, { url: Promise<string>; ready?: string; users: number }>()

function acquire(src: string) {
  let entry = urls.get(src)
  if (!entry) {
    const created: { url: Promise<string>; ready?: string; users: number } = {
      url: getAsset(src).then((blob) => (created.ready = blob ? URL.createObjectURL(blob) : '')),
      users: 0,
    }
    entry = created
    urls.set(src, entry)
  }
  entry.users++
  return entry.url
}

function release(src: string) {
  const entry = urls.get(src)
  if (!entry || --entry.users > 0) return
  urls.delete(src)
  entry.url.then((url) => url && URL.revokeObjectURL(url))
}

/** Resolves an `asset:` reference to a URL. Other sources, such as the bundled sample images, pass through. */
export function useAssetUrl(src: string) {
  const asset = isAssetRef(src)
  const [resolved, setResolved] = useState<{ src: string; url: string } | null>(null)
  useEffect(() => {
    if (!asset) return
    let cancelled = false
    acquire(src).then((url) => !cancelled && setResolved({ src, url }))
    return () => {
      cancelled = true
      release(src)
    }
  }, [src, asset])
  if (!asset) return src
  return resolved?.src === src ? resolved.url : urls.get(src)?.ready
}
