import type { Station } from '../data/stations.schema'

// Geresh, gershayim and the quote marks people type instead of them.
const QUOTES = /['"`\u2018\u2019\u201C\u201D\u05F3\u05F4]/g

export function normalizeForSearch(text: string): string {
  return text.replace(QUOTES, '').trim().toLowerCase()
}

export function filterStations(list: Station[], query: string): Station[] {
  const q = normalizeForSearch(query)
  if (!q) return list
  return list.filter((s) => normalizeForSearch(s.name).includes(q))
}
