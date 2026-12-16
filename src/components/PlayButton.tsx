import type { PlayerState } from '../player/engine'
import { isActive } from '../player/usePlayer'
import { playButtonLabel } from './playButtonLabel'
import { PauseIcon, PlayIcon, SpinnerIcon } from './icons'

const sizes = { md: 'size-13', lg: 'size-21' } as const

export function PlayButton({
  state,
  stationName,
  onClick,
  size = 'md',
}: {
  state: PlayerState
  stationName: string
  onClick: () => void
  size?: keyof typeof sizes
}) {
  const active = isActive(state)
  const icon = size === 'lg' ? 36 : 22
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={playButtonLabel(active, stationName)}
      className={`flex shrink-0 items-center justify-center rounded-full bg-accent text-on-accent ${sizes[size]}`}
    >
      {state === 'loading' || state === 'reconnecting' ? (
        <SpinnerIcon size={icon} />
      ) : active ? (
        <PauseIcon size={icon} />
      ) : (
        <PlayIcon size={icon} />
      )}
    </button>
  )
}
