export const SLEEP_OPTIONS_MINUTES = [15, 30, 45, 60] as const
const TICK_MS = 15000

export type SleepTimerDeps = {
  onEnd: () => void
  now: () => number
  setTimeout: (fn: () => void, ms: number) => number
  clearTimeout: (id: number) => void
  setInterval: (fn: () => void, ms: number) => number
  clearInterval: (id: number) => void
}

export type SleepSnapshot = { active: boolean; remainingMs: number }

const OFF: SleepSnapshot = { active: false, remainingMs: 0 }

export function createSleepTimer(deps: SleepTimerDeps) {
  let snapshot = OFF
  let endsAt = 0
  let endId: number | null = null
  let tickId: number | null = null
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  const clear = () => {
    if (endId !== null) deps.clearTimeout(endId)
    if (tickId !== null) deps.clearInterval(tickId)
    endId = tickId = null
  }
  const tick = () => {
    snapshot = { active: true, remainingMs: Math.max(0, endsAt - deps.now()) }
    emit()
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** Starts (or restarts) the timer. The old one is dropped. */
    start(minutes: number) {
      clear()
      const ms = minutes * 60000
      endsAt = deps.now() + ms
      snapshot = { active: true, remainingMs: ms }
      endId = deps.setTimeout(() => {
        clear()
        snapshot = OFF
        emit()
        deps.onEnd()
      }, ms)
      tickId = deps.setInterval(tick, TICK_MS)
      emit()
    },
    cancel() {
      clear()
      if (snapshot.active) {
        snapshot = OFF
        emit()
      }
    },
  }
}

/** Whole minutes left, rounded up so it never shows 0 while still running. */
export function remainingMinutes(snapshot: SleepSnapshot): number {
  return Math.max(1, Math.ceil(snapshot.remainingMs / 60000))
}
