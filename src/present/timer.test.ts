import { describe, expect, it } from 'vitest'
import {
  elapsed,
  formatDuration,
  isRunning,
  pauseTimer,
  resetTimer,
  slidesLeft,
  startOnMove,
  startTimer,
  stoppedTimer,
  timeLeft,
} from './timer'

describe('the presenting timer', () => {
  it('counts only while running', () => {
    const started = startTimer(stoppedTimer, 1000)
    const paused = pauseTimer(started, 4000)
    expect(elapsed(paused, 9000)).toBe(3000)
    expect(elapsed(startTimer(paused, 10_000), 12_000)).toBe(5000)
  })

  it('starts on a move only from zero', () => {
    expect(isRunning(startOnMove(stoppedTimer, 0))).toBe(true)
    const paused = pauseTimer(startTimer(stoppedTimer, 0), 5000)
    expect(startOnMove(paused, 6000)).toBe(paused)
  })

  it('never reads below zero, even just before it started', () => {
    expect(elapsed(startTimer(stoppedTimer, 5000), 4200)).toBe(0)
  })

  it('resets to zero, and keeps running if it was', () => {
    expect(resetTimer(pauseTimer(startTimer(stoppedTimer, 0), 5000), 6000)).toEqual(stoppedTimer)
    const running = resetTimer(startTimer(stoppedTimer, 0), 6000)
    expect(elapsed(running, 7000)).toBe(1000)
  })
})

describe('timer text', () => {
  it('shows hours only past an hour', () => {
    expect(formatDuration(0)).toBe('00:00')
    expect(formatDuration(154_900)).toBe('02:34')
    expect(formatDuration(3_754_000)).toBe('01:02:34')
  })

  it('counts down to the target, then up past it', () => {
    expect(timeLeft(20, 0)).toBe('20:00 left')
    expect(timeLeft(20, 754_500)).toBe('07:26 left')
    expect(timeLeft(1, 60_000)).toBe('00:00 left')
    expect(timeLeft(1, 195_000)).toBe('02:15 over')
  })

  it('counts the slides left', () => {
    expect(slidesLeft(0)).toBe('Last slide')
    expect(slidesLeft(1)).toBe('1 slide left')
    expect(slidesLeft(4)).toBe('4 slides left')
  })
})
