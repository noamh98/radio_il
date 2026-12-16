import type { Station } from '../data/stations.schema'

/** The station before or after `current` in `list`, wrapping around at both ends. */
export function neighbor(list: Station[], current: Station, step: 1 | -1): Station {
  const i = list.findIndex((s) => s.id === current.id)
  if (i === -1) return list[0]
  return list[(i + step + list.length) % list.length]
}
