# Priority #0 Regression Fixes

1. **Header Mute button active contrast (`src/styles/shell.css`):** When sound is ON (gold/yellow active fill), set the speaker icon color/stroke to dark ink (`#1F1912`, contrast >= 7:1) instead of light yellow-on-gold.
2. **Nav rail active tab highlight (`src/components/TabBar.tsx` / `src/styles/shell.css`):** Ensure only the currently selected tab displays an active highlight—switching to `Field Notebook` (or `Sound Lab` / `Top 10`) must clear `Explore`'s active green highlight.
3. **Playwright assertions:** Add assertions in `e2e/smoke.spec.ts` verifying only 1 tab has active styling when switching tabs, and that the active Sound-ON header button uses dark high-contrast icon color.
