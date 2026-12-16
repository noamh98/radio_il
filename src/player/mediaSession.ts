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
  handle('play', () => engine.resume())
  handle('pause', () => engine.pause())
  handle('stop', () => engine.stop())
  const go = (step: 1 | -1) => () => {
    const next = deps.neighbor(step)
    if (next) engine.play(next)
  }
  handle('nexttrack', go(1))
  handle('previoustrack', go(-1))
  // Live radio has no timeline.
  handle('seekbackward', null)
  handle('seekforward', null)
  handle('seekto', null)

  let shownId: string | null = null
  const update = () => {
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
  update()
  return engine.subscribe(update)
}
