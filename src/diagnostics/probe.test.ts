import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Station, Stream } from '../data/stations.schema'
import { probeStream, waitForPlayback } from './probe'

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
