import { useEffect, useState } from 'react'
import { EditorRoute } from './editor/EditorRoute'
import { Home } from './home/Home'
import { PresenterViewRoute } from './present/PresenterView'
import { ThemeSheet } from './render/ThemeSheet'
import { UpdateNotice } from './UpdateNotice'
import { navigate, useRoute } from './route'
import { getDeck, watchDeletion, type DeckEntry } from './storage/decks'

export function App() {
  return (
    <>
      <Page />
      <UpdateNotice />
    </>
  )
}

function Page() {
  const route = useRoute()
  if (route.has('sheet')) return <ThemeSheet />
  const deckId = route.get('deck')
  return deckId ? <DeckRoute key={deckId} id={deckId} presenterView={route.get('presenter')} /> : <Home />
}

/** A deck that no longer exists, such as one deleted in another tab, sends the page home. */
function DeckRoute({ id, presenterView }: { id: string; presenterView: string | null }) {
  const [entry, setEntry] = useState<DeckEntry | null>(null)
  useEffect(() => {
    let cancelled = false
    void getDeck(id).then((found) => {
      if (cancelled) return
      if (found) setEntry(found)
      else navigate('', { replace: true })
    })
    const stopWatching = watchDeletion(id, () => navigate('', { replace: true }))
    return () => {
      cancelled = true
      stopWatching()
    }
  }, [id])
  if (!entry) return null
  return presenterView === null ? <EditorRoute entry={entry} /> : <PresenterViewRoute entry={entry} startSlideId={presenterView} />
}
