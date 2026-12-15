# WonderBook Last Run Digest — Run #18
- **Timestamp (UTC):** 2026-12-15T10:06:18.180Z
- **Outcome:** `main` | **Duration:** 580s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/smoke.spec.ts
 M src/components/ExploreShelf.tsx
 M src/content/explore.ts
 M src/styles/app.css
?? public/media/articles/
```

## OpenCode Signal / Error Tail
```
    Error Context: test-results/smoke-WonderBook-app-shell-f8ce6-s-on-its-bundled-real-photo-tablet/error-context.md
    Error: expect(received).toBeGreaterThan(expected)
    Error Context: test-results/smoke-WonderBook-app-shell-f8ce6-s-on-its-bundled-real-photo-tablet-retry1/error-context.md
  2 failed
$ sed -n 190,235p src/styles/app.css; echo ==; grep -n "box-sizing" -A3 src/styles/*.css | head; echo ==; grep -n "shelf-card__photo\|shelf-card__media\|reader__photo" test-results/smoke-WonderBook-app-shell-f8ce6-s-on-its-bundled-real-photo-phone/error-context.md | head -20
→ Read test-results/smoke-WonderBook-app-shell-f8ce6-s-on-its-bundled-real-photo-phone/error-context.md 
+    // Decode each plate in the page so a missing or broken file fails loudly.
  throw new ERR_MODULE_NOT_FOUND(packageName, fileURLToPath(base), null);
Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@playwright/test' imported from /tmp/opencode/shot.mjs
  code: 'ERR_MODULE_NOT_FOUND'
No `.autopilot/regression-failures.md`, no `.autopilot/review-fixes.md`, no `PLAN_RESPONSE.md`, no research file. Queue top task picked; no `In Progress` work to resume.
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/smoke.spec.ts
 M src/components/ExploreShelf.tsx
 M src/content/explore.ts
 M src/styles/app.css
?? public/media/articles/
> build · deepseek-v4.1-flash-free
Completed **T-FIX0c** (real photo hero slots) in one small chunk.
## Step 0 findings
## What shipped
- **12 real, license-checked photographs** in `public/media/articles/` (800×533 WebP, q78, EXIF stripped, 800 KB total) for all Starter stories: blue whale, penguin, axolotl, cheetah, Saturn, Apollo bootprint, Olympus Mons, honeybee, Great Wall, Giza, Petra, Pont du Gard. Sources/authors/licenses recorded in `public/media/articles/attribution.json`; all are CC0 / Public Domain / CC BY / CC BY-SA with zero NC or ND.
- **Cards:** `ExploreShelf` now leads each card with a full-bleed 3:2 photo, `loading="lazy"`, with the 56px favourite star on a frosted backdrop so it stays legible over photos.
- **Reader:** `ArticleReader` opens on a 16:9 hero plate (capped at 220px) with the colour-coded category badge over it, then title/hook; the existing `useOverlayHistory` Back close, panel focus and `scrollTop = 0` behavior still hold.
- `articlePhotoSrc()` resolves bundled paths through `BASE_URL` (works on GitHub Pages and Capacitor) with an optional `photo` override ready for T14a packs. Nothing is fetched at runtime.
## Verification
- `npm run build` ✅ (tsc + vite)
- `npm run typecheck` ✅
- `npx playwright test e2e/smoke.spec.ts` ✅ **30 passed, 2 skipped (~46s)** on both phone (390×844) and tablet (1024×768), including new assertions that every card points at its own local `.webp`, every plate decodes, the card crop stays 3:2, the reader hero loads above the title, and `page.goBack()` closes the photo reader.
## Docs / backlog
- `CONTEXT.md` +1 bullet (39 lines), `README.md` Explore bullet updated.
- `TASKS.md`: T-FIX0c moved to **Done**; added **T-FIX0d** (surface photo credits in Parents' Corner per CC BY-SA) and **T-FIX0e** (honeybee story is miscategorised under Space).
- No `git commit`/`git push`, no workflow, `RUN_LOG.md` or `state.json` edits.
```
