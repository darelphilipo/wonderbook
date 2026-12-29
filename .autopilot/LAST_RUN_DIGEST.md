# WonderBook Last Run Digest — Run #562
- **Timestamp (UTC):** 2026-12-29T06:55:15.353Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 161 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** fail

## Changed Files
```
M .autopilot/state.json
 M e2e/design-rules.spec.ts
 M e2e/fact-card.spec.ts
 M e2e/quiz.spec.ts
 M e2e/story.spec.ts
 M e2e/tablet-turn.spec.ts
 M e2e/tablet-wide.spec.ts
 M src/components/ArticleReader.tsx
 M src/components/StoryBar.tsx
 M src/styles/reader.css
?? e2e/_tmp-debug.spec.ts
```

## Smoke E2E Failure Tail
```
    Error Context: test-results/smoke-WonderBook-app-shell-3e223-mall-and-components-offline-phone-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-3e223-mall-and-components-offline-phone-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-3e223-mall-and-components-offline-phone-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  2) [tablet] › e2e/smoke.spec.ts:1026:3 › WonderBook app shell › keeps source files small and components offline 
    Error: expect(received).toEqual(expected) // deep equality
    - Expected  - 1
    + Received  + 3
    - Array []
    + Array [
    +   "styles/reader.css: 1618 lines (max 1500)",
    + ]
      1052 |     check('components', 1000, true);
      1053 |     check('styles', 1500, false);
    > 1054 |     expect(offenders).toEqual([]);
           |                       ^
      1055 |   });
      1056 |
      1057 |   test('keeps localStorage and indexedDB inside src/storage', async () => {
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:1054:23
    Error Context: test-results/smoke-WonderBook-app-shell-3e223-mall-and-components-offline-tablet/error-context.md
    Retry #1 ───────────────────────────────────────────────────────────────────────────────────────
    Error: expect(received).toEqual(expected) // deep equality
    - Expected  - 1
    + Received  + 3
    - Array []
    + Array [
    +   "styles/reader.css: 1618 lines (max 1500)",
    + ]
      1052 |     check('components', 1000, true);
      1053 |     check('styles', 1500, false);
    > 1054 |     expect(offenders).toEqual([]);
           |                       ^
      1055 |   });
      1056 |
      1057 |   test('keeps localStorage and indexedDB inside src/storage', async () => {
        at /home/runner/work/wonderbook/wonderbook/e2e/smoke.spec.ts:1054:23
    Error Context: test-results/smoke-WonderBook-app-shell-3e223-mall-and-components-offline-tablet-retry1/error-context.md
    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/smoke-WonderBook-app-shell-3e223-mall-and-components-offline-tablet-retry1/trace.zip
    Usage:
        npx playwright show-trace test-results/smoke-WonderBook-app-shell-3e223-mall-and-components-offline-tablet-retry1/trace.zip
    ────────────────────────────────────────────────────────────────────────────────────────────────
  2 failed
    [phone] › e2e/smoke.spec.ts:1026:3 › WonderBook app shell › keeps source files small and components offline 
    [tablet] › e2e/smoke.spec.ts:1026:3 › WonderBook app shell › keeps source files small and components offline 
  1 skipped
  37 passed (1.0m)
```

## OpenCode Signal / Error Tail
```
    Error Context: test-results/tablet-turn-T-NEW16-turnin-a0241-eeps-the-place-in-the-story-tablet/error-context.md
    Error: expect(received).toBeGreaterThanOrEqual(expected)
    Error Context: test-results/tablet-turn-T-NEW16-turnin-a0241-eeps-the-place-in-the-story-tablet-retry1/error-context.md
  1 failed
$ git status --short && git diff --stat && echo ==== && npx playwright test e2e/tablet-turn.spec.ts -g "T-NEW16" 2>&1 | grep -E "✓|✘|passed|failed|Error:" | tail -40
  // A broken story file shows the calm story error screen with Back. The
  // loader forgets failed loads, so opening the story again tries once more.
  if (error) throw error;
$ npx playwright test e2e/tablet-wide.spec.ts --trace off 2>&1 | grep -E "✓|✘|passed|failed|Error:|expect\(" | tail -50
$ npx playwright test e2e/story.spec.ts e2e/tablet-turn.spec.ts e2e/tablet-wide.spec.ts e2e/read-aloud.spec.ts e2e/fact-card.spec.ts --trace off -g "T-NEW13b: story bar holds Card and Longer/Shorter at 390x844 with one job each|reader uses the grown-up level, grows type, then Back closes|T-NEW16: story fits and scrolls on the right at|opens a wide two-pane story with the cover panel on the left and Back closes it|T-NEW13b: all four story bar buttons fit at|Explorer kids can try the Scholar version after finishing a story without changing their level|T-NEW16: the longest story title and hook fit on the left while only the right part scrolls|a story makes a fact card filled in from the story and stays Back-aware|T-NEW12a: story top at|tablet story blocks share one centered 640px left edge" 2>&1 | grep -E "✓|✘|passed|failed|Error:|expect\(" | tail -80
$ npx playwright test e2e/story.spec.ts e2e/tablet-turn.spec.ts e2e/design-rules.spec.ts e2e/explore.spec.ts e2e/orrery.spec.ts e2e/quiz.spec.ts e2e/read-aloud.spec.ts e2e/bars.spec.ts --trace off -g "shows photo and title with a calm loading block, then the story, facts and quiz|T-NEW16: turning the tablet keeps the place in the story|same slot keeps the same icon, button and label look \(T-STYLE1a\)|kid text uses the five-step type scale with a 14px floor|doorway, orrery controls and planet card fit at 360x740 with Extra large text|Switching between the shorter and longer story keeps the quiz question and answer|photos and quiz keep the voice playing, while a fact card stops it|Longer story needs its own I read it! tap and Back still closes in one step|bars redraw after scrolling on every tab, after a late list and inside a story|Solar System Orrery follows the rules with one exit and a centered planet card" 2>&1 | grep -E "✓|✘|passed|failed|Error:|expect\(" | tail -80
$ npx playwright test e2e/design-rules.spec.ts e2e/explore.spec.ts e2e/fact-card.spec.ts --trace off -g "story reader follows the rules, with one exit and a short line length|Top 10 follows the rules with one row of lists, a sideways card row on tablets and one exit in its story|Guess the Sound game follows the rules with one exit|story crash leaves header and tabs working and Back closes it|Notebook stamp picker follows the rules with one exit|both fact card sheets keep exactly one exit|Explore, reader, Days Old, My Trophies and Notebook clear the gesture bar|quiz page keeps one exit and Back walks out past a waiting new badge card|explore shelf searches, filters, reads a story and keeps favorites|the fact card close X never covers the story photo row while scrolling" 2>&1 | grep -E "✓|✘|passed|failed|Error:|expect\(" | tail -80
    Error: expect(received).toBeLessThan(expected)
1429-  scroll-padding-bottom: calc(104px + var(--wb-safe-bottom));
npx playwright test e2e/design-rules.spec.ts --trace off -g "Explore, reader, Days Old, My Trophies and Notebook clear the gesture bar" 2>&1 | grep -E "✓|✘|passed|failed|Error:|expect\(" | tail -30
    top: calc(64px + var(--wb-safe-top));
    bottom: 0;
    left: 148px;"""
new="""  .reader-page .reader__head {
    position: fixed;
    bottom: var(--wb-safe-bottom);
assert old in s
s=s.replace(old,new)
p.write_text(s)
PY
✘  2 [tablet] › e2e/design-rules.spec.ts:2002:3 › WonderBook design rules (DESIGN_SYSTEM.md 5 to 8) › Explore, reader, Days Old, My Trophies and Notebook clear the gesture bar (3.5s)
  ✓  1 [phone] › e2e/design-rules.spec.ts:2002:3 › WonderBook design rules (DESIGN_SYSTEM.md 5 to 8) › Explore, reader, Days Old, My Trophies and Notebook clear the gesture bar (4.3s)
  ✘  3 [tablet] › e2e/design-rules.spec.ts:2002:3 › WonderBook design rules (DESIGN_SYSTEM.md 5 to 8) › Explore, reader, Days Old, My Trophies and Notebook clear the gesture bar (retry #1) (2.5s)
      2062 |     await expect(reader).toBeVisible();
    > 2063 |     expect(await lowestAtEnd('[role="dialog"] .modal__body')).toBeLessThan(
  1 passed (8.6s)
> build · deepseek-v4.1-flash-free
```
