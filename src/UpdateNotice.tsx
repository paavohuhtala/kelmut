import { useRegisterSW } from 'virtual:pwa-register/react'

// Editing sessions run long, so the app also looks for a new version while it stays open.
const CHECK_MS = 60 * 60 * 1000

/** Tells the user a new version is ready. Decks save as they change, so reloading loses nothing. */
export function UpdateNotice() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, registration) => {
      if (registration) setInterval(() => void registration.update(), CHECK_MS)
    },
  })
  if (!needRefresh) return null
  return (
    <output className="update-notice">
      A new version of Kelmut is ready.
      <button type="button" className="button is-primary" onClick={() => void updateServiceWorker(true)}>
        Reload
      </button>
    </output>
  )
}
