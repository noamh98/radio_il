import { Alert } from './Alert'
import { useOnline } from './useOnline'

/** One notice for every screen while the phone has no network. */
export function OfflineNotice() {
  if (useOnline()) return null
  return (
    <div className="mx-auto max-w-xl px-4 pt-3">
      <Alert>אין חיבור לאינטרנט. השידור יחזור כשהרשת תחזור.</Alert>
    </div>
  )
}
