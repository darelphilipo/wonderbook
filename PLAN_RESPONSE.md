# Human / Gemini Approved Plan (Issue #16)

# Approved plan: T9c-4b (Place Explorer Stamps)

Split into 3 parts, one part per run. This plan is approved for all 3 parts, so do not write a new PLAN_REQUEST.md for them. Each part stays within 5 code files plus tests.

## First, in this run
1. Copy this whole plan into `.autopilot/research/T9c-4b.md`.
2. In `TASKS.md`, replace the T9c-4b task with the 3 tasks below, in this order, in the place where T9c-4b is now. Never leave a blank line under `## Queue`. Each one starts with "Read `.autopilot/research/T9c-4b.md` first."
   - **T9c-4b-1 (Notebook Split):** Part 1.
   - **T9c-4b-2 (Stamps in Saved Pages):** Part 2. Do after T9c-4b-1.
   - **T9c-4b-3 (Stamps Tool & Picker):** Part 3. Do after T9c-4b-2.
3. Add the T-PHOTO6 task (at the end of this plan) right after T9c-4b-3.
4. Delete `PLAN_RESPONSE.md`. Then build Part 1 only.

## Rules for all parts
- Saved drawings are never lost or changed. Keep the storage keys, the IndexedDB name and version 1, and the `strokes` list name. No migration.
- A stamp is one more item in the same `strokes` list, so order, Undo, New page, Keep drawing and the stroke count keep working.
- No new npm package. Main JS stays under 190 KB and CSS under 21 KB. Do not raise the limits.
- Run tests by name with `-g`, on phone and tablet. Never run the whole notebook file.

## Part 1: T9c-4b-1 (no change a kid can see)
Why: `FieldNotebook.tsx` is 767 lines, and main JS is at 188.5 of 190 KB.
Files: `src/App.tsx`, `src/components/FieldNotebook.tsx`, new `src/hooks/useSavedNotice.ts`, new `src/hooks/useNotebookCanvas.ts`.
1. Load `FieldNotebook` with `React.lazy` inside `Suspense` in `App.tsx`, and start the same `import()` once the app is idle after start, so the tab opens at once. A trial build took main JS to about 180 KB.
2. Move the saved note (its state, timer, refs and the celebration pause) into `useSavedNotice`.
3. Move the canvas size tracking, the paint effect, `drawLive` and the paint counters into `useNotebookCanvas`. Keep the "draw only the new stroke" path from T-FIX42 and the `data-notebook-paints` and `data-notebook-fills` values.
4. Change no behavior and no copy. `FieldNotebook.tsx` ends under 620 lines.
Tests to run by name: draws ink, New page, Keep drawing, fill bucket, T-FIX42, T-FIX59, switching tabs.

## Part 2: T9c-4b-2 (save and draw stamps, no button yet)
Files: `src/storage/notebookPages.ts`, `src/storage/notebookDraft.ts`, `src/components/notebookCanvas.ts`, `src/hooks/useNotebookCanvas.ts`, `src/components/FieldNotebook.tsx`.
1. New type `NotebookStamp = { stamp: string; x: number; y: number; size: 'small' | 'medium' | 'large' }`. `strokes` becomes a list of `NotebookStroke | NotebookStamp`. `x` and `y` are the middle of the stamp, 0 to 1.
2. The checks for a point and a stroke are copied in both storage files today. Keep one exported copy in `notebookPages.ts`, add the stamp check there (story id 1 to 80 letters, x and y 0 to 1, a known size) and use it in both files. A bad item is skipped and the rest of the page stays.
3. `compactPage` reads `stroke.points`, so it would crash on a stamp. Round a stamp's x and y and keep the rest.
4. Draw a stamp as a round cut from the middle of the story's thumb photo (`articleThumbSrc`), with a light ring and a gold line like `.stamps__ring`. Its width is a part of the page width: small 0.16, medium 0.24, large 0.34. So it keeps its place in previews and on other screens.
5. **Load pictures before painting.** Fill reads the pixels already on the canvas, so a stamp that shows up late makes Fill spill. Keep one cache of loaded pictures. When a page has stamps, load them all first, then paint once in order. A picture that fails, or a story that is gone, counts as loaded and is skipped when painting, but the item stays in the saved page.
6. `makeThumbnail` stays a plain function. Every caller (New page, Keep drawing, the Fact Card picture, the first run copy) waits for the page's pictures first, so no saved preview misses a stamp. If the kid leaves or the page changes while pictures load, drop the old paint.
7. The eraser paints over a stamp like over ink. That is fine.
Tests (put a saved page with stamps in storage): the stamp shows after a reload; an old page without stamps opens the same; a page with one bad item and one unknown story keeps its other lines and does not crash; ink, stamp, then Fill gives the same picture after a reload; New page keeps the stamp in the My saves preview; Keep drawing brings it back; the Fact Card picture shows it.

## Part 3: T9c-4b-3 (tool and picker)
Files: `src/components/NotebookTools.tsx`, new `src/components/NotebookStampPicker.tsx`, `src/components/FieldNotebook.tsx`, `src/i18n/en.json`, `src/styles/notebook.css`.
1. Add a 56px `Stamps` button with the same `Stamp` icon as My Trophies, in its own group with the label `Stamps`, right after Paper. Do not put it in the Tools group: on a phone, Size and Tools already fill all 6 spots of their row, and a third tool would push Paper, Fact card and My saves down. Paper uses 4 of its 6 spots, so Stamps shares that row and nothing moves at 390x844. On the tablet rail it is one more group. With a stamp picked it looks selected and shows that stamp's small photo.
2. It opens a full screen picker built like `StoryStamps`: the shared `Modal`, one Back on the left and no X, and the `.stamps__*` classes. It shows only earned stamps, newest first with `newestStamps`, and reads the list each time it opens. The first 12 photos load at once and the rest are lazy.
3. Above the stamps, 3 size buttons with words: `Small`, `Medium`, `Big`. Medium is picked at first, and the last size and last stamp are remembered while the Notebook is open.
4. Picking a stamp closes the picker and turns the tool on. Each tap on the page puts one down. Move it in from the edge so the whole stamp stays on the page. Same tap sound and haptic as Fill. The tool stays on until the kid picks another one.
5. A color tap while Stamps is on goes back to the last brush, as with Eraser. No color looks selected while Stamps is on.
6. While Stamps is on and the page is saved, the status line says `Tap your page to add the stamp.` Saving, failed and full messages still win.
7. With no stamps yet, the picker shows Rex and `Read a story to get a stamp.` The size buttons are hidden.
8. Copy goes in `src/i18n/en.json`, no em dashes. Stamps placed on a page give no points and no badge.
9. Add the picker to the screen list in `e2e/design-rules.spec.ts`. Search `e2e/` for `data-notebook-tool-group` and `data-notebook-brush` and fix any counts.
Tests on phone and tablet: only earned stamps show; put one down in each size; a tap in the corner keeps the whole stamp on the page; Undo removes only the stamp; reload keeps it; color goes back to the brush; no stamps shows the message; Back closes only the picker, also with a NEW BADGE card waiting; at 390x844 Paper, Stamps, Fact card and My saves are all above the bottom bar without scrolling; the button and label fit at 360x740 with Extra large text.

## Out of scope
Moving, turning or resizing a stamp after it is placed, two-finger resize, sticker packs, and any change to My Trophies.

## Extra task to queue
- [ ] **T-PHOTO6 (Two Better Photos):** (1) `saber-toothed-cat-3` shows a scimitar-toothed cat (its file title says `felino dientes de cimitarra`), a different animal from the Smilodon in the story, so its long teeth are missing. Reject that file with this reason and pick Smilodon art or a Smilodon skull, or keep one extra. (2) `dogs-2` shows four tiny dogs in a wide field. Pick a photo where a dog fills a good part of the picture. (3) In `attribution.json`, change `Real photograph` to `Artwork` for extras whose alt says drawing or painting. (4) Add to the Extinct animals line in `CONTENT_RULES.md` section More Photos: `Art or bones must be the same animal as the story, checked against the file title and Commons page, not only a cousin.` Look at both new photos with the Read tool. `npm run build` passes.
