import type { Station, Stream } from '../data/stations.schema'

/** The three separate checks. Each one runs only its own streams. */
export const checkSets = ['radio', 'tv', 'tv-audio'] as const
export type CheckSet = (typeof checkSets)[number]

export const checkSetLabels: Record<CheckSet, string> = {
  radio: 'רדיו',
  tv: 'טלוויזיה',
  'tv-audio': 'טלוויזיה כשמע',
}

/** How a stream is played during the check. */
export type ProbeMode =
  /** A muted video element: the browser's own player, then hls.js with its automatic level. */
  | 'video'
  /** The radio engine's way: an audio element, hls.js forced, the cheapest level only. */
  | 'audio-lowest'

export const probeModeOf: Record<CheckSet, ProbeMode> = {
  radio: 'video',
  tv: 'video',
  'tv-audio': 'audio-lowest',
}

export type Target = { station: Station; stream: Stream }

/**
 * The streams of one check.
 * radio = the hand-written radio stations, tv = the TV channels,
 * tv-audio = the radio entries derived from the TV channels.
 */
export function targetsFor(set: CheckSet, radioList: readonly Station[], tvList: readonly Station[]): Target[] {
  const stations =
    set === 'radio' ? radioList.filter((s) => s.group !== 'tvAudio')
    : set === 'tv' ? tvList
    : radioList.filter((s) => s.group === 'tvAudio')
  return stations.flatMap((station) => station.streams.map((stream) => ({ station, stream })))
}

/** True for `#/check` and `#/check?…`, false for anything else (`#/checkx`). */
export function isCheckRoute(hash: string): boolean {
  return hash === '#/check' || hash.startsWith('#/check?')
}

/** The set named by `?set=` in the hash. Missing or unknown: radio. */
export function setFromHash(hash: string): CheckSet {
  const query = hash.split('?')[1] ?? ''
  const value = new URLSearchParams(query).get('set')
  return checkSets.find((s) => s === value) ?? 'radio'
}

/** The screen the back link of a check returns to. */
export function backHrefFor(set: CheckSet): string {
  return set === 'radio' ? '#/' : set === 'tv' ? '#/tv' : '#/tvaudio'
}
