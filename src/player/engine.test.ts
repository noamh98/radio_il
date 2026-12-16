import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '../data/stations.schema'
import {
  LOAD_LIMIT_MS,
  PlayerEngine,
  cheapestLevelIndex,
  RETRY_DELAYS_MS,
  STALL_LIMIT_MS,
  TEARDOWN_AFTER_PAUSE_MS,
  type HlsLike,
  type HlsOptions,
  type MediaLike,
} from './engine'

class FakeMedia extends EventTarget implements MediaLike {
  src = ''
  currentTime = 0
  nativeHls = false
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

const flush = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  media = new FakeMedia()
  hlsInstances = []
  hlsSupported = true
  hlsRequests = []
  engine = new PlayerEngine({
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
