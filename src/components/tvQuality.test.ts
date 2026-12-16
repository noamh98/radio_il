import { describe, expect, it } from 'vitest'
import { AUTO_LABEL, buildQualityOptions, pickLevelForSavedHeight, qualityLabel } from './tvQuality'

const auto = { value: -1, label: AUTO_LABEL, height: 0 }

describe('buildQualityOptions', () => {
  it('gives only automatic for an empty list', () => {
    expect(buildQualityOptions([])).toEqual([auto])
  })

  it('sorts from high to low, whatever the manifest order', () => {
    const levels = [
      { height: 360, bitrate: 800_000 },
      { height: 1080, bitrate: 5_000_000 },
      { height: 720, bitrate: 2_500_000 },
    ]
    expect(buildQualityOptions(levels)).toEqual([
      auto,
      { value: 1, label: '1080p', height: 1080 },
      { value: 2, label: '720p', height: 720 },
      { value: 0, label: '360p', height: 360 },
    ])
  })

  it('keeps the higher bitrate when two levels share a height', () => {
    const levels = [
      { height: 720, bitrate: 1_800_000 },
      { height: 720, bitrate: 3_000_000 },
      { height: 480, bitrate: 1_200_000 },
      { height: 480, bitrate: 900_000 },
    ]
    expect(buildQualityOptions(levels)).toEqual([
      auto,
      { value: 1, label: '720p', height: 720 },
      { value: 2, label: '480p', height: 480 },
    ])
  })

  it('labels an unknown height by its bitrate and puts it after the known ones', () => {
    const levels = [
      { height: 0, bitrate: 1_499_600 },
      { bitrate: 600_000 },
      { height: 480, bitrate: 900_000 },
    ]
    expect(buildQualityOptions(levels)).toEqual([
      auto,
      { value: 2, label: '480p', height: 480 },
      { value: 0, label: '1500 kbps', height: 0 },
      { value: 1, label: '600 kbps', height: 0 },
    ])
  })

  it('labels a level with no height and no bitrate without failing', () => {
    expect(qualityLabel({})).toBe('0 kbps')
  })
})

describe('pickLevelForSavedHeight', () => {
  const levels = [
    { height: 360, bitrate: 800_000 },
    { height: 720, bitrate: 1_800_000 },
    { height: 720, bitrate: 3_000_000 },
    { height: 1080, bitrate: 5_000_000 },
  ]

  it('picks the exact height, at its higher bitrate', () => {
    expect(pickLevelForSavedHeight(levels, 720)).toBe(2)
  })

  it('picks the closest height below the saved one', () => {
    expect(pickLevelForSavedHeight(levels, 900)).toBe(2)
    expect(pickLevelForSavedHeight(levels, 2160)).toBe(3)
    expect(pickLevelForSavedHeight(levels, 480)).toBe(0)
  })

  it('falls back to automatic when every level is above the saved height', () => {
    expect(pickLevelForSavedHeight(levels, 240)).toBe(-1)
  })

  it('falls back to automatic with nothing saved, a bad value or no levels', () => {
    expect(pickLevelForSavedHeight(levels, null)).toBe(-1)
    expect(pickLevelForSavedHeight(levels, Number.NaN)).toBe(-1)
    expect(pickLevelForSavedHeight(levels, 0)).toBe(-1)
    expect(pickLevelForSavedHeight([], 720)).toBe(-1)
  })

  it('never matches a level of unknown height', () => {
    expect(pickLevelForSavedHeight([{ bitrate: 900_000 }], 720)).toBe(-1)
  })

  it('returns a value that the menu offers', () => {
    const values = buildQualityOptions(levels).map((o) => o.value)
    expect(values).toContain(pickLevelForSavedHeight(levels, 720))
  })
})
