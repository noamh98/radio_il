import type { PlayerState } from '../player/engine'

const text: Record<PlayerState, string> = {
  idle: '',
  loading: 'מתחבר…',
  playing: 'שידור חי',
  paused: 'בהשהיה',
  reconnecting: 'מתחבר מחדש…',
  failed: 'לא זמין',
}

export function statusText(state: PlayerState): string {
  return text[state]
}

/** Live status with a dot. Amber for trouble, never red. */
export function StatusChip({ state, compact = false }: { state: PlayerState; compact?: boolean }) {
  if (state === 'idle') return null
  const tone =
    state === 'playing'
      ? 'text-live bg-live-bg'
      : state === 'reconnecting' || state === 'failed'
        ? 'text-warn bg-warn-bg'
        : 'text-muted bg-surface'
  const dot = state === 'playing' ? 'bg-live-dot' : state === 'reconnecting' || state === 'failed' ? 'bg-warn-icon' : 'bg-muted'
  if (compact) {
    return (
      <span className={`flex items-center gap-1.5 text-[13px] ${tone.split(' ')[0]}`}>
        <span className={`inline-block size-2 rounded-full ${dot}`} />
        {text[state]}
      </span>
    )
  }
  return (
    <span className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium ${tone}`}>
      <span className={`inline-block size-2 rounded-full ${dot}`} />
      {text[state]}
    </span>
  )
}
