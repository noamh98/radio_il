#!/bin/bash
# Self-test for every hook in this directory. Exit 0 = all green.
#   bash .claude/hooks/selftest.sh
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fail=0
for f in "$DIR"/*.sh; do bash -n "$f" || { echo "FAIL  bash -n $(basename "$f")"; fail=1; }; done
python3 -m py_compile "$DIR/hebrew-check.py" || { echo "FAIL  py_compile hebrew-check.py"; fail=1; }
echo "hebrew-check:";          python3 "$DIR/hebrew-check.py" --self-test | sed 's/^/  /' || fail=1
echo "pre-tool-bash-guard:";   bash "$DIR/pre-tool-bash-guard.sh" --self-test | sed 's/^/  /' || fail=1
echo "post-edit-design-gate:"; bash "$DIR/post-edit-design-gate.sh" --self-test | sed 's/^/  /' || fail=1
# Hook contract: a blocked command exits 2 with the reason on stderr, nothing on stdout.
out="$(printf '%s' '{"tool_name":"Bash","tool_input":{"command":"git push --force origin main"}}' | bash "$DIR/pre-tool-bash-guard.sh" 2>/dev/null)"; rc=$?
if [ "$rc" -ne 2 ] || [ -n "$out" ]; then echo "FAIL  guard stdin contract (rc=$rc)"; fail=1; else echo "stdin contract: PASS"; fi
echo '{}' | bash "$DIR/hebrew-reminder.sh" | jq -e .hookSpecificOutput.additionalContext >/dev/null || { echo "FAIL  reminder JSON"; fail=1; }
[ "$fail" -eq 0 ] && echo "selftest: ALL PASS"
exit "$fail"
