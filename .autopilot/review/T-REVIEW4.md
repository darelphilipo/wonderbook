# T-REVIEW4: Quiz, Points and Badges

## Findings
### 1. Playing the quiz again says "You earned a star!" and celebrates Rex again when the star was already saved
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Quick Quiz page, phone 390x844 and tablet 1024x768, Day theme, `src/components/QuickQuiz.tsx:105` and `src/components/QuickQuiz.tsx:123`
- **Steps:** 1. Open Blue Whale. 2. Open Quick Quiz and answer all 3 questions. 3. Tap `Play again`. 4. Answer all 3 questions again (wrong answers are enough on the last one).
- **Happens:** After the first run the star is saved once in `wonderbook.stars.v1` as `["blue-whale"]`. After `Play again`, the top of the quiz shows `Star earned!` as expected, then on the last answer of the replay it changes to `You earned a star!` and shows the celebrating Rex again (`earnedNow` true), even though no new star was added and the star count and level did not change. On the replay the result can be `Nice try! The answer: ...` and still show `You earned a star!`.
- **Should:** Only show the earned-star line and celebrating Rex when the star was not saved before. A replay should keep the calm `Star earned!` state and not say it was earned again, because the star is counted once (TASK point 1: stars and points are right and never counted twice; the comment at `QuickQuiz.tsx:335` says Rex celebrates only when the star just unlocked).
- **Proof:** `await quiz.locator('[data-quiz-retry]').click();` then finish the 3 questions again: `page.evaluate` returned `{ earned: true, earnedText: "You earned a star!", rex: 1, result: "wrong" }` while `wonderbook.stars.v1` stayed `{ version: 1, stars: ["blue-whale"] }` and `wonderbook.level.v1` stayed `{ version: 2, highest: 1, celebrated: 1 }`.
- **Likely cause:** `choose()` in `QuickQuiz.tsx` treats every last answer as a new star: it always calls `earnStar`, `playSound('star')` and sets `earnedNow: isLast ? true : current.earnedNow`, without checking `starSaved` / `hasEarnedStar(articleId)`. `tryAgain()` resets `earnedNow` to false but leaves `starSaved` true, so the next last answer flips `earnedNow` back to true.

## Checked and fine
- All right, all wrong: answered all 3 correctly and a replay with all 3 wrong. The star was saved once, level/points did not double, and the result text matched the picked answer.
- Leaving in the middle and coming back: answered question 1, closed the quiz with the X button and with Back, reopened it: it kept `1 of 3` and the answered sheet with the same state. Closing the story and reopening started the quiz from question 1 with the saved star unchanged and no duplicate star.
- Tap an answer twice fast: double-clicked the correct last answer. All three choices ended disabled, the result stayed `correct`, and the star list still had only `["blue-whale"]`.
- Two answers at once: clicked two choice buttons in the same JavaScript tick on the last question. The saved star list still had only `["blue-whale"]` (no duplicate), the level stayed at 1, and the UI settled on one picked answer with the earned star saved once.
- Levels go up at the exact number: seeded 4 read stories (40 XP, exact start of Level 3 per `xpForLevel(3)`) with saved level `{ highest: 1, celebrated: 1 }`. The app opened with the Level 3 page (`Level 3!`, `You are a Curious Cub now.`), and after Got it saved `{ highest: 3, celebrated: 3 }`. Reloading showed no second level page.
- Two levels at once: the same 4 stories jumped from Level 1 to Level 3 and showed one card for the highest level, with `highest: 3` and `celebrated: 3` saved after dismissal (same rule as the existing `one story passing several levels waits as one card for the highest` test).
- Last level: seeded `{ highest: 100, celebrated: 1 }`. The Level 100 page showed `Level 100!`, `You are a WonderBook Legend now.` and `rex-level-10.webp`. After Got it saved `{ highest: 100, celebrated: 100 }`. My Trophies showed level 100, title `WonderBook Legend`, next line `You reached Level 100!`, and a full ring (`aria-valuenow=100`, `aria-valuemax=100`). Reloading showed no level page.
- Reload while a level page is showing: reloaded while Level 3 was open. The Level 3 page came back, and after Got it and another reload it did not come back.
- Badges one after another: seeded 5 read stories. `first-story` showed first; after Got it, `stories-5` showed in its place while the story list and badge dates were unchanged. Dismissal saved `earned.first-story` and `celebrated: ["first-story"]`.
- Reload while a badge card is showing: reloaded while `stories-5` was the showing card. After reload only `stories-5` showed again; the already dismissed `first-story` did not return. `celebrated` still contained only `first-story`.
- Badge rules: read `progress.ts` rules for stories, shelving, stars, Scholar longer reads, drawings, fact cards and days; each maps to the right count and only earns when `goal > 0` and `current >= goal`, and earned dates persist once saved. Live checks covered `first-story` and `stories-5`.
- My Trophies matches saved data: seeded reads with a duplicate and an unknown story id (`animals[0], animals[1], animals[0], gone-story, space[0]`), stars with a duplicate and unknown id, and days with a duplicate and a bad date. My Trophies showed `3` stories, `2` stars, `2` days, `3 of 198 stamps`, shelf rows `animals 2 of 21` and `space 1 of 17`, and `0` for the six other shelves, all matching the cleaned saved records.

## Not checked
- Every remaining badge kind live in the UI (first-drawing, first-card, days-3/7/14, deep-diver/longer-*, shelf Expert, stories-10 and up, growing badges): rules and call sites were reviewed in `progress.ts` and `App.tsx`, and existing code paths were checked, but each kind was not earned one by one in this run.
- Sound and haptics: cannot be heard in this environment; only screen state and saved data were checked.

## Finished
