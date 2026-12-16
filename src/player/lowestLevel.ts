import type Hls from 'hls.js'
import type { HlsConfig, Level } from 'hls.js'
import { cheapestLevelIndex } from './engine'

/** hls.js options for a TV stream played for its sound. Levels are sorted by bitrate, so 0 is the cheapest. */
export const lowestLevelConfig: Partial<HlsConfig> = {
  lowLatencyMode: false,
  liveSyncDurationCount: 4,
  maxBufferLength: 30,
  startLevel: 0,
  // No picture on screen: never size by the element.
  capLevelToPlayerSize: false,
}

/** Holds the player on the cheapest level of the manifest. `onPick` reports the choice. */
export function capToCheapestLevel(
  HlsClass: typeof Hls,
  hls: Hls,
  onPick?: (index: number, levels: readonly Level[]) => void,
): void {
  hls.on(HlsClass.Events.MANIFEST_PARSED, (_event, data) => {
    const index = cheapestLevelIndex(data.levels)
    if (index < 0) return
    // A cap, not currentLevel: the cap stops the automatic choice from ever climbing to a
    // bigger picture, and it does not flush the buffer the way a forced currentLevel does.
    hls.autoLevelCapping = index
    hls.startLevel = index
    // Only when the cheapest level is not the first one (an audio-only level listed higher):
    // lock the loader to it, because a cap alone still allows the levels below it.
    if (index > 0) hls.loadLevel = index
    onPick?.(index, data.levels)
  })
}
