import { useState } from 'react'
import { tvChannels } from '../data'
import { tvCategories, tvCategoryLabels, type Station } from '../data/stations.schema'
import { ExternalIcon, PlayIcon } from '../components/icons'
import { Tabs } from '../components/Tabs'
import { TvPlayer } from '../components/TvPlayer'
import { toSections } from '../state/sections'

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

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="px-4 pt-5 pb-3">
        <h1 className="text-[26px] font-bold">טלוויזיה</h1>
        <Tabs active="tv" />
      </header>

      <main className="flex-1 px-4 pb-8">
        <TvPlayer key={selected?.id} channel={selected} onClose={() => setSelected(null)} />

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
                className={`flex min-h-18 items-center gap-3 rounded-2xl border bg-surface px-3 py-2 ${on ? 'border-accent' : 'border-line'}`}
              >
                <ChannelBadge channel={c} />
                <div className="min-w-0 flex-1">
                  <div className="text-base font-bold">{c.name}</div>
                  <div className="text-[13px] text-muted">{hasStream ? 'שידור חי' : 'אין שידור פתוח לנגן חיצוני'}</div>
                </div>
                {hasStream ? (
                  <button
                    type="button"
                    onClick={() => setSelected(c)}
                    aria-label={`צפייה ב${c.name}`}
                    aria-current={on ? 'true' : undefined}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"
                  >
                    <PlayIcon />
                  </button>
                ) : (
                  <a
                    href={c.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-warn-line px-3.5 text-sm font-medium text-warn"
                  >
                    באתר הרשמי
                    <ExternalIcon />
                  </a>
                )}
              </li>
            )
          })}
            </ul>
          </section>
        ))}
      </main>
    </div>
  )
}
