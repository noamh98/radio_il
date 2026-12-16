import { useSyncExternalStore } from 'react'
import { isMeteredConnection, type ConnectionLike } from './dataCost'

type ConnectionTarget = ConnectionLike & Partial<Pick<EventTarget, 'addEventListener' | 'removeEventListener'>>

function connection(): ConnectionTarget | undefined {
  return (navigator as Navigator & { connection?: ConnectionTarget }).connection
}

function subscribe(onChange: () => void) {
  const c = connection()
  c?.addEventListener?.('change', onChange)
  return () => c?.removeEventListener?.('change', onChange)
}

/** True on a cellular or data-saving connection. False when the browser does not say. */
export function useMeteredConnection(): boolean {
  return useSyncExternalStore(subscribe, () => isMeteredConnection(connection()))
}
