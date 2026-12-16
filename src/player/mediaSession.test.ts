import { describe, expect, it, vi } from 'vitest'
import type { Station } from '../data/stations.schema'
import type { PlayerEngine, PlayerState, Snapshot } from './engine'
import { attachMediaSession, claimMediaSession, type MediaSessionLike } from './mediaSession'

const station = (id: string, group: Station['group'] = 'public'): Station => ({
  id, name: `Name ${id}`, short: id, color: '#FFFFFF', group,
  streams: [{ url: 'https://x.example/live.mp3', format: 'mp3' }],
})
const a = station('a')
const b = station('b', 'army')

class FakeEngine {
  snapshot: Snapshot = { state: 'idle', station: null, lastError: null }
  listeners = new Set<() => void>()
  resume = vi.fn()
  pause = vi.fn()
  stop = vi.fn()
  play = vi.fn()
  getSnapshot = () => this.snapshot
  subscribe = (l: () => void) => {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }
  set(patch: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((l) => l())
  }
}

class FakeSession implements MediaSessionLike {
  metadata: unknown = undefined
  playbackState: MediaSessionLike['playbackState'] = 'none'
  handlers = new Map<string, (() => void) | null>()
  throwOn = new Set<string>()
  setActionHandler(action: string, handler: (() => void) | null) {
    if (this.throwOn.has(action)) throw new TypeError('unsupported')
    this.handlers.set(action, handler)
  }
}

class FakeMetadata {
  constructor(public init: Record<string, unknown>) {}
}

function setup(neighborResult: Station | null = b, throwOn: string[] = []) {
  const engine = new FakeEngine()
  const session = new FakeSession()
  throwOn.forEach((x) => session.throwOn.add(x))
  const neighbor = vi.fn(() => neighborResult)
  attachMediaSession(engine as unknown as PlayerEngine, {
    mediaSession: session,
    MediaMetadata: FakeMetadata as never,
    neighbor,
    baseURI: 'https://example.com/app/',
  })
  return { engine, session, neighbor }
}

describe('attachMediaSession', () => {
  it('sets metadata on first play', () => {
    const { engine, session } = setup()
    engine.set({ state: 'loading', station: a })
    const meta = session.metadata as FakeMetadata
    expect(meta.init).toMatchObject({ title: 'Name a', artist: 'תאגיד השידור', album: 'רדיו ישראלי' })
    const art = meta.init.artwork as { src: string; sizes: string }[]
    expect(art.map((x) => x.sizes)).toEqual(['96x96', '192x192', '512x512'])
    expect(art[0].src).toBe('https://example.com/app/icons/icon-192.png')
    expect(art[2].src).toBe('https://example.com/app/icons/icon-512.png')
  })

  it('does not set metadata again on a state-only change', () => {
    const { engine, session } = setup()
    engine.set({ state: 'loading', station: a })
    const first = session.metadata
    engine.set({ state: 'playing' })
    expect(session.metadata).toBe(first)
  })

  it('sets metadata again when the station changes', () => {
    const { engine, session } = setup()
    engine.set({ state: 'playing', station: a })
    const first = session.metadata
    engine.set({ station: b })
    expect(session.metadata).not.toBe(first)
    expect((session.metadata as FakeMetadata).init).toMatchObject({ title: 'Name b', artist: 'גלי צה"ל' })
  })

  it('maps all six states to a playback state', () => {
    const { engine, session } = setup()
    const expected: Record<PlayerState, string> = {
      loading: 'playing', playing: 'playing', reconnecting: 'playing',
      paused: 'paused', failed: 'paused', idle: 'none',
    }
    engine.set({ station: a })
    for (const [state, playback] of Object.entries(expected)) {
      if (state === 'idle') continue
      engine.set({ state: state as PlayerState })
      expect(session.playbackState).toBe(playback)
    }
    engine.set({ state: 'idle', station: null })
    expect(session.playbackState).toBe('none')
    expect(session.metadata).toBeNull()
  })

  it('wires play, pause and stop to the engine', () => {
    const { engine, session } = setup()
    session.handlers.get('play')?.()
    session.handlers.get('pause')?.()
    session.handlers.get('stop')?.()
    expect(engine.resume).toHaveBeenCalledOnce()
    expect(engine.pause).toHaveBeenCalledOnce()
    expect(engine.stop).toHaveBeenCalledOnce()
  })

  it('plays the neighbor on next and previous', () => {
    const { engine, session, neighbor } = setup(b)
    session.handlers.get('nexttrack')?.()
    expect(neighbor).toHaveBeenLastCalledWith(1)
    session.handlers.get('previoustrack')?.()
    expect(neighbor).toHaveBeenLastCalledWith(-1)
    expect(engine.play).toHaveBeenCalledTimes(2)
    expect(engine.play).toHaveBeenCalledWith(b)
  })

  it('does nothing on next when there is no neighbor', () => {
    const { engine, session } = setup(null)
    session.handlers.get('nexttrack')?.()
    expect(engine.play).not.toHaveBeenCalled()
  })

  it('sets the seek handlers to null', () => {
    const { session } = setup()
    for (const action of ['seekbackward', 'seekforward', 'seekto']) {
      expect(session.handlers.has(action)).toBe(true)
      expect(session.handlers.get(action)).toBeNull()
    }
  })

  it('survives a throwing setActionHandler', () => {
    const { session } = setup(b, ['seekto', 'play'])
    expect(session.handlers.has('pause')).toBe(true)
    expect(session.handlers.has('nexttrack')).toBe(true)
    expect(session.handlers.has('seekbackward')).toBe(true)
  })

  it('does nothing when mediaSession is undefined', () => {
    const engine = new FakeEngine()
    const off = attachMediaSession(engine as unknown as PlayerEngine, {
      mediaSession: undefined,
      MediaMetadata: FakeMetadata as never,
      neighbor: () => null,
    })
    expect(() => engine.set({ state: 'playing', station: a })).not.toThrow()
    expect(engine.listeners.size).toBe(0)
    expect(() => off()).not.toThrow()
  })
})

describe('claimMediaSession (TV)', () => {
  it('the TV takes play, pause and stop while it is open', () => {
    const { engine, session } = setup()
    const tv = { play: vi.fn(), pause: vi.fn(), stop: vi.fn() }
    claimMediaSession(session, FakeMetadata as never, { title: 'כאן 11', artist: 'טלוויזיה' }, tv)
    session.handlers.get('pause')?.()
    session.handlers.get('play')?.()
    expect(tv.pause).toHaveBeenCalledOnce()
    expect(tv.play).toHaveBeenCalledOnce()
    expect(engine.pause).not.toHaveBeenCalled()
    expect(engine.resume).not.toHaveBeenCalled()
    expect(session.handlers.get('nexttrack')).toBeNull()
    expect((session.metadata as FakeMetadata).init.title).toBe('כאן 11')
  })

  it('radio changes do not overwrite the TV metadata while claimed', () => {
    const { engine, session } = setup()
    const claim = claimMediaSession(session, FakeMetadata as never, { title: 'TV', artist: 'x' }, { play: vi.fn(), pause: vi.fn(), stop: vi.fn() })
    claim.setPlaying(true)
    engine.set({ state: 'paused', station: a })
    expect((session.metadata as FakeMetadata).init.title).toBe('TV')
    expect(session.playbackState).toBe('playing')
    claim.release()
  })

  it('release gives the controls and the metadata back to the radio', () => {
    const { engine, session } = setup()
    engine.set({ state: 'paused', station: a })
    const claim = claimMediaSession(session, FakeMetadata as never, { title: 'TV', artist: 'x' }, { play: vi.fn(), pause: vi.fn(), stop: vi.fn() })
    claim.release()
    session.handlers.get('play')?.()
    expect(engine.resume).toHaveBeenCalledOnce()
    expect((session.metadata as FakeMetadata).init.title).toBe('Name a')
    expect(session.playbackState).toBe('paused')
  })

  it('a second release does nothing', () => {
    const { session } = setup()
    const claim = claimMediaSession(session, FakeMetadata as never, { title: 'TV', artist: 'x' }, { play: vi.fn(), pause: vi.fn(), stop: vi.fn() })
    claim.release()
    session.metadata = 'kept'
    claim.release()
    expect(session.metadata).toBe('kept')
  })

  it('no media session: no crash', () => {
    const claim = claimMediaSession(undefined, undefined, { title: 'TV', artist: 'x' }, { play: vi.fn(), pause: vi.fn(), stop: vi.fn() })
    claim.setPlaying(true)
    claim.release()
  })
})
