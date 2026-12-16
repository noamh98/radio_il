#!/bin/bash
# PreToolUse hook on Bash (BLOCKING): exit 2 + reason on stderr stops the command.
# Blocks what this repo must never do from an agent session:
#   - force-push or history rewrite of a pushed branch (git push --force/-f, +ref)
#   - deleting the main branch, or pushing tags
#   - changing GitHub repo settings or Pages from the API (the owner does that by hand)
#   - adding a proxy/server dependency path is a code review matter, not guarded here
# Self-test: bash pre-tool-bash-guard.sh --self-test
set -uo pipefail

verdict() { # $1 = command text -> prints a reason when blocked, nothing when allowed
  local c="$1"
  if printf '%s' "$c" | grep -Eq 'git[[:space:]]+push([^|;&]*)[[:space:]](--force|-f|--force-with-lease)([[:space:]]|$)'; then
    echo "Force-push is not allowed. Push a new commit instead (never rewrite published history)."; return; fi
  if printf '%s' "$c" | grep -Eq 'git[[:space:]]+push[^|;&]*[[:space:]]\+[^[:space:]]+'; then
    echo "A '+ref' push is a force-push. Push a new commit instead."; return; fi
  if printf '%s' "$c" | grep -Eq 'git[[:space:]]+push[^|;&]*(--delete|[[:space:]]:)[[:space:]]*(refs/heads/)?main([[:space:]]|$)'; then
    echo "Deleting main is not allowed: main is the live site."; return; fi
  if printf '%s' "$c" | grep -Eq 'git[[:space:]]+push[^|;&]*--tags'; then
    echo "Pushing tags is not part of this repo's flow. Ask the owner first."; return; fi
  if printf '%s' "$c" | grep -Eq 'gh[[:space:]]+api[^|;&]*(-X|--method)[[:space:]]*(PATCH|PUT|DELETE)[^|;&]*repos/[^/[:space:]]+/radio_il([[:space:]/]|$)' \
     && ! printf '%s' "$c" | grep -Eq 'actions/runs/[0-9]+/rerun'; then
    echo "Repo settings and Pages are changed by the owner in the GitHub UI, not from an agent session."; return; fi
}

if [ "${1:-}" = "--self-test" ]; then
  pass=0; total=0
  t() { total=$((total+1)); got="$(verdict "$2")"; if { [ "$1" = block ] && [ -n "$got" ]; } || { [ "$1" = allow ] && [ -z "$got" ]; }; then pass=$((pass+1)); else echo "FAIL  expected=$1  $2"; fi; }
  t block "git push --force origin main"
  t block "git push -f origin claude/x"
  t block "git push origin +HEAD:main"
  t block "git push origin --delete main"
  t block "git push --tags"
  t block "gh api -X PATCH repos/noamh98/radio_il -f default_branch=main"
  t allow "git push origin claude/elegant-pascal-16lvsi"
  t allow "git push origin claude/elegant-pascal-16lvsi:main"
  t allow "gh api repos/noamh98/radio_il/actions/runs?per_page=1"
  t allow "gh api -X POST repos/noamh98/radio_il/actions/runs/123/rerun-failed-jobs"
  t allow "npm run verify"
  echo "self-test: $pass/$total passed"; [ "$pass" -eq "$total" ]; exit $?
fi

INPUT="$(cat 2>/dev/null || true)"
[ -z "$INPUT" ] && exit 0
CMD="$(printf '%s' "$INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null)"
[ -z "$CMD" ] && exit 0
REASON="$(verdict "$CMD")"
if [ -n "$REASON" ]; then echo "Blocked by .claude/hooks/pre-tool-bash-guard.sh: $REASON" >&2; exit 2; fi
exit 0
