import { describe, expect, it, vi } from 'vitest'
import type { Station } from '../data/stations.schema'
import { DEFAULT_FAVORITES, PREFS_KEY, createPrefsStore, loadPrefs, lastStationFor, orderStations, parsePrefs, recentToShow, toggleFavorite } from './prefs'

const known = new Set([...DEFAULT_FAVORITES, 'kan-gimel', 'glz'])
const memory = (initial?: string) => {
  const data = new Map<string, string>(initial === undefined ? [] : [[PREFS_KEY, initial]])
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data }
}

describe('prefs', () => {
  it('defaults when nothing is stored', () => {
    expect(parsePrefs(null, known)).toEqual({ favorites: DEFAULT_FAVORITES, lastStationId: null, recent: [] })
  })
  it('toggle adds at the end and removes keeping order', () => {
    const p = { favorites: ['a', 'b', 'c'], lastStationId: null, recent: [] }
    expect(toggleFavorite(p, 'd').favorites).toEqual(['a', 'b', 'c', 'd'])
    expect(toggleFavorite(p, 'b').favorites).toEqual(['a', 'c'])
  })
  it('falls back on corrupt json and wrong types', () => {
    for (const raw of ['{oops', '[]', '"x"', '5', 'null']) expect(parsePrefs(raw, known).favorites).toEqual(DEFAULT_FAVORITES)
    expect(parsePrefs('{"favorites":"glz","lastStationId":7}', known)).toEqual({ favorites: DEFAULT_FAVORITES, lastStationId: null, recent: [] })
  })
  it('drops unknown ids and duplicates, keeps order', () => {
    const raw = JSON.stringify({ favorites: ['glz', 'nope', 3, 'glz', 'kan-gimel'], lastStationId: 'nope' })
    expect(parsePrefs(raw, known)).toEqual({ favorites: ['glz', 'kan-gimel'], lastStationId: null, recent: [] })
  })
  it('keeps an empty stored list empty', () => {
    expect(parsePrefs('{"favorites":[]}', known).favorites).toEqual([])
  })
  it('survives a throwing storage', () => {
    const bad = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
    expect(loadPrefs(bad, known).favorites).toEqual(DEFAULT_FAVORITES)
    const store = createPrefsStore(bad, known)
    store.toggleFavorite('glz')
    expect(store.getSnapshot().favorites).toContain('glz')
  })
  it('store persists, notifies and ignores unknown ids', () => {
    const mem = memory()
    const store = createPrefsStore(mem, known)
    const listener = vi.fn()
    store.subscribe(listener)
    store.toggleFavorite('glz')
    store.setLastStation('glz')
    store.toggleFavorite('nope')
    expect(listener).toHaveBeenCalledTimes(2)
    expect(createPrefsStore(mem, known).getSnapshot()).toEqual({ favorites: [...DEFAULT_FAVORITES, 'glz'], lastStationId: 'glz', recent: ['glz'] })
  })
  it('orders favorites first', () => {
    const s = (id: string) => ({ id }) as Station
    expect(orderStations([s('a'), s('b'), s('c'), s('d')], ['c', 'x', 'a']).map((x) => x.id)).toEqual(['c', 'a', 'b', 'd'])
  })
  it('lastStationFor returns the saved station when the engine has none', () => {
    const list = [{ id: 'glz' }, { id: 'kan-gimel' }] as Station[]
    expect(lastStationFor({ favorites: [], lastStationId: 'kan-gimel', recent: [] }, list)).toBe(list[1])
  })
  it('lastStationFor is null for unknown or missing ids', () => {
    const list = [{ id: 'glz' }] as Station[]
    expect(lastStationFor({ favorites: [], lastStationId: 'nope', recent: [] }, list)).toBeNull()
    expect(lastStationFor({ favorites: [], lastStationId: null, recent: [] }, list)).toBeNull()
  })
  const many = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
  it('recent keeps the newest first, at most 5', () => {
    const store = createPrefsStore(memory(), many)
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'b']) store.setLastStation(id)
    expect(store.getSnapshot().recent).toEqual(['b', 'f', 'e', 'd', 'c'])
  })
  it('recent drops unknown ids', () => {
    const raw = JSON.stringify({ favorites: [], lastStationId: null, recent: ['a', 'zzz', 5, 'a', 'b'] })
    expect(parsePrefs(raw, many).recent).toEqual(['a', 'b'])
  })
  it('old saved data without recent loads as empty and keeps favorites in order', () => {
    const p = parsePrefs('{"favorites":["c","a","b"],"lastStationId":"a"}', many)
    expect(p).toEqual({ favorites: ['c', 'a', 'b'], lastStationId: 'a', recent: [] })
  })
  it('recentToShow leaves out favorites', () => {
    const prefs = { favorites: ['b'], lastStationId: 'a', recent: ['a', 'b', 'c', 'd', 'e'] }
    expect(recentToShow(prefs)).toEqual(['a', 'c', 'd', 'e'])
    expect(recentToShow({ ...prefs, recent: ['a', 'c', 'd', 'e', 'f'] })).toHaveLength(4)
  })
  it('setLastStation adds the station to recent and saves it', () => {
    const mem = memory()
    createPrefsStore(mem, many).setLastStation('c')
    expect(createPrefsStore(mem, many).getSnapshot().recent).toEqual(['c'])
  })
  it('a change in recent alone notifies and saves', () => {
    const mem = memory(JSON.stringify({ favorites: [], lastStationId: 'a', recent: ['b'] }))
    const store = createPrefsStore(mem, many)
    const listener = vi.fn()
    store.subscribe(listener)
    store.setLastStation('a')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(JSON.parse(mem.data.get(PREFS_KEY)!).recent).toEqual(['a', 'b'])
  })
  it('toggleFavorite keeps recent', () => {
    const p = { favorites: ['a'], lastStationId: 'b', recent: ['b', 'a'] }
    expect(toggleFavorite(p, 'c').recent).toEqual(['b', 'a'])
  })
})
