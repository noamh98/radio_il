import { useEffect, useRef, useState } from 'react'
import type { Station } from '../data/stations.schema'
import { getEngine } from '../player/usePlayer'
import { Alert } from './Alert'
import { FullscreenIcon, PauseIcon, PlayIcon, SpinnerIcon, TvIcon } from './icons'

/** Without playback after this long, the stream counts as failed. */
export const TV_LOAD_LIMIT_MS = 20000

type Status = 'loading' | 'playing' | 'paused' | 'failed'
type Hls = { loadSource(url: string): void; attachMedia(el: HTMLMediaElement): void; on(ev: string, cb: (e: unknown, d: { fatal?: boolean }) => void): void; destroy(): void }

const buttonClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface-raised px-4 text-[15px] font-medium text-ink'

/** The video area. Mount it with key={channel id}: a new channel starts from its first stream. Idle placeholder when no channel is chosen; one <video> otherwise. */
export function TvPlayer({ channel, onClose }: { channel: Station | null; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [streamIndex, setStreamIndex] = useState(0)
  const [status, setStatus] = useState<Status>('loading')

  useEffect(() => {
    const video = videoRef.current
    const stream = channel?.streams[streamIndex]
    if (!video || !channel || !stream) return
    let disposed = false
    let hls: Hls | null = null
    setStatus('loading')

    const fail = () => {
      if (disposed) return
      if (streamIndex < channel.streams.length - 1) setStreamIndex(streamIndex + 1)
      else setStatus('failed')
    }
    const timer = window.setTimeout(fail, TV_LOAD_LIMIT_MS)
    const onPlaying = () => {
      window.clearTimeout(timer)
      setStatus('playing')
    }
    const onPause = () => setStatus((s) => (s === 'playing' ? 'paused' : s))
    const start = () => {
      video.play().catch((e: unknown) => {
        // Autoplay refused: wait for the user's tap instead of failing.
        if (!disposed && e instanceof DOMException && e.name === 'NotAllowedError') {
          window.clearTimeout(timer)
          setStatus('paused')
        }
      })
    }
    video.addEventListener('playing', onPlaying)
    video.addEventListener('pause', onPause)
    video.addEventListener('error', fail)

    // The radio and the TV never play together.
    getEngine().pause()

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = stream.url
      start()
    } else {
      void import('hls.js').then(({ default: HlsLib }) => {
        if (disposed) return
        if (!HlsLib.isSupported()) return fail()
        const instance = new HlsLib({ lowLatencyMode: false })
        hls = instance as unknown as Hls
        instance.on(HlsLib.Events.ERROR, (_e, data) => {
          if (data.fatal) fail()
        })
        instance.loadSource(stream.url)
        instance.attachMedia(video)
        start()
      }, fail)
    }

    return () => {
      disposed = true
      window.clearTimeout(timer)
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('pause', onPause)
      video.removeEventListener('error', fail)
      hls?.destroy()
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [channel, streamIndex])

  function toggle() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      getEngine().pause()
      void video.play().catch(() => undefined)
    } else video.pause()
  }

  async function fullscreen() {
    try {
      await videoRef.current?.requestFullscreen()
    } catch {
      // Fullscreen is refused on some devices. The player stays as it is.
    }
  }

  return (
    <section aria-label="נגן טלוויזיה">
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-black">
        <video ref={videoRef} playsInline controls={false} className={`size-full ${channel ? '' : 'hidden'}`} />
        {!channel && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted">
            <TvIcon />
            <span className="text-[15px]">בחר ערוץ כדי לצפות</span>
          </div>
        )}
        {channel && status === 'loading' && (
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-ink">
            <SpinnerIcon size={32} className="text-accent" />
            <span className="text-[15px]">טוען…</span>
          </div>
        )}
      </div>

      {channel && (
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={toggle} aria-label={status === 'playing' ? 'השהיה' : 'הפעלה'} className={buttonClass}>
            {status === 'playing' ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button type="button" onClick={() => void fullscreen()} aria-label="מסך מלא" className={buttonClass}>
            <FullscreenIcon />
          </button>
          <span className="min-w-0 flex-1 truncate text-start text-[15px] font-bold">{channel.name}</span>
          <button type="button" onClick={onClose} className={buttonClass}>סגור</button>
        </div>
      )}

      {channel && status === 'failed' && (
        <div className="mt-3">
          <Alert
            action={
              channel.officialUrl && (
                <a
                  href={channel.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center self-start text-sm font-medium text-warn underline"
                >
                  לצפייה באתר הרשמי
                </a>
              )
            }
          >
            הערוץ לא זמין כאן עכשיו.
          </Alert>
        </div>
      )}
    </section>
  )
}
