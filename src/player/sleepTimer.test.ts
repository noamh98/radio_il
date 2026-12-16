import { describe, expect, it, vi } from 'vitest'
import { createSleepTimer, remainingMinutes } from './sleepTimer'

function setup() {
  vi.useFakeTimers()
  const onEnd = vi.fn()
  const timer = createSleepTimer({
    onEnd,
    now: () => Date.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id) => clearTimeout(id),
    setInterval: (fn, ms) => setInterval(fn, ms) as unknown as number,
    clearInterval: (id) => clearInterval(id),
  })
  return { onEnd, timer }
}

describe('sleep timer', () => {
  it('fires onEnd exactly at the end and then is off', () => {
    const { onEnd, timer } = setup()
    timer.start(15)
    vi.advanceTimersByTime(15 * 60000 - 1)
    expect(onEnd).not.toHaveBeenCalled()
    expect(timer.getSnapshot().active).toBe(true)
    vi.advanceTimersByTime(1)
    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(timer.getSnapshot().active).toBe(false)
    vi.advanceTimersByTime(60 * 60000)
    expect(onEnd).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
  it('cancel prevents it', () => {
    const { onEnd, timer } = setup()
    timer.start(30)
    timer.cancel()
    vi.advanceTimersByTime(60 * 60000)
    expect(onEnd).not.toHaveBeenCalled()
    expect(timer.getSnapshot().active).toBe(false)
    vi.useRealTimers()
  })
  it('restart replaces the old timer', () => {
    const { onEnd, timer } = setup()
    timer.start(15)
    vi.advanceTimersByTime(10 * 60000)
    timer.start(45)
    vi.advanceTimersByTime(20 * 60000)
    expect(onEnd).not.toHaveBeenCalled()
    vi.advanceTimersByTime(25 * 60000)
    expect(onEnd).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
  it('reports remaining minutes rounded up', () => {
    const { timer } = setup()
    timer.start(30)
    vi.advanceTimersByTime(60000)
    expect(remainingMinutes(timer.getSnapshot())).toBe(29)
    timer.cancel()
    vi.useRealTimers()
  })
})
