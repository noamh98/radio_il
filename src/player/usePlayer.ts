import { useSyncExternalStore } from 'react'
import { createBrowserEngine } from './browser'
import type { PlayerEngine, Snapshot } from './engine'

let engine: PlayerEngine | null = null

/** The one engine of the app, created on first use. */
export function getEngine(): PlayerEngine {
  engine ??= createBrowserEngine()
  return engine
}

export function usePlayer(): Snapshot {
  const e = getEngine()
  return useSyncExternalStore(e.subscribe, e.getSnapshot)
}

/** True while sound plays or is on its way: the main button then means "stop". */
export function isActive(state: Snapshot['state']): boolean {
  return state === 'playing' || state === 'loading' || state === 'reconnecting'
}
