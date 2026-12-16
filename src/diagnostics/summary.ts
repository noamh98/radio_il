export type Outcome = { ok: boolean; ms: number | null; error?: string }

export type ProbeResult = {
  stationId: string
  stationName: string
  url: string
  format: 'mp3' | 'aac' | 'hls'
  httpStatus: number | null
  contentType: string | null
  /** ok = the server allows cross-origin reads. blocked = CORS refusal or network failure. */
  cors: 'ok' | 'blocked'
  /** Playback with the browser's own media element. */
  native: Outcome
  /** Playback through hls.js. Null for a stream that is not HLS. */
  hlsjs: Outcome | null
}

export type Verdict = 'plays' | 'fails'

/** A stream is usable when at least one playback path produced sound. */
export function verdictOf(r: ProbeResult): Verdict {
  return r.native.ok || r.hlsjs?.ok ? 'plays' : 'fails'
}

export function countPlaying(results: ProbeResult[]): number {
  return results.filter((r) => verdictOf(r) === 'plays').length
}

/** Plain-text report that the owner copies from the phone. No personal data. */
export function toReport(results: ProbeResult[], userAgent: string, origin: string): string {
  const lines = results.map((r) => {
    const n = r.native.ok ? `native=ok(${r.native.ms}ms)` : `native=FAIL(${r.native.error ?? '?'})`
    const h = r.hlsjs === null ? '' : r.hlsjs.ok ? ` hlsjs=ok(${r.hlsjs.ms}ms)` : ` hlsjs=FAIL(${r.hlsjs.error ?? '?'})`
    return `${verdictOf(r).toUpperCase()} | ${r.stationId} | ${r.format} | http=${r.httpStatus ?? '-'} | type=${r.contentType ?? '-'} | cors=${r.cors} | ${n}${h} | ${r.url}`
  })
  return [`origin: ${origin}`, `ua: ${userAgent}`, `playing: ${countPlaying(results)}/${results.length}`, ...lines].join('\n')
}
