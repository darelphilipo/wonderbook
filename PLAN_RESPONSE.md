# Plan Response: Notebook Regression After T-FIX26

Follow this before any queue task. It is about the 9 phone Notebook failures from the run #152 regression. Run #153 made those tests pass by adding `dismissBadges()` to `e2e/notebook.spec.ts` (it taps `Got it` first), but the app bug is still there.

## Cause (checked on a 390x844 phone)
T-FIX26 checks badges right after a Notebook save and shows the `New badge: First Drawing` card fixed above the phone tab bar. On phone that card covers the paper colors, Undo, New page, Fact card, Stamps and My saves until the kid taps `Got it`. The tests try to tap those buttons, the card is on top, and every click times out. Real kids hit the same wall mid-drawing, so this is an app bug, not a test bug.

## Fix
1. While the Field Notebook tab is open, do not show the badge card. Keep saving progress on the spot as T-FIX26 does, but hold the celebration and show it once when the kid leaves the Notebook (tab change), the same way other badges already appear on tab change. Look at `refreshBadges` and `onProgressChange` in `src/App.tsx` (line ~507) and `src/components/BadgeCelebration.tsx`.
2. Explore and My Trophies keep the T-FIX26 card exactly as it is now.
3. Remove the `dismissBadges()` helper and its calls from `e2e/notebook.spec.ts` (added in run #153). With the fix the card never shows in the Notebook, so the tests must pass without tapping `Got it`. Never skip or delete a test.
4. Update only the T-FIX26 test that expects the card inside the Notebook: it should now expect no card while drawing, then the First Drawing card after switching to Explore.
5. Add one phone test: draw, wait for `saved`, tap New page, and check that no fixed card covers any Notebook tool button.

## Checks
Run `npx playwright test e2e/notebook.spec.ts e2e/explore.spec.ts` on phone and tablet. When all pass, delete this file (and `.autopilot/regression-failures.md` if it exists), and add a one-line Done entry `T-FIX26b` in TASKS.md. Change no other features in this run.
