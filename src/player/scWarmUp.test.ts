import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { warmUp } from './scWarmUp'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** A fetch that records its init and rejects when its signal aborts. */
function hangingFetch() {
  const seen: { init?: RequestInit } = {}
  const fn = vi.fn((_url: string, init: RequestInit) => {
    seen.init = init
    return new Promise<unknown>((_res, rej) => {
      init.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))
    })
  })
  return { fn, seen }
}

describe('warmUp', () => {
  it('warmUp uses mode no-cors, cache no-store, credentials include', async () => {
    const fn = vi.fn((...args: [string, RequestInit]) => (void args, Promise.resolve({})))
    await warmUp('https://x.test/sc', { fetch: fn, signal: new AbortController().signal, timeoutMs: 1000 })
    expect(fn.mock.calls[0][1]).toMatchObject({ mode: 'no-cors', cache: 'no-store', credentials: 'include' })
  })

  it('warmUp resolves ok when the response arrives and aborts the body', async () => {
    let init: RequestInit | undefined
    const fn = vi.fn((_u: string, i: RequestInit) => ((init = i), Promise.resolve({})))
    const r = await warmUp('https://x.test/sc', { fetch: fn, signal: new AbortController().signal, timeoutMs: 1000 })
    expect(r).toMatchObject({ ok: true })
    expect(init?.signal?.aborted).toBe(true)
  })

  it('network error is reported as network', async () => {
    const fn = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await warmUp('u', { fetch: fn, signal: new AbortController().signal, timeoutMs: 1000 })).toEqual({ ok: false, reason: 'network' })
  })

  it('false after the time limit (timeout), and the request is aborted', async () => {
    const { fn, seen } = hangingFetch()
    const p = warmUp('u', { fetch: fn, signal: new AbortController().signal, timeoutMs: 20000 })
    await vi.advanceTimersByTimeAsync(20000)
    expect(await p).toEqual({ ok: false, reason: 'timeout' })
    expect(seen.init?.signal?.aborted).toBe(true)
  })

  it('false at once when the signal is aborted', async () => {
    const { fn, seen } = hangingFetch()
    const ctl = new AbortController()
    const p = warmUp('u', { fetch: fn, signal: ctl.signal, timeoutMs: 20000 })
    ctl.abort()
    expect(await p).toEqual({ ok: false, reason: 'aborted' })
    expect(seen.init?.signal?.aborted).toBe(true)
    const pre = await warmUp('u', { fetch: fn, signal: ctl.signal, timeoutMs: 1 })
    expect(pre).toEqual({ ok: false, reason: 'aborted' })
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
