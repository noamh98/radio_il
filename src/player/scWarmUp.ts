export type WarmUpResult = { ok: true; ms: number } | { ok: false; reason: 'timeout' | 'network' | 'aborted' }

/** How long a warm-up may wait for a cold server. Shared by the engine wiring and the diagnostics probe. */
export const WARM_TIMEOUT_MS = 20000

export type WarmUpDeps = {
  fetch: (url: string, init: RequestInit) => Promise<unknown>
  signal: AbortSignal
  timeoutMs: number
}

/**
 * Wakes a cold plain-audio (sc) server with one request. Resolves when the response headers arrive,
 * then aborts the body: a live stream never ends. The request is `no-cors` (the answer is opaque and
 * never read) and `credentials: 'include'` because it mirrors a media element without `crossorigin`,
 * which sends cookies. A timeout or the outer signal aborts the request.
 */
export async function warmUp(url: string, { fetch, signal, timeoutMs }: WarmUpDeps): Promise<WarmUpResult> {
  if (signal.aborted) return { ok: false, reason: 'aborted' }
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onAbort = () => controller.abort()
  signal.addEventListener('abort', onAbort)
  const started = Date.now()
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', credentials: 'include', signal: controller.signal })
    if (signal.aborted) return { ok: false, reason: 'aborted' }
    return { ok: true, ms: Date.now() - started }
  } catch {
    if (signal.aborted) return { ok: false, reason: 'aborted' }
    return { ok: false, reason: timedOut ? 'timeout' : 'network' }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', onAbort)
    controller.abort() // stop the body download
  }
}
