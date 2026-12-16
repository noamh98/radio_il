# Copilot instructions

Read `AGENTS.md` at the repository root: it is the single source of truth for commands, architecture
and rules. Read `HANDOFF.md` for the current state and `docs/MAP.md` for task → files.

Rules that bite most often: no server or proxy; `https` streams only; no red (trouble is amber);
logical CSS properties only (RTL); design tokens from `src/index.css`, never hex in components;
`npm run verify` must pass; every message to the owner is Hebrew.
