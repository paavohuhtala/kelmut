import { memo } from 'react'
import type { Slide as SlideData } from '../model/types'
import { Slide } from '../render/Slide'

/** Slides unchanged by an edit keep their snapshot object, so their thumbnails skip rendering. */
export const Thumbnail = memo(({ slide }: { slide: SlideData }) => <Slide slide={slide} mode="thumbnail" />)
