import { describe, expect, it } from 'vitest'
import radioJson from './stations.json'
import tvJson from './tv.json'
import { stationListSchema } from './stations.schema'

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
  it('tv channels are ordered 11, 12, 13, 14, 15, 33, 23', () => {
    expect(tvJson.map((s) => s.short)).toEqual(['11', '12', '13', '14', '15', '33', '23'])
  })
  it('accepts audioOnly on an hls stream and rejects it on another format', () => {
    const make = (format: string) => [{ id: 'x', name: 'x', short: 'x', color: '#FFFFFF', group: 'tvAudio', streams: [{ url: 'https://a.example/s', format, audioOnly: true }] }]
    expect(stationListSchema.safeParse(make('hls')).success).toBe(true)
    expect(stationListSchema.safeParse(make('mp3')).success).toBe(false)
  })
  it('every tv channel with a stream has a matching audio entry, and nothing else', () => {
    const expected = tvJson
      .filter((tv) => tv.streams.length > 0)
      .map((tv) => ({
        id: `${tv.id}-audio`, name: tv.name, short: tv.short, color: tv.color, group: 'tvAudio',
        streams: tv.streams.map((s) => ({ ...s, audioOnly: true })),
      }))
    expect(expected).toHaveLength(6)
    expect(radioJson.filter((s) => s.group === 'tvAudio')).toEqual(expected)
  })
  it('every tvAudio stream url exists in tv.json', () => {
    const tvUrls = new Set(tvJson.flatMap((tv) => tv.streams.map((s) => s.url)))
    const audio = radioJson.filter((s) => s.group === 'tvAudio')
    for (const s of audio.flatMap((a) => a.streams)) expect(tvUrls.has(s.url), s.url).toBe(true)
  })
  it('the tvAudio entries are the last entries of the radio list', () => {
    const first = radioJson.findIndex((s) => s.group === 'tvAudio')
    expect(radioJson.slice(first).every((s) => s.group === 'tvAudio')).toBe(true)
  })
  it('only tvAudio entries use audioOnly', () => {
    const flagged = radioJson.filter((s) => s.streams.some((x) => 'audioOnly' in x && x.audioOnly))
    expect(flagged.every((s) => s.group === 'tvAudio')).toBe(true)
  })
})
