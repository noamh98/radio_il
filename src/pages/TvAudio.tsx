import { useEffect } from 'react'
import { radioStations, tvAudioStations } from '../data'
import { MiniPlayer } from '../components/MiniPlayer'
import { RestoredMiniPlayer } from '../components/RestoredMiniPlayer'
import { StarButton } from '../components/StarButton'
import { StationBadge } from '../components/StationBadge'
import { Tabs } from '../components/Tabs'
import { CheckLink } from '../components/CheckLink'
import { getEngine, usePlayer } from '../player/usePlayer'
import { prefsStore, usePrefs } from '../state/prefs'

export default function TvAudio() {
  const { station: current } = usePlayer()
  const { favorites, lastStationId } = usePrefs()

  useEffect(() => {
    if (current) prefsStore.setLastStation(current.id)
  }, [current])

  const lastStation = lastStationId ? radioStations.find((s) => s.id === lastStationId) : undefined

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="px-4 pt-5 pb-3">
        <h1 className="text-[26px] font-bold">טלוויזיה כשמע</h1>
        <Tabs active="tvaudio" />
      </header>

      <main className="flex-1 px-4">
        <ul>
          {tvAudioStations.map((s) => {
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
                  <div className={`min-w-0 flex-1 text-base font-medium ${selected ? 'text-accent' : ''}`}>{s.name}</div>
                </button>
                <StarButton favorite={favorites.includes(s.id)} stationName={s.name} onToggle={() => prefsStore.toggleFavorite(s.id)} />
              </li>
            )
          })}
        </ul>
        <CheckLink set="tv-audio" />
        <div className="h-4" aria-hidden="true" />
      </main>

      {current ? <MiniPlayer /> : lastStation && <RestoredMiniPlayer station={lastStation} />}
    </div>
  )
}
