import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '../data/stations.schema'
import {
  LOAD_LIMIT_MS,
  PlayerEngine,
  SC_SWITCH_LIMIT_MS,
  cheapestLevelIndex,
  RETRY_DELAYS_MS,
  STALL_LIMIT_MS,
  TEARDOWN_AFTER_PAUSE_MS,
  type HlsLike,
  type HlsOptions,
  type MediaLike,
} from './engine'
import type { AudioRendition } from './audioRendition'
import type { WarmUpResult } from './scWarmUp'

class FakeMedia extends EventTarget implements MediaLike {
  src = ''
  currentTime = 0
  nativeHls = false
  ended = false
  playCalls = 0
  playResult: () => Promise<void> = () => Promise.resolve()
  play() {
    this.playCalls += 1
    return this.playResult()
  }
  pause() {
    this.dispatchEvent(new Event('pause'))
  }
  load() {}
  removeAttribute(name: string) {
    if (name === 'src') this.src = ''
  }
  canPlayType(type: string) {
    return type === 'application/vnd.apple.mpegurl' && this.nativeHls ? 'maybe' : ''
  }
  emit(name: string) {
    this.dispatchEvent(new Event(name))
  }
}

class FakeHls implements HlsLike {
  source = ''
  destroyed = false
  readonly options: HlsOptions
  constructor(options: HlsOptions) {
    this.options = options
  }
  fatal: (reason: string) => void = () => {}
  loadSource(url: string) {
    this.source = url
  }
  attachMedia() {}
  onFatal(cb: (reason: string) => void) {
    this.fatal = cb
  }
  bitrate: (bitrate: number) => void = () => {}
  onBitrate(cb: (bitrate: number) => void) {
    this.bitrate = cb
  }
  destroy() {
    this.destroyed = true
  }
}

const twoStreams: Station = {
  id: 'a', name: 'A', short: 'A', color: '#FFFFFF', group: 'public',
  streams: [
    { url: 'https://one.example/live.mp3', format: 'mp3' },
    { url: 'https://two.example/live.mp3', format: 'mp3' },
  ],
}
const hlsStation: Station = {
  id: 'h', name: 'H', short: 'H', color: '#FFFFFF', group: 'public',
  streams: [{ url: 'https://hls.example/playlist.m3u8', format: 'hls' }],
}

const tvAudioStation: Station = {
  id: 't', name: 'T', short: '11', color: '#FFFFFF', group: 'tvAudio',
  streams: [{ url: 'https://tv.example/playlist.m3u8', format: 'hls', audioOnly: true }],
}

let media: FakeMedia
let hlsInstances: FakeHls[]
let hlsSupported: boolean
let hlsRequests: HlsOptions[]
let engine: PlayerEngine
let resolveRendition: (url: string) => Promise<AudioRendition | null>
let renditionRequests: string[]

const flush = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  media = new FakeMedia()
  hlsInstances = []
  hlsSupported = true
  hlsRequests = []
  renditionRequests = []
  resolveRendition = async () => null
  engine = new PlayerEngine({
    resolveAudioRendition: (url) => {
      renditionRequests.push(url)
      return resolveRendition(url)
    },
    media,
    createHls: async (options) => {
      hlsRequests.push(options)
      if (!hlsSupported) return null
      const h = new FakeHls(options)
      hlsInstances.push(h)
      return h
    },
    now: () => Date.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id) => clearTimeout(id),
    setInterval: (fn, ms) => setInterval(fn, ms) as unknown as number,
    clearInterval: (id) => clearInterval(id),
    random: () => 0.5, // no jitter: delays are exact
  })
})

describe('engine state machine', () => {
  it('idle → loading → playing', async () => {
    expect(engine.getSnapshot().state).toBe('idle')
    engine.play(twoStreams)
    await flush()
    expect(engine.getSnapshot().state).toBe('loading')
    expect(media.src).toBe('https://one.example/live.mp3')
    media.emit('playing')
    expect(engine.getSnapshot().state).toBe('playing')
  })

  it('notifies subscribers on every change', async () => {
    const listener = vi.fn()
    engine.subscribe(listener)
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    expect(listener).toHaveBeenCalled()
    expect(engine.getSnapshot().station?.id).toBe('a')
  })

  it('stop returns to idle and clears the station', async () => {
    engine.play(twoStreams)
    await flush()
    engine.stop()
    expect(engine.getSnapshot()).toEqual({ state: 'idle', station: null, lastError: null })
    expect(media.src).toBe('')
  })
})

describe('engine fallback', () => {
  it('a failed stream moves to the next stream of the same station', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('error')
    await flush()
    expect(media.src).toBe('https://two.example/live.mp3')
    expect(engine.getSnapshot().state).toBe('loading')
  })

  it('a stream that never starts times out and moves on', async () => {
    engine.play(twoStreams)
    await flush()
    await vi.advanceTimersByTimeAsync(LOAD_LIMIT_MS + 2000)
    expect(media.src).toBe('https://two.example/live.mp3')
  })

  it('the next stream gets its own full load time', async () => {
    engine.play(twoStreams)
    await flush()
    await vi.advanceTimersByTimeAsync(LOAD_LIMIT_MS + 2000)
    expect(media.src).toBe('https://two.example/live.mp3')
    await vi.advanceTimersByTimeAsync(4000)
    expect(engine.getSnapshot().state).toBe('loading')
    expect(media.src).toBe('https://two.example/live.mp3')
  })

  it('a rejected play() counts as a failure', async () => {
    media.playResult = () => (media.playCalls === 1 ? Promise.reject(new Error('boom')) : Promise.resolve())
    engine.play(twoStreams)
    await flush()
    expect(media.src).toBe('https://two.example/live.mp3')
  })

  it('NotAllowedError means a tap is needed, not a broken stream', async () => {
    const err = new Error('needs gesture')
    err.name = 'NotAllowedError'
    media.playResult = () => Promise.reject(err)
    engine.play(twoStreams)
    await flush()
    expect(engine.getSnapshot().state).toBe('paused')
    expect(media.src).toBe('https://one.example/live.mp3')
  })
})

describe('engine reconnect', () => {
  async function failAllStreams() {
    media.emit('error')
    await flush()
    media.emit('error')
    await flush()
  }

  it('retries 3 times with growing delays, then fails', async () => {
    engine.play(twoStreams)
    await flush()
    for (const delay of RETRY_DELAYS_MS) {
      await failAllStreams()
      expect(engine.getSnapshot().state).toBe('reconnecting')
      await vi.advanceTimersByTimeAsync(delay - 1)
      expect(engine.getSnapshot().state).toBe('reconnecting')
      await vi.advanceTimersByTimeAsync(1)
      expect(engine.getSnapshot().state).toBe('loading')
      expect(media.src).toBe('https://one.example/live.mp3') // starts again from the first stream
    }
    await failAllStreams()
    expect(engine.getSnapshot().state).toBe('failed')
  })

  it('success resets the retry count', async () => {
    engine.play(twoStreams)
    await flush()
    await failAllStreams()
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0])
    media.emit('playing')
    expect(engine.getSnapshot().state).toBe('playing')
    await failAllStreams()
    expect(engine.getSnapshot().state).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0])
    expect(engine.getSnapshot().state).toBe('loading') // first delay again, not the second
  })

  it('a second error during a scheduled retry does not schedule another', async () => {
    engine.play(twoStreams)
    await flush()
    await failAllStreams()
    media.emit('error')
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0])
    expect(engine.getSnapshot().state).toBe('loading')
    expect(media.playCalls).toBe(3)
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1])
    expect(media.playCalls).toBe(3) // no second, orphaned retry
  })

  it('after a final failure, retryIfFailed tries once more', async () => {
    engine.play(twoStreams)
    await flush()
    for (const delay of RETRY_DELAYS_MS) {
      await failAllStreams()
      await vi.advanceTimersByTimeAsync(delay)
    }
    await failAllStreams()
    expect(engine.getSnapshot().state).toBe('failed')
    engine.retryIfFailed()
    await flush()
    expect(engine.getSnapshot().state).toBe('loading')
  })

  it('retryIfFailed does nothing while playing', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    const calls = media.playCalls
    engine.retryIfFailed()
    expect(media.playCalls).toBe(calls)
  })
})

describe('engine watchdog', () => {
  it('a position that stops moving for 10 seconds triggers a reconnect', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    await vi.advanceTimersByTimeAsync(STALL_LIMIT_MS + 2000)
    expect(media.src).toBe('https://two.example/live.mp3')
    expect(engine.getSnapshot().lastError).toBe('stalled')
  })

  it('a moving position keeps playing', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    for (let i = 1; i <= 10; i++) {
      media.currentTime = i * 2
      media.emit('timeupdate')
      await vi.advanceTimersByTimeAsync(2000)
    }
    expect(engine.getSnapshot().state).toBe('playing')
    expect(media.src).toBe('https://one.example/live.mp3')
  })

  it('ended on a live stream is a failure', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    media.emit('ended')
    await flush()
    expect(media.src).toBe('https://two.example/live.mp3')
  })
})

describe('engine pause', () => {
  it('pause keeps the connection for a minute, then closes it', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    engine.pause()
    expect(engine.getSnapshot().state).toBe('paused')
    expect(media.src).toBe('https://one.example/live.mp3')
    await vi.advanceTimersByTimeAsync(TEARDOWN_AFTER_PAUSE_MS)
    expect(media.src).toBe('')
    expect(engine.getSnapshot().state).toBe('paused') // the station stays selected
    expect(engine.getSnapshot().station?.id).toBe('a')
  })

  it('resume reconnects to the live stream', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    engine.pause()
    const calls = media.playCalls
    engine.resume()
    await flush()
    expect(media.playCalls).toBe(calls + 1)
    expect(engine.getSnapshot().state).toBe('loading')
  })

  it('a pause from outside (phone call) does not trigger a reconnect', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    media.emit('pause')
    expect(engine.getSnapshot().state).toBe('paused')
    await vi.advanceTimersByTimeAsync(30000)
    expect(engine.getSnapshot().state).toBe('paused')
    expect(media.playCalls).toBe(1)
  })

  it('a stream that ends (pause comes before ended) moves to the next stream, not to paused', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    media.ended = true // the browser sets ended, then fires pause, then ended
    media.emit('pause')
    media.emit('ended')
    media.ended = false
    await flush()
    expect(engine.getSnapshot().state).not.toBe('paused')
    expect(media.src).toBe('https://two.example/live.mp3')
  })

  it('toggle switches between playing and paused', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('playing')
    engine.toggle()
    expect(engine.getSnapshot().state).toBe('paused')
    engine.toggle()
    await flush()
    expect(engine.getSnapshot().state).toBe('loading')
  })
})

describe('engine races (final review)', () => {
  it('pause while hls.js is still loading: nothing starts afterwards', async () => {
    engine.play(hlsStation)
    engine.pause()
    await flush()
    expect(engine.getSnapshot().state).toBe('paused')
    expect(media.playCalls).toBe(0)
    expect(hlsInstances.every((h) => h.destroyed)).toBe(true)
  })

  it('stop while hls.js is still loading: nothing starts afterwards', async () => {
    engine.play(hlsStation)
    engine.stop()
    await flush()
    expect(engine.getSnapshot().state).toBe('idle')
    expect(media.playCalls).toBe(0)
  })

  it('NotAllowedError is a real pause: the connection closes after a minute', async () => {
    const err = new Error('needs gesture')
    err.name = 'NotAllowedError'
    media.playResult = () => Promise.reject(err)
    engine.play(twoStreams)
    await flush()
    expect(media.src).toBe('https://one.example/live.mp3')
    await vi.advanceTimersByTimeAsync(TEARDOWN_AFTER_PAUSE_MS)
    expect(engine.getSnapshot().state).toBe('paused')
    expect(media.src).toBe('')
    expect(media.playCalls).toBe(1)
  })

  it('an outside pause while loading wins over the watchdog', async () => {
    engine.play(twoStreams)
    await flush()
    media.emit('pause')
    await vi.advanceTimersByTimeAsync(LOAD_LIMIT_MS + 5000)
    expect(engine.getSnapshot().state).toBe('paused')
    expect(media.playCalls).toBe(1)
  })
})

describe('engine hls', () => {
  it('uses hls.js when the browser has no native HLS', async () => {
    engine.play(hlsStation)
    await flush()
    expect(hlsInstances).toHaveLength(1)
    expect(hlsInstances[0].source).toBe('https://hls.example/playlist.m3u8')
    expect(media.src).toBe('')
  })

  it('uses the native player when the browser supports HLS', async () => {
    media.nativeHls = true
    engine.play(hlsStation)
    await flush()
    expect(hlsInstances).toHaveLength(0)
    expect(media.src).toBe('https://hls.example/playlist.m3u8')
  })

  it('a fatal hls.js error (expired token, 403) leads to a reconnect', async () => {
    engine.play(hlsStation)
    await flush()
    hlsInstances[0].fatal('networkError:levelLoadError')
    await flush()
    expect(engine.getSnapshot().state).toBe('reconnecting')
    expect(hlsInstances[0].destroyed).toBe(true)
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0])
    expect(hlsInstances).toHaveLength(2) // a fresh playlist load
  })

  it('no hls.js support is a failure of that stream', async () => {
    hlsSupported = false
    engine.play(hlsStation)
    await flush()
    expect(engine.getSnapshot().lastError).toBe('no-hls-support')
  })

  it('switching station while hls.js loads drops the old instance', async () => {
    engine.play(hlsStation)
    engine.play(twoStreams)
    await flush()
    expect(media.src).toBe('https://one.example/live.mp3')
    expect(hlsInstances.every((h) => h.destroyed)).toBe(true)
  })
})

describe('engine tv audio (audioOnly hls)', () => {
  it('uses hls.js even when the browser has native HLS', async () => {
    media.nativeHls = true
    engine.play(tvAudioStation)
    await flush()
    expect(hlsInstances).toHaveLength(1)
    expect(hlsInstances[0].source).toBe('https://tv.example/playlist.m3u8')
    expect(media.src).toBe('')
    expect(media.playCalls).toBe(1)
  })

  it('asks the hls wrapper for the lowest level', async () => {
    engine.play(tvAudioStation)
    await flush()
    expect(hlsInstances[0].options).toEqual({ lowestLevel: true })
  })

  it('a plain hls radio stream does not ask for the lowest level', async () => {
    engine.play(hlsStation)
    await flush()
    expect(hlsInstances[0].options).toEqual({ lowestLevel: false })
  })

  it('a plain hls radio stream stays native-first and never loads hls.js', async () => {
    media.nativeHls = true
    engine.play(hlsStation)
    await flush()
    expect(hlsRequests).toHaveLength(0)
    expect(media.src).toBe('https://hls.example/playlist.m3u8')
  })

  it('falls back to native HLS when hls.js is not supported', async () => {
    media.nativeHls = true
    hlsSupported = false
    engine.play(tvAudioStation)
    await flush()
    expect(media.src).toBe('https://tv.example/playlist.m3u8')
    expect(media.playCalls).toBe(1)
    expect(engine.getSnapshot().state).toBe('loading')
    expect(engine.getSnapshot().lastError).toBeNull()
  })

  it('no hls.js and no native HLS is a failure of that stream', async () => {
    hlsSupported = false
    engine.play(tvAudioStation)
    await flush()
    expect(engine.getSnapshot().lastError).toBe('no-hls-support')
    expect(media.src).toBe('')
  })

  it('a fatal hls.js error reconnects with the lowest level again', async () => {
    media.nativeHls = true
    engine.play(tvAudioStation)
    await flush()
    hlsInstances[0].fatal('networkError:manifestLoadError')
    await flush()
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0])
    expect(hlsInstances).toHaveLength(2)
    expect(hlsInstances[1].options).toEqual({ lowestLevel: true })
  })
})

describe('engine tv audio: direct path', () => {
  const plainThenHls: Station = {
    id: 'd', name: 'D', short: 'D', color: '#FFFFFF', group: 'tvAudio',
    streams: [
      { url: 'https://tv.example/sc.mp3', format: 'mp3', audioOnly: true },
      { url: 'https://tv.example/playlist.m3u8', format: 'hls', audioOnly: true },
    ],
  }
  it('engine reports path direct for a non-HLS stream of a tvAudio station and clears it when the HLS fallback starts', async () => {
    engine.play(plainThenHls)
    expect(engine.getAudioInfo()).toEqual({ path: 'direct', bitrate: null })
    await flush()
    media.emit('error')
    await flush()
    expect(hlsInstances).toHaveLength(1)
    expect(engine.getAudioInfo()?.path).toBe('lowest-level')
  })
  it('a plain radio stream has no audio info', async () => {
    engine.play(twoStreams)
    await flush()
    expect(engine.getAudioInfo()).toBeNull()
  })
})

describe('engine tv audio: separate audio track', () => {
  const MASTER = 'https://tv.example/playlist.m3u8'
  const AUDIO = 'https://tv.example/audio/aac.m3u8'

  it('loads the separate audio track instead of the master playlist', async () => {
    resolveRendition = async () => ({ url: AUDIO, bitrate: 128_000 })
    engine.play(tvAudioStation)
    await flush()
    expect(renditionRequests).toEqual([MASTER])
    expect(hlsInstances).toHaveLength(1)
    expect(hlsInstances[0].source).toBe(AUDIO)
    expect(engine.getAudioInfo()).toEqual({ path: 'audio-rendition', bitrate: 128_000 })
    media.emit('playing')
    expect(engine.getSnapshot().state).toBe('playing')
  })

  it('without a separate audio track it plays the master on the cheapest level, as before', async () => {
    engine.play(tvAudioStation)
    await flush()
    expect(hlsInstances[0].source).toBe(MASTER)
    expect(hlsInstances[0].options).toEqual({ lowestLevel: true })
    expect(engine.getAudioInfo()).toEqual({ path: 'lowest-level', bitrate: null })
    hlsInstances[0].bitrate(650_000)
    expect(engine.getAudioInfo()).toEqual({ path: 'lowest-level', bitrate: 650_000 })
  })

  it('a resolver that throws never fails the stream', async () => {
    resolveRendition = () => Promise.reject(new Error('cors'))
    engine.play(tvAudioStation)
    await flush()
    expect(hlsInstances[0].source).toBe(MASTER)
    expect(engine.getSnapshot().state).toBe('loading')
    expect(engine.getSnapshot().lastError).toBeNull()
  })

  it('a radio stream never asks for a separate audio track', async () => {
    engine.play(hlsStation)
    await flush()
    engine.play(twoStreams)
    await flush()
    expect(renditionRequests).toEqual([])
    expect(engine.getAudioInfo()).toBeNull()
  })

  it('a pause while the master playlist is read stops the connection (generation)', async () => {
    let finish: (r: AudioRendition | null) => void = () => {}
    resolveRendition = () => new Promise((resolve) => (finish = resolve))
    engine.play(tvAudioStation)
    await flush()
    engine.pause()
    finish({ url: AUDIO, bitrate: null })
    await flush()
    expect(engine.getSnapshot().state).toBe('paused')
    expect(hlsInstances.every((h) => h.destroyed && h.source === '')).toBe(true)
    expect(media.playCalls).toBe(0)
    expect(engine.getAudioInfo()).toBeNull()
  })

  it('a switch of station while the master playlist is read plays only the new station', async () => {
    let finish: (r: AudioRendition | null) => void = () => {}
    resolveRendition = () => new Promise((resolve) => (finish = resolve))
    engine.play(tvAudioStation)
    await flush()
    engine.play(twoStreams)
    finish({ url: AUDIO, bitrate: null })
    await flush()
    expect(media.src).toBe('https://one.example/live.mp3')
    expect(hlsInstances.every((h) => h.destroyed && h.source === '')).toBe(true)
    expect(engine.getAudioInfo()).toBeNull()
  })

  it('a separate audio track that does not start falls back to the cheapest level at once', async () => {
    resolveRendition = async () => ({ url: AUDIO, bitrate: null })
    engine.play(tvAudioStation)
    await flush()
    hlsInstances[0].fatal('networkError:levelLoadError')
    await flush()
    expect(engine.getSnapshot().state).toBe('loading') // no retry delay was spent
    expect(hlsInstances).toHaveLength(2)
    expect(hlsInstances[0].destroyed).toBe(true)
    expect(hlsInstances[1].source).toBe(MASTER)
    expect(engine.getAudioInfo()?.path).toBe('lowest-level')
    // The next automatic retry stays on the old way; a new tap tries the audio track again.
    hlsInstances[1].fatal('networkError:manifestLoadError')
    await flush()
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0])
    expect(hlsInstances[2].source).toBe(MASTER)
    engine.play(tvAudioStation)
    await flush()
    expect(hlsInstances[3].source).toBe(AUDIO)
  })

  it('a failure after the audio track played reconnects to the audio track', async () => {
    resolveRendition = async () => ({ url: AUDIO, bitrate: null })
    engine.play(tvAudioStation)
    await flush()
    media.emit('playing')
    hlsInstances[0].fatal('networkError:fragLoadError')
    await flush()
    expect(engine.getSnapshot().state).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0])
    expect(hlsInstances[1].source).toBe(AUDIO)
  })

  it('takes a measured bitrate only when the playlist declares none', async () => {
    resolveRendition = async () => ({ url: AUDIO, bitrate: null })
    const seen: (number | null | undefined)[] = []
    engine.subscribeAudio(() => seen.push(engine.getAudioInfo()?.bitrate))
    engine.play(tvAudioStation)
    await flush()
    hlsInstances[0].bitrate(131_000)
    hlsInstances[0].bitrate(131_000) // the same value does not notify again
    expect(engine.getAudioInfo()).toEqual({ path: 'audio-rendition', bitrate: 131_000 })
    expect(seen).toEqual([null, 131_000])

    resolveRendition = async () => ({ url: AUDIO, bitrate: 96_000 })
    engine.play(tvAudioStation)
    await flush()
    hlsInstances[0].bitrate(999_000) // a late report of the old connection
    hlsInstances[1].bitrate(140_000)
    expect(engine.getAudioInfo()).toEqual({ path: 'audio-rendition', bitrate: 96_000 })
  })

  it('stop clears the audio info, and the snapshot shape is unchanged', async () => {
    resolveRendition = async () => ({ url: AUDIO, bitrate: 96_000 })
    engine.play(tvAudioStation)
    await flush()
    engine.stop()
    expect(engine.getAudioInfo()).toBeNull()
    expect(engine.getSnapshot()).toEqual({ state: 'idle', station: null, lastError: null })
  })
})

describe('cheapestLevelIndex', () => {
  it('picks the lowest bitrate when every level has a picture', () => {
    const levels = [
      { bitrate: 800_000, videoCodec: 'avc1.4d401e' },
      { bitrate: 300_000, videoCodec: 'avc1.42c00d' },
      { bitrate: 2_500_000, videoCodec: 'avc1.640028' },
    ]
    expect(cheapestLevelIndex(levels)).toBe(1)
  })

  it('prefers an audio-only level even when it is not the first', () => {
    const levels = [
      { bitrate: 300_000, videoCodec: 'avc1.42c00d' },
      { bitrate: 2_500_000, videoCodec: 'avc1.640028' },
      { bitrate: 96_000 },
    ]
    expect(cheapestLevelIndex(levels)).toBe(2)
  })

  it('prefers an audio-only level over a cheaper level with a picture', () => {
    const levels = [{ bitrate: 90_000, videoCodec: 'avc1.42c00d' }, { bitrate: 128_000, videoCodec: '' }]
    expect(cheapestLevelIndex(levels)).toBe(1)
  })

  it('returns -1 for an empty list', () => {
    expect(cheapestLevelIndex([])).toBe(-1)
  })
})

describe('engine warm switch (v1.5)', () => {
  const SC = 'https://r.il.cdn-redge.media/sc/oil/freetv/live/keshet_12/live.livx'
  const M3U8 = 'https://r.il.cdn-redge.media/livehls/oil/freetv/live/keshet_12/live.livx/playlist.m3u8'
  const keshet: Station = {
    id: 'keshet-12-audio', name: 'K', short: '12', color: '#FFFFFF', group: 'tvAudio',
    streams: [
      { url: SC, format: 'aac' },
      { url: M3U8, format: 'hls', audioOnly: true },
    ],
  }
  const WARM_IDS = ['keshet-12-audio', 'now-14-audio', 'knesset-audio', 'channel-16-audio']
  type WarmCall = { url: string; signal: AbortSignal; resolve: (r: WarmUpResult) => void }
  let warmCalls: WarmCall[]
  let states: string[]
  const microtasks = async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve() // no timers: fake timers stay where they are
  }
  const build = (opts: { warm?: boolean; slowHls?: Promise<void> } = {}) => {
    warmCalls = []
    hlsInstances = []
    engine = new PlayerEngine({
      media,
      createHls: async (options) => {
        if (opts.slowHls) await opts.slowHls
        const h = new FakeHls(options)
        hlsInstances.push(h)
        return h
      },
      ...(opts.warm === false
        ? {}
        : {
            warmUp: (url: string, signal: AbortSignal) =>
              new Promise<WarmUpResult>((resolve) => warmCalls.push({ url, signal, resolve })),
            warmSwitch: (id: string) => WARM_IDS.includes(id),
          }),
      now: () => Date.now(),
      setTimeout: (fn, ms) => setTimeout(fn, ms) as unknown as number,
      clearTimeout: (id) => clearTimeout(id),
      setInterval: (fn, ms) => setInterval(fn, ms) as unknown as number,
      clearInterval: (id) => clearInterval(id),
      random: () => 0.5,
    })
    states = []
    engine.subscribe(() => states.push(engine.getSnapshot().state))
  }
  const ok = (): WarmUpResult => ({ ok: true, ms: 10000 })

  beforeEach(() => build())

  it('a station in the list plays its HLS at once and starts a warm-up', async () => {
    engine.play(keshet)
    await flush()
    expect(hlsInstances[0].source).toBe(M3U8)
    expect(media.src).toBe('')
    expect(warmCalls).toHaveLength(1)
    expect(warmCalls[0].url).toBe(SC)
    expect(engine.getAudioInfo()).toEqual({ path: 'lowest-level', bitrate: null, warming: true })
  })

  it('the switch sets media.src to the sc url right after the warm-up resolves, without advancing timers', async () => {
    engine.play(keshet)
    await flush()
    media.emit('playing')
    warmCalls[0].resolve(ok())
    await microtasks()
    expect(media.src).toBe(SC)
    expect(engine.getSnapshot().state).toBe('loading')
    expect(hlsInstances[0].destroyed).toBe(true)
  })

  it('after a successful warm-up it reports path direct', async () => {
    engine.play(keshet)
    await flush()
    warmCalls[0].resolve(ok())
    await microtasks()
    expect(engine.getAudioInfo()).toStrictEqual({ path: 'direct', bitrate: null })
  })

  it('a warm-up that ends while HLS is still loading switches at once', async () => {
    let openHls!: () => void
    build({ slowHls: new Promise<void>((r) => (openHls = r)) })
    engine.play(keshet)
    warmCalls[0].resolve(ok())
    await microtasks()
    expect(media.src).toBe(SC)
    openHls()
    await flush()
    expect(hlsInstances[0].destroyed).toBe(true) // the late hls.js is dropped (generation)
    expect(hlsInstances[0].source).toBe('')
    expect(media.src).toBe(SC)
  })

  it('a failed warm-up keeps HLS', async () => {
    engine.play(keshet)
    await flush()
    warmCalls[0].resolve({ ok: false, reason: 'timeout' })
    await microtasks()
    expect(media.src).toBe('')
    expect(hlsInstances[0].destroyed).toBe(false)
    expect(engine.getSnapshot().state).toBe('loading')
  })

  it('a failed warm-up clears warming', async () => {
    engine.play(keshet)
    await flush()
    expect(engine.getAudioInfo()?.warming).toBe(true)
    warmCalls[0].resolve({ ok: false, reason: 'network' })
    await microtasks()
    expect(engine.getAudioInfo()).toStrictEqual({ path: 'lowest-level', bitrate: null })
  })

  it('pause during the warm-up aborts it and never switches', async () => {
    engine.play(keshet)
    await flush()
    engine.pause()
    expect(warmCalls[0].signal.aborted).toBe(true)
    warmCalls[0].resolve(ok())
    await microtasks()
    expect(media.src).toBe('')
    expect(engine.getSnapshot().state).toBe('paused')

    expect(engine.getAudioInfo()?.warming).toBeUndefined()
  })

  it('an outside pause (phone call) aborts the warm-up (signal.aborted) and never switches', async () => {
    engine.play(keshet)
    await flush()
    media.emit('pause')
    expect(warmCalls[0].signal.aborted).toBe(true)
    warmCalls[0].resolve(ok())
    await microtasks()
    expect(media.src).toBe('')
    expect(engine.getSnapshot().state).toBe('paused')

    expect(engine.getAudioInfo()?.warming).toBeUndefined()
  })

  it('pause() (sleep timer) aborts the warm-up', async () => {
    engine.play(keshet)
    await flush()
    media.emit('playing')
    engine.pause() // what the sleep timer calls
    expect(warmCalls[0].signal.aborted).toBe(true)

    expect(engine.getAudioInfo()?.warming).toBeUndefined() // the "switching" line goes away
  })

  it('stop() aborts the warm-up', async () => {
    engine.play(keshet)
    await flush()
    engine.stop()
    expect(warmCalls[0].signal.aborted).toBe(true)
  })

  it('a station change during the warm-up drops the old switch (generation)', async () => {
    engine.play(keshet)
    await flush()
    engine.play(twoStreams)
    await flush()
    expect(warmCalls[0].signal.aborted).toBe(true)
    warmCalls[0].resolve(ok())
    await microtasks()
    expect(media.src).toBe('https://one.example/live.mp3')
    expect(engine.getSnapshot().station?.id).toBe('a')
  })

  it('the switch does not enter paused (selfPausing through release)', async () => {
    engine.play(keshet)
    await flush()
    media.emit('playing')
    states.length = 0
    warmCalls[0].resolve(ok())
    await microtasks()
    expect(states).not.toContain('paused')
    expect(engine.getSnapshot().state).toBe('loading')
  })

  it('sc that does not start within SC_SWITCH_LIMIT_MS (advance ≥ 6000ms) goes back to HLS, and the retry cycle skips sc without a warm-up', async () => {
    engine.play(keshet)
    await flush()
    media.emit('playing')
    warmCalls[0].resolve(ok())
    await microtasks()
    expect(media.src).toBe(SC)
    await vi.advanceTimersByTimeAsync(SC_SWITCH_LIMIT_MS - 500)
    expect(media.src).toBe(SC) // still within the short limit
    await vi.advanceTimersByTimeAsync(2000) // the watchdog ticks every 2 s: fails at 6 s
    expect(engine.getSnapshot().lastError).toBe('sc-switch-timeout')
    expect(media.src).toBe('')
    expect(hlsInstances).toHaveLength(2)
    expect(hlsInstances[1].source).toBe(M3U8)
    expect(warmCalls).toHaveLength(1) // no second warm-up
    // the HLS fails too: the retry cycle plays the HLS stream once, with no sc and no warm-up
    hlsInstances[1].fatal('network')
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0])
    expect(hlsInstances).toHaveLength(3)
    expect(media.src).toBe('')
    expect(warmCalls).toHaveLength(1)
  })

  it('with scFailed the cycle plays streams[1] once, then retries', async () => {
    engine.play(keshet)
    await flush()
    warmCalls[0].resolve(ok())
    await microtasks()
    media.emit('error') // the sc never started
    await flush()
    expect(hlsInstances).toHaveLength(2)
    expect(media.src).toBe('')
    hlsInstances[1].fatal('network') // the last stream failed: retry cycle
    expect(engine.getSnapshot().state).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0])
    expect(hlsInstances).toHaveLength(3) // streams[1] again, once
    expect(hlsInstances[2].source).toBe(M3U8)
    expect(media.src).toBe('')
    expect(warmCalls).toHaveLength(1)
  })

  it('HLS fatal while warming plays the sc cold, without a warm-up, and never replays the failed HLS first', async () => {
    engine.play(keshet)
    await flush()
    hlsInstances[0].fatal('networkError:manifestLoadError')
    await flush()
    expect(media.src).toBe(SC)
    expect(hlsInstances).toHaveLength(1) // the failed HLS did not play again
    expect(warmCalls).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(SC_SWITCH_LIMIT_MS + 2000)
    expect(media.src).toBe(SC) // the cold sc keeps the normal load limit
  })

  it('warming stays true after hls.js loads and after onBitrate', async () => {
    engine.play(keshet)
    await flush()
    expect(engine.getAudioInfo()?.warming).toBe(true)
    hlsInstances[0].bitrate(928000)
    expect(engine.getAudioInfo()).toEqual({ path: 'lowest-level', bitrate: 928000, warming: true })
  })

  it('NotAllowedError on the switch play() → paused', async () => {
    engine.play(keshet)
    await flush()
    media.playResult = () => Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }))
    warmCalls[0].resolve(ok())
    await microtasks()
    expect(engine.getSnapshot().state).toBe('paused')
  })

  it('resume after pause plays HLS again and starts a second warm-up', async () => {
    engine.play(keshet)
    await flush()
    engine.pause()
    engine.resume()
    await flush()
    expect(hlsInstances).toHaveLength(2)
    expect(hlsInstances[1].source).toBe(M3U8)
    expect(warmCalls).toHaveLength(2)
    expect(warmCalls[1].signal.aborted).toBe(false)
    expect(media.src).toBe('')
  })

  it('only stations in WARM_SWITCH_IDS warm and switch', async () => {
    engine.play({ ...keshet, id: 'reshet-13-audio' })
    await flush()
    expect(media.src).toBe(SC)
    expect(warmCalls).toHaveLength(0)
    expect(hlsInstances).toHaveLength(0)
  })

  // guard: passes on the old code too
  it('without warmUp in deps the 1.4.0 order stays (sc first)', async () => {
    build({ warm: false })
    engine.play(keshet)
    await flush()
    expect(media.src).toBe(SC)
    expect(hlsInstances).toHaveLength(0)
  })

  // guard: passes on the old code too
  it('reshet-13 and economy-10 keep sc first, cold', async () => {
    for (const id of ['reshet-13-audio', 'economy-10-audio']) {
      build()
      media.src = ''
      engine.play({ ...keshet, id })
      await flush()
      expect(media.src, id).toBe(SC)
      expect(warmCalls, id).toHaveLength(0)
    }
  })

  // guard: passes on the old code too
  it('a tvAudio station with HLS first (no sc) never warms', async () => {
    engine.play({ ...keshet, streams: [keshet.streams[1]] })
    await flush()
    expect(hlsInstances[0].source).toBe(M3U8)
    expect(warmCalls).toHaveLength(0)
  })
})
