import { versionLine } from '../version'

/** Small muted version line. The owner quotes it when reporting a problem. */
export function VersionTag() {
  return (
    <p className="text-center text-xs text-muted">
      גרסה <span dir="ltr">{versionLine}</span>
    </p>
  )
}
