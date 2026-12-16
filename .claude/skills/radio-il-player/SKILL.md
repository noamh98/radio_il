---
name: radio-il-player
description: Use when touching playback — src/player/* (engine, browser wiring, Media Session, lowestLevel, sleep timer) or src/components/TvPlayer.tsx — or when a stream stutters, stops in the background, or radio and TV clash ("נתקע", "נעצר כשהמסך כבוי", "מסך נעילה").
---

# Playback: invariants and test patterns

## Engine (`src/player/engine.ts`)
- One `<audio>` for the app's life. States: idle, loading, playing, paused, reconnecting, failed.
- Failure path: next stream of the station → retry all streams after 1/3/8 s (×0.8–1.2 jitter) → failed.
  `retryIfFailed()` on `online` and when the app becomes visible.
- Watchdog every 2 s: loading > 15 s or playing with no position change > 10 s → failure.
- Pause keeps the notification; the connection closes after 60 s. Resume always reconnects (live edge).
- `generation`: bumped by play/pause/stop/outside pause; every async continuation checks it.
- `selfPausing`: the engine's own `pause()` must not look like a phone call.
- `NotAllowedError` from `play()` = the browser wants a tap → paused, not failed.

## HLS choice
| Case | Path |
|---|---|
| Radio HLS | native if `canPlayType('application/vnd.apple.mpegurl')`, else hls.js |
| TV audio (`audioOnly`) | hls.js always; a separate audio track of the master is played alone (`audioRendition.ts`); else `lowestLevel.ts` caps to the cheapest level (audio-only level first). A track that never starts falls back at once. |
| TV video | hls.js first (live buffer: `liveSyncDurationCount 4`, `maxBufferLength 30`), native only without MSE |

## TV stall and picture-in-picture (`tvStall.ts`, `tvPip.ts`)
- `stallStep` is pure: time is passed in, nothing reads a clock. Tests drive it with numbers.
- One jump to the live edge per stall (`jumped` flag), after `TV_JUMP_AFTER_MS`; fail after `TV_STALL_LIMIT_MS`.
  Moving for `TV_REARM_AFTER_MS` gives the jump back. A tick gap over `TV_GAP_RESET_MS` (background) restarts the measure.
- Thresholds are constants, never inline numbers. A paused video never fails.
- The native HLS path (`canJump` false) never jumps: it only fails.
- PiP: `canPip` gates the button; every cleanup (close, channel change, unmount) calls `leavePip`, which exits only if PiP shows this video.

## Radio ↔ TV ↔ lock screen
- TV start → `getEngine().pause()`; engine becomes active → TV video pauses.
- `claimMediaSession` gives the TV the lock-screen buttons; `release()` restores the radio handlers.

## Tests (vitest, node, no jsdom media)
- Fakes: `FakeMedia extends EventTarget`, `FakeHls`, fake timers (`vi.useFakeTimers`, `advanceTimersByTimeAsync`).
- A regression test must fail on the old code: `git stash push <file>`, run, see red, `git stash pop`.
- jsdom cannot play media: real behaviour is proven only on the owner's phone.

## What only the phone proves
Background play 30 min with the screen off, Bluetooth buttons, a phone call, Wi-Fi ↔ cellular, battery
"unrestricted" setting (README). Ask the owner; never claim it.
