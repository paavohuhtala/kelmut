/** A pausable stopwatch. Time runs from `startedAt` and adds to what was `banked` before the last pause. */
export type Timer = { startedAt: number | null; banked: number }

export const stoppedTimer: Timer = { startedAt: null, banked: 0 }

export const isRunning = (timer: Timer) => timer.startedAt !== null

/** Never below zero, since the time shown can be read a moment before the timer last started. */
export const elapsed = (timer: Timer, now: number) => Math.max(0, timer.banked + (timer.startedAt === null ? 0 : now - timer.startedAt))

export const startTimer = (timer: Timer, now: number): Timer => (isRunning(timer) ? timer : { ...timer, startedAt: now })

export const pauseTimer = (timer: Timer, now: number): Timer =>
  isRunning(timer) ? { startedAt: null, banked: elapsed(timer, now) } : timer

/** Back to zero. A running timer keeps running from there. */
export const resetTimer = (timer: Timer, now: number): Timer => (isRunning(timer) ? { startedAt: now, banked: 0 } : stoppedTimer)

/** Moving through the slides starts a timer that is at zero, so the time before the first move doesn't count. */
export const startOnMove = (timer: Timer, now: number): Timer => (!isRunning(timer) && timer.banked === 0 ? startTimer(timer, now) : timer)

const twoDigits = (n: number) => String(n).padStart(2, '0')

/** `02:34`, or `01:02:34` past an hour. Fixed digits keep the time from shifting as it counts. */
export function formatDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const rest = `${twoDigits(Math.floor((total % 3600) / 60))}:${twoDigits(total % 60)}`
  return hours ? `${twoDigits(hours)}:${rest}` : rest
}

/** Time left before the target, or how far over it. Counted up, so the target itself reads `00:00 left`. */
export function timeLeft(targetMinutes: number, elapsedMs: number) {
  const left = targetMinutes * 60_000 - elapsedMs
  return left > -1000 ? `${formatDuration(Math.ceil(left / 1000) * 1000)} left` : `${formatDuration(-left)} over`
}

export const slidesLeft = (count: number) => (count === 0 ? 'Last slide' : count === 1 ? '1 slide left' : `${count} slides left`)
