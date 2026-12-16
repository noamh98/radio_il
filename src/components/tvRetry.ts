/** What to do when a TV stream fails: try the next stream, or give up and tear the connection down. */
export type FailStep = { action: 'next'; index: number } | { action: 'fail' }

/** Pure: the next stream index, or a final failure on the last stream. */
export function nextOnFail(streamIndex: number, streamCount: number): FailStep {
  return streamIndex < streamCount - 1 ? { action: 'next', index: streamIndex + 1 } : { action: 'fail' }
}

/** "Try again" starts over from the first stream. */
export function retryIndex(): number {
  return 0
}
