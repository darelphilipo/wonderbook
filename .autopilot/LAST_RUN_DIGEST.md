# WonderBook Last Run Digest — Run #534
- **Timestamp (UTC):** 2026-12-28T13:36:53.468Z
- **Outcome:** `checkpoint` | **Duration:** 238s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** no | **Tokens:** 161 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** fail

## Changed Files
```
M .autopilot/DONE_ARCHIVE.md
 M .autopilot/state.json
 M CONTEXT.md
 M TASKS.md
 M e2e/days-old.spec.ts
 M e2e/design-rules.spec.ts
 M e2e/discovery.spec.ts
 M e2e/explore.spec.ts
 M e2e/helpers.ts
 M e2e/levels.spec.ts
 M e2e/parents.spec.ts
 M e2e/progress.spec.ts
 M e2e/quiz.spec.ts
 M e2e/read-aloud.spec.ts
 M e2e/readers.spec.ts
 M e2e/search.spec.ts
 M e2e/shelf-page.spec.ts
 M e2e/smoke.spec.ts
 M e2e/sound.spec.ts
 M e2e/story.spec.ts
 M e2e/tablet-turn.spec.ts
 M e2e/tablet-wide.spec.ts
 M e2e/themes.spec.ts
 M e2e/trophies.spec.ts
```

## Smoke E2E Failure Tail
```
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-947eb-ck-asks-once-before-leaving-tablet-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  4) [tablet] › e2e/smoke.spec.ts:796:3 › WonderBook app shell › rapid overlay close and reopen keeps Back navigation balanced 
    Error: expect(locator).toBeVisible() failed
    Locator: locator('[data-back-hint]')
    Expected: visible
    Timeout: 5000ms
    Error: element(s) not found
    Call log:
      - Expect "toBeVisible" locator('[data-back-hint]') with timeout 5000ms
      - waiting for locator('[data-back-hint]')
      835 |     );
      836 |     await page.goBack();
    > 837 |     await expect(page.locator('[data-back-hint]')).toBeVisible();
          |                                                    ^
      838 |     await expect(page.locator('html')).not.toHaveAttribute(
      839 |       'data-exit-requested',
      840 |       'true',
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:837:52
    Error Context: test-results/smoke-WonderBook-app-shell-d1b4b-ps-Back-navigation-balanced-tablet/error-context.md
    Retry #1 ───────────────────────────────────────────────────────────────────────────────────────
    Error: expect(locator).toBeVisible() failed
    Locator: locator('[data-back-hint]')
    Expected: visible
    Timeout: 5000ms
    Error: element(s) not found
    Call log:
      - Expect "toBeVisible" locator('[data-back-hint]') with timeout 5000ms
      - waiting for locator('[data-back-hint]')
      835 |     );
      836 |     await page.goBack();
    > 837 |     await expect(page.locator('[data-back-hint]')).toBeVisible();
          |                                                    ^
      838 |     await expect(page.locator('html')).not.toHaveAttribute(
      839 |       'data-exit-requested',
      840 |       'true',
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:837:52
    Error Context: test-results/smoke-WonderBook-app-shell-d1b4b-ps-Back-navigation-balanced-tablet-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-d1b4b-ps-Back-navigation-balanced-tablet-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-d1b4b-ps-Back-navigation-balanced-tablet-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  4 failed
    [phone] › e2e/smoke.spec.ts:719:3 › WonderBook app shell › mute switch flips with one tap and Back asks once before leaving 
    [phone] › e2e/smoke.spec.ts:796:3 › WonderBook app shell › rapid overlay close and reopen keeps Back navigation balanced 
    [tablet] › e2e/smoke.spec.ts:719:3 › WonderBook app shell › mute switch flips with one tap and Back asks once before leaving 
    [tablet] › e2e/smoke.spec.ts:796:3 › WonderBook app shell › rapid overlay close and reopen keeps Back navigation balanced 
  1 skipped
  35 passed (59.2s)
```
