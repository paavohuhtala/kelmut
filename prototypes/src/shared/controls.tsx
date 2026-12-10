import { Code, Heading, Image, Quote, Type, type LucideIcon } from 'lucide-react'
import type { BlockKind } from './types'

export const kindIcon: Record<BlockKind, LucideIcon> = { heading: Heading, text: Type, image: Image, quote: Quote, code: Code }
