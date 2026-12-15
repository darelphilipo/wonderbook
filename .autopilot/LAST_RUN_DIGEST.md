# WonderBook Last Run Digest — Run #20
- **Timestamp (UTC):** 2026-12-15T13:35:47.217Z
- **Outcome:** `main` | **Duration:** 182s | **Exit:** 0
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
 M src/i18n/en.json
 M src/styles/app.css
```

## OpenCode Signal / Error Tail
```
    timeout: 120_000,
.gate__error {
  throw new Error('WonderBook root container is missing from index.html');
+  const [creditsError, setCreditsError] = useState(false);
+        if (!response.ok) throw new Error(`Credits ${response.status}`);
+        if (!Array.isArray(data)) throw new Error('Credits format');
+        if (!cancelled) setCreditsError(true);
+                  {creditsError
+                    ? copy.parents.creditsError
+    "creditsError": "Photo credits could not be loaded right now.",
Index: TASKS.md
===================================================================
--- TASKS.md
+++ TASKS.md
@@ -22,8 +22,9 @@
 - [ ] **T13:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode) + expanded Wikipedia CC BY-SA 4.0 & media attribution modal.
 - [ ] **T14b:** Scale content pipeline (`scripts/build-expansion-packs.mjs`) to bundle 300–500 Explorer/Scholar articles across Starter + paid bundled Expansion Packs while keeping total `.aab` size safely under Play Store's 200 MB base limit.
 ## Done
+- [x] **T-FIX0d:** Parents' Corner lists all 12 bundled photo credits (title, author, license) as plain non-clickable text; dual-viewport smoke (32 pass, 54.6s) asserts credits and Back.
 - [x] **T-FIX0e:** *The Honeybee Dance* now sits on the `animals` shelf with its animal badge/medallion; dual-viewport smoke (30 pass, 41.6s) checks it is filtered out of Space and shown in Animals.
 - [x] **T-FIX0c:** Every Explore card and the reader now open on a bundled real Wikimedia photo plate (12 CC0/PD/CC BY/CC BY-SA WebPs + `attribution.json`); dual-viewport smoke 30 pass (~46s), Back asserted.
 - [x] **T-UX1:** Story reader drops the per-story Explorer/Scholar row and follows the grown-up's global level, keeping only `A−/A+`; dual-viewport E2E (30 pass, 41.6s) asserts the tier and Back.
 - [x] **T2:** 56px one-tap Mute switch (persisted, `<html data-sound>`), native-only `@capacitor/haptics@8.0.2` taps, and a root double-tap-to-exit Back guard with a kid-simple hint; E2E 30 pass, 39.3s.
> build · deepseek-v4.1-flash-free
Completed **T-FIX0d** (one small chunk; no Complexity Gate trigger needed).
**What changed**
- `src/components/ParentsGate.tsx`: after the parental gate unlocks, loads bundled `media/articles/attribution.json` locally and renders all 12 photo credits (title, author, license) inside a plain-text `data-parents-credits` section. No anchors, buttons, or tab stops; Kid Mode never renders it.
- `src/i18n/en.json`: added parents' photo-credit strings (all em-dash free, all UI copy centralized).
- `src/styles/app.css`: parchment card layout for credits (single column on phone, two columns on tablet), wrapping long names.
- `e2e/smoke.spec.ts`: dual-viewport test verifies credits stay hidden until gate unlock, all attribution entries match, no clickable elements, no em dashes, no overflow, responsive column behavior, and `page.goBack()` closes Parents' Corner.
- `CONTEXT.md` / `README.md` / `TASKS.md`: synced and moved T-FIX0d to Done.
**Verification**
- `npm run build` + `npm run typecheck`: pass
- `npx playwright test e2e/smoke.spec.ts`: **32 passed, 2 skipped** across phone `390x844` and tablet `1024x768`
Edits left unstaged; no commits or pushes run.
```
