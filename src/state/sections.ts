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
