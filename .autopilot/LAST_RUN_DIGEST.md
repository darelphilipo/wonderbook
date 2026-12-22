# WonderBook Last Run Digest — Run #256
- **Timestamp (UTC):** 2026-12-22T00:05:12.989Z
- **Outcome:** `checkpoint` | **Duration:** 158s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** no | **Tokens:** 83 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** fail

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M TASKS.md
 M scripts/build-story-files.mjs
 M scripts/test-build-story-files.mjs
?? public/packs/starter/search.json
```

## Smoke E2E Failure Tail
```
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-e86e0-closes-it-with-Android-Back-phone-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-e86e0-closes-it-with-Android-Back-phone-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  2) [tablet] › e2e/smoke.spec.ts:155:3 › WonderBook app shell › reads the discovery story and closes it with Android Back 
    Error: expect(locator).toBeVisible() failed
    Locator: getByRole('dialog', { name: 'Velociraptor' }).getByText('Velociraptor was about 1.5 to 2 meters long.')
    Expected: visible
    Timeout: 5000ms
    Error: element(s) not found
    Call log:
      - Expect "toBeVisible" getByRole('dialog', { name: 'Velociraptor' }).getByText('Velociraptor was about 1.5 to 2 meters long.') with timeout 5000ms
      - waiting for getByRole('dialog', { name: 'Velociraptor' }).getByText('Velociraptor was about 1.5 to 2 meters long.')
      175 |     expect(discoveryBackdrop.background).toBe('rgba(0, 0, 0, 0)');
      176 |     expect(discoveryBackdrop.backdropFilter).toBe('none');
    > 177 |     await expect(dialog.getByText(todaysDiscovery().facts[0])).toBeVisible();
          |                                                                ^
      178 |
      179 |     await page.goBack();
      180 |     await expect(dialog).toBeHidden();
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:177:64
    Error Context: test-results/smoke-WonderBook-app-shell-e86e0-closes-it-with-Android-Back-tablet/error-context.md
    Retry #1 ───────────────────────────────────────────────────────────────────────────────────────
    Error: expect(locator).toBeVisible() failed
    Locator: getByRole('dialog', { name: 'Velociraptor' }).getByText('Velociraptor was about 1.5 to 2 meters long.')
    Expected: visible
    Timeout: 5000ms
    Error: element(s) not found
    Call log:
      - Expect "toBeVisible" getByRole('dialog', { name: 'Velociraptor' }).getByText('Velociraptor was about 1.5 to 2 meters long.') with timeout 5000ms
      - waiting for getByRole('dialog', { name: 'Velociraptor' }).getByText('Velociraptor was about 1.5 to 2 meters long.')
      175 |     expect(discoveryBackdrop.background).toBe('rgba(0, 0, 0, 0)');
      176 |     expect(discoveryBackdrop.backdropFilter).toBe('none');
    > 177 |     await expect(dialog.getByText(todaysDiscovery().facts[0])).toBeVisible();
          |                                                                ^
      178 |
      179 |     await page.goBack();
      180 |     await expect(dialog).toBeHidden();
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:177:64
    Error Context: test-results/smoke-WonderBook-app-shell-e86e0-closes-it-with-Android-Back-tablet-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-e86e0-closes-it-with-Android-Back-tablet-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-e86e0-closes-it-with-Android-Back-tablet-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  2 failed
    [phone] › e2e/smoke.spec.ts:155:3 › WonderBook app shell › reads the discovery story and closes it with Android Back 
    [tablet] › e2e/smoke.spec.ts:155:3 › WonderBook app shell › reads the discovery story and closes it with Android Back 
  30 passed (44.9s)
```
