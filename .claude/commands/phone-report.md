---
description: Read a #/check report the owner pasted from the phone, and turn it into fixes.
---

The owner pasted a report from `#/check` (lines `version:`, `set:`, `playing: n/m`, then one line per URL).

1. Check `version:` matches the live version (`package.json`). If older, tell the owner how to update
   first (`radio-il-release` → "The phone shows an old version") and stop.
2. List every `FAILS` line: station id, which path failed (`native=`, `hlsjs=`), the error.
3. For `set: tv-audio`, sum the data cost from `level=` (MB/h) and flag channels above 400 MB/h.
4. Propose fixes per the `radio-il-streams` skill (drop a dead second URL, find a new source, remove).
   Dispatch `stream-curator` for data changes only after the owner agrees.
5. Record the summary in `docs/plans/radio-il-v1.md` (phone results section) and reply in Hebrew:
   the totals, the failures, and the proposed fixes as one short numbered list.

Report:
$ARGUMENTS
