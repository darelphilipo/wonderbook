# T-REVIEW9: Parents' Corner

## Findings
### 1. Read Myself Only still makes Sound Lab say animal names out loud
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Sound Lab, phone 390x844, Day, `src/platform/soundLabName.ts:126`
- **Steps:** 1. Open Parents' Corner, solve the gate. 2. Open Text size, sound and voice and pick Read myself only. 3. Close the row, Parents' Corner and My Trophies. 4. Open Sound Lab and tap the Blue Whale tile with an offline voice present. 5. Read what the text-to-speech engine was asked to say.
- **Happens:** The voice engine receives one utterance: `"Blue Whale"`. The Sound Lab tile still speaks the animal name even though the saved preference is `readMyselfOnly: true`. Same result on a second fresh run.
- **Should:** Read Myself Only must stop the Read Aloud voice everywhere it is used. `CONTEXT.md` says "Read Aloud: offline voices only, highlights the sentence; hidden by Read Myself Only", and this task point is "Read Myself Only really hides Read Aloud everywhere." Skip the spoken name in Sound Lab when `readMyselfOnly` is true and play the call right away, or do not use the voice.
- **Proof:**
```ts
await installFakeSpeech(page, [OFFLINE_ENGLISH]);
await seedKidMode(page);
await page.goto('/');
await unlockParents(page);
const text = await openParentsRow(page, 'text');
await text.locator('[data-read-aloud-option="myself"]').click();
await page.goBack(); await page.goBack(); await closeTrophies(page);
await page.getByRole('navigation', { name: copy.tabs.label })
  .getByRole('button', { name: copy.tabs.sounds.label }).click();
await page.locator('[data-sound-tile="blue-whale"]').click();
await page.waitForTimeout(800);
const spoken = await page.evaluate(() => window.__speechLog);
// received ["Blue Whale"], expected []
```
- **Likely cause:** `toggleSoundLabWithName` in `src/platform/soundLabName.ts` checks `loadSoundMuted()` but never checks `loadPreferences().readMyselfOnly`, and `SoundLab.tsx` does not pass that preference in.

### 2. Setting the daily reading limit only saves it for the reader in use
- **How bad:** Wrong or confusing (a sibling using another profile is not covered by the new limit)
- **Sure:** Proven
- **Where:** Parents' Corner > Daily Reading Timer, phone 390x844, Day, `src/hooks/useReadingTime.ts:173`, `src/storage/screenTime.ts:110`, `src/storage/profiles.ts:130`
- **Steps:** 1. Add a second reader, Mia (id `p2`), while Reader 1 is active and the limit is Off. 2. Open Parents' Corner as Reader 1 and tap the 15 minute limit. 3. Read the saved screen-time records for `p1` and `p2`.
- **Happens:** `wonderbook.screentime.v1` has `limitMinutes: 15`, but `wonderbook.p2.screentime.v1` still has `limitMinutes: 0`. The new limit is not saved for the existing second reader. Same result on a second fresh run. This is the same bug as T-REVIEW8 finding 2 and it is still present.
- **Should:** A daily limit set in Parents' Corner must apply to every reader on the device. The copy says "Pick a daily limit for time with a story open", not per reader, and `addProfile` comments "The daily limit carries over, so a new profile is never a way around it." Save the limit once for the device or update every reader's saved screen-time limit when it changes.
- **Proof:**
```ts
await seedKidMode(page);
await page.goto('/');
await page.evaluate(async () => {
  const api = await import('/src/storage/profiles.ts');
  api.addProfile('Mia', 'fish', 'explorer');
});
await reloadSettled(page);
await unlockParents(page);
await page.locator('[data-parents-limit="15"]').click();
const saved = await page.evaluate(() => ({
  p1: JSON.parse(localStorage.getItem('wonderbook.screentime.v1') ?? 'null'),
  p2: JSON.parse(localStorage.getItem('wonderbook.p2.screentime.v1') ?? 'null'),
}));
// p1.limitMinutes === 15, p2.limitMinutes === 0
```
- **Likely cause:** `setLimitMinutes` calls `saveScreenTimeLimit`, which writes only the active kid's screen-time key through `setItem`. Only `addProfile` copies the limit to another kid.

### 3. Time's Up card from yesterday stays on screen after midnight
- **How bad:** Small
- **Sure:** Proven
- **Where:** Time's Up dialog, phone 390x844, Day, `src/hooks/useReadingTime.ts:159`, `src/components/TimeUp.tsx:43`
- **Steps:** 1. Save a 15 minute limit and start the clock at 2026-12-17 23:42. 2. Open a story and fast-forward 16 minutes so the Time's Up card appears at 23:58. 3. Do not close the card. Fast-forward 3 more minutes to 00:01 on 2026-12-18. 4. Check whether the card is still visible.
- **Happens:** The Time's Up card is still visible after midnight, still reading "You read for 16 minutes. See you tomorrow!" even though tomorrow has already started. Tapping Back dismisses it, and the next story then opens normally, so the kid is not stuck.
- **Should:** When a new local day starts, the reading timer starts fresh (the T-FIX40 midnight reset in `useReadingTime.ts`), so the old day's Time's Up card should not stay up. Re-check the day on a timer or when the card is shown, and clear it when the saved day is new.
- **Proof:**
```ts
await page.clock.install({ time: new Date('2026-12-17T23:42:00') });
// seed screentime limitMinutes 15, usedSeconds 0
await page.goto('/');
await openAllStories(page);
await page.locator('[data-article-open="blue-whale"]').click();
await page.clock.runFor(16 * 60_000);
const timeUp = page.locator('[data-time-up]');
await expect(timeUp).toBeVisible();
await page.clock.runFor(3 * 60_000); // now 00:01 next day
console.log(await timeUp.isVisible()); // true
```
- **Likely cause:** With no story open, `useReadingTime` only calls `syncUsed()` on a `focus` or `visibilitychange` event, never when the date rolls over, so `timeUp` stays true until the kid dismisses it or an outside event triggers a sync.

## Checked and fine
- **Point 1, gate entry and lock:** Read `ParentsGate.tsx`, `ParentGateForm.tsx`, `PinFields.tsx`, `ParentPinPanel.tsx` and `storage/gate.ts`. Ran a throwaway test: two wrong sums, reload, one more wrong sum, the 30 second lock message appears and the form is disabled. Existing `parents.spec.ts` tests cover three wrong tries, empty submits, rest after closing or cold start, shared PIN and sum tries, Forgot PIN, changing and removing the PIN, and a broken saved PIN falling back to the sum. No bypass found.
- **Point 1, Back, reload, address:** With the gate solved and the settings page open, a reload returns to Kid Mode with no Parents' Corner rows and no unlocked controls. Browser Back, then Forward, showed no unlocked content. Loading `/?parents=1`, `/#parents` and `/?parents=1#parents` showed no unlocked content. Setting `sessionStorage['wonderbook.reopen-trophies.v1']` only reopens My Trophies, still behind the lock. No route or saved flag opens Parents' Corner without the gate.
- **Point 2, reading level and text size:** Checked by reading `App.tsx` and `ParentsHome.tsx`: both save through `savePreferences` for the active kid key, apply right away, and the existing `grown-ups re-edit reading level and text size behind the gate` test checks immediate effect, the reader display and survival after reload. Not re-run in this review.
- **Point 2, sound, Read Myself Only, timer limit:** Sound is saved in the shared `wonderbook.sound.v1` key and updates right away. Read Myself Only is saved in the active kid's preferences and existing `read-aloud.spec.ts` checks the story controls disappear, survive reload and come back when turned off. The story reader code (`useStorySpeech.ts`) checks `readMyselfOnly` for the button, section buttons, notices and the finished line. The timer limit per reader is finding 2.
- **Point 3, 15, 30 and 45 minutes:** Existing test covers 15 minutes. Ran throwaway tests for 30 and 45 minutes with `page.clock`: in both, the reader was open, after the limit plus the 60 second grace the Time's Up card appeared and the story closed.
- **Point 3, app in the background:** Ran a throwaway test: read 1 minute, simulate `visibilitychange` to hidden, jump the clock forward 20 minutes, return to visible. Saved `usedSeconds` stayed under 120 seconds, so hidden time was not counted. Continuing to read then reached the 15 minute limit and showed Time's Up.
- **Point 3, reading across midnight:** Ran a throwaway test from 23:50 with a 15 minute limit and a story open for 16 minutes. Midnight reset the day so the story stayed open and no Time's Up appeared. The log split the time correctly: 590 seconds on 2026-12-17, 370 seconds on 2026-12-18, bars showing 9 and 6, and Today showed "6 min". The Time's Up card left open across midnight is finding 3.
- **Point 4, reading log agrees with what was read:** The midnight saved-data check above matched the screen bars and Today line. Existing `parents.spec.ts` checks 2 minutes of reading gives Today "2 min" and the last bar 2 minutes. Short sessions under 60 seconds show 0 whole minutes by rounding down; the saved seconds are still kept.
- **Point 5, Read Myself Only in stories:** Story Read Aloud controls, per-section read buttons, sound-off and failed notices and the finished line all check `readMyselfOnly`; existing `read-aloud.spec.ts` test passes through the real Parents' Corner row and checks the controls are gone, after reload too. Sound Lab animal names are finding 1.
- **Point 6, Kid Mode words, lock, links and rating:** Searched every string in `src/i18n/en.json` for pay, buy, purchase, price, support, donate, ads, free, offline, unlock, store, rating and rate. All money, ads, offline, rating and privacy strings live under `.parents.*` and render only behind the gate, plus `parents.rowPrivacy` text inside the privacy row page. `setup.safe` ("No ads, no accounts, works offline.") renders only on the first-launch grown-up setup screen, not Kid Mode. `setup.handoff.stepLock` is on the parent hand-over card and points at the My Trophies lock. Created `RateCard`, `SupportCard`, `openPlayPage` and `PLAY_PAGE` are only used inside `ParentsHome.tsx`. The only Kid Mode `<a>` is the internal skip link in `App.tsx`. The only `LockKey` in Kid Mode is the one in `MyTrophies.tsx`; the other uses are the Parents' Corner PIN row and the grown-up hand-over card. No Kid Mode screen shows a price, pay word, outside link or rating question.

## Not checked
- **Tablet, Space theme and 360x740 Extra large text:** this review focused on behavior on the phone 390x844 Day viewport; no layout or theme measurements were taken.
- **Real Android WebView, TTS, audio and Play Store:** can only be observed in the real Android app, not in the browser test runner.
- **Full `e2e/parents.spec.ts` and other suites:** not run by review rules; relevant test bodies were read and only targeted throwaway tests were run.

## Finished
