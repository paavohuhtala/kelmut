import { useEffect, useState } from 'react'
import { EditorRoute } from './editor/Editor'
import { Home } from './home/Home'
import { ThemeSheet } from './render/ThemeSheet'
import { UpdateNotice } from './UpdateNotice'
import { navigate, useRoute } from './route'
import { getDeck, type DeckEntry } from './storage/decks'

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
  return deckId ? <DeckRoute key={deckId} id={deckId} /> : <Home />
}

/** A deck that no longer exists, such as one deleted in another tab, sends the page home. */
function DeckRoute({ id }: { id: string }) {
  const [entry, setEntry] = useState<DeckEntry | null>(null)
  useEffect(() => {
    let cancelled = false
    void getDeck(id).then((found) => {
      if (cancelled) return
      if (found) setEntry(found)
      else navigate('', { replace: true })
    })
    return () => {
      cancelled = true
    }
  }, [id])
  return entry && <EditorRoute entry={entry} />
}
