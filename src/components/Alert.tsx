import type { ReactNode } from 'react'
import { WarnIcon } from './icons'

/** Inline amber notice in the flow of the screen. Never red, never a toast. */
export function Alert({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div role="status" className="flex flex-col gap-3 rounded-2xl border border-warn-line bg-warn-bg px-3.5 py-3 text-sm leading-relaxed text-warn">
      <div className="flex items-start gap-2.5">
        <WarnIcon className="mt-px shrink-0 text-warn-icon" />
        <span>{children}</span>
      </div>
      {action}
    </div>
  )
}
