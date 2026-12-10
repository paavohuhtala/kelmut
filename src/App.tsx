import { useDeckStore } from './store/useDeckStore'
import { sampleDeck } from './model/sample'
import { ThemeSheet } from './viewer/ThemeSheet'
import { Viewer } from './viewer/Viewer'

const route = new URLSearchParams(location.search)

export function App() {
  return <main className="app">{route.has('sheet') ? <ThemeSheet /> : <DeckViewer />}</main>
}

function DeckViewer() {
  const [deck] = useDeckStore('kelmut-deck', sampleDeck)
  return deck && <Viewer deck={deck} />
}
