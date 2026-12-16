import { useSyncExternalStore } from 'react'
import { radioStations } from '../data'
import type { Station } from '../data/stations.schema'

export const PREFS_KEY = 'radio-il:prefs:v1'
export const DEFAULT_FAVORITES = ['kan-bet', 'glglz', '103fm', 'eco99']

export type Prefs = {
  /** Station ids in the order the owner added them. */
  favorites: string[]
  lastStationId: string | null
  /** Recently played station ids, newest first, at most RECENT_MAX. */
  recent: string[]
}

export const RECENT_MAX = 5
export const RECENT_SHOWN = 4

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

export function defaultPrefs(known: ReadonlySet<string>): Prefs {
  return { favorites: DEFAULT_FAVORITES.filter((id) => known.has(id)), lastStationId: null, recent: [] }
}

/** Never throws: anything unexpected falls back to the defaults. */
export function parsePrefs(raw: string | null, known: ReadonlySet<string>): Prefs {
  const defaults = defaultPrefs(known)
  if (raw === null) return defaults
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return defaults
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return defaults
  const record = data as Record<string, unknown>
  let favorites = defaults.favorites
  if (Array.isArray(record.favorites)) {
    const seen = new Set<string>()
    favorites = []
    for (const id of record.favorites) {
      if (typeof id === 'string' && known.has(id) && !seen.has(id)) {
        seen.add(id)
        favorites.push(id)
      }
    }
  }
  const last = record.lastStationId
  const recent: string[] = []
  if (Array.isArray(record.recent)) {
    for (const id of record.recent) {
      if (typeof id === 'string' && known.has(id) && !recent.includes(id) && recent.length < RECENT_MAX) recent.push(id)
    }
  }
  return { favorites, lastStationId: typeof last === 'string' && known.has(last) ? last : null, recent }
}

export function loadPrefs(storage: StorageLike | null, known: ReadonlySet<string>): Prefs {
  try {
    return parsePrefs(storage ? storage.getItem(PREFS_KEY) : null, known)
  } catch {
    return defaultPrefs(known)
  }
}

/** Adds a missing id at the end, removes a present one. Other ids keep their order. */
export function toggleFavorite(prefs: Prefs, id: string): Prefs {
  const favorites = prefs.favorites.includes(id) ? prefs.favorites.filter((f) => f !== id) : [...prefs.favorites, id]
  return { ...prefs, favorites }
}

/** Puts the id first, removes an older copy, keeps at most RECENT_MAX. */
export function addRecent(prefs: Prefs, id: string): Prefs {
  return { ...prefs, lastStationId: id, recent: [id, ...prefs.recent.filter((r) => r !== id)].slice(0, RECENT_MAX) }
}

/** Recent stations that are not favorites, at most RECENT_SHOWN. */
export function recentToShow(prefs: Prefs): string[] {
  return prefs.recent.filter((id) => !prefs.favorites.includes(id)).slice(0, RECENT_SHOWN)
}

/** The saved last station, or null when nothing is saved or the id is no longer in the list. */
export function lastStationFor(prefs: Prefs, list: Station[]): Station | null {
  if (prefs.lastStationId === null) return null
  return list.find((s) => s.id === prefs.lastStationId) ?? null
}

/** Favorites first, in favorites order, then every other station in list order. */
export function orderStations(list: Station[], favorites: string[]): Station[] {
  const byId = new Map(list.map((s) => [s.id, s]))
  const first = favorites.flatMap((id) => byId.get(id) ?? [])
  const firstIds = new Set(first.map((s) => s.id))
  return [...first, ...list.filter((s) => !firstIds.has(s.id))]
}

export function createPrefsStore(storage: StorageLike | null, known: ReadonlySet<string>) {
  let prefs = loadPrefs(storage, known)
  const listeners = new Set<() => void>()
  const set = (next: Prefs) => {
    if (
      next.favorites.join() === prefs.favorites.join() &&
      next.lastStationId === prefs.lastStationId &&
      next.recent.join() === prefs.recent.join()
    )
      return
    prefs = next
    try {
      storage?.setItem(PREFS_KEY, JSON.stringify(prefs))
    } catch {
      // Storage full or blocked: keep working in memory.
    }
    listeners.forEach((l) => l())
  }
  return {
    getSnapshot: () => prefs,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    toggleFavorite: (id: string) => {
      if (known.has(id)) set(toggleFavorite(prefs, id))
    },
    setLastStation: (id: string) => {
      if (known.has(id)) set(addRecent(prefs, id))
    },
  }
}

function browserStorage(): StorageLike | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export const prefsStore = createPrefsStore(browserStorage(), new Set(radioStations.map((s) => s.id)))

export function usePrefs(): Prefs {
  return useSyncExternalStore(prefsStore.subscribe, prefsStore.getSnapshot)
}
