#!/bin/bash
# PostToolUse hook after Edit / Write (REPORTS, exit 2 + stderr; the edit is not undone).
# Checks ONLY the edited file, and only screen code (src/**/*.tsx, src/components|pages/**.ts):
#   1. a hex colour (#abc / #aabbcc) — colours come from the tokens in src/index.css
#   2. red (Tailwind red-*, rose-*, or the word "red" in a colour class) — trouble is amber
#   3. physical left/right classes (ml-, mr-, pl-, pr-, left-, right-, text-left, text-right,
#      border-l, border-r, rounded-l, rounded-r) — RTL uses logical properties
# src/index.css and data JSON (station badge colours) are exempt.
# Self-test: bash post-edit-design-gate.sh --self-test
set -uo pipefail

scan() { # $1 = file -> prints findings "line: rule"
  grep -nE '#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?\b' "$1" | grep -vE '^\s*[0-9]+:\s*(//|\*|/\*)' | sed 's/^\([0-9]*\):.*/\1: hex colour — use a token from src\/index.css/'
  grep -nE '\b(bg|text|border|ring|fill|stroke|from|to|via)-(red|rose)-[0-9]+' "$1" | sed 's/^\([0-9]*\):.*/\1: red — trouble is amber (warn-*)/'
  grep -nE '(className|class)=.*\b(ml|mr|pl|pr)-[0-9[]|\b(left|right)-[0-9[]|\btext-(left|right)\b|\b(border|rounded)-(l|r)(-|\b)' "$1" | sed 's/^\([0-9]*\):.*/\1: physical left\/right — use ms-, me-, ps-, pe-, start-, end-, text-start, text-end/'
}

if [ "${1:-}" = "--self-test" ]; then
  d="$(mktemp -d)"; pass=0; total=0
  t() { total=$((total+1)); printf '%s\n' "$2" > "$d/x.tsx"; n="$(scan "$d/x.tsx" | wc -l)"; if { [ "$1" = hit ] && [ "$n" -gt 0 ]; } || { [ "$1" = clean ] && [ "$n" -eq 0 ]; }; then pass=$((pass+1)); else echo "FAIL  expected=$1  $2"; fi; }
  t hit '<div style={{ color: "#ff0000" }} />'
  t hit '<div className="bg-red-500" />'
  t hit '<div className="ml-2 text-left" />'
  t clean '<div className="ms-2 text-start bg-warn-bg" />'
  t clean '<div className="rounded-2xl border-line" />'
  rm -rf "$d"; echo "self-test: $pass/$total passed"; [ "$pass" -eq "$total" ]; exit $?
fi

INPUT="$(cat 2>/dev/null || true)"
FILE="$(printf '%s' "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)"
[ -n "$FILE" ] && [ -f "$FILE" ] || exit 0
case "$FILE" in
  */src/index.css|*/src/data/*) exit 0 ;;
  */src/*.tsx|*/src/components/*.ts|*/src/pages/*.ts) ;;
  *) exit 0 ;;
esac
FOUND="$(scan "$FILE")"
if [ -n "$FOUND" ]; then
  { echo "Design rules (AGENTS.md → Rules) in $(basename "$FILE"):"; printf '%s\n' "$FOUND" | head -10; } >&2
  exit 2
fi
exit 0
