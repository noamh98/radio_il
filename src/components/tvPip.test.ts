import { describe, expect, it, vi } from 'vitest'
import { canPip, enterPip, leavePip } from './tvPip'

const video = { requestPictureInPicture: async () => ({}) }

describe('canPip', () => {
  it('is true when the document and the video both support it', () => {
    expect(canPip({ pictureInPictureEnabled: true }, video)).toBe(true)
  })
  it('is false without pictureInPictureEnabled', () => {
    expect(canPip({}, video)).toBe(false)
    expect(canPip({ pictureInPictureEnabled: false }, video)).toBe(false)
  })
  it('is false for the native HLS path without the API', () => {
    expect(canPip({ pictureInPictureEnabled: true }, {})).toBe(false)
    expect(canPip({ pictureInPictureEnabled: true }, null)).toBe(false)
  })
})

describe('enterPip / leavePip', () => {
  it('enterPip swallows a refusal', async () => {
    await expect(enterPip({ requestPictureInPicture: () => Promise.reject(new Error('no')) })).resolves.toBeUndefined()
  })
  it('leavePip exits only when this video is in the window', async () => {
    const exit = vi.fn(async () => undefined)
    await leavePip({ pictureInPictureElement: video, exitPictureInPicture: exit }, video)
    expect(exit).toHaveBeenCalledTimes(1)
    await leavePip({ pictureInPictureElement: {}, exitPictureInPicture: exit }, video)
    await leavePip({ exitPictureInPicture: exit }, video)
    expect(exit).toHaveBeenCalledTimes(1)
  })
  it('leavePip swallows an exit error', async () => {
    const doc = { pictureInPictureElement: video, exitPictureInPicture: () => Promise.reject(new Error('x')) }
    await expect(leavePip(doc, video)).resolves.toBeUndefined()
  })
})
