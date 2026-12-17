import type { CheckSet } from './sets'

export type Outcome = { ok: boolean; ms: number | null; error?: string }

/** The hls.js level that the audio-only check held the stream on. */
export type LevelInfo = {
  /** Index of the chosen level in the manifest. */
  index: number
  /** Number of levels in the manifest. */
  count: number
  /** Picture height. Null for a level with no picture. */
  height: number | null
  /** Bits per second, as the manifest declares. */
  bitrate: number
  /** Null when the manifest gives no codecs: unknown, not audio-only. */
  hasVideo: boolean | null
  /** The highest level that a fragment was really loaded from. Null when none loaded. */
  maxLoaded: number | null
}

/** Audio-only check: where the sound came from. */
export type AudioProbe = {
  /** rendition = a separate audio track played alone. muxed = the sound inside the cheapest video level.
   * sc = a plain (Shoutcast-style) audio stream played by the browser's own audio element. */
  path: 'rendition' | 'muxed' | 'sc'
  /** Bits per second in use. Null when not known. */
  bitrate: number | null
  /** Set when a separate audio track exists but did not play, so the check went back to muxed. */
  renditionError?: string
}

export type ProbeResult = {
  stationId: string
  stationName: string
  url: string
  format: 'mp3' | 'aac' | 'hls'
  httpStatus: number | null
  contentType: string | null
  /** ok = the server allows cross-origin reads. blocked = CORS refusal or network failure. */
  cors: 'ok' | 'blocked'
  /** Playback with the browser's own media element. Null when the check does not use it. */
  native: Outcome | null
  /** Playback through hls.js. Null for a stream that is not HLS. */
  hlsjs: Outcome | null
  /** Audio-only check: the level in use. Null when the manifest never arrived. */
  level?: LevelInfo | null
  /** Audio-only check: the audio path in use. */
  audio?: AudioProbe
  /** Plain-audio (sc) check: the warm-up request, and a second playback right after the first. */
  warm?: { fetch: Outcome; again: Outcome }
}

export type Verdict = 'plays' | 'fails'

/** A stream is usable when at least one playback path produced sound. */
export function verdictOf(r: ProbeResult): Verdict {
  return r.native?.ok || r.hlsjs?.ok ? 'plays' : 'fails'
}

export function countPlaying(results: ProbeResult[]): number {
  return results.filter((r) => verdictOf(r) === 'plays').length
}

/** Megabytes per hour at a given bitrate. One decimal. */
export function mbPerHour(bitrate: number): number {
  return Math.round((bitrate * 3600) / 8 / 1e6 * 10) / 10
}

/** Short ASCII description of a level: `level=0/4 240p 350kbps ~158MB/h loaded<=0`. */
export function levelText(level: LevelInfo | null | undefined): string {
  if (!level) return 'level=?'
  const picture = level.hasVideo === null ? 'unknown' : level.hasVideo ? `${level.height ?? '?'}p` : 'audio-only'
  const loaded = level.maxLoaded === null ? 'loaded=none' : `loaded<=${level.maxLoaded}`
  return `level=${level.index}/${level.count} ${picture} ${Math.round(level.bitrate / 1000)}kbps ~${mbPerHour(level.bitrate)}MB/h ${loaded}`
}

/** Short ASCII description of the audio path: `audio=rendition 128kbps ~57.6MB/h`. */
export function audioText(audio: AudioProbe): string {
  const cost = audio.bitrate && audio.bitrate > 0 ? `${Math.round(audio.bitrate / 1000)}kbps ~${mbPerHour(audio.bitrate)}MB/h` : 'bitrate=unknown'
  const failed = audio.renditionError ? ` rendition=FAIL(${audio.renditionError})` : ''
  return `audio=${audio.path} ${cost}${failed}`
}

function outcomeField(name: string, o: Outcome): string {
  return o.ok ? `${name}=ok(${o.ms}ms)` : `${name}=FAIL(${o.error ?? '?'})`
}

/** First lines of a report. `set` tells the reader which of the three checks ran. */
export function reportHeader(set: CheckSet, results: ProbeResult[], userAgent: string, origin: string): string[] {
  return [`set: ${set}`, `origin: ${origin}`, `ua: ${userAgent}`, `playing: ${countPlaying(results)}/${results.length}`]
}

/** Plain-text report that the owner copies from the phone. No personal data. */
export function toReport(set: CheckSet, results: ProbeResult[], userAgent: string, origin: string): string {
  const lines = results.map((r) => {
    const paths = [
      r.warm && outcomeField('warm-fetch', r.warm.fetch),
      r.native && outcomeField('native', r.native),
      r.warm && outcomeField('native-again', r.warm.again),
      r.hlsjs && outcomeField('hlsjs', r.hlsjs),
      r.audio && audioText(r.audio),
      r.level !== undefined && levelText(r.level),
    ].filter(Boolean).join(' ')
    return `${verdictOf(r).toUpperCase()} | ${r.stationId} | ${r.format} | http=${r.httpStatus ?? '-'} | type=${r.contentType ?? '-'} | cors=${r.cors} | ${paths} | ${r.url}`
  })
  return [...reportHeader(set, results, userAgent, origin), ...lines].join('\n')
}
