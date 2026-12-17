import type { Station } from '../data/stations.schema'
import type { PlayerState } from './engine'
import type { AudioPath } from './audioRendition'

/** Megabytes per hour at a bitrate, rounded to 10. Null when the bitrate is not known. */
export function mbPerHourRounded(bitrate: number | null | undefined): number | null {
  if (!bitrate || !Number.isFinite(bitrate) || bitrate <= 0) return null
  return Math.max(10, Math.round((bitrate * 3600) / 8 / 1e6 / 10) * 10)
}

/** The part of `navigator.connection` that the warning reads. Many browsers do not have it. */
export type ConnectionLike = { type?: string; saveData?: boolean }

export function isMeteredConnection(connection: ConnectionLike | null | undefined): boolean {
  return connection?.type === 'cellular' || connection?.saveData === true
}

function isLoadingData(state: PlayerState): boolean {
  return state === 'playing' || state === 'loading' || state === 'reconnecting'
}

/** The sound of a TV channel is on its way over a cellular or data-saving connection (`isMeteredConnection`). */
export function shouldWarnCellular(
  station: Pick<Station, 'group'> | null,
  state: PlayerState,
  metered: boolean,
  path?: AudioPath | null,
  warming?: boolean,
): boolean {
  return !warming && path !== 'direct' && station?.group === 'tvAudio' && isLoadingData(state) && metered
}

/** The data-cost line is for the sound of a TV channel only, while data flows. */
export function showsDataCost(station: Pick<Station, 'group'> | null, state: PlayerState, warming?: boolean): boolean {
  return !warming && station?.group === 'tvAudio' && isLoadingData(state)
}
