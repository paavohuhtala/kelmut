import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { SlideFrame } from '../../shared/layout'
import { SlotView } from '../../shared/SlotView'
import { slotsInOrder } from '../../shared/tree'
import type { SlotNode } from '../../shared/types'
import type { TreeSlide } from './model'
import { animateMovingImages, matchedBlocks, measureMovingImages } from './magicTransition'

type Props = { slides: TreeSlide[]; start: number; onExit: (slideId: string) => void }

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const effects: Record<string, Keyframe[]> = {
  fade: [{ opacity: 0 }, { opacity: 1 }],
  rise: [
    { opacity: 0, transform: 'translateY(3cqh)' },
    { opacity: 1, transform: 'none' },
  ],
  zoom: [
    { opacity: 0, transform: 'scale(1.06)' },
    { opacity: 1, transform: 'none' },
  ],
  wipe: [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
}

const revealsOf = (slide: TreeSlide) => slotsInOrder(slide.root).filter((s) => s.block?.reveal)

export function Presenter({ slides: all, start, onExit }: Props) {
  const slides = useMemo(() => all.filter((s) => !s.hidden), [all])
  const [index, setIndex] = useState(() => Math.max(0, slides.findIndex((s) => all.indexOf(s) >= start)))
  const [step, setStep] = useState(0)
  const [morph, setMorph] = useState<Map<string, string>>(new Map())
  const [entering, setEntering] = useState<'all' | 'last-reveal' | 'none'>('all')
  const root = useRef<HTMLDivElement>(null)
  const slide = slides[index]
  const reveals = revealsOf(slide)
  const latest = useRef({ index, step, slides })
  latest.current = { index, step, slides }

  const goTo = useCallback((next: number, nextStep: number, direction: 'forward' | 'back') => {
    const { slides, index } = latest.current
    if (!slides[next]) return
    const names = matchedBlocks(slides[index], slides[next])
    const apply = () =>
      flushSync(() => {
        setIndex(next)
        setStep(nextStep)
        setEntering(direction === 'forward' ? 'all' : 'none')
      })
    const theme = getComputedStyle(root.current!.querySelector('.slide')!)
    const kind = theme.getPropertyValue('--transition').trim()
    if (!document.startViewTransition || reducedMotion() || kind === 'none') return apply()
    document.documentElement.dataset.transition = kind
    document.documentElement.dataset.direction = direction
    document.documentElement.style.setProperty('--transition-duration', theme.getPropertyValue('--transition-duration'))
    flushSync(() => setMorph(names))
    const before = measureMovingImages(root.current!)
    let after: typeof before = new Map()
    // The new slide is captured once the update resolves, so wait for its images. Otherwise they pop in mid-move.
    const transition = document.startViewTransition(async () => {
      apply()
      const images = [...root.current!.querySelectorAll('img')]
      await Promise.all(images.map((img) => img.decode().catch(() => {})))
      after = measureMovingImages(root.current!)
    })
    transition.ready.then(() => animateMovingImages(before, after)).catch(() => {})
    transition.finished.finally(() => {
      delete document.documentElement.dataset.transition
      setMorph(new Map())
    })
  }, [])

  const forward = useCallback(() => {
    const { slides, index, step } = latest.current
    if (step < revealsOf(slides[index]).length) {
      setStep(step + 1)
      setEntering('last-reveal')
    } else goTo(index + 1, 0, 'forward')
  }, [goTo])

  const back = useCallback(() => {
    const { slides, index, step } = latest.current
    if (step > 0) {
      setStep(step - 1)
      setEntering('none')
    } else if (index > 0) goTo(index - 1, revealsOf(slides[index - 1]).length, 'back')
  }, [goTo])

  const exit = useCallback(() => {
    const { slides, index } = latest.current
    if (document.fullscreenElement) document.exitFullscreen()
    onExit(slides[index].id)
  }, [onExit])

  useEffect(() => {
    root.current?.requestFullscreen?.().catch(() => {})
    const onFullscreen = () => !document.fullscreenElement && exit()
    const onKey = (e: KeyboardEvent) => {
      const keys: Record<string, () => void> = {
        ArrowRight: forward,
        ArrowDown: forward,
        PageDown: forward,
        ' ': forward,
        Enter: forward,
        ArrowLeft: back,
        ArrowUp: back,
        PageUp: back,
        Backspace: back,
        Home: () => goTo(0, 0, 'back'),
        End: () => goTo(latest.current.slides.length - 1, revealsOf(latest.current.slides.at(-1)!).length, 'back'),
        Escape: exit,
      }
      if (!keys[e.key]) return
      e.preventDefault()
      e.stopPropagation()
      keys[e.key]()
    }
    document.addEventListener('fullscreenchange', onFullscreen)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreen)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [forward, back, goTo, exit])

  // Entrances run after each change of slide or reveal step, using the theme's named effect for each kind of content.
  useLayoutEffect(() => {
    if (entering === 'none' || reducedMotion()) return
    const frame = root.current!.querySelector<HTMLElement>('.slide')!
    const style = getComputedStyle(frame)
    const duration = parseFloat(style.getPropertyValue('--motion-duration')) || 0
    const stagger = parseFloat(style.getPropertyValue('--motion-stagger')) || 0
    const easing = style.getPropertyValue('--motion-ease').trim() || 'ease-out'
    const targets =
      entering === 'last-reveal'
        ? [reveals[step - 1]]
        : slotsInOrder(slide.root).filter((s) => s.block && !s.block.reveal && !morph.has(s.block.id))
    targets.forEach((slot, i) => {
      const el = frame.querySelector<HTMLElement>(`[data-slot-id="${slot.id}"] > :first-child`)
      const effect = effects[style.getPropertyValue(`--enter-${slot.block!.kind}`).trim()]
      if (el && effect) el.animate(effect, { duration, easing, delay: i * stagger, fill: 'backwards' })
    })
  }, [index, step, entering])

  const revealed = new Set(reveals.slice(0, step).map((s) => s.id))
  const renderSlot = (slot: SlotNode) => {
    const name = slot.block && morph.get(slot.block.id)
    const morphClass = slot.block?.kind === 'image' ? 'morph-image' : `morph-text morph-${slot.block?.kind}`
    return (
      <SlotView
        slot={slot}
        editable={false}
        onChange={() => {}}
        className={[slot.block?.reveal && !revealed.has(slot.id) && 'is-held', name && 'is-morphing'].filter(Boolean).join(' ')}
        style={name ? ({ '--morph': name, '--morph-class': morphClass } as CSSProperties) : undefined}
      />
    )
  }


  return createPortal(
    <div ref={root} className="presenter" onClick={forward} onContextMenu={(e) => (e.preventDefault(), back())}>
      <div className="presenter-stage">
        <SlideFrame node={slide.root} variant={slide.variant} renderSlot={renderSlot} />
      </div>
    </div>,
    document.body,
  )
}
