import { describe, expect, it } from 'vitest'
import { playButtonLabel } from './playButtonLabel'

describe('playButtonLabel', () => {
  it('uses השהיה for an active state', () => {
    expect(playButtonLabel(true, 'כאן ב')).toBe('השהיה של כאן ב')
  })
  it('uses הפעלה for a stopped state', () => {
    expect(playButtonLabel(false, 'כאן ב')).toBe('הפעלה של כאן ב')
  })
})
