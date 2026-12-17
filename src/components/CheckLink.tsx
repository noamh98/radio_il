import { type CheckSet } from '../diagnostics/sets'
import { VersionTag } from './VersionTag'

/** The way into the check page from the end of a list screen. Opens the set of that screen. */
export function CheckLink({ set }: { set: CheckSet }) {
  return (
    <>
      <p className="py-6 text-center">
        <a href={`#/check?set=${set}`} className="inline-flex min-h-11 items-center px-3 text-sm text-muted underline">
          בדיקת שידורים
        </a>
      </p>
      <VersionTag />
    </>
  )
}
