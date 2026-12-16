import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSleepTimerStore } from './sleepTimerStore'

function setup() {
  vi.useFakeTimers()
  const pause = vi.fn()
  const store = createSleepTimerStore({
    onEnd: pause,
    now: () => Date.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id) => clearTimeout(id),
    setInterval: (fn, ms) => setInterval(fn, ms) as unknown as number,
    clearInterval: (id) => clearInterval(id),
  })
  return { pause, store }
}

afterEach(() => vi.useRealTimers())

describe('sleep timer store', () => {
  it('onSleepEnd calls every listener', () => {
    const { store } = setup()
    const a = vi.fn()
    const b = vi.fn()
    store.onSleepEnd(a)
    store.onSleepEnd(b)
    store.start(15)
    vi.advanceTimersByTime(15 * 60000)
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(1)
  })
  it('a removed listener is not called', () => {
    const { store } = setup()
    const a = vi.fn()
    const off = store.onSleepEnd(a)
    off()
    store.start(15)
    vi.advanceTimersByTime(15 * 60000)
    expect(a).not.toHaveBeenCalled()
  })
  it('the end pauses the engine and notifies the TV listener', () => {
    const { pause, store } = setup()
    const tv = vi.fn()
    store.onSleepEnd(tv)
    store.start(30)
    vi.advanceTimersByTime(30 * 60000 - 1)
    expect(pause).not.toHaveBeenCalled()
    expect(tv).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(pause).toHaveBeenCalledTimes(1)
    expect(tv).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot().active).toBe(false)
  })
  it('cancel notifies nobody', () => {
    const { pause, store } = setup()
    const tv = vi.fn()
    store.onSleepEnd(tv)
    store.start(30)
    store.cancel()
    vi.advanceTimersByTime(60 * 60000)
    expect(pause).not.toHaveBeenCalled()
    expect(tv).not.toHaveBeenCalled()
  })
})
