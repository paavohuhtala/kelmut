import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import type { Slide as SlideData } from '../model/types'
import { showSharperPictures, matchedBlocks, measureMovingImages } from '../render/magicTransition'
import { enteringWith, playEntrances, prefersReducedMotion } from '../render/motion'
import { Slide, type Motion } from '../render/Slide'
import { showLink, type ShowMessage } from './showLink'
import { perform, readShowKey } from './controls'
import { back, forward, placeOf, resolvePlace, revealsOf, startPosition, type Blank, type Move, type Place, type Plan } from './steps'
import { undoKey } from '../editor/keys'
import './present.css'

type Props = { deckId: string; fullscreen: boolean; slides: SlideData[]; startSlideId: string; onExit: (slideId: string) => void }

const noMoving: ReadonlyMap<string, string> = new Map()

// Further than a hand shakes during a click.
const DRAG_DISTANCE = 4

export function Presenter({ deckId, fullscreen, slides, startSlideId, onExit }: Props) {
  const [at, setAt] = useState<Place>(() => placeOf(slides, startPosition(slides, startSlideId)))
  const typed = useRef('')
  const [blank, setBlank] = useState<Blank>(null)
  const [lastMove, setLastMove] = useState<Move['kind'] | 'start' | 'back'>('start')
  const [moving, setMoving] = useState(noMoving)
  const root = useRef<HTMLDivElement>(null)
  const link = useRef<ReturnType<typeof showLink>>(null)

  const here = resolvePlace(slides, at)
  const slide = slides[here.index]
  const reveals = revealsOf(slide)
  const transitioning = useRef<ViewTransition>(null)

  const move = (plan: Plan) => {
    const next = plan(slides, here)
    if (!next) return
    link.current?.send({ type: 'move', move: next, to: placeOf(slides, next.to) })
    play(next)
  }

  const play = (next: Move) => {
    if (!slides[next.to.index] || (next.to.index === here.index && next.to.step === here.step)) return
    const apply = () =>
      flushSync(() => {
        setAt(placeOf(slides, next.to))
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
    transitioning.current = viewTransition
    let hidden: Animation[] = []
    viewTransition.ready.then(() => (hidden = showSharperPictures(before, after))).catch(() => {})
    viewTransition.finished.finally(() => {
      for (const animation of hidden) animation.cancel()
      // A quick next move skips this transition, and its cleanup must not undo the one that replaced it.
      if (transitioning.current !== viewTransition) return
      transitioning.current = null
      delete html.dataset.transition
      delete html.dataset.direction
      html.style.removeProperty('--transition-duration')
      setMoving(noMoving)
    })
  }

  const exit = ({ tellPresenterView = true } = {}) => {
    if (tellPresenterView) link.current?.send({ type: 'end' })
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    onExit(slide.id)
  }

  const cover = (next: Blank) => {
    setBlank(next)
    link.current?.send({ type: 'blank', blank: next })
  }
  const controls = { blank, move, cover, end: () => exit() }

  // Presenting takes every key, including the editor's shortcuts underneath, which would otherwise still edit the deck.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    e.stopPropagation()
    const read = readShowKey(e, typed.current, blank)
    if (read.typed !== typed.current) link.current?.send({ type: 'typed', typed: read.typed })
    typed.current = read.typed
    // The browser's own undo would otherwise reach back into the last field edited before presenting.
    if (read.handled || undoKey(e)) e.preventDefault()
    if (read.action) perform(read.action, controls)
  })
  const announce = (answer: boolean) => link.current?.send({ type: 'at', at: placeOf(slides, here), blank, answer })
  const onShowMessage = useEffectEvent((message: ShowMessage) => {
    if (message.type === 'move') play({ ...message.move, to: resolvePlace(slides, message.to) })
    else if (message.type === 'where') announce(true)
    else if (message.type === 'blank') setBlank(message.blank)
    else if (message.type === 'end') exit({ tellPresenterView: false })
    else if (message.type === 'typed') typed.current = message.typed
  })
  // A presenter view that is already open learns where the presentation starts.
  const onLinkOpen = useEffectEvent(() => announce(false))
  useEffect(() => {
    const opened = showLink(deckId, (message) => onShowMessage(message))
    link.current = opened
    onLinkOpen()
    return () => opened.close()
  }, [deckId])

  const onClick = useEffectEvent(() => perform({ kind: 'step', plan: forward }, controls))
  const onContextMenu = useEffectEvent((e: MouseEvent) => {
    e.preventDefault()
    perform({ kind: 'step', plan: back }, controls)
  })
  const onFullscreenChange = useEffectEvent(() => {
    if (fullscreen && !document.fullscreenElement) exit()
  })

  // Presenting takes over the whole screen and every key, so input is handled here rather than on focusable controls.
  useEffect(() => {
    const stage = root.current
    if (fullscreen) stage?.requestFullscreen?.().catch(() => {})
    const handleFullscreen = () => onFullscreenChange()
    // Releasing the mouse after dragging across text, to select it, clicks too. That click isn't for moving on.
    let pressedAt: { x: number; y: number } | null = null
    const handlePress = (e: MouseEvent) => {
      pressedAt = { x: e.clientX, y: e.clientY }
    }
    const handleClick = (e: MouseEvent) => {
      const dragged = pressedAt && Math.hypot(e.clientX - pressedAt.x, e.clientY - pressedAt.y) > DRAG_DISTANCE
      if (!dragged) onClick()
    }
    const swallow = (e: Event) => {
      e.stopPropagation()
      e.preventDefault()
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    document.addEventListener('fullscreenchange', handleFullscreen)
    window.addEventListener('keydown', onKey, true)
    for (const type of ['copy', 'cut', 'paste']) window.addEventListener(type, swallow, true)
    stage?.addEventListener('mousedown', handlePress)
    stage?.addEventListener('click', handleClick)
    stage?.addEventListener('contextmenu', onContextMenu)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreen)
      window.removeEventListener('keydown', onKey, true)
      for (const type of ['copy', 'cut', 'paste']) window.removeEventListener(type, swallow, true)
      stage?.removeEventListener('mousedown', handlePress)
      stage?.removeEventListener('click', handleClick)
      stage?.removeEventListener('contextmenu', onContextMenu)
    }
  }, [fullscreen])

  // Entering a slide going forward plays its entrances, and a reveal plays the revealed element's. Going back never does.
  const playEntering = useEffectEvent(() => {
    const stage = root.current?.querySelector<HTMLElement>('.slide')
    if (!stage || prefersReducedMotion() || lastMove === 'back') return
    if (lastMove === 'reveal') playEntrances(stage, [reveals[here.step - 1]])
    else playEntrances(stage, enteringWith(slide.root, moving))
  })
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new position is the trigger, not a value it reads
  useLayoutEffect(() => playEntering(), [at, lastMove])

  const motion: Motion = { held: new Set(reveals.slice(here.step).map((s) => s.id)), moving }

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
