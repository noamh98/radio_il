import type { Station } from '../data/stations.schema'

const sizes = {
  sm: 'size-10 rounded-xl text-sm',
  md: 'size-11 rounded-xl text-lg',
  lg: 'size-55 rounded-[48px] text-[110px] shadow-[0_24px_60px_rgb(0_0_0/0.35)]',
} as const

/** The station's colored square. Its text is decoration: the name is always next to it. */
export function StationBadge({ station, size = 'sm' }: { station: Station; size?: keyof typeof sizes }) {
  const long = station.short.length > 3 && size !== 'lg'
  return (
    <div
      aria-hidden="true"
      dir="auto"
      className={`flex shrink-0 items-center justify-center font-bold text-ground ${sizes[size]} ${long ? 'text-[11px]' : ''}`}
      style={{ backgroundColor: station.color }}
    >
      {station.short}
    </div>
  )
}
