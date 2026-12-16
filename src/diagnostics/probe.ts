import type { Station, Stream } from '../data/stations.schema'
import type { Outcome, ProbeResult } from './summary'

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

function newMediaElement(): HTMLVideoElement {
  const el = document.createElement('video')
  el.muted = true // the test is silent; muted playback needs no user gesture
  el.playsInline = true
  el.preload = 'none'
  return el
}

function releaseMediaElement(el: HTMLVideoElement): void {
  el.pause()
  el.removeAttribute('src')
  el.load()
}

/** Resolves when the playback position really advances, not just on the `playing` event. */
function waitForPlayback(el: HTMLVideoElement, onFatal: (fail: (reason: string) => void) => void): Promise<Outcome> {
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
  const el = newMediaElement()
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

async function probeHlsJs(stream: Stream): Promise<Outcome> {
  const { default: Hls } = await import('hls.js')
  if (!Hls.isSupported()) return { ok: false, ms: null, error: 'hlsjs-unsupported' }
  const el = newMediaElement()
  const hls = new Hls()
  try {
    return await waitForPlayback(el, (fail) => {
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) fail(`${data.type}:${data.details}`)
      })
      hls.loadSource(stream.url)
      hls.attachMedia(el)
    })
  } finally {
    hls.destroy()
    releaseMediaElement(el)
  }
}

export async function probeStream(station: Station, stream: Stream): Promise<ProbeResult> {
  const headers = await probeHeaders(stream.url)
  const native = await probeNative(stream)
  const hlsjs = stream.format === 'hls' ? await probeHlsJs(stream) : null
  return { stationId: station.id, stationName: station.name, url: stream.url, format: stream.format, ...headers, native, hlsjs }
}
