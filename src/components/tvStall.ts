/** Playing, but the picture has not moved for this long: one jump to the live edge (hls.js only). */
export const TV_JUMP_AFTER_MS = 8000
/** Playing, but the picture has not moved for this long: the stream is stuck. */
export const TV_STALL_LIMIT_MS = 15000
/** How often TvPlayer checks the position. */
export const TV_STALL_TICK_MS = 2000
/** Two checks further apart than this mean the page was in the background: the measurement starts again. */
export const TV_GAP_RESET_MS = 10000
/** Movement for this long after a stall gives the jump back. */
export const TV_REARM_AFTER_MS = 30000

export interface StallState {
  /** The first frame played. Before that the load timeout is in charge, not this check. */
  started: boolean
  lastTime: number
  lastMoveAt: number
  lastTickAt: number
  /** The one jump of this stall is spent. */
  jumped: boolean
  /** Since when the position moves without a break; null while it does not. */
  movingSince: number | null
  /** A `waiting` event came and the picture has not moved since: show the spinner. */
  stalled: boolean
  /** The jump moves the position once by itself: that change is the seek, not the picture moving. */
  seekPending: boolean
}

export type StallInput = {
  /** Date.now() style time, passed in: nothing in here reads a clock. */
  now: number
  currentTime: number
  paused: boolean
  /** hls.js plays (it can jump). The browser's own HLS can only fail. */
  canJump: boolean
  /** What happened: a periodic check, or a video event. */
  event: 'tick' | 'playing' | 'waiting' | 'pause'
}

export type StallAction = 'none' | 'jump' | 'fail'

export function initialStall(now: number): StallState {
  return { started: false, lastTime: -1, lastMoveAt: now, lastTickAt: now, jumped: false, movingSince: null, stalled: false, seekPending: false }
}

/** Pure: the next state and the one action TvPlayer must carry out. */
export function stallStep(state: StallState, input: StallInput): { state: StallState; action: StallAction } {
  const { now, currentTime, paused, canJump, event } = input
  if (event === 'playing') {
    return { state: { ...state, started: true, lastTime: currentTime, lastMoveAt: now, lastTickAt: now, stalled: false }, action: 'none' }
  }
  if (!state.started) return { state, action: 'none' }
  if (event === 'pause') return { state: { ...state, stalled: false, lastMoveAt: now, movingSince: null }, action: 'none' }
  if (event === 'waiting') return { state: paused ? state : { ...state, stalled: true }, action: 'none' }

  // A tick. A paused video never fails; the clock starts again when it plays.
  if (paused) {
    return { state: { ...state, stalled: false, lastMoveAt: now, lastTickAt: now, movingSince: null }, action: 'none' }
  }
  // The timer slept (page in the background): the old measurement means nothing.
  if (now - state.lastTickAt > TV_GAP_RESET_MS) {
    return { state: { ...state, lastTime: currentTime, lastMoveAt: now, lastTickAt: now, movingSince: null }, action: 'none' }
  }
  if (currentTime !== state.lastTime && state.seekPending) {
    // The jump's own seek: remember the new position, but the stall clock and the spinner stay.
    return { state: { ...state, lastTime: currentTime, lastTickAt: now, seekPending: false }, action: 'none' }
  }
  if (currentTime !== state.lastTime) {
    const movingSince = state.movingSince ?? now
    const rearmed = now - movingSince >= TV_REARM_AFTER_MS
    return {
      state: {
        ...state,
        lastTime: currentTime,
        lastMoveAt: now,
        lastTickAt: now,
        movingSince,
        stalled: false,
        seekPending: false,
        jumped: rearmed ? false : state.jumped,
      },
      action: 'none',
    }
  }
  const still = now - state.lastMoveAt
  const next = { ...state, lastTickAt: now, movingSince: null }
  if (still >= TV_STALL_LIMIT_MS) return { state: next, action: 'fail' }
  if (canJump && !state.jumped && still >= TV_JUMP_AFTER_MS) return { state: { ...next, jumped: true, seekPending: true }, action: 'jump' }
  return { state: next, action: 'none' }
}
