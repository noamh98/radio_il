import { describe, expect, it } from 'vitest'
import type { Station } from '../data/stations.schema'
import { broadcastRadioStations, tvAudioStations } from '../data'
import { neighbor, tabListFor } from './neighbors'

const s = (id: string): Station => ({ id, name: id, short: id, color: '#FFFFFF', group: 'public', streams: [{ url: 'https://x.example/s', format: 'mp3' }] })
const list = [s('a'), s('b'), s('c')]

describe('neighbor', () => {
  it('moves forward and back', () => {
    expect(neighbor(list, list[1], 1).id).toBe('c')
    expect(neighbor(list, list[1], -1).id).toBe('a')
  })
  it('wraps around at both ends', () => {
    expect(neighbor(list, list[2], 1).id).toBe('a')
    expect(neighbor(list, list[0], -1).id).toBe('c')
  })
  it('a station outside the list goes to the first', () => {
    expect(neighbor(list, s('z'), 1).id).toBe('a')
  })
})

describe('tabListFor', () => {
  it('next after the last tv-audio entry is the first tv-audio entry, and a radio station never steps into tv-audio', () => {
    const last = tvAudioStations[tvAudioStations.length - 1]
    expect(neighbor(tabListFor(last, []), last, 1).id).toBe(tvAudioStations[0].id)
    expect(neighbor(tabListFor(tvAudioStations[0], []), tvAudioStations[0], -1).id).toBe(last.id)
    const radioLast = broadcastRadioStations[broadcastRadioStations.length - 1]
    for (const r of [broadcastRadioStations[0], radioLast]) {
      for (const step of [1, -1] as const) {
        expect(neighbor(tabListFor(r, []), r, step).group).not.toBe('tvAudio')
      }
    }
  })
  it('radio list puts favorites first', () => {
    const fav = broadcastRadioStations[3]
    expect(tabListFor(broadcastRadioStations[0], [fav.id])[0].id).toBe(fav.id)
  })
})
