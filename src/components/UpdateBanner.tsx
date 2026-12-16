import { useAppUpdate } from './useAppUpdate'

/** A bar at the top when a new version is ready. Never reloads by itself: the radio may be playing. */
export function UpdateBanner() {
  const ready = useAppUpdate()
  if (!ready) return null
  return (
    <div className="sticky top-0 z-20 bg-ground px-4 pt-3">
      <button
        type="button"
        onClick={() => location.reload()}
        className="flex min-h-13 w-full items-center justify-center rounded-[14px] bg-accent px-5 font-bold text-on-accent"
      >
        גרסה חדשה מוכנה. לחץ לרענון
      </button>
    </div>
  )
}
