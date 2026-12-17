import { describe, expect, it } from 'vitest'
import { checkSets } from './sets'
import { audioText, countPlaying, levelText, mbPerHour, reportHeader, toReport, verdictOf, type LevelInfo, type ProbeResult } from './summary'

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
  it('the sc line reports warm-fetch, native and native-again with outcomeField', () => {
    const r: ProbeResult = { ...base, format: 'aac', native: { ok: true, ms: 2400 }, warm: { fetch: { ok: false, ms: null, error: 'timeout' }, again: { ok: true, ms: 300 } } }
    expect(toReport('tv-audio', [r], 'UA', 'https://x.example')).toContain('warm-fetch=FAIL(timeout) native=ok(2400ms) native-again=ok(300ms)')
    const net: ProbeResult = { ...r, warm: { fetch: { ok: false, ms: null, error: 'network' }, again: r.warm!.again } }
    expect(toReport('tv-audio', [net], 'UA', 'https://x.example')).toContain('warm-fetch=FAIL(network)')
    expect(toReport('tv-audio', [{ ...r, warm: { fetch: { ok: true, ms: 1200 }, again: r.warm!.again } }], 'UA', 'x')).toContain('warm-fetch=ok(1200ms) native=')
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
    expect(levelText({ ...level, index: 3, hasVideo: null, height: null, bitrate: 96000, maxLoaded: null }))
      .toBe('level=3/4 unknown 96kbps ~43.2MB/h loaded=none')
    expect(levelText(null)).toBe('level=?')
  })
  it('a radio or tv report line has no level field', () => {
    expect(toReport('tv', [base], 'UA', 'o')).not.toContain('level=')
    expect(toReport('tv', [base], 'UA', 'o')).not.toContain('audio=')
  })
  it('describes the audio path: rendition or muxed, with the bitrate or unknown', () => {
    expect(audioText({ path: 'rendition', bitrate: 128000 })).toBe('audio=rendition 128kbps ~57.6MB/h')
    expect(audioText({ path: 'rendition', bitrate: null })).toBe('audio=rendition bitrate=unknown')
    expect(audioText({ path: 'muxed', bitrate: 650000 })).toBe('audio=muxed 650kbps ~292.5MB/h')
    expect(audioText({ path: 'muxed', bitrate: 0 })).toBe('audio=muxed bitrate=unknown')
    expect(audioText({ path: 'muxed', bitrate: 650000, renditionError: 'timeout' }))
      .toBe('audio=muxed 650kbps ~292.5MB/h rendition=FAIL(timeout)')
  })
  it('a tv-audio line on a separate audio track has the audio field and no level field', () => {
    const r: ProbeResult = { ...base, native: null, hlsjs: { ok: true, ms: 640 }, audio: { path: 'rendition', bitrate: 96000 } }
    const line = toReport('tv-audio', [r], 'UA', 'o').split('\n')[4]
    expect(line).toContain('| hlsjs=ok(640ms) audio=rendition 96kbps ~43.2MB/h |')
    expect(line).not.toContain('level=')
  })
  it('a tv-audio line on the muxed path has the audio field and then the level field', () => {
    const r: ProbeResult = { ...base, native: null, hlsjs: { ok: true, ms: 700 }, level, audio: { path: 'muxed', bitrate: 350000 } }
    expect(toReport('tv-audio', [r], 'UA', 'o').split('\n')[4])
      .toContain('hlsjs=ok(700ms) audio=muxed 350kbps ~157.5MB/h level=0/4 240p 350kbps ~157.5MB/h loaded<=0')
  })
  it('a level without codecs reports unknown', () => {
    expect(levelText({ ...level, hasVideo: null })).toContain(' unknown ')
    expect(levelText({ ...level, hasVideo: null })).not.toContain('audio-only')
  })
  it('audioText labels an sc path', () => {
    expect(audioText({ path: 'sc', bitrate: null })).toBe('audio=sc bitrate=unknown')
  })
  it('toReport on an sc result with native set and hlsjs null', () => {
    const r: ProbeResult = { ...base, format: 'aac', native: { ok: true, ms: 420 }, hlsjs: null, audio: { path: 'sc', bitrate: null } }
    const line = toReport('tv-audio', [r], 'UA', 'o').split('\n')[4]
    expect(line).toContain('| native=ok(420ms) audio=sc bitrate=unknown |')
    expect(line).not.toContain('hlsjs=')
    expect(line).not.toContain('level=')
  })
  it('converts a bitrate to megabytes per hour', () => {
    expect(mbPerHour(128000)).toBe(57.6)
    expect(mbPerHour(0)).toBe(0)
  })
})
