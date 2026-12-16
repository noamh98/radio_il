import { describe, expect, it } from 'vitest'
import type { Station } from '../data/stations.schema'
import { neighbor } from './neighbors'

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
