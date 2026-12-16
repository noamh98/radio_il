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
})
