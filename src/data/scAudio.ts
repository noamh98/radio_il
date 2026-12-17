const HOST = 'r.il.cdn-redge.media'
const HLS_PATH = /^\/livehls\/oil\/(.+)\/live\.livx\/playlist\.m3u8$/

/**
 * The plain audio (Shoutcast-style) twin of a Redge HLS stream: same host, same path, no token.
 * Returns null for any other host, for http, and for any other shape.
 */
export function scAudioUrl(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== HOST || parsed.search || parsed.hash) return null
  const match = HLS_PATH.exec(parsed.pathname)
  return match ? `https://${HOST}/sc/oil/${match[1]}/live.livx` : null
}
