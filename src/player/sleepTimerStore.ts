import { createSleepTimer, type SleepTimerDeps } from './sleepTimer'

/**
 * The one sleep timer for the whole app. At the end it calls `onEnd` (pauses the radio) and then
 * every `onSleepEnd` listener (the TV page closes its player). Pure: no browser objects.
 */
export function createSleepTimerStore(deps: SleepTimerDeps) {
  const endListeners = new Set<() => void>()
  const timer = createSleepTimer({
    ...deps,
    onEnd: () => {
      deps.onEnd()
      for (const l of [...endListeners]) l()
    },
  })
  return {
    ...timer,
    /** Calls `listener` when the timer runs out. Returns the remover. */
    onSleepEnd(listener: () => void) {
      endListeners.add(listener)
      return () => {
        endListeners.delete(listener)
      }
    },
  }
}
