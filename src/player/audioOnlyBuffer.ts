import type Hls from 'hls.js'
import type { HlsConfig } from 'hls.js'

/**
 * Muxed MPEG-TS TV streams carry a picture. hls.js would give the engine's media element a video
 * SourceBuffer too, and Android Chrome pauses any media with a video track once the page is hidden.
 * For sound-only playback only the audio track may reach MSE.
 */

/**
 * The BUFFER_CODECS payload without its video track. A copy: the stream controller still reads the
 * original object after the event (it appends each track's init segment), so it must keep `video`.
 */
export function withoutVideoTrack(tracks: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...tracks }
  delete rest.video
  return rest
}

/**
 * Drop the video track only when the same payload also brings the audio (muxed TS). A payload with video
 * alone comes from a master with a separate audio track: stripping it would leave hls.js waiting for a
 * track that never comes (no SourceBuffer, silent stall), so that path stays as it was in 1.3.0.
 */
export function shouldDropVideo(tracks: Record<string, unknown>): boolean {
  return 'video' in tracks && 'audio' in tracks && !('audiovideo' in tracks)
}

/** True when the payload is a muxed fMP4 `audiovideo` track: it cannot be split and stays as it is. */
export function isMuxedPassthrough(tracks: Record<string, unknown>): boolean {
  return 'audiovideo' in tracks
}

type Constructor = new (...args: never[]) => object
type Elementary = Record<string, unknown>
interface FragLike {
  elementaryStreams: Elementary
}
interface FragParsed {
  frag: FragLike
  part?: FragLike | null
}

/** Removes the video entry of a fragment, so no code waits for a video buffer that never exists. */
export function dropVideoStream(item: FragLike | null | undefined): void {
  if (item?.elementaryStreams && 'video' in item.elementaryStreams) item.elementaryStreams.video = null
}

/**
 * A BufferController that never creates a video SourceBuffer. Built from the class hls.js ships, so
 * it follows the installed version. `audiovideo` (muxed fMP4) is left alone.
 */
export function createAudioOnlyBufferController(HlsClass: typeof Hls): HlsConfig['bufferController'] {
  const Base = HlsClass.DefaultConfig.bufferController as unknown as new (...args: unknown[]) => Record<string, (...args: never[]) => unknown>
  class AudioOnlyBufferController extends (Base as unknown as Constructor) {
    onBufferCodecs(event: unknown, data: Record<string, unknown>) {
      if (!shouldDropVideo(data)) return Base.prototype.onBufferCodecs.call(this, event as never, data as never)
      const audioOnly = withoutVideoTrack(data)
      const result = Base.prototype.onBufferCodecs.call(this, event as never, audioOnly as never)
      if ('tracks' in audioOnly) data.tracks = audioOnly.tracks
      return result
    }
    onBufferAppending(event: unknown, data: { type: string }) {
      // No video buffer exists: its samples are dropped here, before they are appended.
      if (data.type === 'video' && !(this as unknown as { tracks: Elementary }).tracks.video) return
      return Base.prototype.onBufferAppending.call(this, event as never, data as never)
    }
    onFragParsed(event: unknown, data: FragParsed) {
      if (!(this as unknown as { tracks: Elementary }).tracks.video) {
        dropVideoStream(data.frag)
        dropVideoStream(data.part)
      }
      return Base.prototype.onFragParsed.call(this, event as never, data as never)
    }
  }
  return AudioOnlyBufferController as unknown as HlsConfig['bufferController']
}
