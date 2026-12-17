import { useEffect } from 'react'
import { radioStations } from '../data'
import { groupLabels } from '../data/stations.schema'
import { Alert } from '../components/Alert'
import { ChevronDownIcon, NextIcon, PrevIcon } from '../components/icons'
import { PlayButton } from '../components/PlayButton'
import { SleepTimerButton } from '../components/SleepTimerButton'
import { StarButton } from '../components/StarButton'
import { StationBadge } from '../components/StationBadge'
import { StatusChip } from '../components/StatusChip'
import { mbPerHourRounded, shouldWarnCellular, showsDataCost } from '../player/dataCost'
import { neighbor, tabListFor } from '../player/neighbors'
import { useMeteredConnection } from '../player/useMeteredConnection'
import { getEngine, useAudioInfo, usePlayer } from '../player/usePlayer'
import { lastStationFor, prefsStore, usePrefs } from '../state/prefs'

export default function NowPlaying() {
  const { state: engineState, station: engineStation } = usePlayer()
  const prefs = usePrefs()
  const { favorites } = prefs
  const audioInfo = useAudioInfo()
  const metered = useMeteredConnection()
  const stationId = engineStation?.id
  useEffect(() => {
    if (stationId) prefsStore.setLastStation(stationId)
  }, [stationId])

  // A fresh start has no engine station: show the saved one, paused. The button starts it.
  const station = engineStation ?? lastStationFor(prefs, radioStations)
  const state = engineStation ? engineState : 'paused'

  if (!station) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-muted">לא נבחרה תחנה.</p>
        <a href="#/" className="flex min-h-13 items-center rounded-2xl bg-accent px-6 font-semibold text-on-accent">
          לרשימת התחנות
        </a>
      </main>
    )
  }

  const engine = getEngine()
  const dataCost = showsDataCost(station, state, audioInfo?.warming) ? mbPerHourRounded(audioInfo?.bitrate) : null
  const go = (step: 1 | -1) => engine.play(neighbor(tabListFor(station, favorites), station, step))

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="flex items-center justify-between p-4">
        <a href={station.group === 'tvAudio' ? '#/tvaudio' : '#/'} aria-label="חזרה לרשימת התחנות" className="flex size-11 items-center justify-center rounded-xl bg-surface">
          <ChevronDownIcon />
        </a>
        <span className="text-sm text-muted">{engineStation ? 'מתנגן עכשיו' : 'התחנה האחרונה'}</span>
        <StarButton favorite={favorites.includes(station.id)} stationName={station.name} onToggle={() => prefsStore.toggleFavorite(station.id)} />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6">
        <StationBadge station={station} size="lg" />
        <div className="text-center">
          <h1 className="text-[30px] font-bold">{station.name}</h1>
          <p className="mt-1.5 text-[15px] text-muted">{groupLabels[station.group]}</p>
        </div>
        <div aria-live="polite">
          <StatusChip state={state} />
        </div>
        {dataCost !== null && (
          <p className="text-center text-sm text-muted">
            צריכת נתונים: כ-<span dir="ltr">{dataCost}</span> מגה-בייט לשעה
            {audioInfo?.path === 'audio-rendition' && ' · שמע בלבד'}
          </p>
        )}
        {audioInfo?.warming && <p className="text-center text-sm text-muted">עובר לשמע בלבד…</p>}
        {audioInfo?.path === 'direct' && <p className="text-center text-sm text-muted">שמע בלבד</p>}
      </main>

      <footer className="flex flex-col gap-5 px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div dir="ltr" className="flex items-center justify-center gap-7">
          <button type="button" onClick={() => go(-1)} aria-label="התחנה הקודמת"
            className="flex size-14 items-center justify-center rounded-full border border-line bg-surface">
            <PrevIcon />
          </button>
          <PlayButton state={state} stationName={station.name} onClick={() => (engineStation ? engine.toggle() : engine.play(station))} size="lg" />
          <button type="button" onClick={() => go(1)} aria-label="התחנה הבאה"
            className="flex size-14 items-center justify-center rounded-full border border-line bg-surface">
            <NextIcon />
          </button>
        </div>

        <SleepTimerButton />

        {shouldWarnCellular(station, state, metered, audioInfo?.path, audioInfo?.warming) && (
          <Alert>אתה ברשת סלולרית. שמע של ערוץ טלוויזיה צורך הרבה נתונים.</Alert>
        )}
        {state === 'reconnecting' && <Alert>החיבור נקטע. מנסה להתחבר שוב.</Alert>}
        {state === 'failed' && (
          <Alert
            action={
              <button type="button" onClick={() => engine.resume()}
                className="min-h-11 self-start rounded-xl border border-warn-line px-4 font-medium">
                נסה שוב
              </button>
            }
          >
            השידור של התחנה לא זמין עכשיו.
          </Alert>
        )}
      </footer>
    </div>
  )
}
