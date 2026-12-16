import { describe, expect, it } from 'vitest'
import radioJson from './stations.json'
import tvJson from './tv.json'
import { broadcastRadioStations, radioStations, toTvAudio, tvChannels } from './index'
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
  it('main tv channels come first, ordered 11, 12, 13, 14, 15, 33, 23', () => {
    const shorts = ['11', '12', '13', '14', '15', '33', '23']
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
  it('every tv channel with a stream has exactly one -audio radio entry, audioOnly on every stream', () => {
    const withStream = tvChannels.filter((tv) => tv.streams.length > 0)
    expect(withStream.length).toBeGreaterThan(30)
    for (const tv of withStream) {
      const matches = radioStations.filter((s) => s.id === `${tv.id}-audio`)
      expect(matches, tv.id).toHaveLength(1)
      const [audio] = matches
      expect(audio).toMatchObject({ name: tv.name, short: tv.short, color: tv.color, group: 'tvAudio' })
      expect(audio.category).toBeUndefined()
      expect(audio.streams).toEqual(tv.streams.map((s) => ({ ...s, audioOnly: true })))
    }
    expect(radioStations.filter((s) => s.group === 'tvAudio')).toHaveLength(withStream.length)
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
    for (const s of radioStations) expect(radioGroupOrder, s.id).toContain(s.group)
  })
})
