import radioJson from './stations.json'
import tvJson from './tv.json'
import { stationListSchema, type Station } from './stations.schema'

/** A TV channel as a radio entry: same streams, played for their sound at the lowest level. */
export function toTvAudio(channel: Station): Station {
  return {
    id: `${channel.id}-audio`,
    name: channel.name,
    short: channel.short,
    color: channel.color,
    group: 'tvAudio',
    streams: channel.streams.map((s) => ({ ...s, audioOnly: true })),
  }
}

export const tvChannels: Station[] = stationListSchema.parse(tvJson)

/** The hand-written radio stations, without the entries derived from TV. */
export const broadcastRadioStations: Station[] = stationListSchema.parse(radioJson)

/** Everything the radio screen plays: the radio stations, then the sound of every TV channel. */
export const radioStations: Station[] = stationListSchema.parse([
  ...broadcastRadioStations,
  ...tvChannels.filter((c) => c.streams.length > 0).map(toTvAudio),
])
