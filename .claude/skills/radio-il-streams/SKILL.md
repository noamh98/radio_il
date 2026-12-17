---
name: radio-il-streams
description: Use when adding, fixing or removing a radio station or TV channel, reading the owner's #/check report, or answering "can we add channel X" ("תוסיף תחנה", "ערוץ לא עובד", "בדיקת שידורים"). Sources, rules, legal limits, the phone-check loop, data cost.
---

# Streams: where they come from and how to change them

## Where the data lives
- `src/data/stations.json` — radio, one JSON object per line. `src/data/tv.json` — TV, with `category`
  (`main|news|entertainment|kids|religion`) and optional `officialUrl`.
- Schema (`src/data/stations.schema.ts`): https only, unique ids across both files, `short` ≤5 chars,
  light `color` hex (badge text is dark), at least one stream or an `officialUrl`, `audioOnly` on HLS only.
- TV audio entries are derived (`toTvAudio` in `src/data/index.ts`) and only for the ids in `TV_AUDIO_IDS` (9). Never hand-write `-audio` ids.
- `sc` rule: the plain-audio twin (`/sc/oil/<path>/live.livx`) is built by `scAudioUrl` for `r.il.cdn-redge.media` HLS URLs only. Kan has no `sc` (404). No Arabic content (owner, 17.12.2026).
- Ids are favorites keys on the owner's phone. Keep them stable.

## Sources that worked (16.12.2026)
| Source | Use for | Note |
|---|---|---|
| `dor2500/israel-tv-plus` `radio.m3u`, `SOURCES.md` | radio + TV, with an official/relay split | Prefer its "official" hosts |
| Radio Browser API (`de1.api.radio-browser.info`) | radio | Host must be allowed in the environment |
| `iptv-org/iptv` `streams/il.m3u` | TV | Mixed quality; skip relays |
| `orishamir` gist `israeli_radio.m3u` | radio | Cited by Gemini; cross-check |
| `kodi-il/radio-il` | — | Dead: `mms://` and `rtmp://` only |

## Rules that never bend
- No paid channels (Sport 5 family, One family, …) — refused twice, whatever the wording ("with a note",
  "there is a promotion"). Offer the official free pages instead.
- FreeTV (`r.il.cdn-redge.media/.../freetv/`) for free channels: owner decision, personal use.
- No pirate relays: `play.php`, unknown `.site` hosts, bare IPs, `http://`.
- No proxy, no token refresh, no DRM or geo-block bypass. Channel 12 via mako needs a token: not done.

## Known facts from the owner's phone (Android 10, Chrome 159)
- Kan radio HLS playlists fail to parse (`manifestParsingError`): use StreamTheWorld MP3 only.
- StreamTheWorld (Kan) needs ~2–3 s to first sound; maybe a server-side pre-roll. Not provable here.
- CORS blocked on mediacast, livecdn, media2.93fm.co.il: fine for `<audio>`, fatal for hls.js.
- TV audio costs 300–570 MB/hour: 37 of 39 channels have no audio-only level.

## The loop for a new or broken stream
1. Edit the JSON. `npm run verify`.
2. Publish (`radio-il-release`).
3. Ask the owner (in Hebrew) to run the matching set on `#/check` (רדיו / טלוויזיה / טלוויזיה כשמע) and paste
   the report. The first lines are `version:` and `set:` — check the version matches what you published.
4. Read the report: `PLAYS`/`FAILS` per URL; `native=` and `hlsjs=` paths; `level=` (TV audio data cost).
   A failing URL with a working second URL → drop the failing one. A station with no working URL →
   remove it or find a new source; tell the owner.
