# Human / Gemini Approved Plan (Issue #17)

# Approved plan: T4 (A Safe Second Copy in SQLite)

Split into 3 parts, one part per run. This plan is approved for all 3 parts, also where a part touches more than 5 files, so do not write a new PLAN_REQUEST.md for them.

## The idea
Every screen reads saved data at once, without waiting, and SQLite can only answer later. Moving everything would mean rewriting every screen and could lose progress. So nothing moves:
- `localStorage` and the Notebook IndexedDB stay the working copy, with the same keys and the same formats.
- On Android, every saved change is also written to SQLite a moment later. If Android ever clears the web storage, the app fills it again from SQLite at start.
- On the web nothing changes, and no SQLite code is loaded.

## First, in this run
1. Copy this whole plan into `.autopilot/research/T4.md`.
2. In `TASKS.md`, replace the T4 task with the 3 tasks below, in this order, in the same place. Never leave a blank line under `## Queue`. Each one starts with "Read `.autopilot/research/T4.md` first."
   - **T4a (One Door for Saved Data):** Part 1.
   - **T4b (Safe Copy of Progress):** Part 2. Do after T4a.
   - **T4c (Safe Copy of Drawings):** Part 3. Do after T4b.
   Then change "Do after T4" in T10a to "Do after T4c".
3. In `AGENTS.md`, make two small changes:
   - In rule 2, change "must be stored locally in SQLite (with IndexedDB fallback on web) using schema-safe migrations" to "must be stored locally (`localStorage` and IndexedDB as the working copy, with a second copy in SQLite on Android) using schema-safe changes".
   - At the end of the "Saved data:" bug pattern add: "All saved keys are read and written through `src/storage/localStore.ts`, so the Android safe copy never misses one. The safe copy is never emptied because the working copy looks empty, only by a reset or a delete the kid or parent asked for."
4. Delete `PLAN_RESPONSE.md`. Then build Part 1 only.

## Rules for all parts
- Never lose or change saved data. No key, format, IndexedDB name or version changes, and no cleanup of old keys.
- A SQLite problem never shows a message, never blocks a screen and never crashes the app. The app then works as it does today.
- No new npm package. Main JS stays under 190 KB: `savedCopy.ts` is loaded with a dynamic `import()` and only when `isNativeSqliteAvailable()` is true.
- Run Playwright tests by name with `-g`, on phone and tablet.

## Part 1: T4a (no change a kid can see)
1. Add `src/storage/localStore.ts` with `getItem`, `setItem`, `removeItem` and `savedKeys()` (all `wonderbook.` keys). They call `window.localStorage` and let errors through exactly as now, so every existing `try/catch` and the "storage is full" check keep working.
2. Add `onSavedChange(listener)`. The listener gets the key after each successful `setItem` or `removeItem` of a `wonderbook.` key. Nothing listens yet.
3. Replace each `window.localStorage` call in `src/storage/` (`cards`, `gate`, `kidProgress`, `notebookDraft`, `notebookPages`, `preferences`, `readingLog`, `reset`, `screenTime`, `sound`) with these functions. Change nothing else in those files.
4. Make the smoke test `keeps localStorage and indexedDB inside src/storage` stricter: `window.localStorage` appears only in `localStore.ts`, and `indexedDB` only in `notebookPages.ts`.
Tests by name: that smoke test, the saved-data fixture test (T-QA3), and the Parents' Corner data reset.

## Part 2: T4b (reading level, progress, badges, log, Fact Cards, PIN)
Files: `sqliteBridge.ts`, new `savedCopy.ts`, `main.tsx`, `reset.ts`, new `scripts/test-saved-copy.mjs`.

**Table.** Create it each time the database opens. Keep the database version at 1, and remove the empty `runPendingMigrations`:
`CREATE TABLE IF NOT EXISTS saved (kind TEXT NOT NULL, id TEXT NOT NULL, part INTEGER NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, id, part));`
- `kind` is `key` (id = the storage key) or `page` (id = the drawing id, Part 3).
- Android cannot read one row bigger than about 2 MB, so split values into parts of 400,000 characters (0, 1, 2...) and join them in order. Never cut an emoji in half: if the last character of a part is the first half of one (`\uD800` to `\uDBFF`), end that part one character earlier.
- To write one item, delete all its parts and insert the new ones in one `executeSet` with `transaction: true`. Never send an empty set. Always use `?` values, never text glued into SQL.

**`savedCopy.ts`** holds the rules. It gets the database and the storage passed in, so it can be tested without a phone:
1. Changes collect in a list of keys and are written 500 ms later, and at once when the app goes to the background (`visibilitychange` to hidden). Read the value at the moment of writing. Only one write at a time. A failed key stays in the list for the next try.
2. A marker key `wonderbook.copy.v1` = `1` in `localStorage` says "this phone's working copy is alive".

**At start (Android only)**, in `main.tsx` before the first render:
- Marker is there: render at once. Then, in the background, write every key that differs from SQLite and remove `key` rows whose key is gone.
- Marker is missing and SQLite has no rows (first start after this update): copy all keys in one transaction, then set the marker.
- Marker is missing and SQLite has rows (web storage was cleared): put every SQLite key back into `localStorage`, then set the marker, then render.
- Marker is missing and SQLite fails or takes over 4 seconds: render anyway. For this whole session write nothing to SQLite and do not set the marker, so an empty app never overwrites a good copy. If the late answer arrives after the render, ignore it.

**Reset in Parents' Corner** must also clear the copy, or old progress would come back:
1. Clear the drawings as today, and stop if that fails.
2. Set a flag `wonderbook-copy-clear` = `1` (this name does not start with `wonderbook.`, so the reset keeps it). Then remove the keys as today.
3. Empty the waiting list, wait for a running write, delete all rows from `saved`, set the marker again and remove the flag.
4. If SQLite does not answer in 3 seconds, the reset still counts as done and the flag stays. At start, a set flag means: delete all rows first, before anything is put back.

**`scripts/test-saved-copy.mjs`** runs with plain Node, with a fake storage and a small fake database. Cover: first start copies all; cleared storage comes back complete; a database error leaves the copy untouched and does not set the marker; an answer after 4 seconds is ignored; a changed and a removed key both reach the copy; a failed write is tried again; a value of 1,000,000 characters with emoji on the cut points comes back the same; reset leaves both empty, and stays empty after a restart when the database failed during the reset.
Playwright by name: first launch, saved-data fixture, reset, and no SQLite file fetched in the browser. Then run `npm run build`.

## Part 3: T4c (saved drawings)
Files: `notebookPages.ts`, `savedCopy.ts`, `sqliteBridge.ts`, `scripts/test-saved-copy.mjs`.
1. After a drawing is saved in IndexedDB, copy it as `kind = 'page'` with the whole record as JSON. After a drawing is removed there, remove its rows. The kid never waits for this.
2. After the first render, in the background and one drawing at a time, compare the ids:
   - In IndexedDB but not in SQLite: copy it to SQLite.
   - In SQLite but not in IndexedDB: put it back with the same id, because Fact Cards point to it. Stop at the 200 limit. It is better that a deleted drawing comes back once than that a kept one is lost.
   - IndexedDB could not be read: change nothing on either side.
3. Read the ids first, then one drawing at a time, never all drawings in one query. Check each one with the existing `normalizePage` and skip broken ones.
4. If My saves is open when drawings come back, it reloads its list.
5. The reset from Part 2 already deletes every row, drawings too. A reset during the compare stops the compare first.
Tests: add to `scripts/test-saved-copy.mjs`: a new drawing is copied, a deleted one is gone from both, lost drawings come back with the same id and their Fact Card still opens them, an unreadable IndexedDB deletes nothing, and a reset during the compare leaves both empty. Playwright by name: Keep drawing, delete a drawing, linked Fact Card, reset.

## Not in this plan
No tables per feature, no story text in SQLite, no encryption, no cloud backup, no sibling profiles. T10a can later add its own keys, and the same table will copy them.
