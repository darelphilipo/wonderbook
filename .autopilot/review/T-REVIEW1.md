# T-REVIEW1: Parent setup, hand over and first minutes

## Findings
### 1. A fast second tap on Hand to Kid closes the hand-over card again
- **How bad:** Small
- **Sure:** Proven
- **Where:** Setup, 390x844 phone and 1024x768 tablet, `src/components/ParentSetup.tsx:406`, `src/components/Modal.tsx:299`
- **Steps:** 1. Open `/?setup=1`. 2. Pick an age. 3. Tap Hand to Kid twice fast at the same spot, second tap 50, 120 or 250 ms later.
- **Happens:** The card opens on the first tap, then the second tap lands on the dark backdrop under the footer and closes the card. After 500 ms `[data-setup-handoff]` count is 0 and setup is shown again. This happened for all three delays (50, 120, 250 ms).
- **Should:** A quick double tap on the main button must leave the hand-over card open, because the card is the next step. The second tap should not count as a backdrop tap on the card that just opened.
- **Proof:** `const box = await cta.boundingBox(); await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); expect(page.locator('[data-setup-handoff]')).toHaveCount(1);` (fails, count is 0).
- **Likely cause:** `Modal` mounts the backdrop under the old button position and `backdropDismissHandlers` closes on any clean tap there. A backdrop tap right after opening closes the fresh dialog.

### 2. A fast second tap on Start exploring opens a shelf instead of Explore home
- **How bad:** Small
- **Sure:** Proven
- **Where:** Hand-over card / Explore home, 390x844 phone and 1024x768 tablet, `src/components/ParentSetup.tsx:132`, `src/components/ParentSetup.tsx:467`
- **Steps:** 1. Open `/?setup=1`. 2. Pick an age. 3. Tap Hand to Kid. 4. Tap Start exploring twice fast at the same spot, second tap 50, 120 or 250 ms later.
- **Happens:** The first tap opens Explore at the top. The second tap lands on a shelf tile under the old button position. After 600 ms `[data-discovery-hero]` is gone and `[data-shelf-page]` is true for all three delays. `document.elementFromPoint` at the old button center returns `DIV.shelf-tiles`.
- **Should:** Start exploring opens Explore at the top and a fast double tap must not open a shelf page by itself (AGENTS.md hand-over rule and README double tap check).
- **Proof:** `const sb = await start.boundingBox(); await page.touchscreen.tap(sx, sy); await page.waitForTimeout(delay); await page.touchscreen.tap(sx, sy); expect(page.locator('[data-discovery-hero]')).toBeVisible();` (fails, `[data-shelf-page]` opens).
- **Likely cause:** The card closes synchronously on the first tap and the second tap goes through to whatever is now at the same coordinates.

### 3. Hand-over card at 360x420 with Extra large text cuts off the bottom of Start exploring
- **How bad:** Small
- **Sure:** Proven
- **Where:** Hand-over card, 360x420 window with Extra large text, `src/styles/setup.css:436`
- **Steps:** 1. Set viewport to 360x420. 2. Open `/?setup=1`. 3. Pick Explorer. 4. Open More choices and pick Extra large. 5. Tap Hand to Kid.
- **Happens:** Panel box is `top 16`, `bottom 404`, height 388. Start exploring button box is `top 356`, `bottom 416`, height 60. Its bottom 12px is clipped by the scrolling panel edge, leaving only 48px visible at open (under the 56px tap size). Panel `scrollHeight` is 421 and `clientHeight` 386, so the user has to scroll 35px to see the whole button. With Regular text the button ends at 391 and fits.
- **Should:** The primary Start exploring button should fit whole in the card, or the card layout should keep it above the bottom edge at 360x420 with Extra large text.
- **Proof:** `const p = await page.locator('.setup-handoff-panel').boundingBox(); const b = await page.locator('[data-setup-handoff-start]').boundingBox(); expect(b.y + b.height).toBeLessThanOrEqual(p.y + p.height);` (fails: 416 > 404).
- **Likely cause:** The panel max height is `100dvh - 32px` and its content (421px with XL text) is taller; the button is the last item and has no extra bottom room.

### 4. Nickname limit counts emoji as two characters and drops an emoji after 11 letters
- **How bad:** Small
- **Sure:** Proven
- **Where:** Setup nickname box, all sizes, `src/components/ParentSetup.tsx:226`, `src/storage/profiles.ts:25`, `src/storage/profiles.ts:39`
- **Steps:** 1. Open `/?setup=1`. 2. Paste or type seven emoji into the nickname box. 3. Clear it and type or paste `abcdefghijk` followed by one emoji.
- **Happens:** Seven emoji become six emoji (`😀😃😄😁😆😅`) because `maxLength={12}` counts UTF-16 code units. `abcdefghijk` followed by `😀` keeps only `abcdefghijk` (11 characters); the emoji is silently lost. `cleanName` trims and slices by code points instead, so the UI limit and the saved limit disagree.
- **Should:** The 12 character nickname rule should count the same characters that `cleanName` accepts, so 12 emoji are allowed and a trailing emoji after 11 letters is not silently dropped.
- **Proof:** `await input.fill('😀😃😄😁😆😅😂'); expect(await input.inputValue()).toBe('😀😃😄😁😆😅😂');` (fails, value has 6 emoji). `await input.fill('abcdefghijk😀'); expect(await input.inputValue()).toBe('abcdefghijk😀');` (fails, value is `abcdefghijk`).
- **Likely cause:** Native `maxLength` is in UTF-16 code units, while `cleanName` uses `[...value].slice(0, MAX_NAME_LENGTH)`.

## Checked and fine
- **1) Hand to Kid stays off and says why:** Button is disabled until an age is picked, with `Pick an age first.` visible above it at 360x420, 390x844 and all three tablet sizes. After selecting an age the hint goes away and the button turns on. Saved preferences contain `readingLevel` and no age or birthday field.
- **2) More choices keeps choices:** Age, nickname, text size (Extra large), sound (Off) and a finished PIN stay selected after Close choices and reopen, and after Back from the hand-over card. A half typed PIN is cleared when More choices closes and the PIN fields are hidden. A finished PIN survives More choices being closed, then Hand to Kid, Back and Start exploring, and the PIN hash is saved. The card scroll position was also kept after Back (1116 px before and after at 360x420 XL).
- **3) PIN rules, spaces and long names:** Mismatched PINs show "The two PINs do not match yet." and disable Hand to Kid. Letters and symbols are stripped as typed: `12ab` becomes `12` and shows "Type 4 digits in both boxes."; `abcd` becomes empty with no message and no PIN saved. Only spaces in the nickname count as empty, no profile name is saved and My Trophies shows the default name. A 12 letter nickname stays at 12 and fits. An emoji nickname with room is kept and shown in My Trophies (`Zoë😀`).
- **4) Hand-over card Back and reload:** Browser Back from the hand-over card closes only the card, keeps every choice and saves nothing. Closing with X also returns to setup. Reload while the hand-over card is open returns to a clean setup screen with no dialog, all choices cleared and no `setupComplete`; Back after that reload still stays on setup. The modal does not leave the page stuck or inert.
- **5) Choices are used after Start exploring:** With Scholar, Extra large, Sound Off, nickname Zoë😀 and PIN 4826: saved preferences are `{"readingLevel":"scholar","textSize":"xlarge","setupComplete":true,...}`, `<html>` gets `data-text-size="xlarge"` and `data-sound="off"`, root font size is 20px, the opened story shows `data-reader-tier="scholar"`, My Trophies shows "Zoë😀's trophies" and its sound switch is muted, and Parents' Corner opens the PIN gate ("Enter your 4-digit PIN"), rejects 1111 with "That PIN isn't right.", and unlocks with 4826.
- **6) Sizes:** At 360x740, 360x420, 1024x768, 1500x940 and 950x1500 (tablet sizes with 32px top and 64px bottom insets) there is no horizontal overflow (`scrollWidth === clientWidth`). Setup footer, Hand to Kid, text size and sound choices, PIN boxes, mismatch message and hint stay inside the screen and above the footer. At 1024x768 XL with insets, PIN fields and message end at 579 while the footer starts at 619; at 950x1500 XL, fields and message end at 1293 while the footer starts at 1351. The regular hand-over card fits 360x420 (button bottom 391 against panel bottom 404); only XL clips as in finding 3. All three tablet hand-over cards fit with room to spare (height 423).
- **PIN save failure message:** Simulated storage failure during Start showing "Could not save the PIN right now." stayed visible above the footer at 360x420 XL (message 270 to 295, footer top 335).

## Not checked
- Real Android soft keyboard animation and IME behavior: only a 360x420 resized browser window was used. Sound and fonts cannot be heard here, so only screen state and saved values were checked.

## Finished
