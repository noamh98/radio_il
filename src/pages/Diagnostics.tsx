import { useEffect, useRef, useState } from 'react'
import { radioStations, tvChannels } from '../data'
import { isCancelled, probeStream } from '../diagnostics/probe'
import { BackIcon } from '../components/icons'
import { VersionTag } from '../components/VersionTag'
import { Alert } from '../components/Alert'
import { reportFileName, toMarkdownReport, type SetRun } from '../diagnostics/markdownReport'
import { versionLine } from '../version'
import { backHrefFor, checkSetLabels, checkSets, probeModeOf, setFromHash, targetsFor, type CheckSet } from '../diagnostics/sets'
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

const emptyResults = (): Record<CheckSet, ProbeResult[]> => ({ radio: [], tv: [], 'tv-audio': [] })

/** One set, one stream at a time (parallel playback would distort the timings). Null = stopped. */
async function runSet(
  set: CheckSet,
  signal: AbortSignal,
  onStart: (stationName: string) => void,
  onResult: (result: ProbeResult) => void,
): Promise<ProbeResult[] | null> {
  const done: ProbeResult[] = []
  for (const { station, stream } of targets[set]) {
    if (signal.aborted) return null
    onStart(station.name)
    const result = await probeStream(station, stream, probeModeOf[set], signal)
    if (isCancelled(result) || signal.aborted) return null // a stopped probe is not a failed stream
    done.push(result)
    onResult(result)
  }
  return done
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const secondaryButton = 'min-h-13 rounded-[14px] border border-line-strong px-5 font-medium'

export default function Diagnostics() {
  const [set, setSet] = useState<CheckSet>(() => setFromHash(location.hash))
  const [results, setResults] = useState<Record<CheckSet, ProbeResult[]>>(emptyResults)
  const [running, setRunning] = useState(false)
  const [full, setFull] = useState(false)
  const [markdown, setMarkdown] = useState<string | null>(null)
  const [fileDate, setFileDate] = useState(() => new Date())
  const [current, setCurrent] = useState('')
  const [copied, setCopied] = useState(false)
  const controller = useRef<AbortController | null>(null)

  const list = targets[set]
  const shown = results[set]
  const report = `version: ${versionLine}\n` + toReport(set, shown, navigator.userAgent, location.origin)
  // Back to the screen the owner came from (the link's ?set=), not the set chosen on this page.
  const back = backHrefFor(setFromHash(location.hash))

  // Leaving the page stops a running check: its probes must not keep loading streams.
  useEffect(() => () => controller.current?.abort('unmounted'), [])

  function choose(next: CheckSet) {
    if (running || next === set) return
    setSet(next)
    setCopied(false)
    // After a full check the results of every set and the report stay: one tap must not lose a 10-minute run.
    if (markdown) return
    setResults(emptyResults())
  }

  async function run(sets: readonly CheckSet[]) {
    const ctl = new AbortController()
    controller.current = ctl
    setRunning(true)
    setFull(sets.length > 1)
    setCopied(false)
    setMarkdown(null)
    setResults(emptyResults())
    const runs: SetRun[] = []
    for (const id of sets) {
      setSet(id)
      const done = await runSet(id, ctl.signal, setCurrent, (r) => setResults((prev) => ({ ...prev, [id]: [...prev[id], r] })))
      runs.push({ set: id, results: done ?? [], cancelled: done === null })
      if (done === null) break
    }
    if (controller.current === ctl) controller.current = null
    if (ctl.signal.reason === 'unmounted') return
    if (sets.length > 1) {
      const date = new Date()
      setFileDate(date)
      setMarkdown(toMarkdownReport(runs, { version: versionLine, userAgent: navigator.userAgent, origin: location.origin, date }))
    }
    setCurrent('')
    setRunning(false)
  }

  const reportName = reportFileName(fileDate)
  const shareName = reportName.replace(/\.md$/, '.txt')
  // Chrome shares text/plain files, not text/markdown: the content is the same.
  const shareFile = () => (markdown ? new File([markdown], shareName, { type: 'text/plain' }) : null)
  const canShareFile = typeof navigator.canShare === 'function' && markdown !== null && navigator.canShare({ files: [shareFile()!] })
  const canShareText = typeof navigator.share === 'function'

  function download() {
    if (markdown) saveBlob(new Blob([markdown], { type: 'text/markdown' }), reportName)
  }

  async function share() {
    try {
      if (canShareFile) await navigator.share({ files: [shareFile()!], title: shareName })
      else if (markdown) await navigator.share({ text: markdown })
    } catch {
      // The owner closed the share sheet.
    }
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
        <a href={back} aria-label="חזרה" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface">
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
          onClick={() => run([set])}
          disabled={running}
          className="min-h-13 rounded-[14px] bg-accent px-5 font-bold text-on-accent disabled:opacity-50"
        >
          {running && !full ? 'בודק…' : `בדיקת ${checkSetLabels[set]}`}
        </button>
        <button type="button" onClick={() => run(checkSets)} disabled={running} className={`${secondaryButton} disabled:opacity-50`}>
          {running && full ? 'בודק…' : 'בדיקה מקיפה'}
        </button>
        {running && (
          <button type="button" onClick={() => controller.current?.abort()} className={secondaryButton}>
            עצור
          </button>
        )}
        {!running && shown.length > 0 && (
          <button type="button" onClick={copy} className={secondaryButton}>
            {copied ? 'הועתק' : 'העתק תוצאות'}
          </button>
        )}
        {!running && shown.length > 0 && (
          <a href={back} className={`inline-flex items-center ${secondaryButton}`}>
            חזרה
          </a>
        )}
      </div>

      {!running && !markdown && (
        <div className="mt-4">
          <Alert>הבדיקה המקיפה נמשכת כ-10 דקות ומורידה עד כמה מאות מגה-בייט. עדיף Wi-Fi. השאירו את המסך דלוק.</Alert>
        </div>
      )}

      {!running && markdown !== null && (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={download} className="min-h-13 rounded-[14px] bg-accent px-5 font-bold text-on-accent">
            הורדת הדוח
          </button>
          {(canShareFile || canShareText) && (
            <button type="button" onClick={share} className={secondaryButton}>
              שליחה
            </button>
          )}
        </div>
      )}

      <p className="mt-4" aria-live="polite">
        <span dir="ltr">{shown.length}/{list.length}</span> נבדקו
        {shown.length > 0 && (
          <>
            {' · '}
            <span dir="ltr">{countPlaying(shown)}</span> מנגנים
          </>
        )}
        {current && ` · עכשיו: ${current}`}
      </p>

      <ul className="mt-4 space-y-3">
        {shown.map((r, i) => {
          const plays = verdictOf(r) === 'plays'
          return (
            <li
              key={`${set}-${i}-${r.url}`}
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

      {!running && shown.length > 0 && (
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
        <a href={back} className="inline-flex min-h-11 items-center px-3 text-sm text-muted underline">חזרה</a>
      </p>
      <div className="mt-2">
        <VersionTag />
      </div>
    </main>
  )
}
