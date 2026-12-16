import { useState, useSyncExternalStore } from 'react'
import { createSleepTimer, remainingMinutes, SLEEP_OPTIONS_MINUTES } from '../player/sleepTimer'
import { getEngine } from '../player/usePlayer'
import { MoonIcon } from './icons'

const sleepTimer = createSleepTimer({
  onEnd: () => getEngine().pause(),
  now: () => Date.now(),
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id),
  setInterval: (fn, ms) => window.setInterval(fn, ms),
  clearInterval: (id) => window.clearInterval(id),
})

/** 52px button. Opens a short list: 15/30/45/60 minutes or off. */
export function SleepTimerButton() {
  const snap = useSyncExternalStore(sleepTimer.subscribe, sleepTimer.getSnapshot)
  const [open, setOpen] = useState(false)
  const choose = (minutes: number | null) => {
    if (minutes === null) sleepTimer.cancel()
    else sleepTimer.start(minutes)
    setOpen(false)
  }
  const item = 'flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-start text-base'
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-13 w-full items-center justify-center gap-2.5 rounded-2xl border border-line bg-surface font-medium"
      >
        <MoonIcon className="text-muted" />
        <span>
          {snap.active ? (
            <>
              טיימר שינה: <span dir="ltr">{remainingMinutes(snap)}</span> דקות
            </>
          ) : (
            'טיימר שינה'
          )}
        </span>
      </button>
      {open && (
        <ul role="group" aria-label="משך הטיימר" className="rounded-2xl border border-line bg-surface p-1">
          {SLEEP_OPTIONS_MINUTES.map((m) => (
            <li key={m}>
              <button type="button" onClick={() => choose(m)} className={item}>
                <span>
                  <span dir="ltr">{m}</span> דקות
                </span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => choose(null)} aria-current={!snap.active ? 'true' : undefined} className={`${item} text-muted`}>
              כבוי
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}
