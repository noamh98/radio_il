# CLAUDE.md

radio_il — a personal Hebrew-RTL web app for Android: Israeli live radio, later free-to-air TV.
Vite + React + TypeScript + Tailwind. No server. Plan: `docs/plans/radio-il-v1.md`.

## Commands

```bash
npm install
npm run dev       # http://localhost:5173
npm run verify    # lint + typecheck + tests + build — must pass before every commit
```

## Rules

- No server and no proxy. The phone connects directly to the broadcaster's stream.
- Only `https` stream URLs. The schema test blocks `http`.
- Never bypass DRM, a token or a geo-block.
- Station data lives in `src/data/*.json`. Validate through `src/data/stations.schema.ts`.
- Hebrew RTL UI, English code. Logical properties only (`ms-`, `me-`, `text-end`). Numbers and URLs get `dir="ltr"`.
- No red. Failure and warning are amber. Success is emerald.
- Touch targets: 44px minimum, 52px for a primary button.
- Chat replies to the owner: Hebrew, short sentences, one step per instruction.
