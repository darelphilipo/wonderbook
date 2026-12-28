# WonderBook Last Run Digest — Run #536
- **Timestamp (UTC):** 2026-12-28T14:30:20.072Z
- **Outcome:** `checkpoint` | **Duration:** 763s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** no | **Tokens:** 161 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** fail

## Changed Files
```
M .autopilot/DONE_ARCHIVE.md
 M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/design-rules.spec.ts
 M e2e/discovery.spec.ts
 M e2e/explore.spec.ts
 M e2e/parents.spec.ts
 M e2e/picks.spec.ts
 M e2e/profiles.spec.ts
 M e2e/progress.spec.ts
 M e2e/search.spec.ts
 M e2e/shelf-page.spec.ts
 M e2e/smoke.spec.ts
 M e2e/sound.spec.ts
 M e2e/story.spec.ts
 M e2e/tablet-wide.spec.ts
 M src/components/ExploreShelf.tsx
```

## Smoke E2E Failure Tail
```
      140 |       return window.scrollY;
      141 |     });
    > 142 |     expect(scrolledTo).toBeGreaterThan(0);
          |                        ^
      143 |
      144 |     // Watch both bars so a quick first flip plus the 250ms flip are both seen.
      145 |     await page.evaluate(() => {
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:142:24
    Error Context: test-results/smoke-WonderBook-app-shell-c85b8-ving-layout-focus-or-scroll-phone-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-c85b8-ving-layout-focus-or-scroll-phone-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-c85b8-ving-layout-focus-or-scroll-phone-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  2) [tablet] › e2e/smoke.spec.ts:114:3 › WonderBook app shell › repaints both bars after each tab switch without moving layout, focus or scroll 
    Error: expect(received).toBeGreaterThan(expected)
    Expected: > 0
    Received:   0
      140 |       return window.scrollY;
      141 |     });
    > 142 |     expect(scrolledTo).toBeGreaterThan(0);
          |                        ^
      143 |
      144 |     // Watch both bars so a quick first flip plus the 250ms flip are both seen.
      145 |     await page.evaluate(() => {
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:142:24
    Error Context: test-results/smoke-WonderBook-app-shell-c85b8-ving-layout-focus-or-scroll-tablet/error-context.md
    Retry #1 ───────────────────────────────────────────────────────────────────────────────────────
    Error: expect(received).toBeGreaterThan(expected)
    Expected: > 0
    Received:   0
      140 |       return window.scrollY;
      141 |     });
    > 142 |     expect(scrolledTo).toBeGreaterThan(0);
          |                        ^
      143 |
      144 |     // Watch both bars so a quick first flip plus the 250ms flip are both seen.
      145 |     await page.evaluate(() => {
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:142:24
    Error Context: test-results/smoke-WonderBook-app-shell-c85b8-ving-layout-focus-or-scroll-tablet-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-c85b8-ving-layout-focus-or-scroll-tablet-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-c85b8-ving-layout-focus-or-scroll-tablet-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  2 failed
    [phone] › e2e/smoke.spec.ts:114:3 › WonderBook app shell › repaints both bars after each tab switch without moving layout, focus or scroll 
    [tablet] › e2e/smoke.spec.ts:114:3 › WonderBook app shell › repaints both bars after each tab switch without moving layout, focus or scroll 
  1 skipped
  37 passed (42.3s)
```
