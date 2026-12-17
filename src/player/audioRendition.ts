/** A separate (demuxed) audio track of an HLS master playlist. */
export type AudioRendition = {
  /** Absolute URL of the audio media playlist. hls.js can play it alone: no picture is downloaded. */
  url: string
  /** Bits per second, when the master declares an audio-only variant for this track. Otherwise null. */
  bitrate: number | null
}

/** How the sound of a TV channel is loaded. */
export type AudioPath = 'audio-rendition' | 'lowest-level' | 'direct'

export const RENDITION_FETCH_TIMEOUT_MS = 5000
/** A master playlist is a few kilobytes. Anything bigger is not one. */
const MAX_MASTER_CHARS = 500_000

type Attrs = Record<string, string>

/** Parses `KEY=VALUE,KEY="quoted, value"` of one tag line. Keys are upper case. */
function parseAttrs(text: string): Attrs {
  const attrs: Attrs = {}
  const pattern = /([A-Za-z0-9-]+)=("[^"]*"|[^,]*)/g
  for (const match of text.matchAll(pattern)) {
    const raw = match[2]
    attrs[match[1].toUpperCase()] = raw.startsWith('"') ? raw.slice(1, -1) : raw.trim()
  }
  return attrs
}

function absoluteHttps(uri: string, base: string): string | null {
  try {
    const url = new URL(uri, base)
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

function positive(value: string | undefined): number | null {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

const VIDEO_CODEC = /^(avc|hvc|hev|vp0?[89]|av01|dvh|mp4v)/i

type Variant = { attrs: Attrs; url: string | null }

/**
 * The best separate audio track of a master playlist, or null when there is none:
 * a media playlist, a master whose sound is inside the video segments, or text that is not a playlist.
 * Order: the audio group of the cheapest variant, then DEFAULT=YES, then the first entry with a URI.
 */
export function pickAudioRendition(masterText: string, masterUrl: string): AudioRendition | null {
  if (typeof masterText !== 'string' || masterText.length > MAX_MASTER_CHARS) return null
  const lines = masterText.split(/\r?\n/).map((l) => l.trim())
  if (!lines.some((l) => l.startsWith('#EXTM3U'))) return null
  if (lines.some((l) => l.startsWith('#EXTINF'))) return null

  const media: (Attrs & { url: string })[] = []
  const variants: Variant[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.startsWith('#EXT-X-MEDIA:')) {
      const attrs = parseAttrs(line.slice('#EXT-X-MEDIA:'.length))
      if (attrs.TYPE?.toUpperCase() !== 'AUDIO' || !attrs.URI) continue
      const url = absoluteHttps(attrs.URI, masterUrl)
      if (url) media.push({ ...attrs, url })
    } else if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const attrs = parseAttrs(line.slice('#EXT-X-STREAM-INF:'.length))
      const uri = lines.slice(i + 1).find((l) => l !== '' && !l.startsWith('#'))
      variants.push({ attrs, url: uri ? absoluteHttps(uri, masterUrl) : null })
    }
  }
  if (variants.length === 0 || media.length === 0) return null

  // Two groups are usually two sound qualities: take the one that the cheapest variant uses.
  const cheapest = [...variants].sort((a, b) => (positive(a.attrs.BANDWIDTH) ?? Infinity) - (positive(b.attrs.BANDWIDTH) ?? Infinity))[0]
  const inGroup = media.filter((m) => m['GROUP-ID'] === cheapest.attrs.AUDIO)
  const pool = inGroup.length > 0 ? inGroup : media
  const picked = pool.find((m) => m.DEFAULT?.toUpperCase() === 'YES') ?? pool[0]

  // An audio-only variant of the same track tells the bitrate.
  const audioVariant = variants.find((v) => {
    if (v.url === picked.url) return true
    const codecs = v.attrs.CODECS?.split(',').map((c) => c.trim()) ?? []
    return v.attrs.AUDIO === picked['GROUP-ID'] && !v.attrs.RESOLUTION && codecs.length > 0 && !codecs.some((c) => VIDEO_CODEC.test(c))
  })
  const bitrate = audioVariant ? positive(audioVariant.attrs['AVERAGE-BANDWIDTH']) ?? positive(audioVariant.attrs.BANDWIDTH) : null
  return { url: picked.url, bitrate }
}

/** The absolute URL of the best separate audio track. See `pickAudioRendition`. */
export function pickAudioRenditionUrl(masterText: string, masterUrl: string): string | null {
  return pickAudioRendition(masterText, masterUrl)?.url ?? null
}

type FetchLike = (url: string, init: { cache: 'no-store'; signal: AbortSignal }) => Promise<{ ok: boolean; url?: string; text(): Promise<string> }>

/**
 * Reads the master playlist and returns its separate audio track.
 * Never throws: a refusal, a timeout or a strange answer is null, and the caller plays the stream as before.
 */
export async function resolveAudioRendition(
  masterUrl: string,
  fetchImpl: FetchLike = (url, init) => fetch(url, init),
  timeoutMs: number = RENDITION_FETCH_TIMEOUT_MS,
): Promise<AudioRendition | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(masterUrl, { cache: 'no-store', signal: controller.signal })
    if (!res.ok) return null
    const text = await res.text()
    // After a redirect, relative URIs belong to the final address.
    return pickAudioRendition(text, res.url || masterUrl)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
