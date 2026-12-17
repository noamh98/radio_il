import type { Station, Stream } from '../data/stations.schema'
import { resolveAudioRendition } from '../player/audioRendition'
import { warmUp } from '../player/scWarmUp'
import { capToCheapestLevel, lowestLevelConfig, watchBitrate } from '../player/lowestLevel'
import type { ProbeMode } from './sets'
import type { LevelInfo, Outcome, ProbeResult } from './summary'

const PLAY_TIMEOUT_MS = 15000
const FETCH_TIMEOUT_MS = 8000
const WARM_TIMEOUT_MS = 20000

/** Reads the status and content type. A refusal means CORS or network: the browser does not say which. */
async function probeHeaders(url: string, signal: AbortSignal): Promise<Pick<ProbeResult, 'httpStatus' | 'contentType' | 'cors'>> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  const onAbort = () => controller.abort()
  signal.addEventListener('abort', onAbort)
  try {
    const res = await fetch(url, { mode: 'cors', cache: 'no-store', signal: controller.signal })
    return { httpStatus: res.status, contentType: res.headers.get('content-type'), cors: 'ok' }
  } catch {
    return { httpStatus: null, contentType: null, cors: 'blocked' }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', onAbort)
    controller.abort() // a live stream never ends: stop the download
  }
}

function newMediaElement(tag: 'video' | 'audio'): HTMLMediaElement {
  const el = document.createElement(tag)
  el.muted = true // the test is silent; muted playback needs no user gesture
  if (tag === 'video') (el as HTMLVideoElement).playsInline = true
  el.preload = 'none'
  return el
}

function releaseMediaElement(el: HTMLMediaElement): void {
  el.pause()
  el.removeAttribute('src')
  el.load()
}

/** The run was stopped (the owner pressed stop, or left the page). Never part of a report. */
export type ProbeCancelled = { cancelled: true }
export const CANCELLED_ERROR = 'cancelled'
export function isCancelled(r: ProbeResult | ProbeCancelled): r is ProbeCancelled {
  return 'cancelled' in r
}

/**
 * Resolves when the playback position really advances, not just on the `playing` event.
 * An aborted `signal` ends it at once with the error `cancelled`.
 */
export function waitForPlayback(
  el: HTMLMediaElement,
  onFatal: (fail: (reason: string) => void) => void,
  signal: AbortSignal,
): Promise<Outcome> {
  const started = performance.now()
  return new Promise((resolve) => {
    let done = false
    const finish = (outcome: Outcome) => {
      if (done) return
      done = true
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      el.removeEventListener('timeupdate', onTime)
      el.removeEventListener('error', onError)
      resolve(outcome)
    }
    const onTime = () => {
      if (el.currentTime > 0) finish({ ok: true, ms: Math.round(performance.now() - started) })
    }
    const onError = () => finish({ ok: false, ms: null, error: `media-error-${el.error?.code ?? 0}` })
    const onAbort = () => finish({ ok: false, ms: null, error: CANCELLED_ERROR })
    const timer = setTimeout(() => finish({ ok: false, ms: null, error: 'timeout' }), PLAY_TIMEOUT_MS)
    if (signal.aborted) return onAbort()
    signal.addEventListener('abort', onAbort)
    el.addEventListener('timeupdate', onTime)
    el.addEventListener('error', onError)
    onFatal((reason) => finish({ ok: false, ms: null, error: reason }))
    el.play().catch((e: unknown) => finish({ ok: false, ms: null, error: e instanceof Error ? e.name : 'play-rejected' }))
  })
}

async function probeNative(stream: Stream, signal: AbortSignal, tag: 'video' | 'audio' = 'video'): Promise<Outcome> {
  const el = newMediaElement(tag)
  if (stream.format === 'hls' && el.canPlayType('application/vnd.apple.mpegurl') === '') {
    return { ok: false, ms: null, error: 'no-native-hls' }
  }
  el.src = stream.url
  try {
    return await waitForPlayback(el, () => {}, signal)
  } finally {
    releaseMediaElement(el)
  }
}

type HlsProbe = { outcome: Outcome; level: LevelInfo | null; bitrate: number | null }

/**
 * Plays through hls.js. With `lowest` it plays the way the radio engine plays a TV channel:
 * an audio element, held on the cheapest level, and it reports that level.
 * `sourceUrl` replaces the stream address: the separate audio track of the channel.
 */
async function probeHlsJs(lowest: boolean, sourceUrl: string, signal: AbortSignal): Promise<HlsProbe> {
  const { default: Hls } = await import('hls.js')
  if (!Hls.isSupported()) return { outcome: { ok: false, ms: null, error: 'hlsjs-unsupported' }, level: null, bitrate: null }
  const el = newMediaElement(lowest ? 'audio' : 'video')
  const hls = new Hls(lowest ? lowestLevelConfig : {})
  let level: LevelInfo | null = null
  let bitrate: number | null = null
  if (lowest) {
    watchBitrate(Hls, hls, (value) => (bitrate = value))
    capToCheapestLevel(Hls, hls, (index, levels) => {
      const picked = levels[index]
      // No codec string at all: the manifest does not say, so the level is "unknown", not "audio-only".
      const hasVideo = picked.videoCodec ? true : picked.audioCodec ? false : null
      level = { index, count: levels.length, height: hasVideo ? picked.height || null : null, bitrate: picked.bitrate, hasVideo, maxLoaded: null }
    })
    hls.on(Hls.Events.FRAG_LOADED, (_event, data) => {
      if (level && data.frag.type === 'main') level.maxLoaded = Math.max(level.maxLoaded ?? -1, data.frag.level)
    })
  }
  try {
    const outcome = await waitForPlayback(el, (fail) => {
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) fail(`${data.type}:${data.details}`)
      })
      hls.loadSource(sourceUrl)
      hls.attachMedia(el)
    }, signal)
    return { outcome, level, bitrate }
  } finally {
    hls.destroy()
    releaseMediaElement(el)
  }
}

/** How a stream is checked: the browser's audio element alone, hls.js held on the lowest level, or the full check. */
export type ProbePath = 'native-audio' | 'hls-lowest' | 'full'

/** Pure. In `audio-lowest` mode a stream that is not HLS plays as the radio plays it: the plain audio element. */
export function probePathFor(stream: Pick<Stream, 'format'>, mode: ProbeMode): ProbePath {
  if (mode !== 'audio-lowest') return 'full'
  return stream.format === 'hls' ? 'hls-lowest' : 'native-audio'
}

export async function probeStream(station: Station, stream: Stream, mode: ProbeMode, signal: AbortSignal): Promise<ProbeResult | ProbeCancelled> {
  const cancelled: ProbeCancelled = { cancelled: true }
  if (signal.aborted) return cancelled
  const path = probePathFor(stream, mode)
  const identity = { stationId: station.id, stationName: station.name, url: stream.url, format: stream.format }
  if (path === 'native-audio') {
    // Cold-server order: wake it, play, play again at once; the header probe goes last so it cannot warm the server first.
    const w = await warmUp(stream.url, { fetch: (u, i) => fetch(u, i), signal, timeoutMs: WARM_TIMEOUT_MS })
    if (signal.aborted) return cancelled
    const warmFetch: Outcome = w.ok ? { ok: true, ms: w.ms } : { ok: false, ms: null, error: w.reason }
    const native = await probeNative(stream, signal, 'audio')
    if (signal.aborted) return cancelled
    const again = await probeNative(stream, signal, 'audio')
    if (signal.aborted) return cancelled
    const headers = await probeHeaders(stream.url, signal)
    if (signal.aborted) return cancelled
    return { ...identity, ...headers, native, hlsjs: null, audio: { path: 'sc', bitrate: null }, warm: { fetch: warmFetch, again } }
  }
  const headers = await probeHeaders(stream.url, signal)
  if (signal.aborted) return cancelled
  const base = { ...identity, ...headers }
  if (path === 'hls-lowest') {
    // The same choice as the radio engine: a separate audio track alone, otherwise the cheapest level.
    const rendition = await resolveAudioRendition(stream.url)
    if (signal.aborted) return cancelled
    let renditionError: string | undefined
    if (rendition) {
      const alone = await probeHlsJs(true, rendition.url, signal)
      if (signal.aborted) return cancelled
      if (alone.outcome.ok) {
        return { ...base, native: null, hlsjs: alone.outcome, audio: { path: 'rendition', bitrate: rendition.bitrate ?? alone.bitrate } }
      }
      renditionError = alone.outcome.error ?? 'unknown'
    }
    const { outcome, level, bitrate } = await probeHlsJs(true, stream.url, signal)
    if (signal.aborted) return cancelled
    return { ...base, native: null, hlsjs: outcome, level, audio: { path: 'muxed', bitrate, ...(renditionError ? { renditionError } : {}) } }
  }
  const native = await probeNative(stream, signal)
  if (signal.aborted) return cancelled
  const hlsjs = stream.format === 'hls' ? (await probeHlsJs(false, stream.url, signal)).outcome : null
  if (signal.aborted) return cancelled
  return { ...base, native, hlsjs }
}
