import { describe, expect, it } from 'vitest'
import { checkSets } from './sets'
import { countPlaying, levelText, mbPerHour, reportHeader, toReport, verdictOf, type LevelInfo, type ProbeResult } from './summary'

const base: ProbeResult = {
  stationId: 's', stationName: 'S', url: 'https://a.example/s', format: 'hls',
  httpStatus: 200, contentType: 'audio/mpeg', cors: 'ok',
  native: { ok: false, ms: null, error: 'timeout' }, hlsjs: null,
}

describe('diagnostics summary', () => {
  it('fails when no playback path works', () => {
    expect(verdictOf(base)).toBe('fails')
  })
  it('plays when only hls.js works', () => {
    expect(verdictOf({ ...base, hlsjs: { ok: true, ms: 900 } })).toBe('plays')
  })
  it('plays when native works', () => {
    expect(verdictOf({ ...base, native: { ok: true, ms: 500 } })).toBe('plays')
  })
  it('counts playing streams', () => {
    expect(countPlaying([base, { ...base, native: { ok: true, ms: 1 } }])).toBe(1)
  })
  it('report holds the verdict, the url and the totals', () => {
    const text = toReport('radio', [{ ...base, native: { ok: true, ms: 500 } }], 'UA', 'https://x.example')
    expect(text).toContain('playing: 1/1')
    expect(text).toContain('PLAYS | s | hls')
    expect(text).toContain('https://a.example/s')
  })
  it('the report header names its set on the first line, for each of the three sets', () => {
    for (const set of checkSets) {
      const header = reportHeader(set, [base], 'UA', 'https://x.example')
      expect(header[0]).toBe(`set: ${set}`)
      expect(header).toEqual([`set: ${set}`, 'origin: https://x.example', 'ua: UA', 'playing: 0/1'])
      expect(toReport(set, [base], 'UA', 'https://x.example').split('\n')[0]).toBe(`set: ${set}`)
    }
  })
  it('an empty report still has its header', () => {
    expect(toReport('tv', [], 'UA', 'o')).toBe('set: tv\norigin: o\nua: UA\nplaying: 0/0')
  })
  const level: LevelInfo = { index: 0, count: 4, height: 240, bitrate: 350000, hasVideo: true, maxLoaded: 0 }
  it('an audio-only check has no native path and plays through hls.js alone', () => {
    const r: ProbeResult = { ...base, native: null, hlsjs: { ok: true, ms: 700 }, level }
    expect(verdictOf(r)).toBe('plays')
    expect(verdictOf({ ...r, hlsjs: { ok: false, ms: null, error: 'timeout' } })).toBe('fails')
    const line = toReport('tv-audio', [r], 'UA', 'o').split('\n')[4]
    expect(line).toContain('hlsjs=ok(700ms) level=0/4 240p 350kbps ~157.5MB/h loaded<=0')
    expect(line).not.toContain('native=')
  })
  it('describes the level: picture height, audio-only, nothing loaded, no manifest', () => {
    expect(levelText(level)).toBe('level=0/4 240p 350kbps ~157.5MB/h loaded<=0')
    expect(levelText({ ...level, index: 3, hasVideo: false, height: null, bitrate: 96000, maxLoaded: null }))
      .toBe('level=3/4 audio-only 96kbps ~43.2MB/h loaded=none')
    expect(levelText(null)).toBe('level=?')
  })
  it('a radio or tv report line has no level field', () => {
    expect(toReport('tv', [base], 'UA', 'o')).not.toContain('level=')
  })
  it('converts a bitrate to megabytes per hour', () => {
    expect(mbPerHour(128000)).toBe(57.6)
    expect(mbPerHour(0)).toBe(0)
  })
})
