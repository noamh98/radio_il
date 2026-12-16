#!/usr/bin/env bash
# UserPromptSubmit hook: reminds Claude on every prompt that replies to the owner are in Hebrew only.
set -euo pipefail
cat >/dev/null # the prompt payload is not needed
cat <<'JSON'
{"hookSpecificOutput":{"hookEventName":"UserPromptSubmit","additionalContext":"כלל קבוע של הבעלים: כתוב את כל התשובות אליו בעברית בלבד, לפי ASD-STE100: משפטים קצרים, צעד אחד בכל הוראה, מונח אחד לכל משמעות, אזהרה לפני הצעד. קוד, פקודות, שמות קבצים וכתובות נשארים כמו שהם. The owner's standing rule: every reply to the owner is in Hebrew only."}}
JSON
