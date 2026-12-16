import { StarIcon } from './icons'

/** 44px favorite toggle. Filled accent star = favorite, outline muted star = not. */
export function StarButton({ favorite, stationName, onToggle }: { favorite: boolean; stationName: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={favorite}
      aria-label={favorite ? `הסר את ${stationName} מהמועדפים` : `הוסף את ${stationName} למועדפים`}
      className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${favorite ? 'text-accent' : 'text-muted'}`}
    >
      <StarIcon filled={favorite} />
    </button>
  )
}
