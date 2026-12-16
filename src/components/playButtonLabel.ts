/** One term pair everywhere: "השהיה" while active, "הפעלה" while stopped. */
export function playButtonLabel(active: boolean, stationName: string): string {
  return active ? `השהיה של ${stationName}` : `הפעלה של ${stationName}`
}
