import { describe, expect, it } from 'vitest'
import {
  initialStall,
  stallStep,
  TV_GAP_RESET_MS,
  TV_JUMP_AFTER_MS,
  TV_REARM_AFTER_MS,
  TV_STALL_LIMIT_MS,
  type StallAction,
  type StallState,
} from './tvStall'

const T0 = 1_000_000

/** Runs checks every 2 s from `from` to `to` with a position given by `pos(t)`; returns the end state and every non-empty action. */
function run(
  state: StallState,
  from: number,
  to: number,
  pos: (elapsed: number) => number,
  opts: { paused?: boolean; canJump?: boolean } = {},
) {
  const actions: { at: number; action: StallAction }[] = []
  for (let t = from; t <= to; t += 2000) {
    const r = stallStep(state, { now: T0 + t, currentTime: pos(t), paused: opts.paused ?? false, canJump: opts.canJump ?? true, event: 'tick' })
    state = r.state
    if (r.action !== 'none') actions.push({ at: t, action: r.action })
  }
  return { state, actions }
}

function started(): StallState {
  return stallStep(initialStall(T0), { now: T0, currentTime: 1, paused: false, canJump: true, event: 'playing' }).state
}

describe('stallStep', () => {
  it('no action while the position moves', () => {
    const { actions, state } = run(started(), 2000, 60000, (t) => t / 1000)
    expect(actions).toEqual([])
    expect(state.stalled).toBe(false)
  })

  it('shows the spinner on waiting and clears it when the position moves again', () => {
    let s = started()
    s = run(s, 2000, 4000, (t) => t / 1000).state
    s = stallStep(s, { now: T0 + 4500, currentTime: 4, paused: false, canJump: true, event: 'waiting' }).state
    expect(s.stalled).toBe(true)
    s = run(s, 6000, 6000, () => 5).state
    expect(s.stalled).toBe(false)
  })

  it('jumps to the live edge once after 8 s without movement', () => {
    const { actions } = run(started(), 2000, 14000, () => 1)
    expect(actions).toEqual([{ at: TV_JUMP_AFTER_MS, action: 'jump' }])
  })

  it('fails after 15 s without movement', () => {
    const { actions } = run(started(), 2000, 20000, () => 1)
    // The first check at or after 15 s (checks run every 2 s).
    expect(actions.find((a) => a.action === 'fail')).toEqual({ at: 16000, action: 'fail' })
    expect(16000).toBeGreaterThanOrEqual(TV_STALL_LIMIT_MS)
  })

  it('does not jump twice in one stall, even if the picture moves a little and stops again', () => {
    let r = run(started(), 2000, 10000, () => 1)
    expect(r.actions).toHaveLength(1)
    // One frame after the jump, then still again.
    r = run(r.state, 12000, 14000, () => 2)
    r = run(r.state, 16000, 22000, () => 2)
    expect(r.actions.filter((a) => a.action === 'jump')).toHaveLength(0)
  })

  it('never jumps on the native HLS path, it only fails', () => {
    const { actions } = run(started(), 2000, 20000, () => 1, { canJump: false })
    expect(actions.some((a) => a.action === 'jump')).toBe(false)
    expect(actions[0]).toEqual({ at: 16000, action: 'fail' })
  })

  it('a paused video never fails', () => {
    const { actions, state } = run(started(), 2000, 120000, () => 1, { paused: true })
    expect(actions).toEqual([])
    expect(state.stalled).toBe(false)
  })

  it('a user pause while waiting clears the spinner', () => {
    let s = started()
    s = stallStep(s, { now: T0 + 3000, currentTime: 1, paused: false, canJump: true, event: 'waiting' }).state
    expect(s.stalled).toBe(true)
    s = stallStep(s, { now: T0 + 3500, currentTime: 1, paused: true, canJump: true, event: 'pause' }).state
    expect(s.stalled).toBe(false)
  })

  it('a long timer gap resets the measurement', () => {
    let s = run(started(), 2000, 6000, () => 1).state
    // The page slept for a minute: no jump, no failure on the first check after it.
    const gap = 6000 + TV_GAP_RESET_MS + 1000
    const r = stallStep(s, { now: T0 + gap, currentTime: 1, paused: false, canJump: true, event: 'tick' })
    expect(r.action).toBe('none')
    s = r.state
    // The count starts from there: the jump comes 8 s later, not at once.
    const after = run(s, gap + 2000, gap + TV_JUMP_AFTER_MS, () => 1)
    expect(after.actions).toEqual([{ at: gap + TV_JUMP_AFTER_MS, action: 'jump' }])
  })

  it('a healthy 30 s re-arms the jump', () => {
    let r = run(started(), 2000, 10000, () => 1)
    expect(r.actions).toEqual([{ at: 8000, action: 'jump' }])
    r = run(r.state, 12000, 12000 + TV_REARM_AFTER_MS + 2000, (t) => t / 1000)
    expect(r.state.jumped).toBe(false)
    const second = run(r.state, 50000, 60000, () => 999)
    expect(second.actions.filter((a) => a.action === 'jump')).toHaveLength(1)
  })

  it('the jump itself is not movement: a frozen stream still fails 15 s after it froze', () => {
    let state = started()
    state = stallStep(state, { now: T0 + 1, currentTime: 1, paused: false, canJump: true, event: 'waiting' }).state
    // Frozen at 1; the jump at 8 s moves the position to 50 once (the seek), then it stays frozen.
    const { actions } = run(state, 2000, 30000, (t) => (t >= 10000 ? 50 : 1))
    expect(actions[0]).toEqual({ at: 8000, action: 'jump' })
    const failAt = actions.find((a) => a.action === 'fail')?.at
    expect(failAt).toBeDefined()
    expect(failAt).toBeLessThanOrEqual(TV_STALL_LIMIT_MS + 2000)
  })

  it('the spinner stays on after the jump while the picture is frozen', () => {
    let state = started()
    state = stallStep(state, { now: T0 + 1, currentTime: 1, paused: false, canJump: true, event: 'waiting' }).state
    const { state: after } = run(state, 2000, 12000, (t) => (t >= 10000 ? 50 : 1))
    expect(after.stalled).toBe(true)
  })

  it('real movement after the jump counts again', () => {
    // Frozen until the jump, then the seek to 50, then it plays on from 50.
    const { state, actions } = run(started(), 2000, 40000, (t) => (t < 10000 ? 1 : 50 + Math.max(0, t - 10000) / 1000))
    expect(actions.map((a) => a.action)).toEqual(['jump'])
    expect(state.stalled).toBe(false)
  })
})
