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

/** Fragments that a measured bitrate is taken from. Enough for a stable number, then the measuring stops. */
const MEASURED_FRAGMENTS = 3

/**
 * Reports the bitrate of the level in use. A media playlist played alone (a separate audio track)
 * declares no bitrate: then the bitrate is measured from the first fragments (bytes / seconds).
 */
export function watchBitrate(HlsClass: typeof Hls, hls: Hls, onBitrate: (bitrate: number) => void): void {
  let declared = false
  let bytes = 0
  let seconds = 0
  let count = 0
  hls.on(HlsClass.Events.MANIFEST_PARSED, (_event, data) => {
    const bitrate = data.levels[cheapestLevelIndex(data.levels)]?.bitrate ?? 0
    if (bitrate > 0) {
      declared = true
      onBitrate(bitrate)
    }
  })
  hls.on(HlsClass.Events.FRAG_LOADED, (_event, data) => {
    if (declared || count >= MEASURED_FRAGMENTS) return
    if (data.frag.sn === 'initSegment' || !(data.frag.duration > 0)) return
    bytes += data.payload.byteLength
    seconds += data.frag.duration
    count += 1
    onBitrate(Math.round((bytes * 8) / seconds))
  })
}
