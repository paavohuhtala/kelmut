import { useSyncExternalStore } from 'react'
import { prefersReducedMotion } from './render/motion'

const NAVIGATE = 'kelmut-navigate'

const subscribe = (listener: () => void) => {
  window.addEventListener('popstate', listener)
  window.addEventListener(NAVIGATE, listener)
  return () => {
    window.removeEventListener('popstate', listener)
    window.removeEventListener(NAVIGATE, listener)
  }
}

/** The page's query string, which says what to show: `?deck=<id>`, `?sheet`, or nothing for the home screen. */
export const useRoute = () => new URLSearchParams(useSyncExternalStore(subscribe, () => location.search))

export function navigate(search: string, { replace = false } = {}) {
  const url = location.pathname + search
  if (replace) history.replaceState(null, '', url)
  else history.pushState(null, '', url)
  window.dispatchEvent(new Event(NAVIGATE))
}

const NAME = 'deck'
// A page that never draws the target still has to appear, so the wait gives up after this long.
const WAIT_MS = 1500

/** Resolves with the first element matching `selector`, or null if none appears in time. */
function waitFor(selector: string) {
  return new Promise<HTMLElement | null>((resolve) => {
    const found = document.querySelector<HTMLElement>(selector)
    if (found) return resolve(found)
    // Rendering is paused during a view transition's update, so this watches the DOM rather than frames.
    const observer = new MutationObserver(() => {
      const element = document.querySelector<HTMLElement>(selector)
      if (!element) return
      done()
      resolve(element)
    })
    const timer = setTimeout(() => {
      done()
      resolve(null)
    }, WAIT_MS)
    const done = () => {
      observer.disconnect()
      clearTimeout(timer)
    }
    observer.observe(document.body, { childList: true, subtree: true })
  })
}

/** Navigates while `from` moves and resizes into the element `to` matches on the new page. */
function morphTo(search: string, from: Element | null, to: string) {
  if (!(from instanceof HTMLElement) || !document.startViewTransition || prefersReducedMotion()) return navigate(search)
  from.style.viewTransitionName = NAME
  let target: HTMLElement | null = null
  const transition = document.startViewTransition(async () => {
    from.style.viewTransitionName = ''
    navigate(search)
    target = await waitFor(to)
    if (target) target.style.viewTransitionName = NAME
  })
  void transition.finished.finally(() => target?.style.removeProperty('view-transition-name'))
}

const cardCover = (id: string) => `.deck-card[data-deck-id="${CSS.escape(id)}"] .deck-cover`
const canvasSlide = '.canvas-slide > .slide-frame'

/** Opens a deck, growing its card into the editor's slide. */
export const openDeck = (id: string) => morphTo(`?deck=${encodeURIComponent(id)}`, document.querySelector(cardCover(id)), canvasSlide)

/** Goes back to the decks, shrinking the slide into the deck's card. */
export const goHome = (fromDeckId: string) => morphTo('', document.querySelector(canvasSlide), cardCover(fromDeckId))
