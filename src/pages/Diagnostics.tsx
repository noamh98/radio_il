import { useEffect, useRef, useState } from 'react'
import { radioStations, tvChannels } from '../data'
import { isCancelled, probeStream } from '../diagnostics/probe'
import { BackIcon } from '../components/icons'
import { VersionTag } from '../components/VersionTag'
import { versionLine } from '../version'
import { checkSetLabels, checkSets, probeModeOf, targetsFor, type CheckSet } from '../diagnostics/sets'
import { countPlaying, mbPerHour, toReport, verdictOf, type AudioProbe, type LevelInfo, type Outcome, type ProbeResult } from '../diagnostics/summary'

const targets: Record<CheckSet, ReturnType<typeof targetsFor>> = {
  radio: targetsFor('radio', radioStations, tvChannels),
  tv: targetsFor('tv', radioStations, tvChannels),
  'tv-audio': targetsFor('tv-audio', radioStations, tvChannels),
}

const setNotes: Record<CheckSet, string> = {
  radio: 'תחנות הרדיו בלבד.',
  tv: 'ערוצי הטלוויזיה, עם תמונה.',
  'tv-audio': 'ערוצי הטלוויזיה כמו שהרדיו מנגן אותם: שמע בלבד כשיש, אחרת האיכות הנמוכה ביותר.',
}

function outcomeText(o: Outcome | null): string {
  if (o === null) return 'לא רלוונטי'
  return o.ok ? `עובד (${o.ms} מ"ש)` : `נכשל: ${o.error ?? 'לא ידוע'}`
}

function LevelLine({ level }: { level: LevelInfo | null }) {
  if (!level) return <dd>לא ידוע</dd>
  return (
    <dd dir="ltr" className="text-end">
      {level.index + 1}/{level.count} · {level.hasVideo === null ? 'לא ידוע' : level.hasVideo ? `${level.height ?? '?'}p` : 'audio'} · {Math.round(level.bitrate / 1000)} kbps · ~{mbPerHour(level.bitrate)} MB/h
    </dd>
  )
}

function AudioLine({ audio }: { audio: AudioProbe }) {
  return (
    <dd>
      {audio.path === 'sc' ? 'שמע בלבד (sc)' : audio.path === 'rendition' ? 'ערוץ שמע נפרד' : 'בתוך הווידאו'}
      {audio.bitrate !== null && audio.bitrate > 0 && (
        <>
          {' · '}
          <span dir="ltr">{Math.round(audio.bitrate / 1000)} kbps · ~{mbPerHour(audio.bitrate)} MB/h</span>
        </>
      )}
    </dd>
  )
}

const secondaryButton = 'min-h-13 rounded-[14px] border border-line-strong px-5 font-medium'

export default function Diagnostics() {
  const [set, setSet] = useState<CheckSet>('radio')
  const [results, setResults] = useState<ProbeResult[]>([])
  const [running, setRunning] = useState(false)
  const [current, setCurrent] = useState('')
  const [copied, setCopied] = useState(false)
  const controller = useRef<AbortController | null>(null)

  const list = targets[set]
  const report = `version: ${versionLine}\n` + toReport(set, results, navigator.userAgent, location.origin)

  // Leaving the page stops a running check: its probes must not keep loading streams.
  useEffect(() => () => controller.current?.abort('unmounted'), [])

  function choose(next: CheckSet) {
    if (running || next === set) return
    setSet(next)
    setResults([])
    setCopied(false)
  }

  async function run() {
    const ctl = new AbortController()
    controller.current = ctl
    setRunning(true)
    setCopied(false)
    setResults([])
    // One stream at a time: parallel playback would distort the timings.
    for (const { station, stream } of list) {
      if (ctl.signal.aborted) break
      setCurrent(station.name)
      const result = await probeStream(station, stream, probeModeOf[set], ctl.signal)
      if (isCancelled(result) || ctl.signal.aborted) break // a stopped probe is not a failed stream
      setResults((prev) => [...prev, result])
    }
    if (controller.current === ctl) controller.current = null
    if (ctl.signal.reason === 'unmounted') return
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
    <main className="mx-auto max-w-xl px-4 pt-5 pb-8">
      <div className="flex items-center gap-3">
        <a href="#/" aria-label="חזרה לדף הבית" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface">
          <BackIcon />
        </a>
        <h1 className="text-[26px] font-bold">בדיקת שידורים</h1>
      </div>
      <p className="mt-2 text-muted">הדף בודק כל שידור מהמכשיר הזה. הבדיקה שקטה. היא נמשכת כמה דקות.</p>

      <div role="group" aria-label="מה לבדוק" className="mt-4 flex gap-1 rounded-[14px] border border-line bg-surface p-1">
        {checkSets.map((id) => {
          const on = id === set
          return (
            <button
              key={id}
              type="button"
              onClick={() => choose(id)}
              aria-pressed={on}
              disabled={running && !on}
              className={`flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-[10px] px-1 text-center text-[15px] leading-tight disabled:opacity-50 ${on ? 'bg-accent font-bold text-on-accent' : 'text-muted'}`}
            >
              {checkSetLabels[id]}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-sm text-muted">
        {setNotes[set]} <span dir="ltr">{list.length}</span> שידורים.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="min-h-13 rounded-[14px] bg-accent px-5 font-bold text-on-accent disabled:opacity-50"
        >
          {running ? 'בודק…' : `בדיקת ${checkSetLabels[set]}`}
        </button>
        {running && (
          <button type="button" onClick={() => controller.current?.abort()} className={secondaryButton}>
            עצור
          </button>
        )}
        {!running && results.length > 0 && (
          <button type="button" onClick={copy} className={secondaryButton}>
            {copied ? 'הועתק' : 'העתק תוצאות'}
          </button>
        )}
        {!running && results.length > 0 && (
          <a href="#/" className={`inline-flex items-center ${secondaryButton}`}>
            חזרה לדף הבית
          </a>
        )}
      </div>

      <p className="mt-4" aria-live="polite">
        <span dir="ltr">{results.length}/{list.length}</span> נבדקו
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
              className={`rounded-2xl border p-3 ${plays ? 'border-live-dot bg-live-bg' : 'border-warn-line bg-warn-bg'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="min-w-0">{r.stationName}</strong>
                <span className={`shrink-0 ${plays ? 'text-live' : 'text-warn'}`}>{plays ? 'מנגן' : 'לא מנגן'}</span>
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-muted">
                <dt>פורמט</dt>
                <dd dir="ltr" className="text-end">{r.format} · HTTP {r.httpStatus ?? '-'} · CORS {r.cors}</dd>
                {r.native !== null && (
                  <>
                    <dt>נגן הדפדפן</dt>
                    <dd>{outcomeText(r.native)}</dd>
                  </>
                )}
                {r.hlsjs !== null && (
                  <>
                    <dt>hls.js</dt>
                    <dd>{outcomeText(r.hlsjs)}</dd>
                  </>
                )}
                {r.audio && (
                  <>
                    <dt>מקור השמע</dt>
                    <AudioLine audio={r.audio} />
                  </>
                )}
                {r.level !== undefined && (
                  <>
                    <dt>איכות בשימוש</dt>
                    <LevelLine level={r.level} />
                  </>
                )}
              </dl>
              <p dir="ltr" className="mt-2 text-xs break-all text-muted">{r.url}</p>
            </li>
          )
        })}
      </ul>

      {!running && results.length > 0 && (
        <label className="mt-6 block">
          <span className="text-muted">הדוח לשליחה:</span>
          <textarea
            readOnly
            dir="ltr"
            value={report}
            className="mt-2 h-48 w-full rounded-[14px] border border-line bg-surface p-3 font-mono text-xs text-ink"
          />
        </label>
      )}

      <p className="pt-6 text-center">
        <a href="#/" className="inline-flex min-h-11 items-center px-3 text-sm text-muted underline">חזרה לדף הבית</a>
      </p>
      <div className="mt-2">
        <VersionTag />
      </div>
    </main>
  )
}
