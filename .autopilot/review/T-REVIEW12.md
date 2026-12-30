# T-REVIEW12: Words, Promises and Help for All

## Findings

### 1. "Guess the Sound" intro text is too hard to read (3.78:1)
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Sound Lab > Guess the Sound, phone 390x844, Day theme, `src/styles/sounds.css:717-719` with `src/styles/tokens.css:10,59`
- **Steps:** 1. Open Explore. 2. Tap the Sound Lab tab. 3. Tap Play on the Guess the Sound card. 4. Run axe with the WCAG 2.x A/AA tags.
- **Happens:** axe reports `color-contrast` on `.guess-sound__intro` ("Listen to the sound. Then pick what made it."). The text is `--ink-on-header-soft` (`#c9d2f2`) on the Guess panel's `--jewel-sounds-dark` (`#a94b08`): contrast 3.78:1, under the 4.5:1 needed for 16px normal text. Same result on two fresh runs (run and Playwright retry). The same soft color passes on `--bg-header` (`#10203f`, 10.75:1), so only the orange panel is too light for it.
- **Should:** Use a text color on this panel that reaches 4.5:1, for example `--ink-on-header` (`#ffffff` gives 5.68:1 on `#a94b08`), or darken the panel behind the intro. DESIGN_SYSTEM requires readable text and axe WCAG AA passes.
- **Proof:** `new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']).analyze()` after opening Guess the Sound gives `guess: color-contrast x1: .guess-sound__intro`.
- **Likely cause:** `.guess-sound__intro { color: var(--ink-on-header-soft); }` was reused from the dark blue Sound Lab header while the Guess page sits on the lighter orange jewel dark color.

### 2. Solar System speed buttons say "Speed 1" but show "1x"
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Explore > Space > Solar System, phone 390x844, `src/components/Orrery.tsx:369` and `src/i18n/en.json:401-403`
- **Steps:** 1. Open Explore. 2. Tap the Space shelf. 3. Tap "Watch them move". 4. Run axe with WCAG 2.x A/AA tags.
- **Happens:** axe reports `label-content-name-mismatch` on all three speed buttons (`button[data-speed-step="1"]`, `"2"`, `"3"`). The visible text is "1x", "2x", "3x" (`speedText`), but the accessible name is "Speed 1", "Speed 2", "Speed 3" (`speedAria` = `"Speed {step}"`), which does not contain the visible text. A child using voice control who says "tap 1x" cannot match the spoken name, and a screen reader user hears a different label than sighted users see. Same result on two fresh runs.
- **Should:** Make the spoken name contain the visible text, for example `"Speed {step}x"` (or change the visible button to "Speed 1"). WCAG 2.5.3 Label in Name, and axe AA should pass.
- **Proof:** same axe walk gives `solar-system: label-content-name-mismatch x3: button[data-speed-step="1"] | button[data-speed-step="2"]`.
- **Likely cause:** `speedAria` omits the "x" that `speedText` shows.

### 3. Planet page cannot be scrolled with the keyboard
- **How bad:** Kid gets stuck
- **Sure:** Proven
- **Where:** Explore > Space > Solar System > Saturn planet page, phone 390x844, `src/components/Modal.tsx:386-388`
- **Steps:** 1. Open Explore. 2. Tap the Space shelf. 3. Tap "Watch them move". 4. Tap Saturn. 5. Run axe with the best-practice tag.
- **Happens:** axe reports `scrollable-region-focusable` on `.overlay__panel--page > .modal__body[data-modal-body="true"]`. The page body scrolls, but the only focusable control in the modal is the Back button in the top bar and the body itself has no `tabindex`, so keyboard focus cannot enter the scrolling area to read the rest with arrow keys or Page Down; the panel has `tabIndex={-1}` and focus stays on it, outside the scrolling body. Same result on two fresh runs.
- **Should:** Give the scrolling `.modal__body` a focusable entry point (`tabIndex={0}`, plus an accessible region label) so keyboard and switch users can scroll a full-page modal. axe should pass on all screens.
- **Proof:** same axe walk gives `planet: scrollable-region-focusable x1: .overlay__panel--page > .modal__body[data-modal-body="true"]`.
- **Likely cause:** the shared `Modal` gives `tabIndex={-1}` to the panel only and no tab stop to the `.modal__body` scroll container.

### 4. Credits page never credits the red panda mascot or app icon
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Parents' Corner > Attribution & Licenses, `src/i18n/en.json:1007-1042`, `public/media/mascot/`
- **Steps:** 1. Compare the files in `public/media/mascot` (19 `rex-*.webp` files plus `attribution.json`) and the app icons (`public/favicon.png`, `public/apple-touch-icon.png`, Android mipmaps) with the credits copy in `en.json`. 2. Open Parents' Corner and read the Attribution & Licenses page.
- **Happens:** The page's gallery text says it covers "app artwork" and "Here is the full credit list", but none of its three groups (Story text, Photos and media, App tools) mentions the red panda mascot, the app icon, or that they are AI-made and owned by WonderBook. A script search for `panda`, `mascot` and `icon` in `src/i18n/en.json` returns 0 matches, and `public/media/mascot/attribution.json` is not loaded anywhere in `src/`. The mascot appears on Explore, setup, levels and badge cards, and README says it and the app icon are the only AI-made pictures, yet the credits page leaves it out.
- **Should:** Add an app artwork credit (for example in the App tools group or its own group) naming the red panda mascot and app icon, saying they were made for WonderBook with an AI tool and are owned by WonderBook, matching `public/media/mascot/attribution.json` and README. AGENTS.md says every asset has its credit, and the attribution intro promises app artwork is covered.
- **Proof:** `ls public/media/mascot` shows 19 WebP files; `grep -rn "panda\|mascot\|icon" src/i18n/en.json` returns nothing; `grep -rn "mascot/attribution" src/` returns nothing.
- **Likely cause:** only the per-story photos, sounds, planets text, fonts and libraries were written into `attributionGroups`; the mascot attribution JSON was kept beside the images but never wired into the credits screen.

### 5. Badge praise uses different shelf names than the shelves
- **How bad:** Small
- **Sure:** Proven
- **Where:** Badge celebration card after reading 10 stories on a shelf, `src/i18n/en.json:579-598` and `src/content/progress.ts:454-462`
- **Steps:** 1. Read 10 Wild Earth stories (or seed 10 Wild Earth story ids). 2. Finish the 10th and look at the new badge card. 3. Compare the shelf names with the words in the praise line.
- **Happens:** The shelf is called "Wild Earth", but the Earth Expert card says "You read 10 nature stories!". The shelf is "How It Works", but the Machine Expert card says "You read 10 machine stories!". The shelf is "Kids Around the World", but the World Expert card says "You read 10 world stories!". The hints in `progress.badges.*` use the same other names (and `badgesTitle`/celebration read `praise` through `badgeWords`). Kids see two names for the same shelf.
- **Should:** Use the shelf names from `explore.categories` / `trophies.shelves` in the expert badge hint and praise, or use the same short word consistently everywhere. The rule in the task is no two names for one thing.
- **Proof:** `node -e 'const j=require("./src/i18n/en.json"); console.log(j.progress.badges["earth-expert"].praise, j.progress.badges["machines-expert"].praise, j.progress.badges["world-expert"].praise)'` prints `You read 10 nature stories! You read 10 machine stories! You read 10 world stories!`; `BadgeCelebration.tsx:105` renders that `praise`.
- **Likely cause:** the badge copy was written from the internal category keys (earth/machines/world) instead of the kid-facing shelf labels.

### 6. My stamps empty message says "its first stamp" instead of "your first stamp"
- **How bad:** Small
- **Sure:** Proven
- **Where:** My Trophies > My stamps with no stories read, `src/i18n/en.json:737` and `src/components/MyTrophies.tsx:286`
- **Steps:** 1. Open a new kid with no stories read. 2. Open My Trophies. 3. Look at the My stamps section (the `newestStampList.length === 0` branch).
- **Happens:** The empty message reads "Read a story to get its first stamp." The word "its" has no clear owner (the story already has its stamp); a kid reading it gets the wrong word.
- **Should:** "Read a story to get your first stamp."
- **Proof:** `copy.trophies.stampsEmpty` in `en.json` is `"Read a story to get its first stamp."` and `MyTrophies.tsx:286` renders it when `newestStampList.length === 0`.
- **Likely cause:** copied from `stampsHint` ("Read a story to get its stamp.") without changing "its" to "your".

### 7. Privacy Policy's list of saved data is missing some saved settings
- **How bad:** Small
- **Sure:** Proven
- **Where:** `public/privacy.html:84-93`, `src/storage/localStore.ts` and saved keys
- **Steps:** 1. Read section 2 of `public/privacy.html`. 2. Compare it with the saved keys in `src/storage/localStore.ts` and `src/storage/preferences.ts` / `voice` / `sound` writers.
- **Happens:** The policy says the App stores "the following information strictly on your device" and lists profile names, theme/reading level, progress, drawings, fact cards, and parent settings. It does not mention the saved text size, sound effects setting, or Read Aloud voice/speed, which are also written to `wonderbook.preferences.v1` / `wonderbook.sound.v1` / `wonderbook.voice.v1`, nor the reader picture, though all stay only on the device. A parent reading the policy does not get the whole list of what is saved.
- **Should:** Add text size, sound effects, Read Aloud voice/speed and reader picture to the local data list so the policy's list matches what the code saves.
- **Proof:** `grep -rn "wonderbook\." src/storage` shows `wonderbook.voice.v1`, `wonderbook.sound.v1` and `preferences` fields `textSize`, plus reader `avatar` in `profiles`; `privacy.html:89-92` names none of them.
- **Likely cause:** the privacy list was written when only level/theme and parent settings existed, and was not updated for later settings.

## Checked and fine
- **Words in `en.json`:** extracted all 860 strings into a script. Zero em dashes in `en.json`. No digit-period-digit except license versions ("CC BY-SA 4.0" and "1.1" in Parents' Corner credits), which are not kid copy. No "1 stories": every count has a singular branch (`explore.shelfStory`, `explore.resultOne`, `timeUp.wins*One`, `daysOld.resultOne/nextBirthdayOne`, `levels.storiesToNextOne`, `trophies.stats*One`, `progress.*unitOne/unitMany`, `parents.supportProgress*`, `readers.*`). Long words in kid copy are only topic names and placeholders (dinosaurs, favorites, volcanoes, mountains, Stegosaurus, September), no unexplained hard words. `tabs.explore.card.note` and `tabs.notebook.card.note` ("Colors, fact cards and stamps are on the way.") are stale dead copy in `en.json` but no component renders them (grep found no usage), so no kid sees them.
- **Two names for one thing:** "Sound Lab" tab / "Wild Sound Lab" title and "Notebook" short label / "Field Notebook" title are consistent tab-vs-title naming across screens; the only shelf name mismatch found is finding 5.
- **Privacy and README promises:** manifest has `allowBackup="false"`, no camera/mic/location/contacts permissions, and `AD_ID` removed with `tools:node="remove"`; package.json has no ads or analytics SDK; `scripts/app-screens` and smoke test check zero third-party requests and offline web storage. `reset.ts` clears every `wonderbook.*` localStorage key, IndexedDB Notebook pages and the SQLite copy on Android. Support purchase code in `store.ts`/`purchases.ts` saves no purchase record on the device; `rateasked` is the only saved rating answer, matching the policy; PIN is saved as a salted hash. README numbers match: 198 stories in `public/packs/starter/articles.json`, 24 clips in `sounds.json`, 8 shelves in `src/content/shelves.ts`, max 4 readers. `screenTimeBody`'s "extra time works right away" is true: `setLimitMinutes` in `useReadingTime.ts` calls `setTimeUp(false)` when the new limit clears the used time. `readingLogBody` "for the last 7 days" matches `readingLogLastDays`; `readingLog.ts` also keeps 30 days of day keys for badges (not shown as log entries).
- **Credits files vs lists by script:** 586 main article WebP files in `public/media/articles` match 586 `attribution.json` entries one to one (0 missing, 0 extra, 0 thumbnails listed); every article license is within CC0, Public domain, CC BY 2.0/2.5/3.0/4.0, CC BY-SA 2.0/2.5/3.0/4.0/de/au (no NC/ND). 24 `.ogg` sounds and 10 sound `.webp` photos match 34 entries in `public/media/sounds/attribution.json` (0 missing/extra), all licenses in the same allowed set. 10 planet `.webp` files match 10 planet attribution entries; the credits text names Solar System Scope (CC BY 4.0) and snowfall-the-cat (CC BY-SA 4.0) correctly. All runtime dependencies in `package.json` appear in `public/licenses.txt` (13 license entries, including `@fontsource/atkinson-hyperlegible`, Lexend OFL, Phosphor, canvas-confetti, React, Capacitor plugins, MiniSearch and AutoAnimate); attributionGroups lists React, Capacitor and plugins, MiniSearch, AutoAnimate, canvas-confetti, MPL-2.0 purchase plugin, SQLCipher, AndroidX/Cordova, Atkinson/Lexend/plain 0, Phosphor. The only missing credit is finding 4.
- **Screen reader and axe, phone 390x844:** ran axe (wcag2a/2aa/21a/21aa/22a/22aa + best-practice) over all `SCREENS` and `MORE_SCREENS` in `scripts/app-screens.mjs`: setup, setup handoff, Explore, shelf, end, search, story, story middle/end, photos lightbox, quiz and quiz answer/end, My Trophies and end, Sound Lab and end, Guess the Sound, Top 10, Field Notebook, My saves, fact card, Solar System, planet, Space theme and big text variants. Only the three axe failures in findings 1-3 appeared (same violations on the first run and Playwright retry); every other screen had 0 violations, so buttons, images, dialog names, labels and roles passed. Smoke test already covers axe on setup, Explore, discovery story, reader, trophies, parents gate and corner. I also checked that every overlay opens with focus inside its named dialog and closes with focus back on its opener (details above).
- **Focus and Back:** measured in Playwright on phone 390x844. Opening each overlay moved `document.activeElement` into the top `role="dialog"` panel (the panel itself, `tabIndex={-1}`): story, photo lightbox, quiz, Guess the Sound, Make a fact card, My saves, My Trophies, parents gate and the setup hand-off card. Each dialog has a non-empty `aria-labelledby` target (`article-reader-title`, `photo-lightbox-caption`, `reader-quiz-title`, `guess-sound-title`, `notebook-card-title`, `notebook-entries-title`, `trophies-title`, `parents-title`, `setup-handoff-title`). Pressing Escape closed one layer and returned focus to the saved opener: Guess the Sound -> its Play button (`wb-btn--gold`), Make a fact card -> its Fact card button, My saves -> its My saves button, My Trophies -> the Level 1 trigger button, setup handoff -> Hand to Kid. Stacked layers returned focus to the modal below (lightbox -> story panel, quiz -> story panel, parents gate -> My Trophies panel), exactly one level per Escape. `Modal` also traps Tab inside non-page dialogs and marks lower layers inert/aria-hidden; Back uses `useOverlayHistory` per layer. Search opens as an inline Explore view, not a dialog, so focus simply stays in the search input.

## Not checked
- **Read Aloud, fonts and sound playback:** Cannot be heard in the browser review environment; per README only screen text and code calls were checked. `readAloudFailed`, `readAloudSoundOff` strings and offline voice logic were reviewed in code only.
- **Android real-device screens:** No emulator/APK run was done in this 22-minute review; Android-only behaviors (system bars, SQLite copy, Play Billing support card, rating card) were checked in code and existing tests only.
- **Tablet axe rerun:** The axe walk above ran on the phone 390x844 project; tablet 1024x768 was not re-run with axe because of the time cap. The findings on the orange panel and speed labels are CSS/aria shared across sizes, and the scrollable planet body was seen on phone where content overflows.

## Finished
