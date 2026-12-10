import { SplitTreeEditor } from './variants/splitTree/SplitTreeEditor'
import { ThemeSheet } from './variants/splitTree/ThemeSheet'

export function App() {
  if (new URLSearchParams(location.search).has('sheet')) return <ThemeSheet />
  return (
    <div className="app">
      <SplitTreeEditor />
    </div>
  )
}
