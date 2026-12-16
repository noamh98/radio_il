import { describe, expect, it } from 'vitest'
import { dropVideoStream, withoutVideoTrack, isMuxedPassthrough, shouldDropVideo } from './audioOnlyBuffer'

describe('audioOnlyBuffer', () => {
  it('removes the video track and keeps audio', () => {
    const tracks: Record<string, unknown> = { audio: { codec: 'mp4a.40.2' }, video: { codec: 'avc1' } }
    expect(Object.keys(withoutVideoTrack(tracks))).toEqual(['audio'])
    expect(Object.keys(tracks)).toEqual(['audio', 'video']) // the original is untouched
  })
  it('leaves an audio-only payload as it is', () => {
    expect(withoutVideoTrack({ audio: {} })).toEqual({ audio: {} })
  })
  it('knows a muxed fMP4 track, which is left as it is', () => {
    expect(isMuxedPassthrough({ audiovideo: {} })).toBe(true)
    expect(isMuxedPassthrough({ audio: {}, video: {} })).toBe(false)
  })
  it('clears the video entry of a fragment so nothing waits for a video buffer', () => {
    const frag = { elementaryStreams: { audio: { a: 1 }, video: { v: 1 } } as Record<string, unknown> }
    dropVideoStream(frag)
    expect(frag.elementaryStreams.video).toBeNull()
    expect(frag.elementaryStreams.audio).toEqual({ a: 1 })
    expect(() => dropVideoStream(null)).not.toThrow()
  })

  it('keeps a video-only payload (separate audio track), so hls.js does not wait forever', () => {
    expect(shouldDropVideo({ video: {} })).toBe(false)
    expect(shouldDropVideo({ audio: {}, video: {} })).toBe(true)
    expect(shouldDropVideo({ audiovideo: {} })).toBe(false)
    expect(shouldDropVideo({ audio: {} })).toBe(false)
  })
})
