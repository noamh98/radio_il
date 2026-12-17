import type { Station } from '../data/stations.schema'
import { PlayButton } from './PlayButton'
import { StationBadge } from './StationBadge'
import { getEngine } from '../player/usePlayer'

/** The last station, shown paused after a fresh start. Browsers block autoplay, so the button plays it. */
export function RestoredMiniPlayer({ station }: { station: Station }) {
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
