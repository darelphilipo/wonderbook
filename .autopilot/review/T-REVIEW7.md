# T-REVIEW7: Field Notebook

## Findings

### 1. On a phone, closing the Stamp picker with no stamp leaves the Stamp tab looking picked while the old tool still draws
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Field Notebook, phone 390x844, Day, `src/components/NotebookTools.tsx:365` (stamp tab) and `src/components/NotebookTools.tsx:191` (panel only follows tool changes)
- **Steps:** 1. Open Notebook as a fresh kid with no earned stamps. 2. Pick the Fill tool. 3. Tap the Stamp tab so the empty stamp picker opens. 4. Press Back to close the picker. 5. Look at the Stamp tab and the status line. 6. Tap the page.
- **Happens:** The Stamp tab stays pressed (`aria-pressed="true"`), the choice panel stays `data-notebook-choice-panel="stamp"` with the "Pick a stamp" button, and the status stays `Saved` instead of the stamp hint. Tapping the page adds a normal fill stroke (`data-notebook-strokes="1"`), not a stamp. The old Fill tool is still active even though Stamp looks selected.
- **Should:** The Stamp tab should only look selected when the stamp tool is really active, or closing the picker without choosing a stamp should return to the previous tool. Task point 1: every tool and stamp does what it shows.
- **Proof:** `await page.locator('[data-notebook-brush="fill"]').click(); await page.locator('[data-notebook-tool="stamp"]').click(); await page.goBack();` then read `aria-pressed` on the stamp tab (got `true`), status text (got `Saved`), and tap the canvas (stroke added, no stamp).
- **Likely cause:** The phone Stamp tab calls `setPanel('stamp')` before it knows a stamp is picked, and `useEffect(() => setPanel(panelForTool(tool)), [tool])` only resyncs the panel when `tool` changes. Closing the picker changes neither `panel` nor `tool`.

### 2. Saving a Fact card with the drawing and then tapping New page saves the same drawing twice
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Field Notebook, phone 390x844, Day, `src/hooks/useNotebookCard.ts:70` and `src/components/FieldNotebook.tsx:473`
- **Steps:** 1. Open Notebook and draw one line. 2. Tap Fact card, keep "Use my drawing" on, add a name and fun fact, and tap Save card. 3. Tap New page. 4. Open My saves.
- **Happens:** IndexedDB holds 2 saved pages from the single drawing, and My saves shows 2 Drawing entries plus the 1 Fact card (3 entries). Nothing was changed between saving the card and tapping New page.
- **Should:** Task point 3 says nothing is doubled. When the fact card already saved the current drawing as a page, New page should not save an identical second drawing page. It can reuse the page already linked to the card, or the card save should not leave the current canvas looking unsaved in a way that duplicates it.
- **Proof:** Draw, save a notebook Fact card with the drawing switch on, tap `[data-notebook-new]`, then read the `pages` store in IndexedDB (got 2 rows) and open My saves (got `drawings: 2`, `cards: 1`).
- **Likely cause:** `saveCardDrawing` always calls `saveNotebookPage` and links the new page to the card, while `startNewPage` later calls `saveCurrentPage` again because the current draft still has strokes and has no record of the page the card already created.

## Checked and fine
- Undo and redo after eraser, fill, and undoing every stroke: stroke counts went 2 to 1 to 2, 3 to 2 to 3, and 0 back to 3 on phone.
- Leaving before the 350 ms autosave by reload and by browser Back: after reload the notebook showed 1 stroke, and after Back then reopening it showed 2 strokes, so the draft was flushed both ways.
- Turning the tablet in the middle of a drawing, saving, and opening it: saved shape was 0.7577, the thumbnail was 600x793 (ratio 0.7566), and the viewer showed the whole image with `object-fit: contain`.
- 60 saved drawings: My saves listed 60 drawings, the scroll body had 19075px of content in 772px of space and scrolled to the last card, Back closed only My saves, and New page saved a 61st drawing.
- Tablet 1024x768 drawing controls and layout code were reviewed along with the existing notebook tests; no second issue was seen there.

## Not checked
- Fact card with empty boxes, long text, and a photo at runtime: only read the validation, `maxLength` limits (40 name, 60 habitat, 180 fact), and existing tests; did not run a fresh check in this review.
- A full browser storage quota message: only read `writePage`, `saveNotebookPage`, and the existing 200 page limit test; did not simulate a real quota failure.
- Delete drawing and Keep drawing in a fresh runtime pass: read the code and existing tests, but did not repeat those flows here.
- Color, size, and paper persistence beyond the stamp finding: read the state handling and existing tests, not fully exercised in this review.

## Finished
