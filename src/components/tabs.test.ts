import { describe, expect, it } from 'vitest'
import { tabs } from './Tabs'

describe('tabs', () => {
  it('lists radio, tv and tv-as-audio in order', () => {
    expect(tabs.map((t) => t.href)).toEqual(['#/', '#/tv', '#/tvaudio'])
  })
})
