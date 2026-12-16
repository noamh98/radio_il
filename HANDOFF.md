# radio_il — Handoff

> **Purpose:** A personal, ad-free (no app ads) web app for the owner's Android phone: Israeli live
> radio, free TV channels, and the sound of every TV channel as radio.
> **Stack:** Vite + React 19 + TypeScript + Tailwind v4 + hls.js, PWA, no server | **Language:** English
> code / Hebrew RTL UI
> **Live:** https://noamh98.github.io/radio_il/ · **Version:** 1.2.0 · **Last updated:** 2026-12-16

---

## Next step (read this first)

Execute `docs/plans/radio-il-v1.3.md` (improver + QA passed; owner approved 16.12.2026 with all recommendations; O-5 Cast device still unanswered).
1. Show the owner, in Hebrew, the phase list and the open decisions O-1..O-5 with the recommendations.
2. Wait for the owner's approval and decisions. Do not build before that.
3. Build in the plan's waves with the `.claude/agents` (Sonnet builders, Haiku verify-runner; Fable is for
   planning only). One phase = one commit. Release 1.3.0 in phase 13.
4. Still owed by the owner: the "טלוויזיה כשמע" phone report for 1.2.0 (shows `audio=rendition|muxed`).

## Current state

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
audio entries are derived from the TV list. One radio engine owns one `<audio>` element (state machine,
stream fallback, retries, watchdog). TV has its own `<video>` player with hls.js. Media Session is
shared: TV claims it while open. A service worker precaches the shell only. Full picture →
[ARCHITECTURE.md](ARCHITECTURE.md); task → files → [docs/MAP.md](docs/MAP.md).

## Project structure

```
src/
├── data/          # stations.json, tv.json, zod schema, derived TV-audio entries
├── player/        # radio engine, browser wiring, Media Session, hls.js lowest level, sleep timer
├── components/    # UI pieces + TvPlayer (video), tvQuality, update banner
├── pages/         # Home (radio), NowPlaying, Tv, Diagnostics (#/check)
├── state/         # prefs (favorites, last station), search, sections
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
| `vite.config.ts` workbox | `runtimeCaching: []` | A cached stream breaks live playback. `npm run check:pwa` proves no stream goes through the SW. |
| `vite.config.ts` CSP | dev server | The CSP is build-only; adding it to `index.html` breaks `npm run dev`. |
| `stations.json` / `tv.json` | ids | Ids are favorites keys in the owner's localStorage. Renaming an id silently drops a favorite. |
| `tv.json` | derived `-audio` entries | Every TV channel with a stream becomes a radio entry. Do not add `-audio` entries by hand. |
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
