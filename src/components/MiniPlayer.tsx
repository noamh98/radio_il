import { getEngine, usePlayer } from '../player/usePlayer'
import { PlayButton } from './PlayButton'
import { SleepTimerButton } from './SleepTimerButton'
import { StationBadge } from './StationBadge'
import { StatusChip } from './StatusChip'

/** Bottom bar while a station is selected. The name opens the full player; the button is separate. */
export function MiniPlayer() {
  const { state, station } = usePlayer()
  if (!station) return null
  return (
    <div className="sticky bottom-0 bg-ground px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex min-h-17 items-center gap-3 rounded-[18px] border border-line-strong bg-surface-raised px-3 py-2">
        <a href="#/now" className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl" aria-label={`פתח את הנגן של ${station.name}`}>
          <StationBadge station={station} size="md" />
          <div className="min-w-0">
            <div className="truncate text-base font-bold">{station.name}</div>
            <StatusChip state={state} compact />
          </div>
        </a>
        <SleepTimerButton compact />
        <PlayButton state={state} stationName={station.name} onClick={() => getEngine().toggle()} />
      </div>
    </div>
  )
}
