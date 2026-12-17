# radio_il — Handoff

> **Purpose:** A personal, ad-free (no app ads) web app for the owner's Android phone: Israeli live
> radio, free TV channels, and the sound of every TV channel as radio.
> **Stack:** Vite + React 19 + TypeScript + Tailwind v4 + hls.js, PWA, no server | **Language:** English
> code / Hebrew RTL UI
> **Live:** https://noamh98.github.io/radio_il/ · **Version:** 1.5.0 · **Last updated:** 2026-12-17

---

## Next step (read this first)

Version 1.5.0 is built on branch `claude/v1.5` (not on `main` yet). Waiting for the owner's phone checks
(list: `docs/plans/radio-il-v1.5.md` section 8): silent switch on Keshet 12, Now 14, Knesset, Channel 16
("עובר לשמע בלבד…" line, lock screen), Reshet 13 unchanged, the check link at the end of each screen, and the full
check with its Markdown file. Write to the owner in Hebrew.

## Current state

- 1.3.0 adds: TV retry button and teardown on final failure; stall indicator, one jump to the live edge, fail
  after 15 s; whole-row play and scroll to the player; picture-in-picture button; app-wide sleep timer (mini
  player and TV page); offline notice on every screen; one play/pause wording; self-hosted Heebo (no Google
  Fonts); manifest shortcuts (last station, TV); "recently played" row; TV-as-audio group collapsed by
  default; cancellable diagnostics probe; deploy skips docs-only pushes. Not proven on a phone yet.
- All planned phases 0–6 are built and live. Owner's phone checks (Android 10, Chrome 159, v1.1.0):
  radio 47/47, TV 39/39, TV-as-audio 39/39 streams play.
- Open owner reports / questions:
  - Kan 11 stuttered every few seconds before 1.1.0 (TV moved to hls.js-first). Not re-tested yet.
  - TV-as-audio downloaded the lowest *video* level on 37 of 39 channels: ~300–570 MB per hour.
    1.2.0 plays a separate audio track alone when the master playlist has one, and shows the data cost
    and a cellular notice in the full player. Not proven on the phone yet: the owner must run the
    "TV as audio" check and send the report (`audio=rendition` / `audio=muxed` per channel).
  - Background-playback checklist (plan, section 6, phase 3) not run on the phone yet.
- Decisions on record (plan section 2/2a): own site (PWA), public repo and site, FreeTV streams for free
  channels (personal use), no paid channels (Sport 5, One — refused twice, owner informed).

## Architecture (TL;DR)

One React page with hash routes. Station data is two JSON files validated by zod at import time; TV
audio entries are derived from 9 chosen TV channels (`TV_AUDIO_IDS`). One radio engine owns one `<audio>` element (state machine,
stream fallback, retries, watchdog). TV has its own `<video>` player with hls.js. Media Session is
shared: TV claims it while open. A service worker precaches the shell only. Full picture →
[ARCHITECTURE.md](ARCHITECTURE.md); task → files → [docs/MAP.md](docs/MAP.md).

## Project structure

```
src/
├── data/          # stations.json, tv.json, zod schema, derived TV-audio entries
├── player/        # radio engine, browser wiring, Media Session, hls.js lowest level, sleep timer (+ app-wide store)
├── components/    # UI pieces + TvPlayer (video), tvQuality/tvRetry/tvStall/tvPip, offline notice, update banner
├── pages/         # Home (radio), NowPlaying, Tv, Diagnostics (#/check)
├── state/         # prefs (favorites, last station, recent), search, sections
└── diagnostics/   # probes and report for the 3 check sets
scripts/           # verify.sh (the gate), check-pwa.cjs (Playwright PWA gate)
.claude/hooks/     # Hebrew-only reply hooks
docs/plans/        # the plan, decisions, phone results
```

## Data flow

```
tap station → engine.play(station) → <audio> src / hls.js → playing
                  │ error / stall / timeout → next stream → retry 1/3/8 s → failed
                  └→ snapshot → useSyncExternalStore → UI · Media Session · prefs (last station)
tap TV channel → TvPlayer: engine.pause() → claim Media Session → hls.js → <video>
```

## ⚠️ Danger zones — read before touching

| If you touch... | Be careful with... | Why |
|---|---|---|
| `engine.ts` async steps | `generation` | A late hls.js import must not start sound after pause/stop/switch. Every await is followed by a generation check. |
| `engine.ts` pause logic | `selfPausing` | The engine's own `media.pause()` fires `pause`; without the flag it is read as an outside pause (phone call). |
| `TvPlayer.tsx` | `claimMediaSession` / engine subscription | Radio and TV must never play together; lock-screen buttons must control whatever is on screen. |
| `tvStall.ts` | thresholds, `jumped` flag | Pure state machine for the TV stall check. One jump per stall; the constants (8 s jump, 15 s fail, 30 s re-arm) are tested. The native HLS path never jumps, it only fails. |
| `sleepTimerStore.ts`, `sleepTimerInstance.ts` | `onSleepEnd` ↔ `Tv.tsx` | One timer for the app. At the end the engine pauses and `Tv.tsx` closes the player (a paused hls.js keeps loading the live list). Do not create a second timer. |
| `vite.config.ts` workbox | `runtimeCaching: []` | A cached stream breaks live playback. `npm run check:pwa` proves no stream goes through the SW. |
| `vite.config.ts` CSP | dev server | The CSP is build-only; adding it to `index.html` breaks `npm run dev`. |
| `stations.json` / `tv.json` | ids | Ids are favorites keys in the owner's localStorage. Renaming an id silently drops a favorite. |
| `tv.json`, `TV_AUDIO_IDS` | derived `-audio` entries | Only the 9 ids in `TV_AUDIO_IDS` become radio entries. Do not add `-audio` entries by hand. |
| `lowestLevel.ts`, `audioRendition.ts` | diagnostics probe | Shared by the engine and the `tv-audio` probe: a change shifts both data use and the report. |
| `engine.ts` snapshot | `getAudioInfo` store | Audio path and bitrate live beside the snapshot (own listeners), so a bitrate report does not wake Media Session or prefs. |
| Deploy | `github-pages` environment | Only `main` may deploy. Repo settings cannot be changed from an agent session (proxy refuses). |

## Non-obvious rules

1. **No server, no proxy, no bypass** of DRM, tokens or geo-blocks. Only `https` URLs (schema test).
2. **No red.** Trouble is amber, live is emerald, errors are an inline `Alert`, never a toast.
3. **RTL:** logical properties only; numbers/URLs `dir="ltr"`; "back" points right (`BackIcon`).
4. **Never claim a stream plays** from this container — broadcaster hosts are blocked. The owner runs
   `#/check` on the phone and sends the report.
5. **Every message to the owner is Hebrew** (ASD-STE100), interim notes included. Hooks enforce it.

## Docs index

| File | Purpose | Read when... |
|---|---|---|
| `AGENTS.md` | Commands, architecture summary, rules (single source of truth) | Always |
| `ARCHITECTURE.md` | Diagram, modules, coupling | A structural change |
| `docs/MAP.md` | Task → files | Before editing |
| `docs/plans/radio-il-v1.md` | Plan, owner decisions, phone results | A product or legal question |
| `README.md` | Owner-facing: install, battery, checks, add a station | Writing owner steps |

## Session log

### 2026-12-16
- Added: whole app (phases 0–6), 39 radio stations, 38 TV channels (incl. FreeTV), TV audio,
  quality menu, 3 check sets, version line, update banner, Hebrew-only hooks.
- Changed: TV is hls.js-first (owner report: Kan 11 stutter); Kan radio HLS fallbacks removed (failed on phone).
- Watch out: TV-as-audio data cost (~300–570 MB/h); background-playback checklist still owed.
- Added (1.2.0): TV audio plays the separate audio track of the master playlist when there is one;
  data-cost line and cellular notice in the full player; `audio=` field in the TV-as-audio report.
- Added: AI tooling — AGENTS.md (single source), HANDOFF/ARCHITECTURE/MAP, 5 hooks with self-tests,
  5 agents, 4 skills, `/publish` and `/phone-report`. Hebrew check now judges the last message only.
- Released 1.2.0: separate audio rendition for TV audio, data-cost line, cellular warning.
- Planned: `docs/plans/radio-il-v1.3.md` (13 phases + later items), from an external QA report.
- Rule (owner): every plan passes an improvement agent, then a QA agent, before the owner reviews it (AGENTS.md → Plan gate).

### 2026-12-16 (v1.3.0)
- Released 1.3.1 (eb61764, deploy success): TV-as-audio gives MSE only the audio track (`audioOnlyBuffer.ts`),
  so Android should keep it in the background (owner bug). Final review (Fable, one-time owner request): release;
  its F1 fixed (video-only payload kept). Open notes: probe does not use the controller; no `backBufferLength`
  on the engine; hls.js keeps loading for 60 s after pause. Owner must confirm background audio on the phone.
- Owner idea, postponed ("another time"): a Claude Android widget whose ▶ buttons open a new `#/play/<id>` route
  that starts a station at once. A launcher widget without ▶ exists (artifact 66fiyWoJ7jFFCcyF3uwKbj, not in this repo).
- Owner phone report, set tv-audio, v1.3.0 (Android 10, Chrome 159): 39/39 play. `audio=muxed` on all 39:
  no channel has a separate audio rendition, so 1.2.0's rendition path is unused today. Lowest video level
  costs ~206–562 MB/h. Outliers: `reality-13` (~1.7 GB/h) and `vacation-13` (~0.8 GB/h) are media playlists
  (`index_1.m3u8`, `index_2.m3u8`), so no level can be capped; the master `index.m3u8` is untested.
- Added (v1.3, phases 1–12): TV retry button and stall handling (`tvRetry.ts`, `tvStall.ts`), PiP (`tvPip.ts`),
  row scroll (`pages/tvScroll.ts`), app-wide sleep timer (`sleepTimerStore.ts`, `sleepTimerInstance.ts`),
  `OfflineNotice.tsx`, `playButtonLabel.ts`, `Prefs.recent`, manifest shortcuts, self-hosted Heebo
  (`@fontsource-variable/heebo`), cancellable probe, deploy `paths-ignore`.
- Released 1.3.0 in docs and `package.json` (phase 13). Branch `claude/plan-v1.3`; owner phone checks pending.
- Final review (opus) fixes: the live-edge jump no longer counts as movement (dead stream fails at 15 s), PiP hidden
  after failure, no stale failed label. Published 1.3.0: commit 36516b1 on `main`, deploy run success.
- Rule (owner): plan improver, plan QA and the final pre-release review run on opus (AGENTS.md → Plan gate).
- 2026-12-16: TV-as-audio (audioOnly) now feeds only audio to MSE (`audioOnlyBuffer.ts`, wired in `browser.ts` createHls): a muxed TS stream gave the engine element a video SourceBuffer and Android Chrome pauses such media in the background.

### 2026-12-17
- Released 1.5.0 (ee8482a, deploy success). Final review (opus): release; F1–F4 fixed before release (switching line
  cleared on pause, full-check report kept, back link to the screen you came from, alert hidden after a report).
  check:pwa PASS (a leftover review preview server first blocked it). Owner phone checks: plan v1.5 section 8.
- Owner phone report, tv-audio, v1.4.1 (step 0 of plan v1.5), valid run (every warm-fetch ~10.1–10.7 s = cold server):
  native right after the warm-up was fast on keshet-12, now-14, knesset, channel-16 (0.37–0.46 s), slow on reshet-13
  (10.8 s); economy-10 native FAIL(AbortError) twice. native-again slow on reshet-13, now-14, channel-16 (~10.5 s):
  warmth ends when the connection closes. Gate result (plan v1.5): warming does not work reliably -> decision back to owner.
- Owner phone report, set tv-audio, v1.4.0 (387a48a): 16/16 play. All 6 `sc` streams play natively (start 0.6–2.6 s;
  knesset 10.5 s and economy-10 10.7 s, close to the 15 s load limit). `cors=blocked` on `sc` is expected (fetch only;
  `<audio>` needs no CORS). HLS rows unchanged (184–418 MB/h). Still owed: full-player "שמע בלבד" and background check.
- Released 1.4.0 (387a48a, deploy success). Final review (opus): release; its F1 fixed before release (an ended
  stream fell into the outside-pause path and stayed paused; now it moves to the next stream). (v1.4.0)
- Added (v1.4, phases 1–4): `TV_AUDIO_IDS` (9 channels), `tvAudioStations`, `scAudioUrl` (plain `sc` stream first on the 6 Redge
  channels; Kan has none), third tab `#/tvaudio` (`TvAudio.tsx`, `RestoredMiniPlayer.tsx`), `tabListFor` in `neighbors.ts`,
  engine path `direct` with a "שמע בלבד" line and no cellular warning, `probePathFor` and native-audio probe, `unknown` codecs.
- Removed (owner): all Arabic content (`a-shams`, `makan-33`, the `arabic` group). Favorites for them are dropped silently.
- Released 1.4.0 in docs and `package.json` (phase 5). Owner phone checks pending.
- 2026-12-17: 1.4.1 adds warm-up timings (`warm-fetch`, `native`, `native-again`) to the tv-audio report; gate per plan v1.5 (`docs/plans/radio-il-v1.5.md`).
- 2026-12-17: Released 1.5.0 in docs and `package.json` (v1.5 step 4): silent switch to `sc` on 4 tv-audio channels (`WARM_SWITCH_IDS`, `scWarmUp.ts`, engine `warming`/`coldSc`/`scFailed`), "עובר לשמע בלבד…" line, `CheckLink.tsx` on every list screen with `#/check?set=`, full check and Markdown file (`markdownReport.ts`). Owner phone checks pending.
