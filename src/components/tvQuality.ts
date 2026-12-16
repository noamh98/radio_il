/** The part of an hls.js level that the quality menu needs. */
export type QualityLevel = { height?: number; bitrate?: number }
/** One menu entry. `value` is the hls.js level index, or -1 for automatic. `height` is 0 when unknown. */
export type QualityOption = { value: number; label: string; height: number }

export const AUTO_QUALITY = -1
export const AUTO_LABEL = 'אוטומטית'
export const TV_QUALITY_KEY = 'radio-il:tv-quality'

const heightOf = (l: QualityLevel) => (l.height && l.height > 0 ? Math.round(l.height) : 0)
const bitrateOf = (l: QualityLevel) => (l.bitrate && l.bitrate > 0 ? l.bitrate : 0)

/** `720p`, or the bitrate when the stream does not say its height. */
export function qualityLabel(level: QualityLevel): string {
  const height = heightOf(level)
  return height ? `${height}p` : `${Math.round(bitrateOf(level) / 1000)} kbps`
}

/** One entry per distinct picture (the higher bitrate wins a tie on height), best first. */
function distinctLevels(levels: readonly QualityLevel[]): QualityOption[] {
  const best = new Map<string, { option: QualityOption; bitrate: number }>()
  levels.forEach((level, value) => {
    const label = qualityLabel(level)
    const bitrate = bitrateOf(level)
    const seen = best.get(label)
    if (!seen || bitrate > seen.bitrate) best.set(label, { option: { value, label, height: heightOf(level) }, bitrate })
  })
  return [...best.values()]
    .sort((a, b) => b.option.height - a.option.height || b.bitrate - a.bitrate)
    .map((entry) => entry.option)
}

/** The menu: automatic first, then the distinct qualities from high to low. */
export function buildQualityOptions(levels: readonly QualityLevel[]): QualityOption[] {
  return [{ value: AUTO_QUALITY, label: AUTO_LABEL, height: 0 }, ...distinctLevels(levels)]
}

/** The level index for a remembered height: the closest height at or below it. -1 (automatic) when nothing fits. */
export function pickLevelForSavedHeight(levels: readonly QualityLevel[], savedHeight: number | null): number {
  if (savedHeight === null || !Number.isFinite(savedHeight) || savedHeight <= 0) return AUTO_QUALITY
  const match = distinctLevels(levels).find((o) => o.height > 0 && o.height <= savedHeight)
  return match ? match.value : AUTO_QUALITY
}

/** The remembered height, or null. Storage can be blocked: then there is no memory. */
export function loadSavedHeight(): number | null {
  try {
    const height = Number(localStorage.getItem(TV_QUALITY_KEY))
    return Number.isFinite(height) && height > 0 ? height : null
  } catch {
    return null
  }
}

/** Remember a height. Null (automatic, or a quality without a height) forgets it. */
export function saveHeight(height: number | null): void {
  try {
    if (height && height > 0) localStorage.setItem(TV_QUALITY_KEY, String(height))
    else localStorage.removeItem(TV_QUALITY_KEY)
  } catch {
    // Storage is blocked: the choice lasts for this channel only.
  }
}
