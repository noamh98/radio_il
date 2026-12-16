import { useEffect, useState } from 'react'
import { radioStations } from '../data'
import { groupLabels, radioGroupOrder, type Station } from '../data/stations.schema'
import { ChevronDownIcon, SearchIcon } from '../components/icons'
import { MiniPlayer } from '../components/MiniPlayer'
import { VersionTag } from '../components/VersionTag'
import { PlayButton } from '../components/PlayButton'
import { StarButton } from '../components/StarButton'
import { Tabs } from '../components/Tabs'
import { StationBadge } from '../components/StationBadge'
import { getEngine, usePlayer } from '../player/usePlayer'
import { prefsStore, recentToShow, usePrefs } from '../state/prefs'
import { filterStations } from '../state/search'
import { isSectionOpen, toggleSection, toSections } from '../state/sections'

/** The last station, shown paused after a fresh start. Browsers block autoplay, so the button plays it. */
function RestoredMiniPlayer({ station }: { station: Station }) {
  return (
    <div className="sticky bottom-0 bg-ground px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex min-h-17 items-center gap-3 rounded-[18px] border border-line-strong bg-surface-raised px-3 py-2">
        <div className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
          <StationBadge station={station} size="md" />
          <div className="min-w-0">
            <div className="truncate text-base font-bold">{station.name}</div>
            <span className="text-[13px] text-muted">בהשהיה</span>
          </div>
        </div>
        <PlayButton state="paused" stationName={station.name} onClick={() => getEngine().play(station)} />
      </div>
    </div>
  )
}

export default function Home() {
  const { station: current } = usePlayer()
  const prefs = usePrefs()
  const { favorites, lastStationId } = prefs
  const [query, setQuery] = useState('')
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set())

  useEffect(() => {
    if (current) prefsStore.setLastStation(current.id)
  }, [current])

  const searching = query.trim() !== ''
  const sections = toSections(filterStations(radioStations, query), radioGroupOrder, (s) => s.group)
  const favoriteStations = favorites.flatMap((id) => radioStations.find((s) => s.id === id) ?? [])
  const recentStations = recentToShow(prefs).flatMap((id) => radioStations.find((s) => s.id === id) ?? [])
  const lastStation = lastStationId ? radioStations.find((s) => s.id === lastStationId) : undefined

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="px-4 pt-5 pb-3">
        <h1 className="text-[26px] font-bold">רדיו ישראלי</h1>
        <Tabs active="radio" />
      </header>

      <main className="flex-1 px-4">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חיפוש תחנה"
            aria-label="חיפוש תחנה"
            enterKeyHint="search"
            autoComplete="off"
            className="h-12 w-full rounded-[14px] border border-line bg-surface ps-11 pe-3.5 text-base text-ink placeholder:text-muted"
          />
        </div>

        {!searching && recentStations.length > 0 && (
          <section className="mt-5" aria-labelledby="recent-title">
            <h2 id="recent-title" className="text-sm font-medium text-muted">האזנת לאחרונה</h2>
            <ul className="mt-2 grid grid-cols-2 gap-2.5">
              {recentStations.map((s) => {
                const selected = current?.id === s.id
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => getEngine().play(s)}
                      aria-current={selected ? 'true' : undefined}
                      className={`flex min-h-16 w-full items-center gap-2.5 rounded-2xl border bg-surface px-3 py-2 text-start ${selected ? 'border-accent' : 'border-line'}`}
                    >
                      <StationBadge station={s} />
                      <span className="min-w-0 flex-1 text-[15px] leading-tight font-medium">{s.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {!searching && favoriteStations.length > 0 && (
          <section className="mt-5" aria-labelledby="favorites-title">
            <h2 id="favorites-title" className="text-sm font-medium text-muted">מועדפים</h2>
            <ul className="mt-2 grid grid-cols-2 gap-2.5">
              {favoriteStations.map((s) => {
                const selected = current?.id === s.id
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => getEngine().play(s)}
                      aria-current={selected ? 'true' : undefined}
                      className={`flex min-h-16 w-full items-center gap-2.5 rounded-2xl border bg-surface px-3 py-2 text-start ${selected ? 'border-accent' : 'border-line'}`}
                    >
                      <StationBadge station={s} />
                      <span className="min-w-0 flex-1 text-[15px] leading-tight font-medium">{s.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <section className="mt-5" aria-labelledby="all-title">
          <h2 id="all-title" className="text-sm font-medium text-muted">כל התחנות</h2>
          {sections.length === 0 ? (
            <p className="py-6 text-center text-muted">לא נמצאה תחנה</p>
          ) : (
            sections.map(({ key, items }) => {
              const open = isSectionOpen(key, searching, toggled)
              return (
              <section key={key} aria-labelledby={`group-${key}`}>
                <h3 id={`group-${key}`} className="pt-3 pb-1 text-[13px] font-bold text-muted">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`group-list-${key}`}
                    onClick={() => setToggled((t) => toggleSection(t, key))}
                    className="flex min-h-11 w-full items-center gap-2 text-start"
                  >
                    {groupLabels[key]}
                    <span dir="ltr" className="font-normal">{items.length}</span>
                    <ChevronDownIcon size={18} className={`ms-auto ${open ? 'rotate-180' : ''}`} />
                  </button>
                </h3>
                <ul id={`group-list-${key}`} hidden={!open}>
                  {items.map((s) => {
                    const selected = current?.id === s.id
                    return (
                      <li key={s.id} className="flex items-center border-b border-line-soft">
                        <button
                          type="button"
                          onClick={() => getEngine().play(s)}
                          aria-current={selected ? 'true' : undefined}
                          className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 text-start"
                        >
                          <StationBadge station={s} />
                          <div className="min-w-0 flex-1">
                            <div className={`text-base font-medium ${selected ? 'text-accent' : ''}`}>{s.name}</div>
                            <div className="text-[13px] text-muted">{groupLabels[s.group]}</div>
                          </div>
                        </button>
                        <StarButton favorite={favorites.includes(s.id)} stationName={s.name} onToggle={() => prefsStore.toggleFavorite(s.id)} />
                      </li>
                    )
                  })}
                </ul>
              </section>
              )
            })
          )}
        </section>

        <p className="py-6 text-center">
          <a href="#/check" className="inline-flex min-h-11 items-center px-3 text-sm text-muted underline">
            בדיקת שידורים
          </a>
        </p>
        <VersionTag />
        <div className="h-4" aria-hidden="true" />
      </main>

      {current ? <MiniPlayer /> : lastStation && <RestoredMiniPlayer station={lastStation} />}
    </div>
  )
}
