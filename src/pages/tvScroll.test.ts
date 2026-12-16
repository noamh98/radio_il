import { describe, expect, it } from 'vitest'
import { scrollTopFor } from './tvScroll'

describe('scrollTopFor', () => {
  it('scrollTopFor subtracts the offset', () => {
    // player 900px above the viewport top after scrolling 1200: lands at 300 with a 0 bar... and 60 bar
    expect(scrollTopFor(-900, 1200, 0)).toBe(300)
    expect(scrollTopFor(-900, 1200, 60)).toBe(240)
  })
  it('scrollTopFor never returns a negative value', () => {
    expect(scrollTopFor(-500, 100, 0)).toBe(0)
    expect(scrollTopFor(-500, 100, 60)).toBe(0)
  })
  it('no scroll when the player is already in view', () => {
    expect(scrollTopFor(80, 400, 60)).toBe(400)
    expect(scrollTopFor(60, 400, 60)).toBe(400)
  })
})
