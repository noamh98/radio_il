import { groupLabels, type Station } from '../data/stations.schema'
import type { PlayerEngine, PlayerState } from './engine'

type ArtworkEntry = { src: string; sizes: string; type: string }
type MetadataInit = { title: string; artist: string; album: string; artwork: ArtworkEntry[] }
type Action = 'play' | 'pause' | 'stop' | 'nexttrack' | 'previoustrack' | 'seekbackward' | 'seekforward' | 'seekto'

/** The part of navigator.mediaSession this module uses. Tests pass a fake. */
export interface MediaSessionLike {
  metadata: unknown
  playbackState: 'none' | 'paused' | 'playing'
  setActionHandler(action: Action, handler: (() => void) | null): void
}

export type MediaSessionDeps = {
  mediaSession: MediaSessionLike | undefined
  MediaMetadata: new (init: MetadataInit) => unknown
  /** The station to switch to, or null when there is none. */
  neighbor: (step: 1 | -1) => Station | null
  /** Base for artwork URLs. Defaults to document.baseURI. */
  baseURI?: string
}

const ALBUM = 'רדיו ישראלי'

/** While another player (the TV) holds the session, radio updates are not shown. */
let claimed = false
/** Puts the radio handlers and metadata back. Set by attachMediaSession. */
let restoreRadio: (() => void) | null = null

const PLAYBACK: Record<PlayerState, MediaSessionLike['playbackState']> = {
  idle: 'none',
  loading: 'playing',
  playing: 'playing',
  reconnecting: 'playing',
  paused: 'paused',
  failed: 'paused',
}

/** Lock-screen and notification controls. Returns an unsubscribe function. */
export function attachMediaSession(engine: PlayerEngine, deps: MediaSessionDeps): () => void {
  const session = deps.mediaSession
  if (!session) return () => {}

  const base = deps.baseURI ?? (typeof document !== 'undefined' ? document.baseURI : 'http://localhost/')
  const url = (path: string) => new URL(path, base).href
  const artwork: ArtworkEntry[] = [
    { src: url('icons/icon-192.png'), sizes: '96x96', type: 'image/png' },
    { src: url('icons/icon-192.png'), sizes: '192x192', type: 'image/png' },
    { src: url('icons/icon-512.png'), sizes: '512x512', type: 'image/png' },
  ]

  const handle = (action: Action, handler: (() => void) | null) => {
    try {
      session.setActionHandler(action, handler)
    } catch {
      // Unsupported action in this browser.
    }
  }
  const go = (step: 1 | -1) => () => {
    const next = deps.neighbor(step)
    if (next) engine.play(next)
  }

  let shownId: string | null = null
  const applyRadio = () => {
    handle('play', () => engine.resume())
    handle('pause', () => engine.pause())
    handle('stop', () => engine.stop())
    handle('nexttrack', go(1))
    handle('previoustrack', go(-1))
    // Live radio has no timeline.
    handle('seekbackward', null)
    handle('seekforward', null)
    handle('seekto', null)
    shownId = null
    update()
  }
  const update = () => {
    if (claimed) return
    const { state, station } = engine.getSnapshot()
    session.playbackState = PLAYBACK[state]
    if (!station || state === 'idle') {
      if (shownId !== null) session.metadata = null
      shownId = null
      return
    }
    if (station.id === shownId) return
    shownId = station.id
    session.metadata = new deps.MediaMetadata({
      title: station.name,
      artist: groupLabels[station.group],
      album: ALBUM,
      artwork,
    })
  }
  restoreRadio = applyRadio
  applyRadio()
  return engine.subscribe(update)
}

export type Claim = {
  setPlaying(playing: boolean): void
  /** Gives the session back to the radio. */
  release(): void
}

/**
 * The TV takes the lock-screen and headset controls while a channel is open.
 * Without this, "pause" on the lock screen would pause the radio, not the TV.
 */
export function claimMediaSession(
  session: MediaSessionLike | undefined,
  MediaMetadataCtor: MediaSessionDeps['MediaMetadata'] | undefined,
  info: { title: string; artist: string },
  handlers: { play: () => void; pause: () => void; stop: () => void },
): Claim {
  if (!session) return { setPlaying: () => {}, release: () => {} }
  claimed = true
  const handle = (action: Action, handler: (() => void) | null) => {
    try {
      session.setActionHandler(action, handler)
    } catch {
      // Unsupported action in this browser.
    }
  }
  handle('play', handlers.play)
  handle('pause', handlers.pause)
  handle('stop', handlers.stop)
  for (const action of ['nexttrack', 'previoustrack', 'seekbackward', 'seekforward', 'seekto'] as const) handle(action, null)
  if (MediaMetadataCtor) session.metadata = new MediaMetadataCtor({ title: info.title, artist: info.artist, album: ALBUM, artwork: [] })
  session.playbackState = 'paused'
  let released = false
  return {
    setPlaying: (playing) => {
      if (!released) session.playbackState = playing ? 'playing' : 'paused'
    },
    release: () => {
      if (released) return
      released = true
      claimed = false
      session.metadata = null
      session.playbackState = 'none'
      restoreRadio?.()
    },
  }
}
