# WonderBook Last Run Digest — Run #8
- **Timestamp (UTC):** 2026-12-14T19:53:01.151Z
- **Outcome:** `main` | **Duration:** 207s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/smoke.spec.ts
 M src/App.tsx
 M src/i18n/en.json
 M src/styles/app.css
?? src/components/ParentSetup.tsx
?? src/storage/
```

## OpenCode Signal / Error Tail
```
    4. `@capacitor-community/sqlite` ≥ 7.0.1 (warns “pending T1b-3” while absent, hard-fails once installed below 7.0.1)
                aria-describedby={wrongAttempt ? 'parents-error' : undefined}
                <p className="gate__error" id="parents-error" role="alert">
  timeout: 30_000,
  expect: { timeout: 5_000 },
    timeout: 120_000,
  throw new Error('WonderBook root container is missing from index.html');
When Autopilot hits a complex task (or 2 failed regression attempts), it opens a **`needs-human-plan`** issue and pauses:
npx playwright screenshot --viewport-size=390,844 --wait-for-timeout=1200 "http://127.0.0.1:4173/?setup=1" /tmp/setup-phone.png >/dev/null 2>&1
npx playwright screenshot --viewport-size=1024,768 --wait-for-timeout=1200 "http://127.0.0.1:4173/?setup=1" /tmp/setup-tablet.png >/dev/null 2>&1
 - **Compliance Guard (T1b-4):** `npm run verify:android` (`scripts/verify-android-compliance.mjs`) statically asserts SDK 36, `AD_ID` `tools:node="remove"`, `jniLibs.useLegacyPackaging = false`, AGP `>= 8.5.1`, and `@capacitor-community/sqlite >= 7.0.1` (warns, not fails, until T1b-3 installs it); no Gradle/SDK needed.
**Step 0 audit:** No `.autopilot/regression-failures.md`, no `.autopilot/review-fixes.md`, no `PLAN_RESPONSE.md`, no `.autopilot/research/`. `In Progress` was empty. Queue head `T1b-3` (and `T2` via `@capacitor/haptics`) would add a new Capacitor native plugin → Complexity Gate, so I split `T3` and took the small pure-web chunk **T3a**.
 README.md          |   1 +
 TASKS.md           |   3 +-
 e2e/smoke.spec.ts  |  87 ++++++++++++++++++++++++
 src/App.tsx        |  31 +++++++++
 src/i18n/en.json   |  20 ++++++
 src/styles/app.css | 191 +++++++++++++++++++++++++++++++++++++++++++++++++++++
 7 files changed, 333 insertions(+), 1 deletion(-)
> build · deepseek-v4.1-flash-free
$ pgrep -af "vite|playwright" | grep -v pgrep || true; echo "clean-check-done"
clean-check-done
**Run complete — T3a shipped (left unstaged for CI Verify).**
**Implemented — First-launch Parent Setup**
- `src/storage/preferences.ts` (new): versioned, guarded local storage (`wonderbook.preferences.v1`) for reading level + `setupComplete`, ready for the later SQLite migration (T4).
- `src/components/ParentSetup.tsx` (new): warm Storybook card with Explorer (6–8) / Scholar (9–12) radio cards using jewel medallions, parent-facing trust note (permitted on T3 setup), and a single *Hand to Kid* CTA — zero purchases, links, or account prompts.
- `src/App.tsx`: shows setup instead of the tab shell on first launch; persists the choice and enters Kid Mode.
- `src/i18n/en.json` + `src/styles/app.css`: all copy in i18n; phone stacks choices, tablet (≥900px) lays them side-by-side; 56px+ touch targets and tactile press states.
- TASKS.md split `T3` into this done `T3a` and queued `T3b` (font size, re-open from Parents' Corner, gated purchase CTAs). `CONTEXT.md` (+1 bullet) and `README.md` (`What WonderBook Does`) synced.
**Verification**
- `npm run typecheck` ✔
- `npm run build` ✔
- `npx playwright test e2e/smoke.spec.ts` ✔ — 16 passed, 2 viewport-skipped, 25.5s; new dual-viewport test covers setup gating, tablet side-by-side vs phone stacked layout, 56px CTA, *Hand to Kid* hand-off, and persistence across reload.
- Visually checked phone (390×844) and tablet (1024×768) screenshots.
**Not committed/pushed** per AGENTS.md.
```
