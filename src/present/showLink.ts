import type { Blank, Move, Place } from './steps'

/**
 * What the audience screen and the presenter view tell each other. Either one can drive the show, so each move is
 * sent to the other window, which follows it.
 */
export type ShowMessage =
  /** `to` is where the move lands, which the other window finds by slide rather than by index. */
  | { type: 'move'; move: Move; to: Place }
  /** The presenter view asks where the show is when it opens. */
  | { type: 'where' }
  /** Where the audience screen is: an answer to `where`, or news when it starts with a presenter view already open. */
  | { type: 'at'; at: Place; blank: Blank; answer: boolean }
  | { type: 'blank'; blank: Blank }
  | { type: 'end' }
  /** A slide number being typed in either window, so the presenter view can show where Enter goes. */
  | { type: 'typed'; typed: string }

/** Both windows of one deck's show, in the same browser. */
export function showLink(deckId: string, onMessage: (message: ShowMessage) => void) {
  const channel = new BroadcastChannel(`kelmut-show-${deckId}`)
  channel.addEventListener('message', (e: MessageEvent<ShowMessage>) => onMessage(e.data))
  return {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a broadcast channel never leaves its origin
    send: (message: ShowMessage) => channel.postMessage(message),
    close: () => channel.close(),
  }
}

const presenterViewSearch = (deckId: string, slideId: string) =>
  `?deck=${encodeURIComponent(deckId)}&presenter=${encodeURIComponent(slideId)}`

/** Opens the presenter view in its own window, or brings back the one already open. */
export function openPresenterView(deckId: string, slideId: string) {
  window.open(location.pathname + presenterViewSearch(deckId, slideId), `kelmut-presenter-${deckId}`, 'popup,width=1100,height=680')
}
