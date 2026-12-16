import { radioStations } from '../data'
import { PlayerEngine, type HlsLike, type HlsOptions, type MediaLike } from './engine'
import { resolveAudioRendition } from './audioRendition'
import { capToCheapestLevel, lowestLevelConfig, watchBitrate } from './lowestLevel'
import { createAudioOnlyBufferController } from './audioOnlyBuffer'
import { attachMediaSession } from './mediaSession'
import { neighbor } from './neighbors'
import { orderStations, prefsStore } from '../state/prefs'

async function createHls({ lowestLevel }: HlsOptions): Promise<HlsLike | null> {
  const { default: Hls } = await import('hls.js')
  if (!Hls.isSupported()) return null
  const hls = new Hls(
    lowestLevel
      ? { ...lowestLevelConfig, bufferController: createAudioOnlyBufferController(Hls) }
      : { lowLatencyMode: false },
  )
  if (lowestLevel) capToCheapestLevel(Hls, hls)
  return {
    loadSource: (url) => hls.loadSource(url),
    attachMedia: (media) => hls.attachMedia(media as HTMLMediaElement),
    onFatal: (callback) =>
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) callback(`${data.type}:${data.details}`)
      }),
    onBitrate: (callback) => watchBitrate(Hls, hls, callback),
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
    resolveAudioRendition: (url) => resolveAudioRendition(url),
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
