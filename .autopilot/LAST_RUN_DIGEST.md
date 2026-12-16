# WonderBook Last Run Digest — Run #57
- **Timestamp (UTC):** 2026-12-16T15:39:37.574Z
- **Outcome:** `main` | **Duration:** 202s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** no | **Tokens:** 31 tokens
- **Review:** FIX_NEEDED | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/explore.spec.ts
 M src/components/ExploreShelf.tsx
 M src/content/explore.ts
 M src/i18n/en.json
 M src/styles/explore.css
```

## Reviewer Notes
- PASS (1) Offline / no login / no ad leaks: all changes are local React/CSS/data; src/content/explore.ts and ExploreShelf.tsx add zero network calls, zero accounts/PII, and the new next-read cards only resolve ids from bundled STARTER_ARTICLES via relatedStories().
- PASS (2) Touch targets & dual viewports: .reader__next-card uses min-height: var(--tap) (= 56px in tokens.css:78), width 100%, 2px border + 4px lip press state, focus-visible outline; grid is 1 column by default and 2 columns inside @media (min-width: 900px), so phone 390x844 stacks and tablet 1024x768 sits side-by-side (verified in the e2e layout asserts, and the targeted spec passes on both projects).
- PASS (3) Android/Browser Back: the reader swaps article inside the same mounted <ArticleReader>/<Modal> (same tree position, no key change), and useOverlayHistory only depends on [isOpen], so no extra history entry is pushed per next-read tap; one Back closes the reader. Call > page.goBack() is asserted (e2e/explore.spec.ts:1848). Scroll reset is wired through Modal resetKey={article.id}.
- FIX (behaviour) src/components/ExploreShelf.tsx:604-606 vs :80-83: a next-read card plays playSound('tap') + hapticTap(), then calls onOpenArticle -> showArticle() which plays playSound('story-open') + hapticTap() again. Because playSound throttles at 60ms the 'story-open' earcon is swallowed by the 'tap' (so the swap sounds different from opening the same story from the shelf), and a native device gets a double haptic buzz. Remove the duplicate playSound/hapticTap from the card onClick and let showArticle own the feedback.
- FIX (test quality) e2e/explore.spec.ts:1792: expect(index).toBeLessThan(READER_RELATED_COUNT) is tautological (index comes from entries() of a 2-item array whose count was already asserted at :1781) - delete it. And :1742 expect(article.related ?? []).not.toContain(article.id) asserts on fixture shape, not on relatedStories() behaviour; it is redundant with the picks loop and should be dropped or replaced by asserting that relatedStories() skips unknown ids from `related` (which is only exercised in the synthetic `custom` case at :1754).
- MINOR (test quality) e2e/explore.spec.ts:1760: expect(custom[1].id).not.toBe('blue-whale') is a weak assertion; assert custom[1] is a real Starter story and not the duplicate 'petra'. Also the test mixes ~30 lines of pure unit assertions over all 12 STARTER_ARTICLES into a page-level spec that runs twice (phone + tablet) - acceptable only because there is no unit runner, but it inflates the 1852-line explore.spec.ts.
- MINOR (a11y) src/components/ExploreShelf.tsx:600: the card's aria-label ('Read {title}') overrides its visible text, dropping the visible subject badge ('Animals'/'Space'/'History') from the accessible name (WCAG 2.5.3 Label in Name). The visible 'Read story' CTA is also hidden from screen readers while the card already has the 'Read {title}' name; consider keeping the badge inside the name or dropping the aria-label and relying on structured text.
- MINOR (state) ArticleReader keeps local sizeOpen state across a story swap, so an open Aa size popover stays open over the new story; close it when article.id changes if that looks odd on the phone.
- MINOR (dead config) No story in src/content sets `related:` (grep shows only doc comments), so the pack-supplied path in relatedStories() is only reached by the synthetic test; fine as opt-in, but either seed at least one pack with `related` or trim the README/CONTEXT wording so it does not imply content uses it yet.
- MINOR (docs) README.md line 18 (in the changed line) still contains the pre-existing duplicated phrase 'a "Showing N stories" count sits right above the grid, a "Showing N stories" count sits right above the grid'; worth cleaning while this line is being edited.
