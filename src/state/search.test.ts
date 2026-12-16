import { describe, expect, it } from 'vitest'
import type { Station } from '../data/stations.schema'
import { filterStations, normalizeForSearch } from './search'

const st = (id: string, name: string): Station => ({
  id, name, short: 'x', color: '#FFFFFF', group: 'public', streams: [{ url: 'https://a.example/s', format: 'mp3' }],
})
const list = [st('a', 'גלגל"צ'), st('b', "כאן ב'"), st('c', '103FM'), st('d', 'גלי צה"ל')]

describe('search', () => {
  it('ignores quote differences', () => {
    for (const q of ['גלגלצ', 'גלגל"צ', 'גלגל״צ', 'גלגל“צ']) expect(filterStations(list, q).map((s) => s.id)).toEqual(['a'])
    expect(filterStations(list, 'כאן ב’').map((s) => s.id)).toEqual(['b'])
    expect(filterStations(list, 'כאן ב׳').map((s) => s.id)).toEqual(['b'])
  })
  it('is case-insensitive', () => {
    expect(filterStations(list, '103fm').map((s) => s.id)).toEqual(['c'])
  })
  it('empty query keeps everything, no match gives empty', () => {
    expect(filterStations(list, '  ')).toHaveLength(4)
    expect(filterStations(list, 'zzz')).toEqual([])
  })
  it('normalizes', () => {
    expect(normalizeForSearch(' ABC״ ')).toBe('abc')
  })
})
