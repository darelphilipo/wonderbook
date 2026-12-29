# WonderBook Last Run Digest — Run #578
- **Timestamp (UTC):** 2026-12-29T13:55:20.675Z
- **Outcome:** `checkpoint` | **Duration:** 1321s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 161 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** fail

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M DESIGN_SYSTEM.md
 M e2e/bars.spec.ts
 M e2e/design-rules.spec.ts
 M e2e/discovery.spec.ts
 M e2e/explore.spec.ts
 M e2e/helpers.ts
 M e2e/parents.spec.ts
 M e2e/readers.spec.ts
 M e2e/smoke.spec.ts
 M e2e/story.spec.ts
 M e2e/tablet-turn.spec.ts
 M e2e/tablet-wide.spec.ts
 M e2e/trophies.spec.ts
 M scripts/app-pictures.mjs
 M src/App.tsx
 D src/components/AppHeader.tsx
 M src/platform/systemBars.ts
 M src/styles/explore.css
 M src/styles/notebook.css
 M src/styles/reader-tablet.css
 M src/styles/readers.css
 M src/styles/shelf-page.css
 M src/styles/shell.css
```

## Smoke E2E Failure Tail
```
      409 |     const softBrassDeep = await computedToken(page, '--sound-brass-dark');
    > 410 |     expect(fill).toContain(softBrass);
          |                  ^
      411 |     expect(fill).toContain(softBrassDeep);
      412 |     expect(fill).not.toContain(await computedToken(page, '--gold-btn-light'));
      413 |
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:410:18
    Error Context: test-results/smoke-WonderBook-app-shell-37f5d-peaker-icon-on-calmer-brass-phone-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-37f5d-peaker-icon-on-calmer-brass-phone-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-37f5d-peaker-icon-on-calmer-brass-phone-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  3) [tablet] › e2e/smoke.spec.ts:395:3 › WonderBook app shell › sound-on button uses a dark speaker icon on calmer brass 
    Error: expect(received).toContain(expected) // indexOf
    Expected substring: "rgb(180, 193, 234)"
    Received string:    "none"
      408 |     const softBrass = await computedToken(page, '--sound-brass-light');
      409 |     const softBrassDeep = await computedToken(page, '--sound-brass-dark');
    > 410 |     expect(fill).toContain(softBrass);
          |                  ^
      411 |     expect(fill).toContain(softBrassDeep);
      412 |     expect(fill).not.toContain(await computedToken(page, '--gold-btn-light'));
      413 |
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:410:18
    Error Context: test-results/smoke-WonderBook-app-shell-37f5d-peaker-icon-on-calmer-brass-tablet/error-context.md
    Retry #1 ───────────────────────────────────────────────────────────────────────────────────────
    Error: expect(received).toContain(expected) // indexOf
    Expected substring: "rgb(180, 193, 234)"
    Received string:    "none"
      408 |     const softBrass = await computedToken(page, '--sound-brass-light');
      409 |     const softBrassDeep = await computedToken(page, '--sound-brass-dark');
    > 410 |     expect(fill).toContain(softBrass);
          |                  ^
      411 |     expect(fill).toContain(softBrassDeep);
      412 |     expect(fill).not.toContain(await computedToken(page, '--gold-btn-light'));
      413 |
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:410:18
    Error Context: test-results/smoke-WonderBook-app-shell-37f5d-peaker-icon-on-calmer-brass-tablet-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-37f5d-peaker-icon-on-calmer-brass-tablet-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-37f5d-peaker-icon-on-calmer-brass-tablet-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  3 failed
    [phone] › e2e/smoke.spec.ts:117:3 › WonderBook app shell › repaints the fixed bars after each tab switch without moving layout, focus or scroll 
    [phone] › e2e/smoke.spec.ts:395:3 › WonderBook app shell › sound-on button uses a dark speaker icon on calmer brass 
    [tablet] › e2e/smoke.spec.ts:395:3 › WonderBook app shell › sound-on button uses a dark speaker icon on calmer brass 
  1 skipped
  36 passed (1.2m)
```

## OpenCode Signal / Error Tail
```
  await p.waitForTimeout(250);
  await p.waitForTimeout(150);
await page.waitForTimeout(300);
  await p.waitForTimeout(200);
    await p.waitForTimeout(200);
    await p.waitForTimeout(150);
  await page.waitForTimeout(100);
await page0.waitForTimeout(250);
  await p.waitForTimeout(120);
  await p.waitForTimeout(80);
await page.waitForTimeout(50);
Error: http://127.0.0.1:4173 is already used, make sure that nothing is running on the port/url or set reuseExistingServer:true in config.webServer.
+
   // Check local progress for uncelebrated earned badges and levels without
   // blocking the current screen or saving badge dates yet. A newer check
   // cancels an older in-flight one.
   const refreshCelebrations = useCallback(() => {
> build · deepseek-v4.1-flash-free
$ npx playwright test e2e/tablet-wide.spec.ts e2e/tablet-turn.spec.ts --trace off 2>&1 | tail -100
$ npm run typecheck 2>&1 | tail -20
> wonderbook@0.1.0 typecheck
> tsc --noEmit
$ echo "CI=$CI"; ps aux | grep -E "vite|playwright" | grep -v grep | head -20; cat /tmp/opencode/vite.pid /tmp/opencode/vite-head.pid 2>/dev/null
CI=true
runner     11370  0.0  0.0   2916  2080 ?        S    13:42   0:00 sh -c vite --port 4173 --strictPort --host 127.0.0.1
runner     11371  3.2  1.2 22483420 210240 ?     Sl   13:42   0:21 node /home/runner/work/wonderbook/wonderbook/node_modules/.bin/vite --port 4173 --strictPort --host 127.0.0.1
runner     13764  0.0  0.0   8100  2116 ?        S    13:46   0:00 /bin/bash -c git worktree add /tmp/opencode/wb-head HEAD >/tmp/opencode/worktree.log 2>&1 && ln -s /home/runner/work/wonderbook/wonderbook/node_modules /tmp/opencode/wb-head/node_modules && (cd /tmp/opencode/wb-head && npm run dev -- --port 4174 --strictPort --host 127.0.0.1 >/tmp/opencode/vite-head.log 2>&1 & echo $! > /tmp/opencode/vite-head.pid); sleep 3; curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4174/
runner     13777  0.0  0.0   2916  2076 ?        S    13:46   0:00 sh -c vite --port 4174 --strictPort --host 127.0.0.1
runner     13778  1.0  1.0 22443096 177832 ?     Sl   13:46   0:04 node /tmp/opencode/wb-head/node_modules/.bin/vite --port 4174 --strictPort --host 127.0.0.1
11356
13764
$ kill 11356 11370 11371 13764 13777 13778 2>/dev/null || true; sleep 1; git worktree remove --force /tmp/opencode/wb-head 2>/dev/null || true; ps aux | grep -E "vite" | grep -v grep | head
(no output, exit code 0)
```
