import { useSyncExternalStore } from 'react'
import { createBrowserEngine } from './browser'
import type { AudioInfo, PlayerEngine, Snapshot } from './engine'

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

/** Audio path and bitrate of a TV channel played for its sound. Null for a radio station. */
export function useAudioInfo(): AudioInfo | null {
  const e = getEngine()
  return useSyncExternalStore(e.subscribeAudio, e.getAudioInfo)
}

/** True while sound plays or is on its way: the main button then means "stop". */
export function isActive(state: Snapshot['state']): boolean {
  return state === 'playing' || state === 'loading' || state === 'reconnecting'
}
