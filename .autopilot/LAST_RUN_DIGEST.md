# WonderBook Last Run Digest — Run #27
- **Timestamp (UTC):** 2026-12-15T17:43:54.544Z
- **Outcome:** `main` | **Duration:** 218s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M TASKS.md
 M e2e/explore.spec.ts
 M e2e/parents.spec.ts
 M src/components/DiscoveryStory.tsx
 M src/components/ExploreShelf.tsx
 M src/components/ParentsGate.tsx
 M src/i18n/en.json
 M src/styles/shell.css
?? src/components/OverlayChrome.tsx
```

## OpenCode Signal / Error Tail
```
✗ Read PLAN_RESPONSE.md failed
Error: File not found: /home/runner/work/wonderbook/wonderbook/PLAN_RESPONSE.md
✗ Read .autopilot/review-fixes.md failed
Error: File not found: /home/runner/work/wonderbook/wonderbook/.autopilot/review-fixes.md
✗ Read .autopilot/regression-failures.md failed
Error: File not found: /home/runner/work/wonderbook/wonderbook/.autopilot/regression-failures.md
    feat(ux-vet): split prep + 3 fresh-IP retry jobs on rate limit
- `.autopilot/regression-failures.md`, `.autopilot/review-fixes.md`, `PLAN_RESPONSE.md`: **none present** (no Priority #0 work).
T-FIX3 was oversized (>5 core files), so I split it in `TASKS.md` into `T-FIX3a` / `T-FIX3b` / `T-FIX3c` and implemented only **T-FIX3a (overlay close chrome)**. No schema, no native plugin, no 2x failure, so no `PLAN_REQUEST.md` needed.
 M src/components/ParentsGate.tsx
 M src/i18n/en.json
 M src/styles/shell.css
?? src/components/OverlayChrome.tsx
> build · deepseek-v4.1-flash-free
Done. Summary of this run:
## Step 0 — Priority audit
- `.autopilot/research/`: empty, so no pre-flight tweaks to apply.
- Last 5 commits show T-FIX2a-2 landed and CI telemetry no-ops; no `In Progress` task.
## Step 1 — Chunk selection + Complexity Gate
## Step 2 — Implementation (phone + tablet)
- **New** `src/components/OverlayChrome.tsx`: shared `OverlayCloseButton` (56px, sticky top-right X, `aria-label="Close"`, `data-overlay-close`) and `dismissOnBackdrop()` which closes only on a pointer-down that lands on the dim backdrop (a drag ending there never closes a story).
- `DiscoveryStory`, `ArticleReader`, `ParentsGate` now use both; panel focus, `scrollTop = 0`, Escape and `useOverlayHistory` Back behaviour are unchanged, and the X stays visible while a long story scrolls.
- `shell.css`: sticky `.overlay__close` styles (tactile shadow, active press, gold focus ring) and `padding-right: 48px` on `.story__head` so the discovery title never sits under the X.
- `src/i18n/en.json`: added `app.closeOverlay` ("Close"), no em dashes.
- Tests: new dual-viewport test in `e2e/explore.spec.ts` (X is 56px and corner-pinned, X closes, backdrop tap closes, X stays put after scrolling the reader) and in `e2e/parents.spec.ts` (gate X closes and refocuses the trigger, backdrop tap closes without unlocking).
## Step 3 — Verification
- `npm run build`: pass
- `npm run typecheck`: pass
- `npx playwright test e2e/explore.spec.ts e2e/parents.spec.ts`: **24 passed, 2 viewport skips**
- `npx playwright test e2e/smoke.spec.ts` (shared dialogs touched): **14 passed**
## Steps 4–6 — Close-out
`TASKS.md`: T-FIX3a moved to **Done** (one-line summary), T-FIX3b/T-FIX3c remain in Queue. `CONTEXT.md`: one new bullet, file still 45 lines. `README.md` unchanged (polish, not a new feature). Nothing committed or pushed — edits are left unstaged for CI.
```
