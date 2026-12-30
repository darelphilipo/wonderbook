# T-REVIEW11: Every Screen in Every Size

## Findings
No proven problems found. Every screen in `scripts/app-screens.mjs` (33 screens: 12 `SCREENS` and 21 `MORE_SCREENS`) opened at all 7 requested sizes in Day and Space, and the layout checks below found no problem. Details of what was measured are in "Checked and fine".

## Checked and fine
- 1) Nothing wider than the page: `CHECK` (page scrollWidth minus innerWidth > 1) returned no hits on all 33 screens at 360x640, 360x740 with Extra large text, 844x390, 1024x768, 1200x640, 1500x940 and 950x1500, in Day and Space (462 screen/layout/theme runs). No screen failed to open.
- 2) No button under 56px: measured every visible `button, a[href], [role="button"], input, select, textarea` box (excluding hidden, inert, off-screen, and large page-background tap areas over 60% viewport height). Zero boxes were under 55.5px wide or tall on any run.
- 3) No two buttons over each other: pairwise box overlap check with fixed/sticky/absolute layers and card-sized containers filtered out. The only hits were in Notebook at phone widths: the horizontally scrolling color row (`[data-notebook-colors]`) has Green at x 252..308 and Blue at x 310..366 while the Size button is at x 284..340 at 360x740 Extra large text. The screenshot shows Green is clipped cleanly at the scroll row edge and Blue is off to the right in the swipe row, not drawn under the Size button. This is the normal clipped edge of a horizontal swipe row, the same case `CHECK` already allows for swipe rows, so not reported as an overlap. No other overlap hits in any layout or theme.
- 4) No button under a bar or outside the screen: `CHECK` reported zero hits for buttons under the clock, under the Android buttons, off the side, or under the phone story bar, at every size with pretend Android bars (32px top, 64px bottom) on tablets.
- 5) No word cut off or broken in the middle: `CHECK` found zero cut-off text boxes across all 462 runs. A word-rect walk over every visible word found no word split across two lines, and no element used `overflow-wrap: anywhere` or `word-break: break-all`.
- 6) Text contrast: Not checked in this run (time cap). The layout sweep did not measure pixels. Existing `e2e/themes.spec.ts` still covers real-pixel contrast on the main screens in Day and Space at default sizes, but the full 33-screen x 7-size matrix was not measured here.
- 7) Photo boxes on tablets: The only visible image boxes with height/width over 1.5 on tablets were the intentional tall left photo panes in landscape layout:
  - Explore 1024x768: 320x768 (2.40), Explore 1200x640: 379x640 (1.69), Explore 1500x940: 392x940 (2.40), photo `olympus-mons.webp`.
  - Story 1024x768: 320x511 (1.60), 1500x940: 392x720 (1.84), photo `olympus-mons.webp`.
  - Top 10 1024x768: 320x768 (2.40), 1200x640: 379x640 (1.69), 1500x940: 392x940 (2.40), photo `lightning-3-thumb.webp`.
  - Planet 1024x768: 369x576 (1.56), 1500x940: 392x748 (1.91), photo `saturn-rings.webp`.
  Checked screenshots of Explore and Top 10 at 1024x768: the subjects (volcano terrain, lightning bolt, Saturn rings) are clearly in view and the tall left pane is the intended landscape tablet design in CONTEXT and DESIGN_SYSTEM. Upright tablet 950x1500 had zero hits (wide top photo layout), and phone layouts had none. So no thin-slice photo problem.
- All layout measurements used a throwaway `e2e/zz-review.spec.ts` based on `scripts/app-screens.mjs` (`home`, `START`, `pretendBars`, `CHECK`, `REAL_BARS`) and `seedSeenBadges`, run with `--project=phone` at each custom viewport. Day used `theme: "storybook"`; Space set `data-theme="space"` after `home` (including setup screens).

## Not checked
- 6) Contrast on every screen in every size and theme: not measured because of the 22 minute cap. This needs the real-pixel method from T10b across all 33 screens at all 7 sizes in Day and Space.
- Motion, tap targets in real Android WebView, sound and Read Aloud were not part of this layout task.

## Finished
