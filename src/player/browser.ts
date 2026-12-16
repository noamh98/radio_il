import { PlayerEngine, type HlsLike, type MediaLike } from './engine'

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
  window.addEventListener('online', () => engine.retryIfFailed())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') engine.retryIfFailed()
  })
  return engine
}
