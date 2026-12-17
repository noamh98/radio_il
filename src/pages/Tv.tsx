import { useEffect, useRef, useState } from 'react'
import { tvChannels } from '../data'
import { tvCategories, tvCategoryLabels, type Station } from '../data/stations.schema'
import { ExternalIcon, PlayIcon } from '../components/icons'
import { Tabs } from '../components/Tabs'
import { CheckLink } from '../components/CheckLink'
import { Alert } from '../components/Alert'
import { SleepTimerButton } from '../components/SleepTimerButton'
import { TvPlayer } from '../components/TvPlayer'
import { sleepTimer } from '../player/sleepTimerInstance'
import { useMeteredConnection } from '../player/useMeteredConnection'
import { toSections } from '../state/sections'
import { scrollTopFor, stuckTopHeight } from './tvScroll'

const sections = toSections(tvChannels, tvCategories, (c) => c.category)

function ChannelBadge({ channel }: { channel: Station }) {
  return (
    <div
      aria-hidden="true"
      dir="auto"
      className={`flex size-13 shrink-0 items-center justify-center rounded-[14px] font-bold text-ground ${channel.short.length > 3 ? 'text-[13px]' : 'text-lg'}`}
      style={{ backgroundColor: channel.color }}
    >
      {channel.short}
    </div>
  )
}

export default function Tv() {
  const [selected, setSelected] = useState<Station | null>(null)
  const [failed, setFailed] = useState(false)
  const playerRef = useRef<HTMLDivElement>(null)
  const metered = useMeteredConnection()

  function choose(c: Station) {
    // Same channel again: the player stays as it is (no reload), the page only scrolls to it.
    if (selected?.id !== c.id) {
      // The old channel's failure must not flash on the new row.
      setFailed(false)
      setSelected(c)
    }
    const box = playerRef.current
    if (!box) return
    const top = scrollTopFor(box.getBoundingClientRect().top, window.scrollY, stuckTopHeight() + 8)
    if (top === window.scrollY) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top, behavior: calm ? 'auto' : 'smooth' })
  }
  // End of the sleep timer closes the TV: a paused hls.js keeps loading the live list (D-3).
  useEffect(() => sleepTimer.onSleepEnd(() => setSelected(null)), [])

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="px-4 pt-5 pb-3">
        <h1 className="text-[26px] font-bold">טלוויזיה</h1>
        <Tabs active="tv" />
      </header>

      <main className="flex-1 px-4 pb-8">
        {metered && (
          <div className="mb-3">
            <Alert>אתה ברשת סלולרית. טלוויזיה צורכת הרבה נתונים.</Alert>
          </div>
        )}
        <div ref={playerRef}>
          <TvPlayer key={selected?.id} channel={selected} onClose={() => { setFailed(false); setSelected(null) }} onFailedChange={setFailed} />
        </div>
        {selected && (
          <div className="pt-3">
            <SleepTimerButton />
          </div>
        )}

        {sections.map(({ key, items }) => (
          <section key={key} aria-labelledby={`category-${key}`}>
            <h2 id={`category-${key}`} className="flex items-baseline gap-2 pt-5 pb-2 text-[13px] font-bold text-muted">
              {tvCategoryLabels[key]}
              <span dir="ltr" className="font-normal">{items.length}</span>
            </h2>
            <ul className="flex flex-col gap-2.5">
              {items.map((c) => {
            const hasStream = c.streams.length > 0
            const on = selected?.id === c.id
            return (
              <li
                key={c.id}
                className={`rounded-2xl border bg-surface ${on ? 'border-accent' : 'border-line'}`}
              >
                {hasStream ? (
                  <button
                    type="button"
                    onClick={() => choose(c)}
                    aria-label={`צפייה ב${c.name}`}
                    aria-current={on ? 'true' : undefined}
                    className="flex min-h-18 w-full items-center gap-3 rounded-2xl px-3 py-2 text-start"
                  >
                    <ChannelBadge channel={c} />
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-bold">{c.name}</div>
                      {on && failed ? (
                        <div className="text-[13px] font-medium text-warn">לא זמין עכשיו</div>
                      ) : on ? (
                        <div className="text-[13px] font-medium text-live">מנגן עכשיו</div>
                      ) : (
                        <div className="text-[13px] text-muted">שידור חי</div>
                      )}
                    </div>
                    {!on && (
                      <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
                        <PlayIcon />
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="flex min-h-18 items-center gap-3 px-3 py-2">
                    <ChannelBadge channel={c} />
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-bold">{c.name}</div>
                      <div className="text-[13px] text-muted">אין שידור פתוח לנגן חיצוני</div>
                    </div>
                    <a
                      href={c.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-warn-line px-3.5 text-sm font-medium text-warn"
                    >
                      באתר הרשמי
                      <ExternalIcon />
                    </a>
                  </div>
                )}
              </li>
            )
          })}
            </ul>
          </section>
        ))}
        <CheckLink set="tv" />
      </main>
    </div>
  )
}
