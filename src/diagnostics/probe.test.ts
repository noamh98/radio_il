import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Station, Stream } from '../data/stations.schema'
import { probePathFor, probeStream, waitForPlayback } from './probe'

class FakeEl extends EventTarget {
  currentTime = 0
  error: { code: number } | null = null
  play = vi.fn(() => Promise.resolve())
}
const asEl = (e: FakeEl) => e as unknown as HTMLMediaElement

afterEach(() => vi.unstubAllGlobals())

describe('waitForPlayback', () => {
  it('an aborted signal ends waitForPlayback at once', async () => {
    const el = new FakeEl()
    const ctl = new AbortController()
    const p = waitForPlayback(asEl(el), () => {}, ctl.signal)
    ctl.abort()
    await expect(p).resolves.toMatchObject({ ok: false, error: 'cancelled' })
  })

  it('an already aborted signal resolves without playing', async () => {
    const el = new FakeEl()
    const ctl = new AbortController()
    ctl.abort()
    await expect(waitForPlayback(asEl(el), () => {}, ctl.signal)).resolves.toMatchObject({ error: 'cancelled' })
  })

  it('still resolves ok when time advances', async () => {
    const el = new FakeEl()
    const p = waitForPlayback(asEl(el), () => {}, new AbortController().signal)
    el.currentTime = 1
    el.dispatchEvent(new Event('timeupdate'))
    await expect(p).resolves.toMatchObject({ ok: true })
  })
})

describe('probeStream', () => {
  it('an aborted probe reports cancelled, not a stream failure', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const ctl = new AbortController()
    ctl.abort()
    const station = { id: 's', name: 'S' } as Station
    const stream = { url: 'https://x.test/a', format: 'hls' } as Stream
    const result = await probeStream(station, stream, 'audio-lowest', ctl.signal)
    expect(result).toEqual({ cancelled: true })
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('probePathFor', () => {
  it('probePathFor returns native-audio for an aac stream in audio-lowest mode', () => {
    expect(probePathFor({ format: 'aac' }, 'audio-lowest')).toBe('native-audio')
    expect(probePathFor({ format: 'mp3' }, 'audio-lowest')).toBe('native-audio')
    expect(probePathFor({ format: 'hls' }, 'audio-lowest')).toBe('hls-lowest')
    expect(probePathFor({ format: 'aac' }, 'video')).toBe('full')
  })

  it('an aac stream in audio-lowest mode plays in an audio element, with no master read', async () => {
    const tags: string[] = []
    class El extends FakeEl {
      muted = false
      preload = ''
      src = ''
      canPlayType = () => ''
      pause = () => {}
      removeAttribute = () => {}
      load = () => {}
      constructor() {
        super()
        this.play = vi.fn(() => {
          this.currentTime = 1
          queueMicrotask(() => this.dispatchEvent(new Event('timeupdate')))
          return Promise.resolve()
        })
      }
    }
    vi.stubGlobal('document', { createElement: (t: string) => (tags.push(t), new El()) })
    const fetchSpy = vi.fn(() => Promise.resolve({ status: 200, headers: new Headers({ 'content-type': 'audio/aac' }) }))
    vi.stubGlobal('fetch', fetchSpy)
    const r = await probeStream({ id: 's', name: 'S' } as Station, { url: 'https://x.test/a', format: 'aac' } as Stream, 'audio-lowest', new AbortController().signal)
    expect(r).toMatchObject({ native: { ok: true }, hlsjs: null, audio: { path: 'sc', bitrate: null } })
    expect(tags).toEqual(['audio', 'audio'])
    expect(fetchSpy).toHaveBeenCalledTimes(2) // the warm-up and the header probe, no master playlist
  })

  describe('sc probe order', () => {
    function setup(opts: { fetchImpl?: (url: string, init?: RequestInit) => Promise<unknown>; play?: (el: FakeEl) => void } = {}) {
      const log: string[] = []
      class El extends FakeEl {
        muted = false
        preload = ''
        src = ''
        canPlayType = () => ''
        pause = () => {}
        removeAttribute = () => {}
        load = () => {}
        constructor() {
          super()
          log.push('audio')
          this.play = vi.fn(() => {
            if (opts.play) opts.play(this)
            else {
              this.currentTime = 1
              queueMicrotask(() => this.dispatchEvent(new Event('timeupdate')))
            }
            return Promise.resolve()
          })
        }
      }
      vi.stubGlobal('document', { createElement: () => new El() })
      const inits: (RequestInit | undefined)[] = []
      vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
        inits.push(init)
        log.push(init?.mode === 'no-cors' ? 'fetch-warm' : 'fetch-headers')
        if (opts.fetchImpl) return opts.fetchImpl(url, init)
        return Promise.resolve({ status: 200, headers: new Headers({ 'content-type': 'audio/aac' }) })
      }))
      return { log, inits }
    }
    const run = (signal = new AbortController().signal) =>
      probeStream({ id: 's', name: 'S' } as Station, { url: 'https://x.test/a', format: 'aac' } as Stream, 'audio-lowest', signal)

    it('sc probe order: warm-up fetch (no-cors), then audio element, then a second audio element; probeHeaders last', async () => {
      const { log, inits } = setup()
      await run()
      expect(log).toEqual(['fetch-warm', 'audio', 'audio', 'fetch-headers'])
      expect(inits[0]).toMatchObject({ mode: 'no-cors', cache: 'no-store', credentials: 'include' })
    })

    it('the sc result carries warm.fetch and warm.again', async () => {
      setup()
      const r = await run()
      expect(r).toMatchObject({ warm: { fetch: { ok: true }, again: { ok: true } }, native: { ok: true } })
    })

    it('a signal aborted during the warm-up returns cancelled and plays nothing', async () => {
      const ctl = new AbortController()
      const modes: (string | undefined)[] = []
      const { log } = setup({
        fetchImpl: (_u, init) =>
          new Promise((_res, rej) => {
            modes.push(init?.mode)
            init?.signal?.addEventListener('abort', () => rej(new DOMException('x', 'AbortError')))
            queueMicrotask(() => ctl.abort())
          }),
      })
      expect(await run(ctl.signal)).toEqual({ cancelled: true })
      expect(modes).toEqual(['no-cors']) // stopped in the warm-up, the first step
      expect(log).not.toContain('audio')
    })

    it('a failed warm-up is reported and the native probe still runs', async () => {
      const { log } = setup({ fetchImpl: (_u, init) => (init?.mode === 'no-cors' ? Promise.reject(new TypeError('net')) : Promise.resolve({ status: 200, headers: new Headers() })) })
      const r = await run()
      expect(r).toMatchObject({ warm: { fetch: { ok: false, error: 'network' } }, native: { ok: true } })
      expect(log).toContain('audio')
    })
  })
})
