# WonderBook Last Run Digest — Run #6
- **Timestamp (UTC):** 2026-12-14T19:00:06.616Z
- **Outcome:** `main` | **Duration:** 269s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/smoke.spec.ts
 M package-lock.json
 M package.json
 M src/App.tsx
 M src/components/TabBar.tsx
 M src/components/TabIcon.tsx
 M src/i18n/en.json
 M src/styles/app.css
 M src/styles/theme.css
?? public/media/
?? src/components/DiscoveryStory.tsx
?? src/styles/tokens.css
```

## OpenCode Signal / Error Tail
```
            if [ "$BUILD_STATUS" != "fail" ] && [ "$E2E_STATUS" != "fail" ] && [ "$RUN_TIMED_OUT" = "no" ]; then
  timeout: 30_000,
  expect: { timeout: 5_000 },
    timeout: 120_000,
  throw new Error('WonderBook root container is missing from index.html');
ModuleNotFoundError: No module named 'PIL'
$ mkdir -p public/media/discovery && curl -sL --max-time 60 "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/The_Blue_Marble_%28remastered%29.jpg/960px-The_Blue_Marble_%28remastered%29.jpg" -o /tmp/blue-marble.jpg && node -e "const sharp=require('sharp'); sharp('/tmp/blue-marble.jpg').resize({width:800,height:800,fit:'cover',position:'centre'}).webp({quality:78}).toFile('public/media/discovery/blue-marble.webp').then(i=>console.log(i)).catch(e=>{console.error(e);process.exit(1)})" && ls -lh public/media/discovery/blue-marble.webp && file public/media/discovery/blue-marble.webp
e2e/smoke.spec.ts(88,28): error TS2339: Property 'storyTitle' does not exist on type '{ eyebrow: string; title: string; hook: string; cta: string; photoAlt: string; factsLabel: string; facts: string[]; storyIntro: string; storyBody: string; close: string; }'.
src/components/DiscoveryStory.tsx(59,31): error TS2339: Property 'storyTitle' does not exist on type '{ eyebrow: string; title: string; hook: string; cta: string; photoAlt: string; factsLabel: string; facts: string[]; storyIntro: string; storyBody: string; close: string; }'.
   await p.waitForTimeout(200);
## Known Roadblocks & Gotchas
- **Closed Testing Gate:** Personal Play Console accounts need 12+ active testers opted in for 14 consecutive days before Production/Open Testing—upload first signed `.aab` right after `T5 + T14a + T11`.
- **Billing Testing:** Play Billing `>= 8.0` cannot be verified in debug builds or emulators—test via signed `.aab` on Play Console Internal Testing with License Testers.
- **Offline TTS & Audio:** Handle missing offline Android TTS voice packs gracefully and verify `.ogg` Opus playback on real Android WebView.
---smoke duration summary---
[15/16] [tablet] › e2e/smoke.spec.ts:161:3 › WonderBook app shell › parents corner is gated and closes with Android Back
[16/16] [tablet] › e2e/smoke.spec.ts:206:3 › WonderBook app shell › loads with zero third-party network requests
  2 skipped
  14 passed (17.3s)
> build · deepseek-v4.1-flash-free
Implemented **T2b** — applied the Encyclopedia 2000 × NatGeo Kids design system to the 4-tab shell.
### What changed
- **Design tokens:** Added `src/styles/tokens.css` with Storybook Library parchment/walnut/brass tokens, jewel-tone accents, tactile radii/touch sizing, and Deep Space theme tokens.
- **Storybook header & tactile controls:** Rich walnut/brass top bar with brass medallion emblem, low-contrast Parents lock, and `.wb-btn` 3D press states with 56px+ targets.
- **Jewel-toned medallions:** Added local `@phosphor-icons/react` (`weight="duotone"`) icons wrapped in glossy `.wb-medallion` tab buttons for `Explore`, `Sound Lab`, `Top 10`, and `Field Notebook`.
- **Today's Discovery hero:** Added a framed circular NASA Public Domain Earth photo (`public/media/discovery/blue-marble.webp`, 800×800 WebP q78, attribution in `attribution.json`) with a curiosity hook and **Read Story** CTA.
- **Back-aware story overlay:** `DiscoveryStory.tsx` opens an article preview dialog integrated with `useOverlayHistory`, Escape, and focus restore.
- **Removed Kid Mode marketing copy:** Eliminated "100% offline", "Offline field guide", "Shelf being stocked", and "No ads…" from kid-facing strings and UI.
- **Dual-viewport layout:** Phone chunky bottom bar + Tablet left rail, both with jewel medallions and responsive hero layout.
- **Tests:** Extended `e2e/smoke.spec.ts` with hero/photo/circular-frame/no-marketing and story-overlay Back-navigation assertions for both viewports.
### Verification
- `npm run typecheck` ✅
- `npm run build` ✅
- `npx playwright test e2e/smoke.spec.ts` ✅ **14 passed, 2 skipped (platform-specific)** in ~17s
Updated `CONTEXT.md` (28 lines), `README.md`, and moved `T2b` to `Done` in `TASKS.md`. No commit or push performed; edits left unstaged.
```
