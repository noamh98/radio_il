import type { Station } from '../data/stations.schema'
import type { AudioPath, AudioRendition } from './audioRendition'

export type PlayerState = 'idle' | 'loading' | 'playing' | 'paused' | 'reconnecting' | 'failed'

export type Snapshot = {
  state: PlayerState
  station: Station | null
  /** Short technical reason for the last failure. Shown only in diagnostics, never as UI copy. */
  lastError: string | null
}

/** How the sound of a TV channel is loaded now, and what it costs. Null for a radio station. */
export type AudioInfo = {
  path: AudioPath
  /** Bits per second. Null until it is known. */
  bitrate: number | null
}

/** The part of HTMLMediaElement the engine uses. Tests pass a fake. */
export interface MediaLike extends EventTarget {
  src: string
  currentTime: number
  play(): Promise<void>
  pause(): void
  load(): void
  removeAttribute(name: string): void
  canPlayType(type: string): string
  /** True once the stream has ended. The browser fires `pause` before `ended`. */
  readonly ended: boolean
}

/** The part of hls.js the engine uses. */
export interface HlsLike {
  loadSource(url: string): void
  attachMedia(media: MediaLike): void
  onFatal(callback: (reason: string) => void): void
  /** Reports the bitrate in use: the declared one, or a measured one when the playlist declares none. */
  onBitrate?(callback: (bitrate: number) => void): void
  destroy(): void
}

export type HlsOptions = {
  /** Audio of a TV channel: load the cheapest level only, the picture is never shown. */
  lowestLevel: boolean
}

/** The part of an hls.js level that the level choice reads. */
export type LevelLike = { bitrate: number; videoCodec?: string }

/**
 * The level that costs the least data: an audio-only level (no video codec) when the
 * manifest has one, otherwise the lowest bitrate. Returns -1 for an empty list.
 */
export function cheapestLevelIndex(levels: readonly LevelLike[]): number {
  let best = -1
  for (let i = 0; i < levels.length; i++) {
    if (best === -1) {
      best = i
      continue
    }
    const audioOnly = !levels[i].videoCodec
    const bestAudioOnly = !levels[best].videoCodec
    if (audioOnly !== bestAudioOnly ? audioOnly : levels[i].bitrate < levels[best].bitrate) best = i
  }
  return best
}

export type EngineDeps = {
  media: MediaLike
  /** Null when hls.js cannot run in this browser. */
  createHls: (options: HlsOptions) => Promise<HlsLike | null>
  /** Finds the separate audio track of a TV channel. Null when there is none or the playlist cannot be read. */
  resolveAudioRendition?: (masterUrl: string) => Promise<AudioRendition | null>
  now: () => number
  setTimeout: (fn: () => void, ms: number) => number
  clearTimeout: (id: number) => void
  setInterval: (fn: () => void, ms: number) => number
  clearInterval: (id: number) => void
  random: () => number
}

export const RETRY_DELAYS_MS = [1000, 3000, 8000]
export const WATCHDOG_TICK_MS = 2000
/** Playing, but the position has not moved for this long: the stream is stuck. */
export const STALL_LIMIT_MS = 10000
/** Loading for this long without sound: try the next source. */
export const LOAD_LIMIT_MS = 15000
/** Paused for this long: drop the connection to save data. */
export const TEARDOWN_AFTER_PAUSE_MS = 60000

export class PlayerEngine {
  private snapshot: Snapshot = { state: 'idle', station: null, lastError: null }
  private listeners = new Set<() => void>()
  private audioInfo: AudioInfo | null = null
  private audioListeners = new Set<() => void>()
  /** The stream whose separate audio track is loading or playing now. */
  private renditionOf: string | null = null
  /** Streams whose separate audio track did not start: they play the old way until the next tap. */
  private renditionFailed = new Set<string>()
  private streamIndex = 0
  private attempt = 0
  private stateSince = 0
  private lastPosition = 0
  private lastProgressAt = 0
  private hls: HlsLike | null = null
  /** Increases on every new connection, so events from an old connection are ignored. */
  private generation = 0
  /** True while the engine itself pauses the element, so the 'pause' event is not read as an outside pause. */
  private selfPausing = false
  private retryTimer: number | null = null
  private teardownTimer: number | null = null
  private watchdog: number | null = null
  private readonly deps: EngineDeps

  constructor(deps: EngineDeps) {
    this.deps = deps
    const m = deps.media
    m.addEventListener('playing', () => this.onPlaying())
    m.addEventListener('timeupdate', () => this.onProgress())
    m.addEventListener('error', () => this.fail('media-error'))
    m.addEventListener('ended', () => this.fail('ended'))
    m.addEventListener('pause', () => this.onOutsidePause())
  }

  getSnapshot = (): Snapshot => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** A small store beside the snapshot: the audio path and bitrate of a TV channel. */
  getAudioInfo = (): AudioInfo | null => this.audioInfo

  subscribeAudio = (listener: () => void): (() => void) => {
    this.audioListeners.add(listener)
    return () => this.audioListeners.delete(listener)
  }

  play(station: Station): void {
    this.clearTimers()
    this.renditionFailed.clear() // a new tap may try the separate audio track again
    this.attempt = 0
    this.streamIndex = 0
    this.set({ station, lastError: null })
    void this.connect()
  }

  /** Pause keeps the media notification. The connection closes later. */
  pause(): void {
    if (this.snapshot.state === 'idle' || this.snapshot.state === 'paused') return
    this.generation += 1 // a connection still waiting for hls.js must not start
    this.selfPausing = true
    this.deps.media.pause()
    this.selfPausing = false
    this.enterPaused()
  }

  /** Always reconnects: a live stream must not replay an old buffer. */
  resume(): void {
    const { station } = this.snapshot
    if (station) this.play(station)
  }

  toggle(): void {
    const { state } = this.snapshot
    if (state === 'playing' || state === 'loading' || state === 'reconnecting') this.pause()
    else this.resume()
  }

  stop(): void {
    this.generation += 1
    this.clearTimers()
    this.release()
    this.setAudioInfo(null)
    this.set({ state: 'idle', station: null, lastError: null })
  }

  /** Network came back, or the app came back to the screen: one more try after a final failure. */
  retryIfFailed(): void {
    if (this.snapshot.state === 'failed') this.resume()
  }

  private async connect(): Promise<void> {
    const station = this.snapshot.station
    if (!station) return
    const stream = station.streams[this.streamIndex]
    const generation = ++this.generation
    this.release()
    this.setAudioInfo(null)
    this.set({ state: 'loading' })
    this.stateSince = this.deps.now() // also when the state was already 'loading'
    this.startWatchdog()

    const media = this.deps.media
    const nativeHls = this.canPlayHlsNatively()
    const audioOnly = stream.audioOnly === true
    // Audio of a TV channel always prefers hls.js: only hls.js can be told to skip the HD picture.
    let useNative = stream.format !== 'hls' || (nativeHls && !audioOnly)
    // A plain audio stream of a TV channel carries no picture: say so. Before any await.
    if (stream.format !== 'hls' && station.group === 'tvAudio') this.setAudioInfo({ path: 'direct', bitrate: null })
    if (!useNative) {
      // The master playlist is read while hls.js loads, so the step adds no wait of its own.
      const [hls, rendition] = await Promise.all([
        this.deps.createHls({ lowestLevel: audioOnly }),
        audioOnly && !this.renditionFailed.has(stream.url) ? this.findRendition(stream.url) : null,
      ])
      if (generation !== this.generation) {
        hls?.destroy()
        return
      }
      if (hls) {
        this.hls = hls
        hls.onFatal((reason) => {
          if (generation === this.generation) this.fail(reason)
        })
        if (audioOnly) {
          const declared = rendition?.bitrate ?? null
          this.renditionOf = rendition ? stream.url : null
          this.setAudioInfo({ path: rendition ? 'audio-rendition' : 'lowest-level', bitrate: declared })
          if (generation !== this.generation) return
          hls.onBitrate?.((bitrate) => {
            if (generation !== this.generation || declared !== null || !this.audioInfo) return
            this.setAudioInfo({ ...this.audioInfo, bitrate })
          })
        }
        // A separate audio track is a normal media playlist: played alone, no picture is downloaded.
        hls.loadSource(rendition?.url ?? stream.url)
        hls.attachMedia(media)
        if (generation !== this.generation) return
      } else if (nativeHls) {
        useNative = true
      } else {
        this.fail('no-hls-support')
        return
      }
    }
    if (useNative) media.src = stream.url
    media.play().catch((e: unknown) => {
      if (generation !== this.generation) return
      // NotAllowedError: the browser wants a tap first. Not a stream failure.
      if (e instanceof Error && e.name === 'NotAllowedError') {
        this.set({ lastError: e.name })
        this.enterPaused()
      }
      else if (e instanceof Error && e.name === 'AbortError') return
      else this.fail(e instanceof Error ? e.name : 'play-rejected')
    })
  }

  /** Never rejects: without a separate audio track the stream plays on its cheapest level. */
  private async findRendition(url: string): Promise<AudioRendition | null> {
    try {
      return (await this.deps.resolveAudioRendition?.(url)) ?? null
    } catch {
      return null
    }
  }

  private canPlayHlsNatively(): boolean {
    return this.deps.media.canPlayType('application/vnd.apple.mpegurl') !== ''
  }

  private onPlaying(): void {
    if (this.snapshot.state !== 'loading' && this.snapshot.state !== 'reconnecting') return
    this.attempt = 0
    this.lastPosition = this.deps.media.currentTime
    this.lastProgressAt = this.deps.now()
    this.set({ state: 'playing', lastError: null })
  }

  private onProgress(): void {
    const position = this.deps.media.currentTime
    if (position !== this.lastPosition) {
      this.lastPosition = position
      this.lastProgressAt = this.deps.now()
    }
  }

  /** A phone call or another app took the audio. Do not fight it with a reconnect. */
  private onOutsidePause(): void {
    if (this.selfPausing) return
    // A stream that ended also fires `pause` first: leave it to the `ended` handler, which moves on.
    if (this.deps.media.ended) return
    const { state } = this.snapshot
    if (state !== 'playing' && state !== 'loading' && state !== 'reconnecting') return
    this.generation += 1
    this.enterPaused()
  }

  /** Paused: no watchdog, no retry, and the connection closes after a minute. */
  private enterPaused(): void {
    this.clearTimers()
    this.set({ state: 'paused' })
    this.teardownTimer = this.deps.setTimeout(() => this.release(), TEARDOWN_AFTER_PAUSE_MS)
  }

  private fail(reason: string): void {
    const { state, station } = this.snapshot
    if (!station || state === 'idle' || state === 'paused' || state === 'failed') return
    if (this.retryTimer !== null) return // a retry is already scheduled
    this.stopWatchdog()
    this.set({ lastError: reason })

    // The separate audio track never started: play the same stream the old way, at once.
    if (this.renditionOf !== null && state === 'loading') {
      this.renditionFailed.add(this.renditionOf)
      void this.connect()
      return
    }

    if (this.streamIndex < station.streams.length - 1) {
      this.streamIndex += 1
      void this.connect()
      return
    }
    if (this.attempt < RETRY_DELAYS_MS.length) {
      const base = RETRY_DELAYS_MS[this.attempt]
      const delay = Math.round(base * (0.8 + 0.4 * this.deps.random()))
      this.attempt += 1
      this.release()
      this.set({ state: 'reconnecting' })
      this.retryTimer = this.deps.setTimeout(() => {
        this.retryTimer = null
        this.streamIndex = 0
        void this.connect()
      }, delay)
      return
    }
    this.release()
    this.set({ state: 'failed' })
  }

  private startWatchdog(): void {
    this.stopWatchdog()
    this.watchdog = this.deps.setInterval(() => this.checkHealth(), WATCHDOG_TICK_MS)
  }

  private stopWatchdog(): void {
    if (this.watchdog !== null) this.deps.clearInterval(this.watchdog)
    this.watchdog = null
  }

  private checkHealth(): void {
    const now = this.deps.now()
    const { state } = this.snapshot
    if (state === 'loading' && now - this.stateSince > LOAD_LIMIT_MS) this.fail('load-timeout')
    else if (state === 'playing' && now - this.lastProgressAt > STALL_LIMIT_MS) this.fail('stalled')
  }

  /** Closes the connection. The element stays, so the app keeps one audio element for its whole life. */
  private release(): void {
    this.hls?.destroy()
    this.hls = null
    this.renditionOf = null
    const m = this.deps.media
    this.selfPausing = true
    m.pause()
    this.selfPausing = false
    m.removeAttribute('src')
    m.load()
  }

  private clearTimers(): void {
    this.stopWatchdog()
    if (this.retryTimer !== null) this.deps.clearTimeout(this.retryTimer)
    if (this.teardownTimer !== null) this.deps.clearTimeout(this.teardownTimer)
    this.retryTimer = null
    this.teardownTimer = null
  }

  private setAudioInfo(next: AudioInfo | null): void {
    const prev = this.audioInfo
    if (prev === next || (prev && next && prev.path === next.path && prev.bitrate === next.bitrate)) return
    this.audioInfo = next
    this.audioListeners.forEach((l) => l())
  }

  private set(patch: Partial<Snapshot>): void {
    if (patch.state && patch.state !== this.snapshot.state) this.stateSince = this.deps.now()
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((l) => l())
  }
}
