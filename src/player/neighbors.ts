import { broadcastRadioStations, tvAudioStations } from '../data'
import type { Station } from '../data/stations.schema'
import { orderStations } from '../state/prefs'

/** The station before or after `current` in `list`, wrapping around at both ends. */
export function neighbor(list: Station[], current: Station, step: 1 | -1): Station {
  const i = list.findIndex((s) => s.id === current.id)
  if (i === -1) return list[0]
  return list[(i + step + list.length) % list.length]
}

/** The list that prev/next steps through: TV-audio stays in its own tab, radio never enters it. */
export function tabListFor(station: Pick<Station, 'group'>, favorites: string[]): Station[] {
  return station.group === 'tvAudio' ? tvAudioStations : orderStations(broadcastRadioStations, favorites)
}
