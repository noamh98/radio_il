import { describe, expect, it } from 'vitest'
import { reportFileName, toMarkdownReport, type SetRun } from './markdownReport'
import type { ProbeResult } from './summary'

const ok = { ok: true, ms: 100 }
const result = (id: string, plays: boolean): ProbeResult => ({
  stationId: id, stationName: id, url: `https://a.example/${id}`, format: 'hls', httpStatus: 200, contentType: null, cors: 'ok',
  native: null, hlsjs: plays ? ok : { ok: false, ms: null, error: 'x' },
})
const meta = { version: '1.5.0 · abc · 17.12.2026', userAgent: 'UA', origin: 'https://o.example', date: new Date('2026-12-17T10:00:00Z') }
const runs = (cancelled = false): SetRun[] => [
  { set: 'radio', results: [result('r1', true), result('r2', false)], cancelled: false },
  { set: 'tv', results: [result('t1', true)], cancelled: false },
  { set: 'tv-audio', results: [result('a1', true)], cancelled },
]

describe('markdown report', () => {
  it('has the version line, a summary row per set and each set report in a code block', () => {
    const md = toMarkdownReport(runs(), meta)!
    expect(md).toContain('version: 1.5.0 · abc · 17.12.2026')
    expect(md).toContain('| רדיו | 1/2 |')
    expect(md).toContain('| טלוויזיה | 1/1 |')
    expect(md).toContain('| טלוויזיה כשמע | 1/1 |')
    expect(md).toContain('```\nset: radio\n')
    expect(md).toContain('```\nset: tv-audio\n')
    expect(md.match(/^```$/gm)).toHaveLength(6)
  })
  it('a cancelled run produces no markdown', () => {
    expect(toMarkdownReport(runs(true), meta)).toBeNull()
  })
  it('the file name uses the Israel date, not UTC', () => {
    expect(reportFileName(new Date('2026-12-17T10:00:00Z'))).toBe('radio-il-check-2026-12-17.md')
    expect(reportFileName(new Date('2026-12-17T22:30:00Z'))).toBe('radio-il-check-2026-12-18.md')
  })
})
