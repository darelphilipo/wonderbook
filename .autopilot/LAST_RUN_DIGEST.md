# WonderBook Last Run Digest — Run #58
- **Timestamp (UTC):** 2026-12-16T16:03:43.691Z
- **Outcome:** `checkpoint` | **Duration:** 92s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** no | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** fail

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/parents.spec.ts
 M src/components/ParentsGate.tsx
?? src/storage/gate.ts
```

## Smoke E2E Failure Tail
```
    Received:    13
      241 |     expect(Number(numbers![1])).toBeLessThanOrEqual(19);
      242 |     expect(Number(numbers![2])).toBeGreaterThanOrEqual(3);
    > 243 |     expect(Number(numbers![2])).toBeLessThanOrEqual(8);
          |                                 ^
      244 |     await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
      245 |     await dialog
      246 |       .getByRole('button', { name: copy.parents.submit })
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:243:33
    Error Context: test-results/smoke-WonderBook-app-shell-d2553-nd-closes-with-Android-Back-phone-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-d2553-nd-closes-with-Android-Back-phone-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-d2553-nd-closes-with-Android-Back-phone-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  2) [tablet] › e2e/smoke.spec.ts:207:3 › WonderBook app shell › parents corner is gated and closes with Android Back 
    Error: expect(received).toBeLessThanOrEqual(expected)
    Expected: <= 19
    Received:    23
      239 |     // Two-digit x single-digit multiplication, harder than simple addition.
      240 |     expect(Number(numbers![1])).toBeGreaterThanOrEqual(12);
    > 241 |     expect(Number(numbers![1])).toBeLessThanOrEqual(19);
          |                                 ^
      242 |     expect(Number(numbers![2])).toBeGreaterThanOrEqual(3);
      243 |     expect(Number(numbers![2])).toBeLessThanOrEqual(8);
      244 |     await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:241:33
    Error Context: test-results/smoke-WonderBook-app-shell-d2553-nd-closes-with-Android-Back-tablet/error-context.md
    Retry #1 ───────────────────────────────────────────────────────────────────────────────────────
    Error: expect(received).toBeLessThanOrEqual(expected)
    Expected: <= 8
    Received:    12
      241 |     expect(Number(numbers![1])).toBeLessThanOrEqual(19);
      242 |     expect(Number(numbers![2])).toBeGreaterThanOrEqual(3);
    > 243 |     expect(Number(numbers![2])).toBeLessThanOrEqual(8);
          |                                 ^
      244 |     await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
      245 |     await dialog
      246 |       .getByRole('button', { name: copy.parents.submit })
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:243:33
    Error Context: test-results/smoke-WonderBook-app-shell-d2553-nd-closes-with-Android-Back-tablet-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-d2553-nd-closes-with-Android-Back-tablet-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-d2553-nd-closes-with-Android-Back-tablet-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  2 failed
    [phone] › e2e/smoke.spec.ts:207:3 › WonderBook app shell › parents corner is gated and closes with Android Back 
    [tablet] › e2e/smoke.spec.ts:207:3 › WonderBook app shell › parents corner is gated and closes with Android Back 
  18 passed (24.5s)
```
