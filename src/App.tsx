import { EditorRoute } from './editor/Editor'
import { ThemeSheet } from './render/ThemeSheet'

const route = new URLSearchParams(location.search)

export function App() {
  return route.has('sheet') ? <ThemeSheet /> : <EditorRoute />
}
