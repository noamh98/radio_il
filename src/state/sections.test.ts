import { describe, expect, it } from 'vitest'
import { broadcastRadioStations, tvChannels } from '../data'
import { radioGroupOrder, tvCategories } from '../data/stations.schema'
import { filterStations } from './search'
import { collapsedByDefault, isSectionOpen, toggleSection, toSections } from './sections'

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
  it('radio sections hold every broadcast station once, public first and music last', () => {
    const sections = toSections(broadcastRadioStations, radioGroupOrder, (s) => s.group)
    expect(sections.flatMap((s) => s.items)).toHaveLength(broadcastRadioStations.length)
    expect(sections[0].key).toBe('public')
    expect(sections.at(-1)?.key).toBe('music')
    expect(radioGroupOrder).not.toContain('tvAudio')
    expect(radioGroupOrder).not.toContain('arabic')
  })
  it('tv sections hold every channel once, in the category order', () => {
    const sections = toSections(tvChannels, tvCategories, (c) => c.category)
    expect(sections.flatMap((s) => s.items)).toHaveLength(tvChannels.length)
    expect(sections.map((s) => s.key)).toEqual([...tvCategories])
  })
  it('a search hides the sections with no match', () => {
    const sections = toSections(filterStations(broadcastRadioStations, 'גלגלצ'), radioGroupOrder, (s) => s.group)
    expect(sections.map((s) => s.key)).toEqual(['army'])
  })
  it('no group starts collapsed, and a manual toggle still works', () => {
    expect(collapsedByDefault).toEqual([])
    expect(isSectionOpen('public', false, new Set())).toBe(true)
    expect(isSectionOpen('public', false, toggleSection(new Set(), 'public'))).toBe(false)
    expect(isSectionOpen('public', false, toggleSection(toggleSection(new Set(), 'public'), 'public'))).toBe(true)
  })
  it('a search query opens every group', () => {
    expect(isSectionOpen('public', true, new Set())).toBe(true)
    expect(isSectionOpen('public', true, toggleSection(new Set(), 'public'))).toBe(true)
  })
})
