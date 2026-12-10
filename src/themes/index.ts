import { createContext, useContext } from 'react'
import type { ThemeId } from '../model/types'
import './fonts.css'
import './clear.css'
import './editorial.css'
import './signal.css'

export const themes: { id: ThemeId; name: string }[] = [
  { id: 'clear', name: 'Clear' },
  { id: 'editorial', name: 'Editorial' },
  { id: 'signal', name: 'Signal' },
]

export const ThemeContext = createContext<ThemeId>('clear')
export const useTheme = () => useContext(ThemeContext)
