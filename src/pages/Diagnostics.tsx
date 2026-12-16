import { useRef, useState } from 'react'
import { radioStations, tvChannels } from '../data'
import { probeStream } from '../diagnostics/probe'
import { countPlaying, toReport, verdictOf, type Outcome, type ProbeResult } from '../diagnostics/summary'

const targets = [...radioStations, ...tvChannels].flatMap((station) =>
  station.streams.map((stream) => ({ station, stream })),
)

function outcomeText(o: Outcome | null): string {
  if (o === null) return 'לא רלוונטי'
  return o.ok ? `עובד (${o.ms} מ"ש)` : `נכשל: ${o.error ?? 'לא ידוע'}`
}

export default function Diagnostics() {
  const [results, setResults] = useState<ProbeResult[]>([])
  const [running, setRunning] = useState(false)
  const [current, setCurrent] = useState('')
  const [copied, setCopied] = useState(false)
  const cancelled = useRef(false)

  const report = toReport(results, navigator.userAgent, location.origin)

  async function run() {
    cancelled.current = false
    setRunning(true)
    setCopied(false)
    setResults([])
    // One stream at a time: parallel playback would distort the timings.
    for (const { station, stream } of targets) {
      if (cancelled.current) break
      setCurrent(station.name)
      const result = await probeStream(station, stream)
      setResults((prev) => [...prev, result])
    }
    setCurrent('')
    setRunning(false)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(report)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <main className="mx-auto max-w-2xl p-4">
      <h1 className="text-2xl font-bold">בדיקת שידורים</h1>
      <p className="mt-2 text-slate-300">
        הדף בודק כל שידור מהמכשיר הזה. הבדיקה שקטה. היא נמשכת כמה דקות.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="min-h-13 rounded-xl bg-sky-500 px-5 font-semibold text-slate-950 disabled:opacity-50"
        >
          {running ? 'בודק…' : 'התחל בדיקה'}
        </button>
        {running && (
          <button
            type="button"
            onClick={() => (cancelled.current = true)}
            className="min-h-13 rounded-xl border border-slate-500 px-5"
          >
            עצור
          </button>
        )}
        {!running && results.length > 0 && (
          <button type="button" onClick={copy} className="min-h-13 rounded-xl border border-slate-500 px-5">
            {copied ? 'הועתק' : 'העתק תוצאות'}
          </button>
        )}
      </div>

      <p className="mt-4" aria-live="polite">
        <span dir="ltr">{results.length}/{targets.length}</span> נבדקו
        {results.length > 0 && (
          <>
            {' · '}
            <span dir="ltr">{countPlaying(results)}</span> מנגנים
          </>
        )}
        {current && ` · עכשיו: ${current}`}
      </p>

      <ul className="mt-4 space-y-3">
        {results.map((r) => {
          const plays = verdictOf(r) === 'plays'
          return (
            <li
              key={r.url}
              className={`rounded-xl border p-3 ${plays ? 'border-emerald-600 bg-emerald-950/40' : 'border-amber-500 bg-amber-950/40'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <strong>{r.stationName}</strong>
                <span className={plays ? 'text-emerald-300' : 'text-amber-300'}>{plays ? 'מנגן' : 'לא מנגן'}</span>
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-slate-300">
                <dt>פורמט</dt>
                <dd dir="ltr" className="text-end">{r.format} · HTTP {r.httpStatus ?? '-'} · CORS {r.cors}</dd>
                <dt>נגן הדפדפן</dt>
                <dd>{outcomeText(r.native)}</dd>
                {r.hlsjs !== null && (
                  <>
                    <dt>hls.js</dt>
                    <dd>{outcomeText(r.hlsjs)}</dd>
                  </>
                )}
              </dl>
              <p dir="ltr" className="mt-2 text-xs break-all text-slate-400">{r.url}</p>
            </li>
          )
        })}
      </ul>

      {!running && results.length > 0 && (
        <label className="mt-6 block">
          <span className="text-slate-300">הדוח לשליחה:</span>
          <textarea
            readOnly
            dir="ltr"
            value={report}
            className="mt-2 h-48 w-full rounded-xl border border-slate-600 bg-slate-950 p-3 font-mono text-xs"
          />
        </label>
      )}
    </main>
  )
}
