# T-REVIEW8: Readers and Saved Data

## Findings
### 1. A reader delete that fails still deletes all of that reader's drawings
- **How bad:** Wrong or confusing (permanent loss of the kid's drawings while the reader stays)
- **Sure:** Proven
- **Where:** Parents' Corner > Readers, phone 390x844, Day, `src/storage/profiles.ts:171`, `src/components/ReadersPanel.tsx:147`
- **Steps:** 1. Make Reader 2 with one saved drawing (`p2~page-review-1`). 2. Open Parents' Corner > Readers as Reader 1. 3. Block `Storage.prototype.setItem` for `wonderbook.profiles.v1`. 4. Tap Delete beside Reader 2, then tap the confirm button. 5. Read the saved drawing ids and saved profiles.
- **Happens:** The panel shows the delete error and Reader 2 stays in the list and in `wonderbook.profiles.v1`, but the saved drawing id list is `[]` (was 1). The drawings are gone for good. Same result on a second fresh run.
- **Should:** The delete must not remove the kid's drawings until the profile list save succeeds, or it must put them back when that save fails. Lesson in `.autopilot/lessons/saved-data.md`: when an action deletes or saves twice and the second step fails, undo the first.
- **Proof:**
```ts
await profiles(page, (api) => api.addProfile('Mia', 'fish', 'explorer'));
await page.evaluate(async () => {
  const api = await import('/src/storage/notebookPages.ts');
  await api.restoreNotebookPage({ id: 'p2~page-review-1', createdAt: Date.now(),
    paper: '#fffdf7', strokes: [{ color: '#111111', width: 6, erase: false,
    points: [{ x: 0.5, y: 0.5 }] }], thumbnail: '' });
});
await panel.locator('[data-reader-delete="p2"]').click();
await page.evaluate(() => {
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (key === 'wonderbook.profiles.v1') throw new Error('blocked');
    return original.call(this, key, value);
  };
});
await confirm.locator('[data-reader-delete-confirm-button]').click();
await expect(confirm.locator('[data-reader-error="delete"]')).toBeVisible();
expect((await pageIds(page)).filter((id) => id.startsWith('p2~'))).toHaveLength(1);
// Received length 0
```
- **Likely cause:** `deleteProfile` calls `removeKidPages(id)` first and then `saveProfiles(...)`; when `saveProfiles` returns false it does not restore the drawings.

### 2. Changing the daily reading limit only changes it for the reader in use
- **How bad:** Wrong or confusing (a kid can bypass the grown-up's daily limit by switching reader)
- **Sure:** Proven
- **Where:** Parents' Corner > Reading time, phone 390x844, Day, `src/hooks/useReadingTime.ts:173`, `src/storage/profiles.ts:130`
- **Steps:** 1. Add a second reader (Reader 2) while the saved limit is 0. 2. As Reader 1 open Parents' Corner and tap the 15 minute limit. 3. Read `wonderbook.screentime.v1` and `wonderbook.p2.screentime.v1`. 4. Switch to Reader 2 and read the limit shown and saved for Reader 2.
- **Happens:** Reader 1 gets `limitMinutes: 15`; Reader 2 still has `limitMinutes: 0` (no limit). The new reader only copies the limit when the profile is created (`addProfile`), so a reader made before the limit change never gets the new limit and can read past the parent's 15 minutes.
- **Should:** A limit set in Parents' Corner should apply to all readers on the device, since the copy says "Pick a daily limit for time with a story open" and the code comment in `addProfile` says "The daily limit carries over, so a new profile is never a way around it". Either save the limit once for the device or update every reader's saved screentime limit when it changes.
- **Proof:**
```ts
await profiles(page, (api) => api.addProfile('Mia', 'fish', 'explorer'));
const dialog = await unlockParents(page);
await dialog.locator('[data-parents-limit="15"]').click();
const saved = await page.evaluate(() => ({
  p1: JSON.parse(localStorage.getItem('wonderbook.screentime.v1') ?? 'null'),
  p2: JSON.parse(localStorage.getItem('wonderbook.p2.screentime.v1') ?? 'null'),
}));
// saved.p1.limitMinutes === 15, saved.p2.limitMinutes === 0
```
- **Likely cause:** `setLimitMinutes` calls `saveScreenTimeLimit`, which calls `setItem` for the active kid only.

### 3. A failed Local Data Reset deletes all drawings and then says the reset failed
- **How bad:** Wrong or confusing (all saved drawings are lost while progress and settings stay)
- **Sure:** Proven
- **Where:** Parents' Corner > Reset this device, phone 390x844, Day, `src/storage/reset.ts:34`
- **Steps:** 1. Save one drawing in the Field Notebook and one favorite. 2. Make `Storage.prototype.removeItem` throw for `wonderbook.*` keys (blocked storage). 3. Call Local Data Reset. 4. Read the saved drawing ids and localStorage keys.
- **Happens:** `clearAllWonderBookData()` returns `false` (the panel shows "Could not reset saved data right now."), the favorite key is still there, but the drawing list is `[]`. Same result on a second fresh run.
- **Should:** Do not clear the saved drawings before the localStorage reset has succeeded, or keep and put back the drawings if the localStorage step fails. The reset error promises the data was kept. Same saved-data lesson: when one delete succeeds and the next one fails, undo the first.
- **Proof:**
```ts
await page.evaluate(async () => {
  const api = await import('/src/storage/notebookPages.ts');
  await api.restoreNotebookPage({ id: 'page-review-reset-1', createdAt: Date.now(),
    paper: '#fffdf7', strokes: [{ color: '#111111', width: 6, erase: false,
    points: [{ x: 0.5, y: 0.5 }] }], thumbnail: '' });
  localStorage.setItem('wonderbook.favorites.v1', JSON.stringify(['blue-whale']));
});
const result = await page.evaluate(async () => {
  const original = Storage.prototype.removeItem;
  Storage.prototype.removeItem = function (key) {
    if (key.startsWith('wonderbook.')) throw new Error('blocked');
    return original.call(this, key);
  };
  const reset = await import('/src/storage/reset.ts');
  return reset.clearAllWonderBookData();
});
expect(result).toBe(false);
expect(await pageIds(page)).toContain('page-review-reset-1');
// Received []: the drawing was already cleared
```
- **Likely cause:** `clearNotebookPages()` runs first and has no undo when the later `removeSavedKey` loop throws.

### 4. With full storage the heart fills as saved even though nothing was saved
- **How bad:** Small (only when the storage is full; the favorite is lost on the next open with no message)
- **Sure:** Proven
- **Where:** Explore home, Today's Discovery heart, phone 390x844, Day, with `wonderbook.` writes throwing `QuotaExceededError`, `src/components/ExploreShelf.tsx:423`, `src/content/explore.ts:466`
- **Steps:** 1. Seed a completed setup. 2. Make `Storage.prototype.setItem` throw `QuotaExceededError` for `wonderbook.*` keys. 3. Open Explore and tap the Today's Discovery heart. 4. Read its `aria-pressed`, `wonderbook.favorites.v1`, and alert text.
- **Happens:** `aria-pressed` goes from `false` to `true`, `wonderbook.favorites.v1` stays `null`, and there are 0 `role="alert"` messages. The notebook and fact card save errors do show a message for the same failure.
- **Should:** Check the result of `saveFavorites` and either keep the heart off or show a short "could not save" message like the notebook and card saves do, so the screen does not claim the favorite was saved.
- **Proof:**
```ts
await page.addInitScript(() => {
  localStorage.setItem('wonderbook.preferences.v1', JSON.stringify({ readingLevel: 'explorer', setupComplete: true }));
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (key.startsWith('wonderbook.')) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
    return original.call(this, key, value);
  };
});
await page.goto('/');
const fav = page.locator('[data-discovery-favorite]').first();
await fav.click();
// before "false", after "true", stored null, alerts 0
```
- **Likely cause:** `saveFavorites` ignores the boolean from `saveIdList`; `toggleFavorite` updates React state without knowing the save failed.

## Checked and fine
- Three readers with their own stories, stars, hearts, drawings, cards, text size, theme and badges: made 3 readers, preloaded different `read`, `favorites`, `stars`, `badges`, `notebook`, `cards` and `preferences` values, switched with the real reader tiles, and checked stories count, stars count, text size, theme, notebook draft strokes and card entries on each; each reader saw only their own. Also read `localStore.ts` `SHARED_KEYS` (sound, voice, gate, pin, rateasked, copy, profiles are device shared by design). Existing family test in `e2e/readers.spec.ts` compares all saved keys for 4 readers.
- Switch while a story is open: ran `e2e/readers.spec.ts` "switching with a story open lands on Explore and Back unwinds each layer" on tablet, passed (phone skips because the story covers the reader control).
- Switch while a drawing is open: ran `e2e/readers.spec.ts` "a stroke drawn just before switching stays with the reader who drew it" on phone and tablet, both passed; each reader keeps only their own stroke in localStorage.
- Switch while a quiz is open: on phone the quiz page hides the tab bar and `[data-trophies-trigger]` has no visible box and is not hit by `elementFromPoint`, so the reader switcher cannot be opened from the quiz.
- Switch while a badge card is open: earned a badge card on Reader 1, opened My Trophies, switched to Reader 2; Reader 2 had 0 badge cards (all marked seen), switched back to Reader 1 and the card was still waiting and shown. No leak to the other reader.
- Rename, delete one, delete the reader in use, max readers: ran `e2e/readers.spec.ts` tests "add, edit and delete readers updates My Trophies at once", "four readers is the most and rows stay editable" and "the reader who is reading now cannot be deleted, and two-reader copy names them", all passed on phone.
- Two readers with the same name: added two readers both named Mia; rows showed `["Reader 1", "Mia", "Mia"]`, both tiles and rows worked, and delete used the reader id, so deleting one left the other Mia untouched.
- Broken saved data in saved keys: looped all 21 `wonderbook.*` keys (preferences, reader, favorites, stars, read, scholar, level, badges, days, readinglog, screentime, today, surprise, notebook, cards, sound, voice, gate, pin, profiles, rateasked) with cut text `{cut` and wrong type `123`, reloaded each time: the app opened every time (Explore or ParentSetup) and an unrelated localStorage key stayed intact. Also ran `e2e/profiles.spec.ts` "the first kid can be deleted too, and shared settings stay" with the old-save fixture, passed. Note: a broken `profiles.v1` list rebuilds readers with empty names by design (existing test).
- Full storage and blocked storage: with `setItem` throwing `QuotaExceededError` the app opens into Kid Mode; notebook and card quota errors are covered by existing tests in `e2e/notebook.spec.ts`. With `localStorage` blocked completely (getter throws `SecurityError`) the app opens at ParentSetup with no crash or white screen. The heart problem when storage is full is finding 4.
- Local Data Reset removes what it says and nothing else: ran the real reset flow from Parents' Corner; all `wonderbook.*` localStorage keys were gone, saved drawings were gone (seen in finding 3's setup), the setup screen came back, and an unrelated `unrelated.key` stayed `keep-me`. The failed-reset case is finding 3.
- Failed reader save and failed switch keep the reader and show the error line: existing `e2e/readers.spec.ts` tests cover blocked profile writes; code path in `ReadersPanel.tsx:147` and `ReaderSwitcher.tsx:113` keeps the panel open.

## Not checked
- Android SQLite safe copy and real device storage limits: cannot run native Android here; reviewed only the web working copy and existing unit/script tests references.
- Switch while a quiz is open on tablet: only measured on phone; the quiz covers the page there.

## Finished
