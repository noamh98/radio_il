import type { CheckSet } from './sets'
import { checkSetLabels } from './sets'
import { countPlaying, toReport, type ProbeResult } from './summary'

/** One finished (or stopped) run of one set. */
export type SetRun = { set: CheckSet; results: ProbeResult[]; cancelled: boolean }

export type ReportMeta = { version: string; userAgent: string; origin: string; date: Date }

/** The calendar date in Israel as YYYY-MM-DD. Not toISOString: that is UTC and can be a day off. */
export function israelDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function reportFileName(date: Date): string {
  return `radio-il-check-${israelDate(date)}.md`
}

/**
 * The whole-check report as one Markdown document.
 * Returns null when any run was stopped: a partial check is not sent.
 */
export function toMarkdownReport(runs: SetRun[], meta: ReportMeta): string | null {
  if (runs.some((r) => r.cancelled)) return null
  const summary = runs.map((r) => `| ${checkSetLabels[r.set]} | ${countPlaying(r.results)}/${r.results.length} |`)
  const sections = runs.map((r) => ['## ' + checkSetLabels[r.set], '', '```', toReport(r.set, r.results, meta.userAgent, meta.origin), '```'].join('\n'))
  return [
    '# radio-il: full check',
    '',
    `version: ${meta.version}  `,
    `ua: ${meta.userAgent}  `,
    `date: ${israelDate(meta.date)}`,
    '',
    '| set | playing / total |',
    '| --- | --- |',
    ...summary,
    '',
    ...sections.flatMap((s) => [s, '']),
  ].join('\n')
}
