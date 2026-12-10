import { createContext, useContext } from 'react'

export type ThemeId = 'clear' | 'editorial' | 'signal'

/** Each theme has a job. Clear: reports and working decks. Editorial: narrative talks read up close. Signal: keynotes on projectors and big rooms. */
export const themes: { id: ThemeId; name: string }[] = [
  { id: 'clear', name: 'Clear' },
  { id: 'editorial', name: 'Editorial' },
  { id: 'signal', name: 'Signal' },
]

export const ThemeContext = createContext<ThemeId>('clear')
export const useTheme = () => useContext(ThemeContext)
