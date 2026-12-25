# PLAN REQUEST — REGRESSION-FIX

> **Why Autopilot Paused:** Full regression failed twice consecutively.
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Play Families). Museum / NatGeo (`#FFFDF7`).
- **Store:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook + Parents' Corner lock; live tabs only.
- **Monetization:** Free Starter + bundled Packs + Pass (Billing `>= 8.0`); buy/restore/rate (Play page) gated.
- **Copy & Media:** US kid English, zero em dashes in Kid; media CC0/PD/CC BY/CC BY-SA; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); Atkinson Hyperlegible + Phosphor.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2, tts 8.0.2.
- **Audio:** 9 earcons; 56px mute; lazy `SoundLab` (4 habitats, 1 clip, wave, Guess game, credits); Rex pop.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off.
- **Tests:** Playwright phone/tablet/wide; reloadSettled; saved-data fixture; theme contrast; smoke/full/APK; WCAG AA.
- **Gates:** `.so` 16 KB + APK/AAB; Lighthouse Perf/A11y ≥90, CLS <0.1; madge/jscpd <1%.
- **Budget:** JS <=190 KB, CSS <=24 KB gzip; build rejects story body in JS.

## Active Architecture & State Keys
- **Styles:** per-feature; tokens (Space navy, `--ink-lift`, ink-on-jewel/paper-well/stamp-ring); 56px; 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete, theme }`; theme applied pre-render.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays load.
  - `wonderbook.read.v1` / `scholar.v1`: finished/Scholar read IDs, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`sound.ts`): mute; `wonderbook.voice.v1` (`voice.ts`): `{ speed, voiceURI }`.
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: log, days, timer, Explore, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON.
- **Storage & readers:** `localStore.ts` door, per reader (`profiles.ts`, `p2~`); SQLite copy; switch reloads; gated `ReadersPanel` (4 max).
- **Overlays & Back (`useOverlayHistory`, `Modal`):** Back/layer; trap/Escape/inert; title X; stale PIN cut.
- **Bar Repaint (`useBarRepaint.ts`):** fixed phone topbar + shell pad; repaint on tab/visibility, lazy, overlay close.
- **Error screens:** `ErrorBoundary` app/story/part (`resetKey`, Back); lazy parts stay small.
- **Photo Lightbox:** tap zoom (2.5/4x pan), 1x swipe + 56px arrows, count/credit; one Back closes.
- **Explore:** 24 cards + Show more; 8-shelf chips; unread-first puts read cards later (`showAllCards` test helper); favorites last.
- **Small phones (<360px):** hide name; icon-only Surprise; 6px gap 360+; compact Discovery; 19px logo <390.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px caption; 18px gap; 2 even/1 ≤420px; flip/swap; stamp; sr-only `, read`.
- **Read Aloud:** offline English; highlight/follow; bar + section play/pause; Parents' speed/voice; Read Myself Only hides it.
- **Search:** index on first focus, 3+; 1-typo 4+ `fuzzyFields`; shelf starts; bold hits (10); glossary; restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; seeded ties; top 3 span 2+ shelves; same-shelf/linked reasons; related goesWell.
- **Surprise Me:** shelf/favorite pool; unread unseen first; 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears bar; end `I read it!` above `Play again` (read hides); star+Rex.
- **Notebook:** autosave 200/300; 8 colors (phone 7px, tablet 2x4, yellow ring); 375-389 Size+Tools; Undo/Redo/New; Saved; stamps.
- **Notebook parts:** `notebookCanvas.ts`, board/tools/stamps/actions/saved-notice, canvas hooks; lazy.
- **My saves:** dated cards; 1 col phone/2 equal tablet; empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke on top, replays on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (optional PIN) -> *Hand to Kid*; PIN/sum gate, 30s rest, level/text/sound/log/timer/credits/reset.
- **Parents' panels:** lazy `ReadersPanel`, `ParentPinPanel`, `ReadingLogPanel`, `ScreenTimePanel`, `VoicePanel`, `CreditsPanel`; notices.
- **Reading Log & Timer:** `forceTimeUp` over limit (tap opens next day); `useReadingTime` re-reads day; Back `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with story thumbs; each hop adds a Back step; needs cross-shelf link.
- **Guess the Sound (`GuessSound.tsx`, `soundGame.ts`):** 3 tiles, calm timer, forgiving picks, no repeats, Back first.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, Back.
- **Progress/Trophies:** 10/all; jewels; closest; lone last; confetti 48; stamps; Pick a look: Storybook/Space free.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` floor+card; header Medal; `LevelCard` first; goal/done bar.
- **Content:** 69 stories + Orrery; spelling/grounding/18w/units/quiz/photo/sound/Top 10 checks; 82 tags (3-6/story); 130 planned.
- **Top 10 (`Top10.tsx`, `top10Place.ts`, `records.ts`):** lazy 5-list tab, 10 cards (phone stack; tablet row); scroll back, Back.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; top10/cards/search/stamps.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; `FULL_STORIES`.
- **Photos:** extra 0-2 `{file,alt,caption}`; gate reads title/desc; paleoart alt; wide plates whole/blur; space black.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-CU1 (Four New Shelves):** Do after T-SCALE7. Add `body`, `earth`, `machines` and `world` to `src/content/shelves.ts` with labels `My Body`, `Wild Earth`, `How It Works` and `Kids Around the World` in `src/i18n/en.json`, one new jewel color token each (add them to DESIGN_SYSTEM section 2 with a contrast check), and a Phosphor duotone icon each. A shelf stays hidden until it has at least 10 stories, so a kid never sees an empty shelf. Badges and the level system pick the new shelves up from the shelf list. A shelf under 10 stories is hidden everywhere, not only its chip: its row in My Trophies, its group in My stamps and its Expert badge too, so nobody sees `0 of 0` or earns an Expert badge after 3 stories. Its stories stay out of Explore, search, picks, Today's Discovery and every total until the shelf opens. Use one shared rule for all of this. Saved reads, stars, badges and levels never change when a shelf opens. Add each new shelf to `BADGE_IDS`, `trophies.shelves` and `progress.badges` with its own short badge words, since names such as `How It Works` read badly in `Read 10 how it works stories`. Add a check to `npm run build` that fails when `dist` is over 150 MB (Play allows 200 MB). Tests: a hidden shelf has no chip, a seeded shelf with 10 stories shows its chip, card badge color and badge.
- [ ] **T-FETCH1a (Get the Next Photos Early):** Do after T-CU1, before any T-CU2 task. Page text and photo choices for the new packs are already saved by `scripts/download-pack-content.mjs` (`content/sources/<id>.txt`, `content/photo-lists/<id>.json`, topics in `content/expansion-topics.json`), and `commonsSearch` in `scripts/pick-starter-photos.mjs` reads those lists first. Only the picture files are left. (1) Add `scripts/prefetch-content.mjs`; the workflow already runs it before the 22 minute clock when the file exists. It reads `TASKS.md`; if the next task (In Progress first, then the top of the Queue) is not a T-CU2 task it exits at once. Otherwise it takes the next 5 topics of that pack with no story yet and downloads the 8 best photo choices of each (one main photo and two extras are needed, `savedExtraChoices` in the picker ranks them) through the picker's own download function, into the same `.content-cache/` place the picker looks in. It stops by itself after 4 minutes, keeps what it has, and always exits 0. (2) In the picker, one request at a time, respect `Retry-After`, and use only Wikimedia's standard widths (1280 or 1920, not 1600). When Wikimedia says slow down, print `Wikimedia asked us to wait`, never `429` or `too many requests`, because the workflow reads those as the AI model's own limit. Tests with a small fake `TASKS.md` and a fake server, no real network: a normal task downloads nothing, a T-CU2a task picks the right 5 topics, two downloads never overlap, a failed download still exits 0, and the picker then finds the files without a request.
- [ ] **T-CU2a-1 (Write: My Body, First 3 Stories Only):** Do after T-CU1 and T-FETCH1a. Follow every step written in T-CU2a (under `## Waiting for a Story Check`) for these 3 stories only: `your-brain`, `beating-heart` and `sneezes`. The stories go in `public/packs/starter/articles.json` with `category` `body` and in `starter_articles` in `content/manifest.json` (add `body` to its `categories` if T-CU1 did not), never in a new pack folder. Take the time to make them good, because they set the style for all the others. When all 3 pass `npm run build`, move this task to Done and stop. Do not write a 4th story and do not move T-CU2a into the queue: the owner has the 3 stories checked first.

## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.
- [ ] **T-CU2a (Write: My Body, 30 Stories):** Do after T-CU1. Follow `CONTENT_RULES.md` and the T-CU0 rules exactly as the Starter stories were made (manifest topic, fetched sources in `content/sources/`, structured story, `scripts/check-grounding.mjs`, photo picker with sections 4, 8 and 9). Do not download text: every topic's facts are already in `content/sources/<id>.txt`, and its `id`, page names and `media_query` are in `content/expansion-topics.json` (copy them; when a page name is a list, the first one goes in `en_wiki` and `simple_wiki`). A topic with no source file is skipped and named in the Handoff line, never looked up by hand. Every story gets a main photo and 2 extra photos (`more_photos`): run the picker for the main photo, then again with `--extra`, and open each finished photo before writing its alt and caption. If an extra looks weak or too much like another one, name a better file from the topic's saved list in `EXTRA_PICKS`. Two extras are the goal, not a rule: one good extra beats two when the second is weak, and a topic with fewer good photos is named in the Handoff line. One extra may be a medical drawing when no real photo shows the same thing (CONTENT_RULES section 8, Medical drawings; `drawing: true` in `EXTRA_PICKS`). For Hiccups, use a real glass of water as the main photo, since sipping water is a home remedy, but never write that it surely works, and look at `3D Medical Animation Diaphragm Structure.jpg` for the drawing. 3 stories per run for the first 6, then up to 5 per run, always finishing one story before starting the next, then `npm run build`. Keep this task in In Progress with a Handoff line `Stories done: <n>/30. Next: <topic>.` until all 30 pass, then move it to Done.
- [ ] **T-CU2b (Write: Wild Earth, 30 Stories):** Do after T-CU2a. Same steps and Handoff line as T-CU2a, for `earth-wild-weather`. Skip any topic already covered by a Starter story, and link the new stories to related Starter stories (for example v
... [truncated]
```

## Active Regression Failures
```markdown
# Regression Failures (Priority #0)

- **readers.spec.ts :: picture names never break in the middle of a word** (tablet): [31mTest timeout of 30000ms exceeded.[39m

```
