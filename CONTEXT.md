# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Play Families). Museum / NatGeo (`#FFFDF7`).
- **Store:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook + Parents' Corner lock; live tabs only.
- **Monetization:** Free Starter + bundled Packs + Pass (Billing `>= 8.0`); buy/restore/rate (Play page) gated.
- **Copy & Media:** US kid English, zero em dashes in Kid; media CC0/PD/CC BY/CC BY-SA; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); Lexend 700 titles/buttons/tabs + Atkinson Hyperlegible body with plain 0; Phosphor.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2, tts 8.0.2.
- **Audio:** 9 earcons; 56px mute; lazy `SoundLab` (4 habitats + shelf groups, 1 clip, wave, fair Guess, credits); Rex pop.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off.
- **Tests:** Playwright phone/tablet/wide; reloadSettled; saved-data; contrast; smoke/full/APK; WCAG AA.
- **Gates:** .so 16 KB + APK/AAB; Lighthouse Perf/A11y ≥90, CLS <0.1; madge/jscpd <1%; dist <=150 MB.
- **Budget:** JS <=190 KB, CSS <=28 KB gzip; build rejects story body in JS

## Active Architecture & State Keys
- **New look:** T-PREP1/2 + T-NEW1/1b/2/3/4 (palettes, bars, Lexend, flat pills, yellow-pill tabs); see `design/redesign/`.
- **Styles:** Day pale blue/white + Space navy, flat pills, 0 edge, scale press; 56px; tabs 64x34 phone / 68x44 rail yellow pill, 200ms grow, 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete, theme }`; theme applied pre-render.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays load.
  - `wonderbook.read.v1` / `scholar.v1`: finished/Scholar read IDs, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`sound.ts`): mute; `wonderbook.voice.v1` (`voice.ts`): `{ speed, voiceURI }`.
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,today}.v1`: log, days, timer, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON.
- **Storage & readers:** `localStore.ts` door, per reader (`profiles.ts`, `p2~`); SQLite copy; switch reloads; gated `ReadersPanel` (4 max).
- **Overlays & Back (`useOverlayHistory`, `Modal`):** Back/layer; trap/Escape/inert; title X; stale PIN cut.
- **Bar Repaint (`useBarRepaint.ts`):** fixed phone topbar + shell pad; repaint on tab/visibility, lazy, overlay close.
- **Error screens:** `ErrorBoundary` app/story/part (`resetKey`, Back); lazy parts stay small.
- **Photo Lightbox:** tap zoom (2.5/4x pan), 1x swipe + 56px arrows, count/credit; one Back closes.
- **Explore:** 24 cards + Show more; 8 shelves (hide <10); tablet labels wrap 2; Discovery turns shelves; per-shelf reasons.
- **Small phones (<360px):** hide name; icon-only Surprise; 6px gap 360+; compact Discovery; 19px logo <390.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px caption; 18px gap; 2 even/1 ≤420px; swap; stamp; sr `, read`.
- **Read Aloud:** offline English; highlight/follow; bar + section play/pause; Parents' speed/voice; Read Myself Only hides it.
- **Search:** index on focus, 3+; 1-typo 4+ fuzzyFields; shelf starts; title-start leads; bold hits; glossary; restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; seeded ties; top 3 span 2+ shelves; same/linked reasons; related goesWell.
- **Surprise Me:** shelf/favorite pool; unread unseen first; 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears bar; end `I read it!` above `Play again` (read hides); star+Rex.
- **Notebook:** autosave 200/300; 8 colors (phone 7px, tablet 2x4, yellow ring); 375-389 Size+Tools; Undo/Redo/New; stamps; smooth strokes.
- **Notebook parts:** `notebookCanvas.ts`, board/tools/stamps/actions/saved-notice, hooks; lazy; layout paint.
- **My saves:** dated cards; 1/2 equal cols; empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke on top, replays Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (optional PIN) -> *Hand to Kid*; PIN/sum gate, 30s rest, level/text/sound/log/timer/reset; lazy panels; privacy matched.
- **Reading Log & Timer:** `forceTimeUp` over limit (tap opens next day); `useReadingTime` re-reads day; Back `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with story thumbs; each hop adds a Back step; cross-shelf link.
- **Guess the Sound (`GuessSound.tsx`, `soundGame.ts`):** 3 tiles, calm timer, forgiving picks, no repeats, Back first.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, Back.
- **Progress/Trophies:** 10/all; jewels; closest; lone last; confetti 48; stamps; looks: Storybook/Space free.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` floor+card; header Medal; `LevelCard` first; goal/done bar.
- **Content:** 198 stories + Orrery; My Body 30, Wild Earth 29, How It Works 30, World 40; no repeat-todo; grounding/quiz/photo/sound/Top10 gates; 82 tags.
- **Prefetch:** 4m T-CU2 photos (5 topics, 8 choices); picker 1 req, Retry-After, 1920w, safe wait.
- **Top 10 (`Top10.tsx`, `top10Place.ts`, `records.ts`):** lazy 9 lists (incl. inventions); cards (phone/tablet); scroll/Back.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; top10/cards/search/stamps.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; `FULL_STORIES`.
- **Photos:** extra 0-2 `{file,alt,caption}`; gate title/desc; paleoart alt; wide whole/blur; space black; clear PNG on white.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.
