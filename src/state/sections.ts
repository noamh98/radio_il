export type Section<K extends string, T> = { key: K; items: T[] }

/** Splits a list into sections in a fixed order. Items keep their order. Empty sections are dropped. */
export function toSections<K extends string, T>(
  list: readonly T[],
  order: readonly K[],
  keyOf: (item: T) => K | undefined,
): Section<K, T>[] {
  return order
    .map((key) => ({ key, items: list.filter((item) => keyOf(item) === key) }))
    .filter((section) => section.items.length > 0)
}

/** Groups that start closed. The count in the header stays visible. */
export const collapsedByDefault: readonly string[] = ['tvAudio']

/** A non-empty search opens every group. Otherwise the user's choice wins, then the default. */
export function isSectionOpen(key: string, searching: boolean, toggled: ReadonlySet<string>): boolean {
  if (searching) return true
  return collapsedByDefault.includes(key) ? toggled.has(key) : !toggled.has(key)
}

/** Flips one group. `toggled` holds the groups the user moved away from their default. */
export function toggleSection(toggled: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(toggled)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}
