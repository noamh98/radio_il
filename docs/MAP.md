# radio_il — Task map

Task → the files to read and change. Paths only; read the symbol, not the whole tree.

| Task | Files |
|---|---|
| Add / fix a radio station | `src/data/stations.json` (one object per line), then `npm run verify` |
| Add / fix a TV channel | `src/data/tv.json` (`category`, optional `officialUrl`); a channel gets a "TV as audio" entry only when its id is added to `TV_AUDIO_IDS` in `src/data/index.ts` (`toTvAudio`; the `sc` stream comes from `src/data/scAudio.ts`, Redge hosts only) |
| Change what a station may contain | `src/data/stations.schema.ts` + `stations.schema.test.ts` |
| Group names / TV categories shown in the UI | `groupLabels` and the category labels in `src/data/stations.schema.ts` |
| Radio playback, retries, stall detection | `src/player/engine.ts` + `engine.test.ts` (fakes) |
| How the browser objects are wired (hls.js, online/visible) | `src/player/browser.ts` |
| Data cost of TV audio (level choice) | `src/player/lowestLevel.ts` (also used by `src/diagnostics/probe.ts`) |
| Lock screen / headset buttons | `src/player/mediaSession.ts` (+ `claimMediaSession` use in `TvPlayer.tsx`) |
| Next / previous order | `src/player/neighbors.ts`, `orderStations` in `src/state/prefs.ts` |
| Sleep timer | `src/player/sleepTimer.ts`, `sleepTimerStore.ts`, `sleepTimerInstance.ts` (one app-wide timer), `src/components/SleepTimerButton.tsx`; `Tv.tsx` closes the player at the end |
| Favorites, last station | `src/state/prefs.ts`, `src/components/StarButton.tsx`, `src/pages/Home.tsx` |
| Search | `src/state/search.ts`, `src/pages/Home.tsx` |
| Long-list sections | `src/state/sections.ts`, `src/pages/Home.tsx`, `src/pages/Tv.tsx` |
| Radio home screen | `src/pages/Home.tsx`, `src/components/MiniPlayer.tsx` |
| Full player screen | `src/pages/NowPlaying.tsx`, `PlayButton.tsx`, `StatusChip.tsx` |
| TV screen, TV playback, quality menu | `src/pages/Tv.tsx`, `src/components/TvPlayer.tsx`, `tvQuality.ts` |
| TV retry / stall / picture-in-picture | `src/components/tvRetry.ts`, `tvStall.ts`, `tvPip.ts` (+ tests) |
| TV row scroll to the player | `src/pages/tvScroll.ts` |
| No-network notice | `src/components/OfflineNotice.tsx`, `useOnline.ts` |
| Play / pause wording | `src/components/playButtonLabel.ts` |
| Recently played row | `recent` in `src/state/prefs.ts`, `src/pages/Home.tsx` |
| Home-screen shortcuts | `vite.config.ts` (`manifest.shortcuts`) |
| Stream checks (`#/check`) | `src/pages/Diagnostics.tsx`, `src/diagnostics/{sets,probe,summary}.ts` |
| "בדיקת שידורים" link at the end of each list screen | `src/components/CheckLink.tsx` (`Home.tsx`, `Tv.tsx`, `TvAudio.tsx`); `isCheckRoute`, `setFromHash`, `backHrefFor` in `src/diagnostics/sets.ts` |
| Full check and the Markdown file | `src/diagnostics/markdownReport.ts` (+ test), `runSet` in `src/pages/Diagnostics.tsx` |
| Silent switch to `sc` (4 channels) | `src/player/scWarmUp.ts`, `engine.ts` (`warmUp`, `warmSwitch`), `browser.ts`, `WARM_SWITCH_IDS` in `src/data/index.ts` |
| Colours, fonts, focus | `src/index.css` (`@theme` tokens; Heebo from `@fontsource-variable/heebo`) |
| Icons | `src/components/icons.tsx` (inline SVG; `BackIcon` points right) |
| Error / warning box | `src/components/Alert.tsx` (amber, inline) |
| Routes | `src/App.tsx` (hash routes) |
| Third tab "טלוויזיה כשמע" | `src/pages/TvAudio.tsx`, `src/components/Tabs.tsx`, `src/components/RestoredMiniPlayer.tsx` (shared with `Home.tsx`) |
| Prev/next inside a tab | `tabListFor` in `src/player/neighbors.ts` |
| "שמע בלבד" line, `direct` path | `src/player/engine.ts`, `src/pages/NowPlaying.tsx`, `src/player/dataCost.ts` |
| Service worker, manifest, CSP, version injection | `vite.config.ts` |
| "New version" bar | `src/components/useAppUpdate.ts`, `UpdateBanner.tsx` |
| Version line | `src/version.ts`, `src/components/VersionTag.tsx`, `package.json` `version` |
| PWA gate (no stream through the SW, offline shell) | `scripts/check-pwa.cjs` |
| Validation ladder | `scripts/verify.sh` |
| Deploy | `.github/workflows/deploy.yml` (push to `main`; `paths-ignore` skips docs-only pushes) |
| Hooks (Hebrew replies, bash guard, design gate, session start) | `.claude/settings.json`, `.claude/hooks/` (`selftest.sh`) |
| Agents, skills, commands for AI sessions | `.claude/agents/`, `.claude/skills/`, `.claude/commands/` |
| Product decisions, legal limits, phone results | `docs/plans/radio-il-v1.md` |
