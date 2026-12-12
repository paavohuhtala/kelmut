import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import type { Slide as SlideData } from '../model/types'
import { showSharperPictures, matchedBlocks, measureMovingImages } from '../render/magicTransition'
import { enteringWith, playEntrances, prefersReducedMotion } from '../render/motion'
import { Slide, type Motion } from '../render/Slide'
import { showLink, type ShowMessage } from './showLink'
import {
  back,
  blankFor,
  forward,
  jumpTo,
  revealsOf,
  startPosition,
  toFirst,
  toLast,
  typeSlideNumber,
  type Blank,
  type Move,
  type Position,
} from './steps'
import './present.css'

type Props = { deckId: string; fullscreen: boolean; slides: SlideData[]; startSlideId: string; onExit: (slideId: string) => void }

const noMoving: ReadonlyMap<string, string> = new Map()

export function Presenter({ deckId, fullscreen, slides, startSlideId, onExit }: Props) {
  const [at, setAt] = useState<Position>(() => startPosition(slides, startSlideId))
  const typed = useRef('')
  const [blank, setBlank] = useState<Blank>(null)
  const [lastMove, setLastMove] = useState<Move['kind'] | 'start' | 'back'>('start')
  const [moving, setMoving] = useState(noMoving)
  const root = useRef<HTMLDivElement>(null)
  const link = useRef<ReturnType<typeof showLink>>(null)

  const slide = slides[Math.min(at.index, slides.length - 1)]
  const reveals = revealsOf(slide)

  const move = (plan: (slides: SlideData[], at: Position) => Move | null) => {
    const next = plan(slides, at)
    if (!next) return
    link.current?.send({ type: 'move', move: next })
    play(next)
  }

  const play = (next: Move) => {
    if (next.to.index === at.index && next.to.step === at.step) return
    const apply = () =>
      flushSync(() => {
        setAt(next.to)
        setLastMove(next.direction === 'back' ? 'back' : next.kind)
      })
    const stage = root.current?.querySelector<HTMLElement>('.slide')
    const transition = stage && getComputedStyle(stage).getPropertyValue('--transition').trim()
    if (
      next.kind !== 'slide' ||
      !stage ||
      !document.startViewTransition ||
      prefersReducedMotion() ||
      !transition ||
      transition === 'none'
    ) {
      apply()
      return
    }
    const html = document.documentElement
    html.dataset.transition = transition
    html.dataset.direction = next.direction
    html.style.setProperty('--transition-duration', getComputedStyle(stage).getPropertyValue('--transition-duration'))
    flushSync(() => setMoving(matchedBlocks(slide, slides[next.to.index])))
    const before = measureMovingImages(stage)
    let after: typeof before = new Map()
    // The new slide is captured once the update resolves, so wait for its images. Otherwise they pop in mid-move.
    const viewTransition = document.startViewTransition(async () => {
      apply()
      const images = Array.from(root.current?.querySelectorAll('img') ?? [])
      await Promise.all(images.map((img) => img.decode().catch(() => {})))
      if (root.current) after = measureMovingImages(root.current)
    })
    let hidden: Animation[] = []
    viewTransition.ready.then(() => (hidden = showSharperPictures(before, after))).catch(() => {})
    viewTransition.finished.finally(() => {
      for (const animation of hidden) animation.cancel()
      delete html.dataset.transition
      delete html.dataset.direction
      html.style.removeProperty('--transition-duration')
      setMoving(noMoving)
    })
  }

  const jump = (slideNumber: number) => move((s, from) => jumpTo(s, from, slideNumber - 1))

  const exit = ({ tellPresenterView = true } = {}) => {
    if (tellPresenterView) link.current?.send({ type: 'end' })
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    onExit(slide.id)
  }

  const cover = (next: Blank) => {
    setBlank(next)
    link.current?.send({ type: 'blank', blank: next })
  }
  // A step while the screen is covered brings the slide back first, so nothing goes by unseen.
  const step = (plan: typeof forward) => (blank ? cover(null) : move(plan))

  const keys: Record<string, () => void> = {
    ArrowRight: () => step(forward),
    ArrowDown: () => step(forward),
    PageDown: () => step(forward),
    ' ': () => step(forward),
    Enter: () => step(forward),
    ArrowLeft: () => step(back),
    ArrowUp: () => step(back),
    PageUp: () => step(back),
    Backspace: () => step(back),
    Home: () => move(toFirst),
    End: () => move(toLast),
    Escape: () => exit(),
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const number = typeSlideNumber(typed.current, e.key)
    if (number.typed !== typed.current) link.current?.send({ type: 'typed', typed: number.typed })
    typed.current = number.typed
    const blankTo = blankFor(blank, e.key)
    const action = number.handled ? () => number.number && jump(number.number) : blankTo !== undefined ? () => cover(blankTo) : keys[e.key]
    if (!action || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    e.stopPropagation()
    action()
  })
  const onShowMessage = useEffectEvent((message: ShowMessage) => {
    if (message.type === 'move') play(message.move)
    else if (message.type === 'where') link.current?.send({ type: 'at', at, blank })
    else if (message.type === 'blank') setBlank(message.blank)
    else if (message.type === 'end') exit({ tellPresenterView: false })
    else if (message.type === 'typed') typed.current = message.typed
  })
  useEffect(() => {
    const opened = showLink(deckId, (message) => onShowMessage(message))
    link.current = opened
    return () => opened.close()
  }, [deckId])

  const onClick = useEffectEvent(() => step(forward))
  const onContextMenu = useEffectEvent((e: MouseEvent) => {
    e.preventDefault()
    step(back)
  })
  const onFullscreenChange = useEffectEvent(() => {
    if (fullscreen && !document.fullscreenElement) exit()
  })

  // Presenting takes over the whole screen and every key, so input is handled here rather than on focusable controls.
  useEffect(() => {
    const stage = root.current
    if (fullscreen) stage?.requestFullscreen?.().catch(() => {})
    const handleFullscreen = () => onFullscreenChange()
    const handleClick = () => onClick()
    document.addEventListener('fullscreenchange', handleFullscreen)
    window.addEventListener('keydown', onKey, true)
    stage?.addEventListener('click', handleClick)
    stage?.addEventListener('contextmenu', onContextMenu)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreen)
      window.removeEventListener('keydown', onKey, true)
      stage?.removeEventListener('click', handleClick)
      stage?.removeEventListener('contextmenu', onContextMenu)
    }
  }, [fullscreen])

  // Entering a slide going forward plays its entrances, and a reveal plays the revealed element's. Going back never does.
  const playEntering = useEffectEvent(() => {
    const stage = root.current?.querySelector<HTMLElement>('.slide')
    if (!stage || prefersReducedMotion() || lastMove === 'back') return
    if (lastMove === 'reveal') playEntrances(stage, [reveals[at.step - 1]])
    else playEntrances(stage, enteringWith(slide.root, moving))
  })
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new position is the trigger, not a value it reads
  useLayoutEffect(() => playEntering(), [at, lastMove])

  const motion: Motion = { held: new Set(reveals.slice(at.step).map((s) => s.id)), moving }

  return createPortal(
    <div ref={root} className="presenter">
      <div className="presenter-stage">
        <Slide slide={slide} mode="present" motion={motion} />
      </div>
      <div className={`presenter-blank${blank ? ` is-${blank}` : ''}`} />
    </div>,
    document.body,
  )
}
