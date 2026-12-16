import { radioStations } from '../data'
import { PlayerEngine, type HlsLike, type MediaLike } from './engine'
import { attachMediaSession } from './mediaSession'
import { neighbor } from './neighbors'

async function createHls(): Promise<HlsLike | null> {
  const { default: Hls } = await import('hls.js')
  if (!Hls.isSupported()) return null
  const hls = new Hls({ lowLatencyMode: false })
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
      return current ? neighbor(radioStations, current, step) : null
    },
  })
  window.addEventListener('online', () => engine.retryIfFailed())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') engine.retryIfFailed()
  })
  return engine
}
