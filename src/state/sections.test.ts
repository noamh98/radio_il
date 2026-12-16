import { describe, expect, it } from 'vitest'
import { radioStations, tvChannels } from '../data'
import { radioGroupOrder, tvCategories } from '../data/stations.schema'
import { filterStations } from './search'
import { isSectionOpen, toggleSection, toSections } from './sections'

describe('sections', () => {
  it('follows the given order and keeps the item order inside a section', () => {
    const list = [{ g: 'b', n: 1 }, { g: 'a', n: 2 }, { g: 'b', n: 3 }] as const
    expect(toSections(list, ['a', 'b'], (x) => x.g)).toEqual([
      { key: 'a', items: [{ g: 'a', n: 2 }] },
      { key: 'b', items: [{ g: 'b', n: 1 }, { g: 'b', n: 3 }] },
    ])
  })
  it('drops an empty section', () => {
    expect(toSections([{ g: 'a' }], ['a', 'b'], (x) => x.g as 'a' | 'b').map((s) => s.key)).toEqual(['a'])
  })
  it('radio sections hold every station once, public first and tvAudio last', () => {
    const sections = toSections(radioStations, radioGroupOrder, (s) => s.group)
    expect(sections.flatMap((s) => s.items)).toHaveLength(radioStations.length)
    expect(sections[0].key).toBe('public')
    expect(sections.at(-1)?.key).toBe('tvAudio')
  })
  it('tv sections hold every channel once, in the category order', () => {
    const sections = toSections(tvChannels, tvCategories, (c) => c.category)
    expect(sections.flatMap((s) => s.items)).toHaveLength(tvChannels.length)
    expect(sections.map((s) => s.key)).toEqual([...tvCategories])
  })
  it('a search hides the sections with no match', () => {
    const sections = toSections(filterStations(radioStations, 'גלגלצ'), radioGroupOrder, (s) => s.group)
    expect(sections.map((s) => s.key)).toEqual(['army'])
  })
  it('tvAudio starts collapsed', () => {
    expect(isSectionOpen('tvAudio', false, new Set())).toBe(false)
    expect(isSectionOpen('public', false, new Set())).toBe(true)
    expect(isSectionOpen('tvAudio', false, toggleSection(new Set(), 'tvAudio'))).toBe(true)
    expect(isSectionOpen('public', false, toggleSection(new Set(), 'public'))).toBe(false)
  })
  it('a search query opens every group', () => {
    expect(isSectionOpen('tvAudio', true, new Set())).toBe(true)
    expect(isSectionOpen('public', true, toggleSection(new Set(), 'public'))).toBe(true)
  })
  it('the count stays visible when collapsed', () => {
    const sections = toSections(radioStations, radioGroupOrder, (s) => s.group)
    const tv = sections.find((s) => s.key === 'tvAudio')
    expect(tv?.items.length).toBeGreaterThan(0)
    expect(isSectionOpen('tvAudio', false, new Set())).toBe(false)
    expect(sections.flatMap((s) => s.items)).toHaveLength(radioStations.length)
  })
})
