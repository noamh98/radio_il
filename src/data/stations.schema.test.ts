import { describe, expect, it } from 'vitest'
import radioJson from './stations.json'
import tvJson from './tv.json'
import { broadcastRadioStations, radioStations, toTvAudio, TV_AUDIO_IDS, tvAudioStations, tvChannels, WARM_SWITCH_IDS } from './index'
import { radioGroupOrder, stationListSchema, tvCategories } from './stations.schema'

describe('station lists', () => {
  it('radio list is valid', () => {
    expect(stationListSchema.safeParse(radioJson).success).toBe(true)
  })
  it('tv list is valid', () => {
    expect(stationListSchema.safeParse(tvJson).success).toBe(true)
  })
  it('rejects an http stream', () => {
    const bad = [{ id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'public', streams: [{ url: 'http://a.example/s', format: 'mp3' }] }]
    expect(stationListSchema.safeParse(bad).success).toBe(false)
  })
  it('rejects a duplicate id', () => {
    const one = { id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'public', streams: [{ url: 'https://a.example/s', format: 'mp3' }] }
    expect(stationListSchema.safeParse([one, one]).success).toBe(false)
  })
  it('ids are unique across radio and tv', () => {
    const ids = [...radioJson, ...tvJson].map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('rejects a station with no stream and no officialUrl', () => {
    const bad = [{ id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'tv', streams: [] }]
    expect(stationListSchema.safeParse(bad).success).toBe(false)
  })
  it('accepts a station with only an officialUrl', () => {
    const ok = [{ id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'tv', streams: [], officialUrl: 'https://a.example/' }]
    expect(stationListSchema.safeParse(ok).success).toBe(true)
  })
  it('rejects an http officialUrl', () => {
    const bad = [{ id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'tv', streams: [], officialUrl: 'http://a.example/' }]
    expect(stationListSchema.safeParse(bad).success).toBe(false)
  })
  it('main tv channels come first, ordered 11, 12, 13, 14, 15, 23', () => {
    const shorts = ['11', '12', '13', '14', '15', '23']
    expect(tvChannels.slice(0, shorts.length).map((s) => s.short)).toEqual(shorts)
    expect(tvChannels.filter((s) => s.category === 'main').map((s) => s.short)).toEqual(shorts)
  })
  it('every tv channel has a valid category and group tv', () => {
    for (const c of tvChannels) {
      expect(c.group, c.id).toBe('tv')
      expect(tvCategories, c.id).toContain(c.category)
    }
  })
  it('rejects an unknown category, and a category outside group tv', () => {
    const make = (group: string, category: string) => [{ id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group, category, streams: [{ url: 'https://a.example/s', format: 'hls' }] }]
    expect(stationListSchema.safeParse(make('tv', 'kids')).success).toBe(true)
    expect(stationListSchema.safeParse(make('tv', 'sport')).success).toBe(false)
    expect(stationListSchema.safeParse(make('public', 'kids')).success).toBe(false)
  })
  it('every stream url in both files is https', () => {
    for (const s of [...radioJson, ...tvJson].flatMap((x) => x.streams)) expect(s.url.startsWith('https://'), s.url).toBe(true)
  })
  it('the paid sports channels are not in the tv list', () => {
    expect(tvJson.filter((c) => /sport|one/i.test(c.id) || c.streams.some((s) => /sport|\/one/i.test(s.url)))).toEqual([])
  })
  it('accepts audioOnly on an hls stream and rejects it on another format', () => {
    const make = (format: string) => [{ id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'tvAudio', streams: [{ url: 'https://a.example/s', format, audioOnly: true }] }]
    expect(stationListSchema.safeParse(make('hls')).success).toBe(true)
    expect(stationListSchema.safeParse(make('mp3')).success).toBe(false)
  })
  it('the radio json holds no tvAudio entry and no audioOnly stream', () => {
    expect(radioJson.filter((s) => s.group === 'tvAudio')).toEqual([])
    expect(radioJson.filter((s) => s.streams.some((x) => 'audioOnly' in x))).toEqual([])
  })
  it('only the 9 chosen channels become tv-audio entries', () => {
    expect(tvAudioStations.map((s) => s.id)).toEqual(TV_AUDIO_IDS.map((id) => `${id}-audio`))
    expect(radioStations.filter((s) => s.group === 'tvAudio').map((s) => s.id)).toEqual(tvAudioStations.map((s) => s.id))
    expect(tvAudioStations).toHaveLength(9)
  })
  it('tv-audio entries follow TV_AUDIO_IDS order and every id exists in tv.json with a stream', () => {
    for (const id of TV_AUDIO_IDS) {
      const tv = tvChannels.find((c) => c.id === id)
      expect(tv, id).toBeDefined()
      expect(tv!.streams.length, id).toBeGreaterThan(0)
      const audio = tvAudioStations.find((s) => s.id === `${id}-audio`)!
      expect(audio).toMatchObject({ name: tv!.name, short: tv!.short, color: tv!.color, group: 'tvAudio' })
      expect(audio.category).toBeUndefined()
      // the channel's own streams come last, as audioOnly HLS
      expect(audio.streams.slice(-tv!.streams.length)).toEqual(tv!.streams.map((s) => ({ ...s, audioOnly: true })))
    }
  })
  it('every WARM_SWITCH_IDS id is in tvAudioStations, streams[0] is not hls and streams[1] is hls', () => {
    expect(WARM_SWITCH_IDS).toHaveLength(4)
    for (const id of WARM_SWITCH_IDS) {
      const s = tvAudioStations.find((x) => x.id === id)
      expect(s, id).toBeDefined()
      expect(s!.streams[0].format, id).not.toBe('hls')
      expect(s!.streams[1].format, id).toBe('hls')
    }
  })
  it('toTvAudio puts the sc stream first and keeps the HLS streams after it', () => {
    const ch = { id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'tv' as const, streams: [{ url: 'https://r.il.cdn-redge.media/livehls/oil/freetv/live/a/live.livx/playlist.m3u8', format: 'hls' as const }] }
    expect(toTvAudio(ch).streams).toEqual([
      { url: 'https://r.il.cdn-redge.media/sc/oil/freetv/live/a/live.livx', format: 'aac' },
      { ...ch.streams[0], audioOnly: true },
    ])
    const kan = { ...ch, streams: [{ url: 'https://kancdn.medonecdn.net/livehls/oil/kancdn-live/live/kan11/live.livx/playlist.m3u8', format: 'hls' as const }] }
    expect(toTvAudio(kan).streams).toEqual([{ ...kan.streams[0], audioOnly: true }])
  })
  it('reshet-13 gets sc first, then cloudfront, then Redge HLS', () => {
    const urls = tvAudioStations.find((s) => s.id === 'reshet-13-audio')!.streams.map((s) => s.url)
    expect(urls).toEqual([
      'https://r.il.cdn-redge.media/sc/oil/freetv/live/reshet_13/live.livx',
      expect.stringContaining('cloudfront.net'),
      'https://r.il.cdn-redge.media/livehls/oil/freetv/live/reshet_13/live.livx/playlist.m3u8',
    ])
  })
  it('exactly 6 tv-audio entries get an sc stream', () => {
    const withSc = tvAudioStations.filter((s) => s.streams[0].format === 'aac')
    expect(withSc.map((s) => s.id)).toEqual(['keshet-12-audio', 'reshet-13-audio', 'now-14-audio', 'knesset-audio', 'channel-16-audio', 'economy-10-audio'])
    for (const s of withSc) expect(s.streams[0].audioOnly).toBeUndefined()
    expect(tvAudioStations.flatMap((s) => s.streams).filter((x) => x.format === 'aac')).toHaveLength(6)
  })
  it('no tv channel stream is changed by the derivation (tv.json has no sc url)', () => {
    expect(tvChannels.flatMap((c) => c.streams)).toEqual(tvJson.flatMap((c) => c.streams))
    expect(tvJson.flatMap((c) => c.streams).some((s) => s.url.includes('/sc/'))).toBe(false)
  })
  it('no station or channel is in Arabic: group arabic is rejected, a-shams and makan-33 are gone', () => {
    const bad = [{ id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'arabic', streams: [{ url: 'https://a.example/s', format: 'mp3' }] }]
    expect(stationListSchema.safeParse(bad).success).toBe(false)
    expect(radioJson.some((s) => s.id === 'a-shams' || (s.group as string) === 'arabic')).toBe(false)
    expect(tvJson.some((s) => s.id === 'makan-33')).toBe(false)
  })
  it('a tv channel with no stream gets no audio entry', () => {
    const none = { id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'tv' as const, streams: [], officialUrl: 'https://a.example/' }
    expect([none].filter((c) => c.streams.length > 0).map(toTvAudio)).toEqual([])
  })
  it('the radio list is the hand-written stations followed by the tvAudio entries', () => {
    expect(radioStations.slice(0, broadcastRadioStations.length)).toEqual(broadcastRadioStations)
    expect(radioStations.slice(broadcastRadioStations.length).every((s) => s.group === 'tvAudio')).toBe(true)
    expect(broadcastRadioStations.some((s) => s.group === 'tvAudio')).toBe(false)
  })
  it('only tvAudio entries use audioOnly', () => {
    const flagged = radioStations.filter((s) => s.streams.some((x) => x.audioOnly))
    expect(flagged.every((s) => s.group === 'tvAudio')).toBe(true)
  })
  it('ids are unique across the full radio list and tv', () => {
    const ids = [...radioStations, ...tvChannels].map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('every radio group has a place in the section order', () => {
    for (const s of broadcastRadioStations) expect(radioGroupOrder, s.id).toContain(s.group)
  })
})
