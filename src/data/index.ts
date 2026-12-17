import radioJson from './stations.json'
import tvJson from './tv.json'
import { scAudioUrl } from './scAudio'
import { stationListSchema, type Station } from './stations.schema'

/** The TV channels whose sound is a radio entry (tab "טלוויזיה כשמע"), in screen order. */
export const TV_AUDIO_IDS = [
  'kan-11', 'keshet-12', 'reshet-13', 'now-14', 'i24-he', 'knesset', 'channel-16', 'economy-10', 'hidabroot',
] as const

/**
 * A TV channel as a radio entry: the plain audio stream first when the channel has a Redge one,
 * then every stream of the channel played for its sound at the lowest level.
 */
export function toTvAudio(channel: Station): Station {
  return {
    id: `${channel.id}-audio`,
    name: channel.name,
    short: channel.short,
    color: channel.color,
    group: 'tvAudio',
    streams: [...scStreams(channel), ...channel.streams.map((s) => ({ ...s, audioOnly: true }))],
  }
}

function scStreams(channel: Station): Station['streams'] {
  for (const s of channel.streams) {
    const url = s.format === 'hls' ? scAudioUrl(s.url) : null
    if (url) return [{ url, format: 'aac' }]
  }
  return []
}

export const tvChannels: Station[] = stationListSchema.parse(tvJson)

/** The hand-written radio stations, without the entries derived from TV. */
export const broadcastRadioStations: Station[] = stationListSchema.parse(radioJson)

/** The sound of the 9 chosen TV channels, in `TV_AUDIO_IDS` order. */
export const tvAudioStations: Station[] = stationListSchema.parse(
  TV_AUDIO_IDS.flatMap((id) => {
    const channel = tvChannels.find((c) => c.id === id && c.streams.length > 0)
    return channel ? [toTvAudio(channel)] : []
  }),
)

/**
 * TV-as-audio stations that start on HLS and switch silently to their plain-audio (sc) stream once the
 * cold sc server is warm (owner decision, 17.12.2026). Reshet 13 and economy 10 stay cold: warming is unreliable there.
 */
export const WARM_SWITCH_IDS: readonly string[] = ['keshet-12-audio', 'now-14-audio', 'knesset-audio', 'channel-16-audio']

/** Everything the radio engine plays: the radio stations, then the sound of the chosen TV channels. */
export const radioStations: Station[] = stationListSchema.parse([...broadcastRadioStations, ...tvAudioStations])
