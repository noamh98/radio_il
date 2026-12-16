import type { Station, Stream } from '../data/stations.schema'
import { resolveAudioRendition } from '../player/audioRendition'
import { capToCheapestLevel, lowestLevelConfig, watchBitrate } from '../player/lowestLevel'
import type { ProbeMode } from './sets'
import type { LevelInfo, Outcome, ProbeResult } from './summary'

const PLAY_TIMEOUT_MS = 15000
const FETCH_TIMEOUT_MS = 8000

/** Reads the status and content type. A refusal means CORS or network: the browser does not say which. */
async function probeHeaders(url: string): Promise<Pick<ProbeResult, 'httpStatus' | 'contentType' | 'cors'>> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, { mode: 'cors', cache: 'no-store', signal: controller.signal })
    return { httpStatus: res.status, contentType: res.headers.get('content-type'), cors: 'ok' }
  } catch {
    return { httpStatus: null, contentType: null, cors: 'blocked' }
  } finally {
    clearTimeout(timer)
    controller.abort() // a live stream never ends: stop the download
  }
}

function newMediaElement(tag: 'video' | 'audio'): HTMLMediaElement {
  const el = document.createElement(tag)
  el.muted = true // the test is silent; muted playback needs no user gesture
  if (el instanceof HTMLVideoElement) el.playsInline = true
  el.preload = 'none'
  return el
}

function releaseMediaElement(el: HTMLMediaElement): void {
  el.pause()
  el.removeAttribute('src')
  el.load()
}

/** Resolves when the playback position really advances, not just on the `playing` event. */
function waitForPlayback(el: HTMLMediaElement, onFatal: (fail: (reason: string) => void) => void): Promise<Outcome> {
  const started = performance.now()
  return new Promise((resolve) => {
    let done = false
    const finish = (outcome: Outcome) => {
      if (done) return
      done = true
      clearTimeout(timer)
      el.removeEventListener('timeupdate', onTime)
      el.removeEventListener('error', onError)
      resolve(outcome)
    }
    const onTime = () => {
      if (el.currentTime > 0) finish({ ok: true, ms: Math.round(performance.now() - started) })
    }
    const onError = () => finish({ ok: false, ms: null, error: `media-error-${el.error?.code ?? 0}` })
    const timer = setTimeout(() => finish({ ok: false, ms: null, error: 'timeout' }), PLAY_TIMEOUT_MS)
    el.addEventListener('timeupdate', onTime)
    el.addEventListener('error', onError)
    onFatal((reason) => finish({ ok: false, ms: null, error: reason }))
    el.play().catch((e: unknown) => finish({ ok: false, ms: null, error: e instanceof Error ? e.name : 'play-rejected' }))
  })
}

async function probeNative(stream: Stream): Promise<Outcome> {
  const el = newMediaElement('video')
  if (stream.format === 'hls' && el.canPlayType('application/vnd.apple.mpegurl') === '') {
    return { ok: false, ms: null, error: 'no-native-hls' }
  }
  el.src = stream.url
  try {
    return await waitForPlayback(el, () => {})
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
async function probeHlsJs(stream: Stream, lowest: boolean, sourceUrl: string = stream.url): Promise<HlsProbe> {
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
      const hasVideo = Boolean(picked.videoCodec)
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
    })
    return { outcome, level, bitrate }
  } finally {
    hls.destroy()
    releaseMediaElement(el)
  }
}

export async function probeStream(station: Station, stream: Stream, mode: ProbeMode): Promise<ProbeResult> {
  const headers = await probeHeaders(stream.url)
  const base = { stationId: station.id, stationName: station.name, url: stream.url, format: stream.format, ...headers }
  if (mode === 'audio-lowest') {
    // The same choice as the radio engine: a separate audio track alone, otherwise the cheapest level.
    const rendition = await resolveAudioRendition(stream.url)
    let renditionError: string | undefined
    if (rendition) {
      const alone = await probeHlsJs(stream, true, rendition.url)
      if (alone.outcome.ok) {
        return { ...base, native: null, hlsjs: alone.outcome, audio: { path: 'rendition', bitrate: rendition.bitrate ?? alone.bitrate } }
      }
      renditionError = alone.outcome.error ?? 'unknown'
    }
    const { outcome, level, bitrate } = await probeHlsJs(stream, true)
    return { ...base, native: null, hlsjs: outcome, level, audio: { path: 'muxed', bitrate, ...(renditionError ? { renditionError } : {}) } }
  }
  const native = await probeNative(stream)
  const hlsjs = stream.format === 'hls' ? (await probeHlsJs(stream, false)).outcome : null
  return { ...base, native, hlsjs }
}
