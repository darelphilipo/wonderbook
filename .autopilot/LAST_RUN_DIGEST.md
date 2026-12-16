# WonderBook Last Run Digest — Run #40
- **Timestamp (UTC):** 2026-12-16T05:37:19.490Z
- **Outcome:** `main` | **Duration:** 301s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** , tok
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/explore.spec.ts
 M playwright.config.ts
 M src/components/ExploreShelf.tsx
 M src/styles/explore.css
 M src/styles/shell.css
?? e2e/tablet-wide.spec.ts
```

## OpenCode Signal / Error Tail
```
- **Timeout:** no | **Rate Limited:** no | **Tokens:** n/a
  "consecutive_failures": 0,
  timeout: 30_000,
  expect: { timeout: 5_000 },
    timeout: 120_000,
> build · deepseek-v4.1-flash-free
Done. **T-TABLET1** shipped and verified.
## What changed
**Safe areas (Android 15/16 edge-to-edge)** — `src/styles/shell.css`
- Wrapped `env(safe-area-inset-*)` into `--safe-area-inset-*` custom properties (so tests can simulate a cutout screen).
- Header (phone + tablet), left nav rail, full-screen overlay gutters, modal top bar, scrolling modal body and Back-hint toast now all pad away from the status bar, notch, gesture bar and side cutouts.
**Wide tablet layout**
- `>= 900px`: `.content` is now `width: 100%; max-width: 1320px; margin: 0 auto` (was 1060px left-aligned, leaving dead space).
- Story grid uses `repeat(auto-fill, minmax(260px, 1fr))` → 2 cards at 1024px, 3 at 1280px.
- Story reader gets `panelClassName="overlay__panel--reader"` (`src/components/ExploreShelf.tsx`) rendering a wider 920px sheet on tablets (settings/gate sheets stay 760px).
- Reader hero photo uses `object-position: center 25%` so animal heads are not cropped.
**Tests**
- `playwright.config.ts`: new `tablet-wide` project at `1280x800`, scoped by `testMatch`/`testIgnore` so the rest of the suite keeps its fast phone + tablet matrix.
- New `e2e/tablet-wide.spec.ts`: simulated insets (32/16/28/16) assert header/rail/first+last tab clearance, zero horizontal overflow, >=85% width usage, 3 grid columns, 920px centered reader, head-safe photo crop, and `page.goBack()` closing the story.
- Updated `e2e/explore.spec.ts` tablet reader assertion from <=760 to <=920.
## Verification
- `npm run build` ✅ (includes content validation)
- `npm run typecheck` ✅
- `npx playwright test e2e/tablet-wide.spec.ts e2e/explore.spec.ts` ✅ 26 passed, 2 viewport skips
- `e2e/smoke.spec.ts` ✅ 18 passed
## Docs
- `TASKS.md`: T-TABLET1 moved to **Done**; In Progress/Queue cleaned.
- `CONTEXT.md`: 1 new bullet, still 58 lines.
- `README.md`: reader sheet now 920px on landscape tablets, three-card tablet rows, safe-area padding, wide spec noted.
Edits are left unstaged; no commits or pushes were run.
```
