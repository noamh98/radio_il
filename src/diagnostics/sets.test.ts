import { describe, expect, it } from 'vitest'
import { broadcastRadioStations, radioStations, TV_AUDIO_IDS, tvChannels } from '../data'
import { scAudioUrl } from '../data/scAudio'
import type { Station } from '../data/stations.schema'
import { backHrefFor, checkSetLabels, checkSets, isCheckRoute, probeModeOf, setFromHash, targetsFor } from './sets'

const radio: Station = { id: 'r', name: 'R', short: 'r', color: '#FFFFFF', group: 'public', streams: [{ url: 'https://a.example/r1', format: 'mp3' }, { url: 'https://a.example/r2', format: 'aac' }] }
const tv: Station = { id: 't', name: 'T', short: 't', color: '#FFFFFF', group: 'tv', category: 'main', streams: [{ url: 'https://a.example/t', format: 'hls' }] }
const tvNoStream: Station = { id: 'n', name: 'N', short: 'n', color: '#FFFFFF', group: 'tv', category: 'main', streams: [], officialUrl: 'https://a.example/' }
const tvAudio: Station = { id: 't-audio', name: 'T', short: 't', color: '#FFFFFF', group: 'tvAudio', streams: [{ url: 'https://a.example/t', format: 'hls', audioOnly: true }] }

describe('check sets', () => {
  it('there are three sets, each with a Hebrew label', () => {
    expect(checkSets).toEqual(['radio', 'tv', 'tv-audio'])
    expect(checkSets.map((s) => checkSetLabels[s])).toEqual(['רדיו', 'טלוויזיה', 'טלוויזיה כשמע'])
  })
  it('radio takes every stream of the radio stations and leaves the tvAudio entries out', () => {
    const targets = targetsFor('radio', [radio, tvAudio], [tv])
    expect(targets.map((t) => t.stream.url)).toEqual(['https://a.example/r1', 'https://a.example/r2'])
    expect(targets.every((t) => t.station.id === 'r')).toBe(true)
  })
  it('tv takes the tv streams only and skips a channel with no stream', () => {
    const targets = targetsFor('tv', [radio, tvAudio], [tv, tvNoStream])
    expect(targets.map((t) => t.station.id)).toEqual(['t'])
    expect(targets[0].stream.audioOnly).toBeUndefined()
  })
  it('tv-audio takes the tvAudio radio entries only', () => {
    const targets = targetsFor('tv-audio', [radio, tvAudio], [tv])
    expect(targets.map((t) => t.station.id)).toEqual(['t-audio'])
    expect(targets[0].stream.audioOnly).toBe(true)
  })
  it('only tv-audio plays the engine way', () => {
    expect(probeModeOf).toEqual({ radio: 'video', tv: 'video', 'tv-audio': 'audio-lowest' })
  })
  it('on the real lists: tv-audio is the 9 chosen channels, the sc stream if any, then exactly the channel streams', () => {
    const urls = (set: (typeof checkSets)[number]) => targetsFor(set, radioStations, tvChannels).map((t) => t.stream.url)
    expect(urls('radio')).toEqual(broadcastRadioStations.flatMap((s) => s.streams.map((x) => x.url)))
    expect(urls('tv')).toHaveLength(tvChannels.flatMap((c) => c.streams).length)
    const expected = TV_AUDIO_IDS.flatMap((id) => {
      const channel = tvChannels.find((c) => c.id === id)!
      const sc = channel.streams.map((s) => scAudioUrl(s.url)).find((u) => u !== null)
      return [...(sc ? [sc] : []), ...channel.streams.map((s) => s.url)]
    })
    const audio = targetsFor('tv-audio', radioStations, tvChannels)
    expect(audio.map((t) => t.stream.url)).toEqual(expected)
    expect(new Set(audio.map((t) => t.station.id)).size).toBe(9)
    expect(audio.every((t) => (t.stream.format === 'hls') === Boolean(t.stream.audioOnly))).toBe(true)
  })
})

describe('check route', () => {
  it('setFromHash reads radio, tv and tv-audio', () => {
    expect(setFromHash('#/check?set=radio')).toBe('radio')
    expect(setFromHash('#/check?set=tv')).toBe('tv')
    expect(setFromHash('#/check?set=tv-audio')).toBe('tv-audio')
  })
  it('setFromHash falls back to radio for a missing or unknown set', () => {
    expect(setFromHash('#/check')).toBe('radio')
    expect(setFromHash('#/check?set=')).toBe('radio')
    expect(setFromHash('#/check?set=nope')).toBe('radio')
  })
  it('isCheckRoute accepts #/check with and without ?set= and rejects #/checkx', () => {
    expect(isCheckRoute('#/check')).toBe(true)
    expect(isCheckRoute('#/check?set=tv')).toBe(true)
    expect(isCheckRoute('#/checkx')).toBe(false)
    expect(isCheckRoute('#/tv')).toBe(false)
  })
  it('backHrefFor returns the screen of each set', () => {
    expect(backHrefFor('radio')).toBe('#/')
    expect(backHrefFor('tv')).toBe('#/tv')
    expect(backHrefFor('tv-audio')).toBe('#/tvaudio')
  })
})
