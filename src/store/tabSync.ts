import * as Y from 'yjs'

type TabMessage =
  /** What a tab has, sent when it opens or wakes. Tabs that hear it send what it lacks, and say what they have. */
  { kind: 'have'; stateVector: Uint8Array; reply: boolean } | { kind: 'update'; update: Uint8Array }

/**
 * Keeps every open copy of a document in this browser in step. Each tab still saves to IndexedDB itself, and this only
 * carries changes between tabs that are open. Returns a function that stops syncing.
 */
export function syncTabs(name: string, doc: Y.Doc) {
  const channel = new BroadcastChannel(`kelmut-doc-${name}`)
  // Changes from other tabs carry the channel as their origin, so they aren't sent back or undone here.
  const send = (message: TabMessage) => {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a BroadcastChannel has no target origin
    channel.postMessage(message)
  }
  const sayWhatWeHave = (reply: boolean) => send({ kind: 'have', stateVector: Y.encodeStateVector(doc), reply })

  const onUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin !== channel) send({ kind: 'update', update })
  }
  const onMessage = ({ data }: MessageEvent<TabMessage>) => {
    if (data.kind === 'update') Y.applyUpdate(doc, data.update, channel)
    else {
      const missing = Y.encodeStateAsUpdate(doc, data.stateVector)
      // An empty update is two bytes.
      if (missing.length > 2) send({ kind: 'update', update: missing })
      if (!data.reply) sayWhatWeHave(true)
    }
  }
  // A tab that was asleep may have missed changes.
  const onVisible = () => document.visibilityState === 'visible' && sayWhatWeHave(false)

  doc.on('update', onUpdate)
  channel.addEventListener('message', onMessage)
  document.addEventListener('visibilitychange', onVisible)
  sayWhatWeHave(false)
  return () => {
    doc.off('update', onUpdate)
    channel.removeEventListener('message', onMessage)
    document.removeEventListener('visibilitychange', onVisible)
    channel.close()
  }
}
