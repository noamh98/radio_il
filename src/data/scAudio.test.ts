import { describe, expect, it } from 'vitest'
import { scAudioUrl } from './scAudio'

const R = 'https://r.il.cdn-redge.media'

describe('scAudioUrl', () => {
  it('maps a Redge livehls url to sc', () => {
    expect(scAudioUrl(`${R}/livehls/oil/freetv/live/keshet_12/live.livx/playlist.m3u8`)).toBe(`${R}/sc/oil/freetv/live/keshet_12/live.livx`)
  })
  it('maps the ch14 and calcala-live paths', () => {
    expect(scAudioUrl(`${R}/livehls/oil/ch14/live/ch14/live.livx/playlist.m3u8`)).toBe(`${R}/sc/oil/ch14/live/ch14/live.livx`)
    expect(scAudioUrl(`${R}/livehls/oil/calcala-live/live/channel10/live.livx/playlist.m3u8`)).toBe(`${R}/sc/oil/calcala-live/live/channel10/live.livx`)
  })
  it('returns null for a Kan url (no sc there: 404 on the phone)', () => {
    expect(scAudioUrl('https://kancdn.medonecdn.net/livehls/oil/kancdn-live/live/kan11/live.livx/playlist.m3u8')).toBeNull()
  })
  it('returns null for other hosts, http, or another path', () => {
    expect(scAudioUrl('https://cdn.cybercdn.live/HidabrootIL/Live97/playlist.m3u8')).toBeNull()
    expect(scAudioUrl('http://r.il.cdn-redge.media/livehls/oil/freetv/live/a/live.livx/playlist.m3u8')).toBeNull()
    expect(scAudioUrl(`${R}/sc/oil/freetv/live/a/live.livx`)).toBeNull()
    expect(scAudioUrl(`${R}/livehls/oil/freetv/live/a/live.livx/other.m3u8`)).toBeNull()
    expect(scAudioUrl('not a url')).toBeNull()
  })
})
