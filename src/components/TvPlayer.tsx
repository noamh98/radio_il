import { useEffect, useRef, useState } from 'react'
import type Hls from 'hls.js'
import type { Station } from '../data/stations.schema'
import { claimMediaSession } from '../player/mediaSession'
import { getEngine, isActive } from '../player/usePlayer'
import { Alert } from './Alert'
import { FullscreenIcon, PauseIcon, PipIcon, PlayIcon, SpinnerIcon, TvIcon } from './icons'
import {
  AUTO_QUALITY,
  buildQualityOptions,
  loadSavedHeight,
  pickLevelForSavedHeight,
  qualityLabel,
  saveHeight,
  type QualityOption,
} from './tvQuality'
import { canPip, enterPip, leavePip } from './tvPip'
import { nextOnFail, retryIndex } from './tvRetry'
import { initialStall, stallStep, TV_STALL_TICK_MS, type StallInput, type StallState } from './tvStall'

/** Without playback after this long, the stream counts as failed. */
export const TV_LOAD_LIMIT_MS = 20000
type Status = 'loading' | 'playing' | 'paused' | 'failed'

/** Smooth live playback before low delay: stay about four segments behind the live edge and keep a deep buffer. */
const HLS_CONFIG = {
  lowLatencyMode: false,
  liveSyncDurationCount: 4,
  maxBufferLength: 30,
  maxMaxBufferLength: 60,
  backBufferLength: 30,
  capLevelToPlayerSize: true,
  startLevel: -1,
  abrEwmaDefaultEstimate: 1_500_000,
}
const HLS_MIME = 'application/vnd.apple.mpegurl'

const buttonClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface-raised px-4 text-[15px] font-medium text-ink'

/** The video area. Mount it with key={channel id}: a new channel starts from its first stream. Idle placeholder when no channel is chosen; one <video> otherwise. */
export function TvPlayer({
  channel,
  onClose,
  onFailedChange,
}: {
  channel: Station | null
  onClose: () => void
  /** Lets the channel list stop calling a dead channel "playing". */
  onFailedChange?: (failed: boolean) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const [streamIndex, setStreamIndex] = useState(0)
  // "Try again" bumps this: the effect restarts, from the first stream.
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<Status>('loading')
  // Playing, but the picture waits for data: the loading overlay shows again.
  const [stalled, setStalled] = useState(false)
  const hlsRef = useRef<Hls | null>(null)
  // The floating-window button exists only where the browser and this video support it.
  const [pipOk, setPipOk] = useState(false)
  useEffect(() => {
    setPipOk(canPip(document, videoRef.current))
  }, [])

  useEffect(() => {
    onFailedChange?.(status === 'failed')
  }, [status, onFailedChange])
  // The quality menu exists only while hls.js plays: the browser's own HLS gives no choice.
  const [qualities, setQualities] = useState<QualityOption[]>([])
  const [quality, setQuality] = useState(AUTO_QUALITY)
  const [autoLabel, setAutoLabel] = useState('')

  useEffect(() => {
    const video = videoRef.current
    const stream = channel?.streams[streamIndex]
    if (!video || !channel || !stream) return
    let disposed = false
    let hls: Hls | null = null
    setStatus('loading')
    setStalled(false)
    setQualities([])
    setQuality(AUTO_QUALITY)
    setAutoLabel('')

    const fail = () => {
      if (disposed) return
      const step = nextOnFail(streamIndex, channel.streams.length)
      if (step.action === 'next') {
        setStreamIndex(step.index)
        return
      }
      // Final failure: stop everything now, not only when the effect cleans up. Cleanup stays safe to run again.
      window.clearInterval(stallCheck)
      window.clearTimeout(timer)
      hls?.destroy()
      hls = null
      hlsRef.current = null
      claim.setPlaying(false)
      void leavePip(document, video)
      video.pause()
      video.removeAttribute('src')
      video.load()
      setQualities([])
      setStalled(false)
      setStatus('failed')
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

    // Stall check: stallStep decides, this only carries the action out.
    let stall: StallState = initialStall(Date.now())
    const step = (event: StallInput['event']) => {
      if (disposed) return
      const result = stallStep(stall, {
        now: Date.now(),
        currentTime: video.currentTime,
        paused: video.paused,
        canJump: hls !== null,
        event,
      })
      if (result.state.stalled !== stall.stalled) setStalled(result.state.stalled)
      stall = result.state
      if (result.action === 'fail') fail()
      else if (result.action === 'jump' && hls) {
        // Back to the live edge once; without a known edge, load again.
        const edge = hls.liveSyncPosition
        if (typeof edge === 'number' && Number.isFinite(edge)) video.currentTime = edge
        else hls.startLoad()
      }
    }
    const stallCheck = window.setInterval(() => step('tick'), TV_STALL_TICK_MS)

    const onPlaying = () => {
      window.clearTimeout(timer)
      step('playing')
      claim.setPlaying(true)
      setStatus('playing')
    }
    const onWaiting = () => step('waiting')
    const onPause = () => {
      step('pause')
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
    video.addEventListener('waiting', onWaiting)

    // The radio and the TV never play together.
    getEngine().pause()

    // The browser's own HLS: only where hls.js cannot run. It gives no control over buffer or quality.
    let nativeErrors = false
    const playNative = () => {
      if (disposed) return
      if (!video.canPlayType(HLS_MIME)) return fail()
      nativeErrors = true
      video.addEventListener('error', fail)
      video.src = stream.url
      start()
    }

    void import('hls.js').then(({ default: HlsLib }) => {
      if (disposed) return
      if (!HlsLib.isSupported()) return playNative()
      const instance = new HlsLib(HLS_CONFIG)
      hls = instance
      hlsRef.current = instance
      // One repair attempt of each kind. A second fatal error moves to the next stream.
      let mediaRecovered = false
      let networkRetried = false
      instance.on(HlsLib.Events.ERROR, (_e, data) => {
        // Not fatal (a stalled buffer, a slow segment): hls.js recovers by itself.
        if (!data.fatal) return
        if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR && !mediaRecovered) {
          mediaRecovered = true
          instance.recoverMediaError()
        } else if (data.type === HlsLib.ErrorTypes.NETWORK_ERROR && !networkRetried && instance.levels.length > 0) {
          // The playlist loaded before, so loading can resume. Without a playlist there is nothing to resume.
          networkRetried = true
          instance.startLoad()
        } else fail()
      })
      instance.on(HlsLib.Events.MANIFEST_PARSED, () => {
        if (disposed) return
        const saved = pickLevelForSavedHeight(instance.levels, loadSavedHeight())
        if (saved !== AUTO_QUALITY) {
          instance.startLevel = saved
          instance.loadLevel = saved
        }
        setQualities(buildQualityOptions(instance.levels))
        setQuality(saved)
      })
      instance.on(HlsLib.Events.LEVEL_SWITCHED, (_e, data) => {
        const level = instance.levels[data.level]
        if (!disposed && level) setAutoLabel(qualityLabel(level))
      })
      instance.loadSource(stream.url)
      instance.attachMedia(video)
      start()
    }, playNative)

    return () => {
      disposed = true
      window.clearTimeout(timer)
      window.clearInterval(stallCheck)
      unsubscribeRadio()
      claim.release()
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('pause', onPause)
      video.removeEventListener('waiting', onWaiting)
      if (nativeErrors) video.removeEventListener('error', fail)
      hls?.destroy()
      hlsRef.current = null
      void leavePip(document, video)
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [channel, streamIndex, attempt])

  function retry() {
    setStreamIndex(retryIndex())
    setAttempt((n) => n + 1)
  }

  function toggle() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      getEngine().pause()
      void video.play().catch(() => undefined)
    } else video.pause()
  }

  function chooseQuality(value: number) {
    const hls = hlsRef.current
    if (!hls) return
    // Takes effect from the next segment. -1 hands the choice back to hls.js.
    hls.nextLevel = value
    setQuality(value)
    saveHeight(value === AUTO_QUALITY ? null : (qualities.find((q) => q.value === value)?.height ?? null))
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
        {channel && (status === 'loading' || (status === 'playing' && stalled)) && (
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-ink">
            <SpinnerIcon size={32} className="text-accent" />
            <span className="text-[15px]">טוען…</span>
          </div>
        )}
      </div>

      {channel && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={toggle} aria-label={status === 'playing' ? 'השהיה' : 'הפעלה'} className={buttonClass}>
            {status === 'playing' ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button type="button" onClick={() => void fullscreen()} aria-label="מסך מלא" className={buttonClass}>
            <FullscreenIcon />
          </button>
          {pipOk && status !== 'failed' && (
            <button type="button" onClick={() => videoRef.current && void enterPip(videoRef.current)} aria-label="חלון צף" className={buttonClass}>
              <PipIcon />
            </button>
          )}
          <span className="min-w-24 flex-1 truncate text-start text-[15px] font-bold">{channel.name}</span>
          {qualities.length >= 2 && status !== 'failed' && (
            <select
              aria-label="איכות וידאו"
              value={quality}
              onChange={(e) => chooseQuality(Number(e.target.value))}
              className="min-h-11 max-w-full rounded-full border border-line-strong bg-surface-raised px-3 text-[15px] font-medium text-ink"
            >
              {qualities.map((q) =>
                q.value === AUTO_QUALITY ? (
                  <option key={q.value} value={q.value}>
                    {quality === AUTO_QUALITY && autoLabel ? `${q.label} (\u2066${autoLabel}\u2069)` : q.label}
                  </option>
                ) : (
                  <option key={q.value} value={q.value} dir="ltr">
                    {q.label}
                  </option>
                ),
              )}
            </select>
          )}
          <button type="button" onClick={onClose} className={buttonClass}>סגור</button>
        </div>
      )}

      {channel && status === 'failed' && (
        <div className="mt-3">
          <Alert
            action={
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <button
                  type="button"
                  onClick={retry}
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-warn-line px-4 text-sm font-medium text-warn"
                >
                  נסה שוב
                </button>
                {channel.officialUrl && (
                  <a
                  href={channel.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center self-start text-sm font-medium text-warn underline"
                >
                  לצפייה באתר הרשמי
                </a>
                )}
              </div>
            }
          >
            הערוץ לא זמין כאן עכשיו.
          </Alert>
        </div>
      )}
    </section>
  )
}
