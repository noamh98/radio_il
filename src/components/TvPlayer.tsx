import { useEffect, useRef, useState } from 'react'
import type { Station } from '../data/stations.schema'
import { claimMediaSession } from '../player/mediaSession'
import { getEngine, isActive } from '../player/usePlayer'
import { Alert } from './Alert'
import { FullscreenIcon, PauseIcon, PlayIcon, SpinnerIcon, TvIcon } from './icons'

/** Without playback after this long, the stream counts as failed. */
export const TV_LOAD_LIMIT_MS = 20000
/** Playing, but the picture has not moved for this long: the stream is stuck. */
export const TV_STALL_LIMIT_MS = 15000

type Status = 'loading' | 'playing' | 'paused' | 'failed'
type Hls = { loadSource(url: string): void; attachMedia(el: HTMLMediaElement): void; on(ev: string, cb: (e: unknown, d: { fatal?: boolean }) => void): void; destroy(): void }

const buttonClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface-raised px-4 text-[15px] font-medium text-ink'

/** The video area. Mount it with key={channel id}: a new channel starts from its first stream. Idle placeholder when no channel is chosen; one <video> otherwise. */
export function TvPlayer({ channel, onClose }: { channel: Station | null; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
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

    // Lock screen and headset buttons control the TV while it is open.
    const claim = claimMediaSession(
      'mediaSession' in navigator ? navigator.mediaSession : undefined,
      window.MediaMetadata,
      { title: channel.name, artist: 'טלוויזיה' },
      {
        play: () => {
          getEngine().pause()
          void video.play().catch(() => undefined)
        },
        pause: () => video.pause(),
        stop: () => video.pause(),
      },
    )

    // Stall check: the position must move while playing.
    let started = false
    let lastTime = -1
    let lastMoveAt = Date.now()
    const stallCheck = window.setInterval(() => {
      if (!started || video.paused) return
      if (video.currentTime !== lastTime) {
        lastTime = video.currentTime
        lastMoveAt = Date.now()
      } else if (lastTime >= 0 && Date.now() - lastMoveAt > TV_STALL_LIMIT_MS) fail()
    }, 5000)

    const onPlaying = () => {
      window.clearTimeout(timer)
      started = true
      lastMoveAt = Date.now()
      claim.setPlaying(true)
      setStatus('playing')
    }
    const onPause = () => {
      claim.setPlaying(false)
      setStatus((s) => (s === 'playing' ? 'paused' : s))
    }
    // The radio started (from anywhere): the TV gives way.
    const unsubscribeRadio = getEngine().subscribe(() => {
      if (isActive(getEngine().getSnapshot().state) && !video.paused) video.pause()
    })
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
      window.clearInterval(stallCheck)
      unsubscribeRadio()
      claim.release()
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

  // Fullscreen holds the whole player, so the buttons stay reachable. Landscape while fullscreen.
  async function fullscreen() {
    const section = sectionRef.current
    if (!section) return
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
        return
      }
      await section.requestFullscreen()
      const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
      await orientation.lock?.('landscape').catch(() => undefined)
    } catch {
      // Fullscreen is refused on some devices. The player stays as it is.
    }
  }

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) {
        try {
          screen.orientation.unlock()
        } catch {
          // Not supported: nothing to undo.
        }
      }
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  return (
    <section
      ref={sectionRef}
      aria-label="נגן טלוויזיה"
      className="[&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:bg-black [&:fullscreen]:p-3"
    >
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-black [:fullscreen_&]:aspect-auto [:fullscreen_&]:min-h-0 [:fullscreen_&]:flex-1 [:fullscreen_&]:border-0">
        <video ref={videoRef} playsInline controls={false} className={`size-full object-contain ${channel ? '' : 'hidden'}`} />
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
