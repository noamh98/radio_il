# AGENTS.md

Instructions for AI coding agents (Claude Code, Cursor, GitHub Copilot, Gemini, Codex) working in this
repository. This is the single source of truth: `CLAUDE.md`, `GEMINI.md` and
`.github/copilot-instructions.md` point here. Start with `HANDOFF.md` for the current state, then
`ARCHITECTURE.md` and `docs/MAP.md`.

radio_il — a personal Hebrew-RTL PWA for Android Chrome: Israeli live radio, free TV channels, and the
sound of those TV channels as radio. Vite + React 19 + TypeScript + Tailwind v4 + hls.js. **No server.**
Live at https://noamh98.github.io/radio_il/. Plan, owner decisions and phone test results:
`docs/plans/radio-il-v1.md`. Owner-facing setup steps: `README.md`.

## Commands

```bash
npm install
npm run dev                          # http://localhost:5173
npm run verify                       # lint + typecheck + vitest + build — must pass before every commit
npx vitest run src/player/engine.test.ts   # one test file
npx vitest run -t "watchdog"               # tests by name
npm run check:pwa                    # after a build: service worker never handles a stream, offline shell works (Playwright)
```

`npm run dev` has no Content-Security-Policy on purpose: the CSP meta tag is injected only by the build
(`contentSecurityPolicy()` in `vite.config.ts`), because the dev server needs inline scripts and `ws://`.

## Deploy

Push to `main` → `.github/workflows/deploy.yml` runs `npm run verify` and publishes `dist/` to GitHub
Pages. The `github-pages` environment allows `main` only. The site is public; the repo is public.

## Architecture

- **Data** (`src/data/`): `stations.json` (radio) and `tv.json` (TV, with `category` and optional
  `officialUrl`) are validated by zod in `stations.schema.ts` at import time — a bad entry breaks the
  build, not the phone. `index.ts` derives a radio entry only for the 9 TV channels in `TV_AUDIO_IDS`
  (`toTvAudio`: id `<tv-id>-audio`, group `tvAudio`). The first stream is the plain-audio `sc` twin when
  the channel has a Redge HLS stream (`scAudioUrl`, `format: 'aac'`, 6 of 9; Kan has no `sc`); then every
  stream of the channel with `audioOnly: true`. Never hand-write `-audio` entries.
  `radioStations` = hand-written radio + derived TV audio; `broadcastRadioStations` = hand-written only;
  `tvAudioStations` = the 9 entries in `TV_AUDIO_IDS` order. No Arabic content (owner, 17.12.2026):
  the `arabic` group, `a-shams` and `makan-33` are gone.
- **Radio engine** (`src/player/engine.ts`): one `<audio>` element for the app's whole life, a state
  machine `idle → loading → playing ⇄ paused`, plus `reconnecting` and `failed`. Per station it falls
  back through `streams[]`, then retries 3 times with jittered 1/3/8 s delays, with a watchdog for
  stalls and load timeouts. A `generation` counter drops events from an old connection — any new async
  step must check it. Pause closes the connection after 60 s; resume always reconnects (live edge).
  All browser objects are injected (`EngineDeps`), so tests use fakes; `browser.ts` builds the real one.
- **HLS choice**: a plain `sc` stream (not HLS) plays in `<audio>` directly: path `direct`, `NowPlaying` shows "שמע בלבד", no data-cost line and no cellular notice. If it fails, the engine falls to the channel's HLS. **Silent switch (1.5.0, 4 channels):** for `WARM_SWITCH_IDS` (`keshet-12-audio`, `now-14-audio`, `knesset-audio`, `channel-16-audio`) the engine plays the HLS twin at once, warms the `sc` server (`scWarmUp.ts`, `fetch` no-cors, `WARM_TIMEOUT_MS` 20 s) and switches to `sc` in the direct continuation of the warm-up `await` (no timer). A cold `sc` takes about 10 s to start; a warm one under 0.5 s. `NowPlaying` shows "עובר לשמע בלבד…" meanwhile (`AudioInfo.warming`, no cellular notice). After the switch the watchdog uses `SC_SWITCH_LIMIT_MS` (5 s); a failed HLS goes cold `sc` (`coldSc`); a failed `sc` sets `scFailed`. Other channels keep the 1.4.0 order (cold `sc` first). Radio HLS is native-first. `audioOnly` HLS always uses hls.js. The engine first reads
  the master playlist (`audioRendition.ts`, 5 s limit, same `generation` rule): a separate audio track
  (`#EXT-X-MEDIA:TYPE=AUDIO` with a URI) is played alone, so no picture is downloaded; otherwise, or on
  any failure of that step, the stream is capped to the cheapest level (`lowestLevel.ts`). Both are shared
  with the diagnostics probe. The path and bitrate are a small store beside the snapshot
  (`engine.getAudioInfo`, `useAudioInfo`); `NowPlaying` shows the data cost and a cellular notice (`dataCost.ts`). TV (`TvPlayer.tsx`) is
  hls.js-first with a larger live buffer, one media/network recovery attempt, and a quality menu
  (`tvQuality.ts`; the choice is saved as a height, not an index). On a failed stream `tvRetry.ts` tries
  the next one; after the last the connection is torn down and a retry button starts again from the first.
  `tvStall.ts` (pure) shows a stall, makes one jump to the live edge after 8 s (hls.js only), and fails
  after 15 s. A picture-in-picture button (`tvPip.ts`) shows only where the browser allows it; PiP is
  closed on cleanup. A tap on a TV row plays and scrolls to the player (`pages/tvScroll.ts`).
- **Media Session** (`mediaSession.ts`): lock-screen controls drive the radio engine. While a TV channel
  is open, `TvPlayer` claims the session (`claimMediaSession`) and releases it on close. Radio and TV
  never play together: TV pauses the engine; the engine starting pauses the TV video.
- **State**: `src/state/prefs.ts` (favorites order + last station, one versioned localStorage key,
  corrupt data falls back to defaults), `search.ts` (ignores Hebrew geresh/gershayim/quote differences),
  `sections.ts` (grouping for long lists). `Prefs.recent` keeps the last played stations (the home row skips favorites).
  `player/sleepTimer.ts` is the timer; `sleepTimerStore.ts` / `sleepTimerInstance.ts` make it one app-wide
  instance (mini player and TV page): at the end the engine pauses and `Tv.tsx` closes its player.
- **Fonts and CI**: Heebo is self-hosted (`@fontsource-variable/heebo`, precached, no Google Fonts, no
  external font request). `deploy.yml` has `paths-ignore` for `docs/**`, `**/*.md`, `.claude/**`: a docs-only
  push does not publish. The manifest has two shortcuts (last station, TV).
- **Routing**: hash routes in `App.tsx` — `#/` radio, `#/now` full player, `#/tv`, `#/tvaudio` (third tab "טלוויזיה כשמע", `TvAudio.tsx`), `#/check` (`#/check?set=radio|tv|tv-audio` opens that set; `isCheckRoute`, `setFromHash`, `backHrefFor` in `diagnostics/sets.ts`). Prev/next stay inside the tab (`tabListFor` in `neighbors.ts`).
  No router library; the Android back button works through the hash.
- **Diagnostics** (`#/check`, `src/diagnostics/`): three sets — radio, TV, TV as audio — probed from
  the owner's phone; the copied report starts with `version:` and `set:` lines (the tv-audio report adds warm-up timings). `CheckLink.tsx` ends every list screen
  (radio, TV, TV as audio) and opens the set of that screen. "בדיקה מקיפה" runs all three sets with `runSet`, then offers a Markdown file
  (`markdownReport.ts`: `toMarkdownReport`, `reportFileName`; download, and share where the browser allows). A cancelled run makes no file. This is the only way to
  test real playback: the dev container blocks broadcaster hosts.
- **PWA**: `vite-plugin-pwa` precaches the app shell only (`runtimeCaching: []`), with `skipWaiting` +
  `clientsClaim`; `UpdateBanner` offers a refresh when a new version takes over (it never reloads by
  itself — the radio may be playing). Version line from `src/version.ts` (package version, commit,
  build date, set in `vite.config.ts`).

## Agent tooling (`.claude/`)

- **Hooks** (`.claude/settings.json`, self-test: `bash .claude/hooks/selftest.sh`): `session-start.sh`
  (read HANDOFF, branch behind `main`), `hebrew-reminder.sh` + `hebrew-check.py` (owner messages in Hebrew;
  judges the last message only), `pre-tool-bash-guard.sh` (blocks force-push, deleting `main`, tag pushes,
  repo-settings API calls), `post-edit-design-gate.sh` (hex, red, physical left/right in the edited screen file).
- **Agents** (`.claude/agents/`): `verify-runner` (haiku), `stream-curator`, `player-engineer`,
  `screen-builder`, `ux-reviewer` (sonnet; the reviewer is read-only).
- **Model rule (owner, 16.12.2026):** Fable 5.2 is for planning only. Builders and reviewers never use it
  unless the owner asks for it in that moment; such a request is one-time, not a standing rule.
  Parallel agents never share a file; `App.tsx`, `Home.tsx`, `index.css` and the schema are touched by most work.
- **Plan gate (owner, 16.12.2026):** every plan goes through an improvement agent (read-only, **opus**),
  then a QA agent (read-only, **opus**) that checks the improved plan against the code, before the owner
  sees it. Opus for these two is the owner's standing rule (16.12.2026). The final whole-batch review
  before a release (`ux-reviewer` with model override) also runs on **opus**. Builders and per-wave UX reviews stay on sonnet. Fix the plan after each pass. Nothing is built before the owner approves the checked plan.
- **Skills** (`.claude/skills/`): `radio-il-streams`, `radio-il-player`, `radio-il-design`, `radio-il-release`.
- **Commands**: `/publish`, `/phone-report`.

## Rules

- No server and no proxy. The phone connects directly to the stream host.
- Only `https` stream URLs; the schema test blocks `http`.
- Never bypass DRM, a token or a geo-block. Paid channels (Sport 5, One, …) are not added — owner was told.
  FreeTV streams for free channels are used by owner decision (16.12.2026, personal use).
- Hebrew RTL UI, English code and commits. Logical properties only (`ms-`, `me-`, `text-end`,
  `start`/`end`); numbers, versions and URLs get `dir="ltr"`. "Back" points right.
- Colours only through the tokens in `src/index.css` (`bg-surface`, `text-muted`, `bg-accent`, …), never hex
  in components. No red: trouble is amber (`warn-*`), live is emerald (`live-*`). Errors are an inline
  `Alert`, never a toast.
- Touch targets ≥44px, primary buttons 52px.
- A regression test must fail on the old code (stash the fix and re-run).
- `.claude/hooks/` keeps replies to the owner in Hebrew (`UserPromptSubmit` reminder, `Stop` check).
  Every message to the owner — interim notes too — is Hebrew, short sentences, one step per instruction
  (ASD-STE100).
