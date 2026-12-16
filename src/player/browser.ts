import { radioStations } from '../data'
import { cheapestLevelIndex, PlayerEngine, type HlsLike, type HlsOptions, type MediaLike } from './engine'
import { attachMediaSession } from './mediaSession'
import { neighbor } from './neighbors'
import { orderStations, prefsStore } from '../state/prefs'

async function createHls({ lowestLevel }: HlsOptions): Promise<HlsLike | null> {
  const { default: Hls } = await import('hls.js')
  if (!Hls.isSupported()) return null
  const hls = new Hls({
    lowLatencyMode: false,
    // Levels are sorted by bitrate, so 0 is the cheapest. No picture on screen: never size by the element.
    ...(lowestLevel
      ? { liveSyncDurationCount: 4, maxBufferLength: 30, startLevel: 0, capLevelToPlayerSize: false }
      : {}),
  })
  if (lowestLevel) {
    hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
      const index = cheapestLevelIndex(data.levels)
      if (index < 0) return
      // A cap, not currentLevel: the cap stops the automatic choice from ever climbing to a
      // bigger picture, and it does not flush the buffer the way a forced currentLevel does.
      hls.autoLevelCapping = index
      hls.startLevel = index
      // Only when the cheapest level is not the first one (an audio-only level listed higher):
      // lock the loader to it, because a cap alone still allows the levels below it.
      if (index > 0) hls.loadLevel = index
    })
  }
  return {
    loadSource: (url) => hls.loadSource(url),
    attachMedia: (media) => hls.attachMedia(media as HTMLMediaElement),
    onFatal: (callback) =>
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) callback(`${data.type}:${data.details}`)
      }),
    destroy: () => hls.destroy(),
  }
}

/** One audio element for the whole life of the app. */
export function createBrowserEngine(): PlayerEngine {
  const audio = new Audio()
  audio.preload = 'none'
  const engine = new PlayerEngine({
    media: audio as MediaLike,
    createHls,
    now: () => Date.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => window.clearTimeout(id),
    setInterval: (fn, ms) => window.setInterval(fn, ms),
    clearInterval: (id) => window.clearInterval(id),
    random: Math.random,
  })
  attachMediaSession(engine, {
    mediaSession: 'mediaSession' in navigator ? navigator.mediaSession : undefined,
    MediaMetadata: window.MediaMetadata,
    neighbor: (step) => {
      const current = engine.getSnapshot().station
      // Same order as the player screen: favorites first.
      const list = orderStations(radioStations, prefsStore.getSnapshot().favorites)
      return current ? neighbor(list, current, step) : null
    },
  })
  // Remember the last station also when it changes from the lock screen.
  engine.subscribe(() => {
    const id = engine.getSnapshot().station?.id
    if (id) prefsStore.setLastStation(id)
  })
  window.addEventListener('online', () => engine.retryIfFailed())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') engine.retryIfFailed()
  })
  return engine
}
