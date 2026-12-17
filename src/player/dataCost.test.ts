import { describe, expect, it } from 'vitest'
import { isMeteredConnection, mbPerHourRounded, shouldWarnCellular, showsDataCost } from './dataCost'

describe('mbPerHourRounded', () => {
  it('converts a bitrate to megabytes per hour, rounded to 10', () => {
    expect(mbPerHourRounded(128_000)).toBe(60) // 57.6
    expect(mbPerHourRounded(650_000)).toBe(290) // 292.5
    expect(mbPerHourRounded(1_270_000)).toBe(570) // 571.5
    expect(mbPerHourRounded(8_000)).toBe(10) // never "about 0"
  })
  it('is null when the bitrate is not known', () => {
    for (const value of [null, undefined, 0, -5, NaN, Infinity]) expect(mbPerHourRounded(value)).toBeNull()
  })
})

describe('isMeteredConnection', () => {
  it('is true on cellular and with data saver', () => {
    expect(isMeteredConnection({ type: 'cellular' })).toBe(true)
    expect(isMeteredConnection({ type: 'wifi', saveData: true })).toBe(true)
  })
  it('is false on wifi, and when the browser does not say', () => {
    expect(isMeteredConnection({ type: 'wifi', saveData: false })).toBe(false)
    expect(isMeteredConnection({})).toBe(false) // Chrome desktop: no type
    expect(isMeteredConnection(undefined)).toBe(false) // Safari, Firefox: no navigator.connection
    expect(isMeteredConnection(null)).toBe(false)
  })
})

describe('shouldWarnCellular', () => {
  const tvAudio = { group: 'tvAudio' } as const
  it('warns for the sound of a TV channel while data flows on a metered connection', () => {
    expect(shouldWarnCellular(tvAudio, 'playing', true)).toBe(true)
    expect(shouldWarnCellular(tvAudio, 'loading', true)).toBe(true)
    expect(shouldWarnCellular(tvAudio, 'reconnecting', true)).toBe(true)
  })
  it('does not warn on wifi, for a radio station, without a station, or when nothing loads', () => {
    expect(shouldWarnCellular(tvAudio, 'playing', false)).toBe(false)
    expect(shouldWarnCellular({ group: 'public' }, 'playing', true)).toBe(false)
    expect(shouldWarnCellular(null, 'playing', true)).toBe(false)
    expect(shouldWarnCellular(tvAudio, 'paused', true)).toBe(false)
    expect(shouldWarnCellular(tvAudio, 'failed', true)).toBe(false)
    expect(shouldWarnCellular(tvAudio, 'idle', true)).toBe(false)
  })
})

describe('direct path', () => {
  it('no cellular warning on the direct path', () => {
    expect(shouldWarnCellular({ group: 'tvAudio' }, 'playing', true, 'direct')).toBe(false)
    expect(shouldWarnCellular({ group: 'tvAudio' }, 'playing', true, 'lowest-level')).toBe(true)
    expect(shouldWarnCellular({ group: 'tvAudio' }, 'playing', true, null)).toBe(true)
  })
})

describe('warming', () => {
  it('no cellular warning while warming', () => {
    expect(shouldWarnCellular({ group: 'tvAudio' }, 'playing', true, 'lowest-level', true)).toBe(false)
    expect(shouldWarnCellular({ group: 'tvAudio' }, 'playing', true, 'lowest-level', false)).toBe(true)
  })
  it('dataCost line hidden while warming', () => {
    expect(showsDataCost({ group: 'tvAudio' }, 'playing', true)).toBe(false)
    expect(showsDataCost({ group: 'tvAudio' }, 'playing', false)).toBe(true)
  })
})

describe('showsDataCost', () => {
  it('is for the sound of a TV channel only, while data flows', () => {
    expect(showsDataCost({ group: 'tvAudio' }, 'playing')).toBe(true)
    expect(showsDataCost({ group: 'tvAudio' }, 'paused')).toBe(false)
    expect(showsDataCost({ group: 'music' }, 'playing')).toBe(false)
    expect(showsDataCost(null, 'playing')).toBe(false)
  })
})
