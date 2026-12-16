---
name: radio-il-release
description: Use to publish a change to the live site, bump the version, or when the owner says the phone still shows an old version ("תפרסם", "עלתה גרסה?", "אצלי עדיין גרסה ישנה").
---

# Publishing

1. `npm run verify` → `verify: PASS` (and `npm run check:pwa` if `vite.config.ts` or the SW changed).
2. Bump `version` in `package.json` for an owner-visible change (patch for fixes, minor for features).
3. Commit on the work branch; push the branch, then push it to `main`:
   `git push origin <branch>` and `git push origin <branch>:main`. Never force-push (a hook blocks it).
4. Watch the run: `gh api "repos/noamh98/radio_il/actions/runs?per_page=1" --jq '.workflow_runs[0] | {sha: .head_sha[0:7], status, conclusion}'`.
   A failed deploy job: read `gh api repos/noamh98/radio_il/check-runs/<job id>/annotations`.
5. Check the live site answers (needs `noamh98.github.io` in the environment's allowed hosts):
   `curl -sS -o /dev/null -w '%{http_code}' https://noamh98.github.io/radio_il/`.
6. Tell the owner in Hebrew what changed and what to check on the phone.

## Docs-only commits do not publish
The push trigger ignores `docs/**`, `**/*.md` and `.claude/**`. A commit that changes only those files
starts no run. To publish anyway, run the workflow by hand (`workflow_dispatch`, Actions tab, or
`gh workflow run deploy.yml --ref main`); a manual run always publishes.

## The phone shows an old version
- From 1.1.0: a bar "גרסה חדשה מוכנה. לחץ לרענון" appears when the new service worker takes over
  (`skipWaiting` + `clientsClaim`; `useAppUpdate` also checks when the app becomes visible).
- Before 1.1.0 the owner must close the app from the recent-apps list and open it twice.
- The version line at the bottom of the home screen shows `version · commit · date`.

## Limits from an agent session
Repo settings, Pages source, environments and the default branch are changed by the owner in the GitHub
UI (the proxy refuses those API calls; a hook blocks them too). Re-running a failed job is allowed:
`gh api -X POST repos/noamh98/radio_il/actions/runs/<run id>/rerun-failed-jobs`.
