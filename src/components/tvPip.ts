/** Picture-in-picture helpers. Pure: the document and the video are passed in, so tests use fakes. */
export interface PipDocument {
  pictureInPictureEnabled?: boolean
  pictureInPictureElement?: unknown
  exitPictureInPicture?: () => Promise<void>
}
export interface PipVideo {
  requestPictureInPicture?: () => Promise<unknown>
}

/** True only where the browser allows it and this video can do it (not the native HLS path on some devices). */
export function canPip(doc: PipDocument, video: PipVideo | null): boolean {
  if (doc.pictureInPictureEnabled !== true) return false
  return !!video && typeof video.requestPictureInPicture === 'function'
}

/** Opens the floating window. A refusal changes nothing. */
export async function enterPip(video: PipVideo): Promise<void> {
  try {
    await video.requestPictureInPicture?.()
  } catch {
    // Refused (no user gesture, no data yet): the video stays where it is.
  }
}

/** Closes the floating window only if it shows this video. */
export async function leavePip(doc: PipDocument, video: unknown): Promise<void> {
  if (doc.pictureInPictureElement !== video) return
  try {
    await doc.exitPictureInPicture?.()
  } catch {
    // Already closed: nothing to undo.
  }
}
