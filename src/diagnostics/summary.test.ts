import { describe, expect, it } from 'vitest'
import { countPlaying, toReport, verdictOf, type ProbeResult } from './summary'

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
    const text = toReport([{ ...base, native: { ok: true, ms: 500 } }], 'UA', 'https://x.example')
    expect(text).toContain('playing: 1/1')
    expect(text).toContain('PLAYS | s | hls')
    expect(text).toContain('https://a.example/s')
  })
})
