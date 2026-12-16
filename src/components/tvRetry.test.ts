import { describe, expect, it } from 'vitest'
import { nextOnFail, retryIndex } from './tvRetry'

describe('tvRetry', () => {
  it('nextOnFail moves to the next stream', () => {
    expect(nextOnFail(0, 3)).toEqual({ action: 'next', index: 1 })
    expect(nextOnFail(1, 3)).toEqual({ action: 'next', index: 2 })
  })
  it('nextOnFail on the last stream asks to destroy and fail', () => {
    expect(nextOnFail(2, 3)).toEqual({ action: 'fail' })
    expect(nextOnFail(0, 1)).toEqual({ action: 'fail' })
  })
  it('retry starts again from the first stream', () => {
    expect(retryIndex()).toBe(0)
  })
})
