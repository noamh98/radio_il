import { createSleepTimerStore } from './sleepTimerStore'
import { getEngine } from './usePlayer'

/** The single app-wide sleep timer. The end pauses the radio engine. */
export const sleepTimer = createSleepTimerStore({
  onEnd: () => getEngine().pause(),
  now: () => Date.now(),
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id),
  setInterval: (fn, ms) => window.setInterval(fn, ms),
  clearInterval: (id) => window.clearInterval(id),
})
