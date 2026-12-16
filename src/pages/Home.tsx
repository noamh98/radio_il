import { radioStations } from '../data'
import { groupLabels } from '../data/stations.schema'
import { MiniPlayer } from '../components/MiniPlayer'
import { StationBadge } from '../components/StationBadge'
import { getEngine, usePlayer } from '../player/usePlayer'

export default function Home() {
  const { station: current } = usePlayer()
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="px-4 pt-5 pb-3">
        <h1 className="text-[26px] font-bold">רדיו ישראלי</h1>
      </header>

      <main className="flex-1 px-4">
        <h2 className="text-sm font-medium text-muted">כל התחנות</h2>
        <ul className="mt-1">
          {radioStations.map((s) => {
            const selected = current?.id === s.id
            return (
              <li key={s.id} className="border-b border-line-soft">
                <button
                  type="button"
                  onClick={() => getEngine().play(s)}
                  aria-current={selected ? 'true' : undefined}
                  className="flex min-h-15 w-full items-center gap-3 py-2 text-start"
                >
                  <StationBadge station={s} />
                  <div className="min-w-0 flex-1">
                    <div className={`text-base font-medium ${selected ? 'text-accent' : ''}`}>{s.name}</div>
                    <div className="text-[13px] text-muted">{groupLabels[s.group]}</div>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="py-6 text-center">
          <a href="#/check" className="inline-flex min-h-11 items-center px-3 text-sm text-muted underline">
            בדיקת שידורים
          </a>
        </p>
      </main>

      <MiniPlayer />
    </div>
  )
}
