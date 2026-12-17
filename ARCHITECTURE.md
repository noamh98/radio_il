# radio_il — Architecture

## System diagram

```
┌──────────────────────── Android Chrome (installed PWA) ────────────────────────┐
│                                                                                 │
│  App.tsx (hash routes)  #/ Home · #/now NowPlaying · #/tv Tv · #/tvaudio TvAudio · #/check Diagnostics
│        │                         │                          │                   │
│        ▼                         ▼                          ▼                   │
│  ┌─────────────┐  snapshot  ┌─────────────┐          ┌──────────────┐           │
│  │ PlayerEngine │──────────►│ usePlayer   │          │  TvPlayer    │           │
│  │ (one <audio>)│           │ (React)     │          │ (one <video>)│           │
│  └──┬───────┬──┘           └─────────────┘          └──┬───────┬───┘           │
│     │       │ pause() when TV starts ◄───────────────────┘       │               │
│     │       ▼                                                     ▼               │
│     │  Media Session ◄──────── claimMediaSession / release ───────┘              │
│     ▼                                                                           │
│  native <audio> src  or  hls.js (lowestLevel for TV audio)    hls.js (TV)       │
│                                                                                 │
│  data/: stations.json + tv.json ─zod─► radioStations (+ derived TV audio), tvChannels
│  state/: prefs (localStorage) · search · sections                               │
│  Service worker: precache app shell only — never touches streams                │
└──────────────────────────────────┬──────────────────────────────────────────────┘
                                   │ https, direct (no proxy)
         Broadcaster / distributor CDNs: StreamTheWorld (Kan), bynetcdn (GLZ), cybercdn,
         streamgates, livecdn, mediacast, medonecdn (Kan TV), redge (FreeTV, 14), cloudfront (13)
```

Hosting: GitHub Pages, built and deployed by `.github/workflows/deploy.yml` on push to `main`.

## Modules & responsibilities

### Data — `src/data/`
- **Files:** `stations.json`, `tv.json`, `stations.schema.ts`, `index.ts`
- **Responsibility:** the station lists, validated at import (https only, unique ids, badge text ≤5,
  light colour, stream or `officialUrl`, `category` for TV only, `audioOnly` for HLS only).
  `index.ts` derives one TV-audio radio entry for each of the 9 ids in `TV_AUDIO_IDS` (`toTvAudio`; `scAudio.ts` adds the plain `sc` stream first for Redge channels) and exports `tvAudioStations`.
- **Does NOT:** fetch anything at run time. A new station is a JSON edit plus `npm run verify`.

### Radio engine — `src/player/engine.ts`, `browser.ts`, `usePlayer.ts`
- **Responsibility:** play one station at a time on one `<audio>` element; states
  `idle/loading/playing/paused/reconnecting/failed`; stream fallback; 3 retries (1/3/8 s, jitter);
  watchdog (load 15 s, stall 10 s); teardown 60 s after pause; reconnect on `online` / visible.
- **Silent switch (1.5.0):** on 4 tv-audio channels (`WARM_SWITCH_IDS`) it plays the HLS twin at once, warms the `sc` host through `EngineDeps.warmUp` (`scWarmUp.ts`) and switches to `sc` in the continuation of the warm-up `await`; `EngineDeps.warmSwitch` says which stations. Flags: `warming` (in `AudioInfo`), `switchedSc`, `coldSc`, `scFailed`.
- **Does NOT:** touch the DOM beyond the media element, know about React, or know about the TV.
- **Depends on:** injected `EngineDeps` (media, hls factory, clock, timers, random) — `browser.ts`
  builds the real ones; tests build fakes.

### Media Session — `src/player/mediaSession.ts`
- **Responsibility:** lock-screen / headset controls and metadata for the radio; `claimMediaSession`
  lets the TV take them over and hand them back.
- **Depends on:** engine snapshot, `neighbor()` with favorites-first order from `state/prefs.ts`.

### TV — `src/components/TvPlayer.tsx`, `tvQuality.ts`, `tvRetry.ts`, `tvStall.ts`, `tvPip.ts`, `src/pages/Tv.tsx`, `tvScroll.ts`
- **Responsibility:** one `<video>`, hls.js-first (live buffer, one media/network recovery), quality
  menu (saved as height), fullscreen + landscape, amber failure alert with official link. `tvRetry.ts`: next stream, then teardown + retry button. `tvStall.ts`: pure stall check (indicator, one jump to the live edge, fail after 15 s). `tvPip.ts`: picture-in-picture where supported, closed on cleanup. `tvScroll.ts`: scroll to the player below sticky bars.
- **Does NOT:** play in the background, except in the picture-in-picture window (it keeps downloading video there), or share the radio's media element.

### Sleep timer — `src/player/sleepTimer.ts`, `sleepTimerStore.ts`, `sleepTimerInstance.ts`
- One app-wide timer (mini player and TV page share it). At the end the engine pauses and `onSleepEnd`
  listeners run; `Tv.tsx` uses one to close the TV player.

### State — `src/state/`
- `prefs.ts`: favorites order + last station + recent list, one versioned localStorage key, never throws.
- `search.ts`: Hebrew quote-insensitive matching. `sections.ts`: grouping of long lists.

### Diagnostics — `src/diagnostics/`, `src/pages/Diagnostics.tsx`
- **Responsibility:** probe every stream of one set (`radio`, `tv`, `tv-audio`) from the phone; plain
  report with `version:` and `set:` header for the owner to paste. `CheckLink.tsx` ends every list screen and opens `#/check?set=…`; `setFromHash` / `backHrefFor` (`sets.ts`) pick the set and the way back. The full check runs the 3 sets in a row and builds a Markdown file (`markdownReport.ts`, pure) for download or share.
- **Depends on:** `audioRendition.ts` and `lowestLevel.ts` (same audio choice as the engine for TV audio).

### PWA shell — `vite.config.ts`, `src/components/useAppUpdate.ts`, `UpdateBanner.tsx`, `src/version.ts`
- Precache only, `skipWaiting` + `clientsClaim`, update bar (never auto-reload), build-only CSP,
  version/commit/date injected at build.

## Coupling map

**Change together:**
- `engine.ts` ↔ `engine.test.ts` fakes (`FakeMedia`, `FakeHls`) — the `HlsLike`/`MediaLike` interfaces.
- `lowestLevel.ts` ↔ `audioRendition.ts` ↔ `browser.ts` ↔ `diagnostics/probe.ts` — one audio choice for play and probe.
- `scWarmUp.ts` ↔ `engine.ts` ↔ `diagnostics/probe.ts` (`WARM_TIMEOUT_MS`) ↔ `WARM_SWITCH_IDS` in `data/index.ts`.
- `stations.schema.ts` ↔ both JSON files ↔ `groupLabels` / category labels in the UI.
- `TvPlayer.tsx` ↔ `mediaSession.ts` (`claimMediaSession`) ↔ engine subscription.
- `sleepTimerStore.ts` (`onSleepEnd`) ↔ `Tv.tsx`: the timer end must close the TV player.

**Intentionally isolated:**
- Engine ↔ React: the engine is plain TypeScript; React reads it through `useSyncExternalStore`.
- Service worker ↔ streams: precache only, no runtime routes (`check:pwa` enforces it).
- Radio `<audio>` ↔ TV `<video>`: separate elements so TV never breaks background radio.

## External integrations

| Integration | Type | Auth | Notes |
|---|---|---|---|
| Station CDNs (see diagram) | Icecast MP3/AAC, HLS | none | Some block CORS — fine for `<audio>`, fatal for hls.js. Kan radio HLS playlists fail to parse: MP3 only. |
| FreeTV (`r.il.cdn-redge.media/.../freetv/`) | HLS | none | Distributor streams, owner decision for personal use. Paid sports channels excluded. |
| GitHub Pages | static hosting | Actions OIDC | `github-pages` environment: `main` only. |
