---
name: radio-il-design
description: Use when writing or restyling UI in src/pages or src/components — colours, RTL, icons, touch targets, Hebrew copy, screenshots ("עיצוב", "מסך", "צבע", "כפתור").
---

# Design rules and how to check them

- Tokens (`src/index.css` `@theme`): `ground`, `surface`, `surface-raised`, `line`, `line-soft`,
  `line-strong`, `ink`, `muted`, `accent`, `on-accent`, `live*` (emerald), `warn*` (amber). Never hex in a
  component; station badge colours come from the data.
- No red anywhere. Trouble/failed/reconnecting = amber; playing/live = emerald. Errors = `Alert` inline.
- RTL: `ms-/me-/ps-/pe-`, `start/end`, `text-start/end`. Numbers, versions, URLs: `dir="ltr"`.
  "Back" = `BackIcon` (points right). The `post-edit-design-gate.sh` hook flags hex, red and left/right.
- Touch: ≥44px; primary buttons 52px (`min-h-13`). Icon-only buttons need a Hebrew `aria-label`.
- Copy: short Hebrew, one idea per sentence, no English visible to the user.
- Approved mockup (claude.ai artifact "רדיו ישראלי — מוקאפ"): dark ground, one cyan accent, coloured
  square badges, mini player at the bottom.

## Screenshot recipe (Playwright is preinstalled; chromium.launch() needs no options)
```js
const { chromium } = require('playwright')
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 360, height: 780 } })   // and 390x844
await p.route(u => u.hostname !== 'localhost', r => r.abort().catch(() => {}))
await p.goto('http://localhost:4173/#/')            // after: npm run build && npx vite preview --port 4173
await p.screenshot({ path: '<scratchpad>/home-360.png' })
console.log(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
```
Stop the preview server by process group when done. Never commit screenshots.
