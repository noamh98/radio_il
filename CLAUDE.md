# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Claude Code only

- Read `HANDOFF.md` first in every session; add a dated line to its Session Log after a change that
  affects structure, rules or data.
- `.claude/settings.json` registers two hooks: `hebrew-reminder.sh` (adds the Hebrew-only rule to every
  prompt) and `hebrew-check.py` (sends a reply back once when most of its prose is not Hebrew). Interim
  notes count too: write every message to the owner in Hebrew.
- The dev container blocks broadcaster hosts. Never claim a stream plays: ask the owner to run the
  matching set on `#/check` and send the report.
