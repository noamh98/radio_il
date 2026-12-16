import { describe, expect, it, vi } from 'vitest'
import { pickAudioRendition, pickAudioRenditionUrl, resolveAudioRendition } from './audioRendition'

const MASTER_URL = 'https://cdn.example/live/ch11/master.m3u8?session=1'

const demuxedRelative = `#EXTM3U
#EXT-X-VERSION:6
#EXT-X-INDEPENDENT-SEGMENTS
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aac",NAME="Hebrew",LANGUAGE="he",DEFAULT=YES,AUTOSELECT=YES,CHANNELS="2",URI="audio/heb_128k/index.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=1270000,AVERAGE-BANDWIDTH=1100000,CODECS="avc1.4d401f,mp4a.40.2",RESOLUTION=1024x576,FRAME-RATE=25.000,AUDIO="aac"
video/576p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=650000,AVERAGE-BANDWIDTH=560000,CODECS="avc1.4d401e,mp4a.40.2",RESOLUTION=640x360,FRAME-RATE=25.000,AUDIO="aac"
video/360p/index.m3u8
`

const demuxedAbsolute = `#EXTM3U\r
#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="Hebrew",DEFAULT=YES,URI="https://other.example/subs/he.m3u8"\r
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Original, stereo",DEFAULT=NO,URI="https://audio.example/ch/orig.m3u8"\r
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Hebrew",DEFAULT=YES,URI="https://audio.example/ch/heb.m3u8?t=1,2"\r
#EXT-X-STREAM-INF:BANDWIDTH=900000,CODECS="avc1.64001e,mp4a.40.2",RESOLUTION=854x480,AUDIO="audio",SUBTITLES="subs"\r
https://video.example/ch/480.m3u8\r
`

const twoGroups = `#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aac-high",NAME="Hebrew",DEFAULT=YES,URI="a/192k.m3u8"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aac-low",NAME="Hebrew",DEFAULT=YES,URI="a/64k.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=4200000,CODECS="avc1.640028,mp4a.40.2",RESOLUTION=1920x1080,AUDIO="aac-high"
v/1080.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=800000,CODECS="avc1.4d401e,mp4a.40.5",RESOLUTION=640x360,AUDIO="aac-low"
v/360.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=70000,AVERAGE-BANDWIDTH=66000,CODECS="mp4a.40.5",AUDIO="aac-low"
a/64k.m3u8
`

const muxedOnly = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-STREAM-INF:PROGRAM-ID=1,BANDWIDTH=1270000,RESOLUTION=1024x576,CODECS="avc1.4d401f,mp4a.40.2"
chunklist_b1270000.m3u8
#EXT-X-STREAM-INF:PROGRAM-ID=1,BANDWIDTH=650000,RESOLUTION=640x360,CODECS="avc1.4d401e,mp4a.40.2"
chunklist_b650000.m3u8
`

const mediaPlaylist = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:6
#EXT-X-MEDIA-SEQUENCE:8123
#EXTINF:6.000,
seg_8123.ts
#EXTINF:6.000,
seg_8124.ts
`

describe('pickAudioRenditionUrl', () => {
  it('resolves a relative URI against the master address', () => {
    expect(pickAudioRenditionUrl(demuxedRelative, MASTER_URL)).toBe('https://cdn.example/live/ch11/audio/heb_128k/index.m3u8')
  })

  it('keeps an absolute URI, takes DEFAULT=YES first, and ignores subtitles', () => {
    expect(pickAudioRenditionUrl(demuxedAbsolute, MASTER_URL)).toBe('https://audio.example/ch/heb.m3u8?t=1,2')
  })

  it('takes the first entry with a URI when none is the default', () => {
    const text = demuxedAbsolute.replace('DEFAULT=YES,URI="https://audio.example/ch/heb.m3u8?t=1,2"', 'DEFAULT=NO,URI="https://audio.example/ch/heb.m3u8"')
    expect(pickAudioRenditionUrl(text, MASTER_URL)).toBe('https://audio.example/ch/orig.m3u8')
  })

  it('with two audio groups it takes the group of the cheapest variant, and reads its bitrate', () => {
    expect(pickAudioRendition(twoGroups, MASTER_URL)).toEqual({ url: 'https://cdn.example/live/ch11/a/64k.m3u8', bitrate: 66000 })
  })

  it('has no bitrate when the master declares no audio-only variant', () => {
    expect(pickAudioRendition(demuxedRelative, MASTER_URL)?.bitrate).toBeNull()
  })

  it('ignores an audio entry without a URI: its sound is inside the video segments', () => {
    const text = muxedOnly.replace('#EXT-X-VERSION:3', '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="Hebrew",DEFAULT=YES')
    expect(pickAudioRenditionUrl(text, MASTER_URL)).toBeNull()
  })

  it('returns null for a master with muxed sound only', () => {
    expect(pickAudioRenditionUrl(muxedOnly, MASTER_URL)).toBeNull()
  })

  it('returns null for a media playlist', () => {
    expect(pickAudioRenditionUrl(mediaPlaylist, MASTER_URL)).toBeNull()
  })

  it('returns null for garbage, an empty text and an html error page', () => {
    expect(pickAudioRenditionUrl('', MASTER_URL)).toBeNull()
    expect(pickAudioRenditionUrl('<!doctype html><html><body>403 Forbidden</body></html>', MASTER_URL)).toBeNull()
    expect(pickAudioRenditionUrl('\u0000\u0001 #EXT-X-MEDIA:TYPE=AUDIO,URI="x.m3u8"', MASTER_URL)).toBeNull()
    expect(pickAudioRenditionUrl(undefined as unknown as string, MASTER_URL)).toBeNull()
    expect(pickAudioRenditionUrl('#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",URI="a.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=1\nv.m3u8', 'not a url')).toBeNull()
  })

  it('never returns an address that is not https', () => {
    const text = demuxedRelative.replace('audio/heb_128k/index.m3u8', 'http://plain.example/audio.m3u8')
    expect(pickAudioRenditionUrl(text, MASTER_URL)).toBeNull()
  })
})

describe('resolveAudioRendition', () => {
  const answer = (text: string, extra: object = {}) => ({ ok: true, text: async () => text, ...extra })

  it('reads the master with no cache and returns the audio track', async () => {
    const fetchImpl = vi.fn(async () => answer(demuxedRelative))
    await expect(resolveAudioRendition(MASTER_URL, fetchImpl)).resolves.toEqual({
      url: 'https://cdn.example/live/ch11/audio/heb_128k/index.m3u8', bitrate: null,
    })
    expect(fetchImpl).toHaveBeenCalledWith(MASTER_URL, expect.objectContaining({ cache: 'no-store', signal: expect.any(AbortSignal) }))
  })

  it('after a redirect, a relative URI belongs to the final address', async () => {
    const fetchImpl = async () => answer(demuxedRelative, { url: 'https://edge7.example/x/master.m3u8' })
    expect((await resolveAudioRendition(MASTER_URL, fetchImpl))?.url).toBe('https://edge7.example/x/audio/heb_128k/index.m3u8')
  })

  it('is null for a refusal, an error status, a muxed master and a broken body', async () => {
    await expect(resolveAudioRendition(MASTER_URL, async () => { throw new TypeError('Failed to fetch') })).resolves.toBeNull()
    await expect(resolveAudioRendition(MASTER_URL, async () => ({ ...answer(demuxedRelative), ok: false }))).resolves.toBeNull()
    await expect(resolveAudioRendition(MASTER_URL, async () => answer(muxedOnly))).resolves.toBeNull()
    await expect(resolveAudioRendition(MASTER_URL, async () => ({ ok: true, text: async () => { throw new Error('reset') } }))).resolves.toBeNull()
  })

  it('gives up after the timeout: the request is aborted and the answer is null', async () => {
    vi.useFakeTimers()
    try {
      let aborted = false
      const fetchImpl = (_url: string, init: { signal: AbortSignal }) =>
        new Promise<never>((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            aborted = true
            reject(new DOMException('aborted', 'AbortError'))
          })
        })
      const pending = resolveAudioRendition(MASTER_URL, fetchImpl)
      await vi.advanceTimersByTimeAsync(4999)
      expect(aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      await expect(pending).resolves.toBeNull()
      expect(aborted).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
