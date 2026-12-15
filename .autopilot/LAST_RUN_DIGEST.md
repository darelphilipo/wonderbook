# WonderBook Last Run Digest — Run #21
- **Timestamp (UTC):** 2026-12-15T14:41:39.932Z
- **Outcome:** `main` | **Duration:** 539s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/smoke.spec.ts
 M src/components/ParentsGate.tsx
 M src/hooks/useOverlayHistory.ts
 M src/i18n/en.json
```

## OpenCode Signal / Error Tail
```
  throw new Error('WonderBook root container is missing from index.html');
+  const [creditsError, setCreditsError] = useState(false);
+        if (!response.ok) throw new Error(`Credits ${response.status}`);
+        if (!Array.isArray(data)) throw new Error('Credits format');
+        if (!cancelled) setCreditsError(true);
+                  {creditsError
+                    ? copy.parents.creditsError
+    "creditsError": "Photo credits could not be loaded right now.",
✗ Edit e2e/smoke.spec.ts failed
Error: Found 3 matches for oldString, but expected exactly one. Add more surrounding context to make oldString unique, or set replaceAll to true to replace every occurrence.
 M e2e/smoke.spec.ts
 M src/components/ParentsGate.tsx
 M src/hooks/useOverlayHistory.ts
 M src/i18n/en.json
 CONTEXT.md                     |  1 +
 README.md                      |  2 +-
 TASKS.md                       |  2 +-
 e2e/smoke.spec.ts              | 51 ++++++++++++++++++++++++++++++++++--------
 src/components/ParentsGate.tsx |  8 ++++---
 src/hooks/useOverlayHistory.ts | 21 +++++++++++------
 src/i18n/en.json               |  2 +-
 7 files changed, 65 insertions(+), 22 deletions(-)
> build · deepseek-v4.1-flash-free
Completed **T-FIX1** cleanly (no Complexity Gate trigger; 4 core app files plus tests/docs).
**Changes**
- `src/components/ParentsGate.tsx`: parental gate now asks two-digit × single-digit multiplication (`12–19 × 3–8`) instead of single-digit addition.
- `src/i18n/en.json`: updated gate question copy to `What is {a} × {b}?`.
- `src/hooks/useOverlayHistory.ts`: replaced the simple overlay counter with a module-level overlay ID stack. Only the topmost overlay closes on Back, and programmatic Backs from child overlays no longer dismiss lower overlays.
- `e2e/smoke.spec.ts`: updated gate solving to multiplication with factor-range checks, added a nested-overlay test (`DiscoveryStory` + `Parents' Corner`) asserting `page.goBack()` closes one level at a time on phone and tablet.
- `CONTEXT.md`, `README.md`, `TASKS.md`: synced notes and moved T-FIX1 to Done.
**Verification**
- `npm run build`: pass
- `npm run typecheck`: pass
- `npx playwright test e2e/smoke.spec.ts`: **34 passed, 2 skipped** (45.8s) across phone `390x844` and tablet `1024x768`
Edits left unstaged; no commits or pushes run.
```
