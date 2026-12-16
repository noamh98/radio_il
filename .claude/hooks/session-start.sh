#!/bin/bash
# SessionStart hook (advisory, never blocks). stdout joins the session context.
# Prints at most 3 short lines: read HANDOFF.md first, and a warning when the
# current branch is behind origin/main. The fetch is bounded (4 s) and skipped
# on resume/compact. Adapted from the clinic repo's session-start.sh.
set -uo pipefail
INPUT="$(cat 2>/dev/null || true)"
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

echo "radio_il: read HANDOFF.md first (state, danger zones), then AGENTS.md. Every message to the owner is Hebrew."
case "$INPUT" in *'"resume"'*|*'"compact"'*) exit 0 ;; esac

GIT_TERMINAL_PROMPT=0 timeout 4 git fetch -q origin main >/dev/null 2>&1 || true
branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo '')"
if git rev-parse --verify -q origin/main >/dev/null 2>&1; then
  behind="$(git rev-list --count "HEAD..origin/main" 2>/dev/null || echo 0)"
  if [ "${behind:-0}" -gt 0 ]; then
    echo "⚠️ Branch '$branch' is $behind commit(s) behind origin/main (the live site). Merge or rebase before you build on it."
  fi
fi
exit 0
