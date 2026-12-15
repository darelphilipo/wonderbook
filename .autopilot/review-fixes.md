# Priority #0 UI Fix (ArticleReader Sticky Header Overlap)

1. In `ArticleReader` / `Modal` (`src/styles/explore.css` & `src/styles/shell.css`), stop using `position: sticky` inside a padded scroll container for the `A- / Size / A+ / X` bar. Instead, make the modal a flex column (`overflow: hidden`) with a fixed non-scrolling top header (`background: var(--bg-surface)`, bottom border `1px solid var(--border-subtle)`, full padding below button shadows) and a separate `overflow-y: auto` body wrapper so scrolled headings and text never peek above or clip behind the top controls.
2. Soften the `.wb-fact-card` / Quick Facts list styling in `ArticleReader` so facts look like calm read-only callouts rather than 3D tappable buttons.
3. Add a Playwright phone (`390x844`) scroll assertion in `e2e/explore.spec.ts` verifying that after scrolling `ArticleReader`, the header bar's bounding box stays flush at the top of the modal and does not overlap visible text.
