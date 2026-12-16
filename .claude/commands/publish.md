---
description: Verify, bump the version if needed, and publish the current branch to the live site (GitHub Pages via main).
---

Follow the `radio-il-release` skill end to end for the current branch:
1. Dispatch `verify-runner` (add check:pwa when vite.config.ts or the service worker changed). Stop on FAIL.
2. If the change is visible to the owner and `package.json` version was not bumped, bump it (patch/minor).
3. Commit, push the branch, push it to `main`, wait for the Actions run, confirm the live site answers.
4. Add one dated line to the Session Log in `HANDOFF.md` when the change affects structure, rules or data.
5. Reply to the owner in Hebrew: the new version number, what changed, and one thing to check on the phone.
$ARGUMENTS
