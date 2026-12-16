import { useState, useSyncExternalStore } from 'react'
import { remainingMinutes, SLEEP_OPTIONS_MINUTES } from '../player/sleepTimer'
import { sleepTimer } from '../player/sleepTimerInstance'
import { MoonIcon } from './icons'

/**
 * 52px button (`compact`: 44px icon with the minutes beside it). Opens a short list: 15/30/45/60 minutes or off.
 * `above` (and `compact`) open the list over the button instead of below it.
 */
export function SleepTimerButton({ compact = false, above = false }: { compact?: boolean; above?: boolean } = {}) {
  const snap = useSyncExternalStore(sleepTimer.subscribe, sleepTimer.getSnapshot)
  const [open, setOpen] = useState(false)
  const choose = (minutes: number | null) => {
    if (minutes === null) sleepTimer.cancel()
    else sleepTimer.start(minutes)
    setOpen(false)
  }
  const item = 'flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-start text-base'
  return (
    <div className={above || compact ? 'relative' : 'flex flex-col gap-2'}>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={snap.active ? `טיימר שינה, נשארו ${remainingMinutes(snap)} דקות` : 'טיימר שינה'}
          className="flex h-11 min-w-11 items-center justify-center gap-1 rounded-full border border-line bg-surface px-2"
        >
          <MoonIcon className={snap.active ? 'text-accent' : 'text-muted'} />
          {snap.active && (
            <span dir="ltr" className="text-[13px] font-medium">
              {remainingMinutes(snap)}
            </span>
          )}
        </button>
      ) : (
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
      )}
      {open && (
        <ul role="group" aria-label="משך הטיימר" className={`rounded-2xl border border-line bg-surface p-1 ${above || compact ? (compact ? 'absolute bottom-full end-0 z-10 mb-2 w-44 shadow-lg' : 'absolute inset-x-0 bottom-full z-10 mb-2 shadow-lg') : ''}`}>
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
