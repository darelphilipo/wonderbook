# WonderBook Last Run Digest — Run #230
- **Timestamp (UTC):** 2026-12-21T13:38:25.441Z
- **Outcome:** `main` | **Duration:** 328s | **Exit:** 1
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** 60 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M e2e/explore.spec.ts
 M package-lock.json
 M package.json
 M src/content/explore.ts
?? src/content/storySearch.ts
```

## OpenCode Signal / Error Tail
```
    Error: expect(locator).toBeVisible() failed
    Timeout: 5000ms
    Error: element(s) not found
      - Expect "toBeVisible" locator('[data-explore-shelf]').locator('[data-article-card="blue-whale"]') with timeout 5000ms
    Error Context: test-results/explore-WonderBook-explore-e6c2c-shows-whole-shelves-by-name-phone-retry1/error-context.md
  1 failed
$ grep -n "webServer" -A 12 playwright.config.ts 2>/dev/null || ls playwright*; echo "---"; cat test-results/explore-WonderBook-explore-e6c2c-shows-whole-shelves-by-name-phone/error-context.md 2>/dev/null | head -40
59-    timeout: 120_000,
- Following Playwright test failed.
# Error details
Error: expect(locator).toBeVisible() failed
Timeout: 5000ms
Error: element(s) not found
  - Expect "toBeVisible" locator('[data-explore-shelf]').locator('[data-article-card="blue-whale"]') with timeout 5000ms
$ sed -n 40,120p test-results/explore-WonderBook-explore-e6c2c-shows-whole-shelves-by-name-phone/error-context.md 2>/dev/null
+    await expect(cards).toHaveCount(spaceTotal, { timeout: 1000 }).catch(
-    await expect(cards).toHaveCount(spaceTotal, { timeout: 1000 }).catch(
✗ Edit e2e/explore.spec.ts failed
Error: Found 2 matches for oldString, but expected exactly one. Add more surrounding context to make oldString unique, or set replaceAll to true to replace every occurrence.
Error: Free usage limit reached. Connect a provider or subscribe to OpenCode Go to keep going, or switch models.
[WebServer] If you intend to import that asset, put the file in the src directory, and use /src/packs/starter/articles.json instead of /public/packs/starter/articles.json.
[WebServer] If you intend to use the URL of that asset, use /packs/starter/articles.json?url.
  ✓  16 [tablet] › e2e/explore.spec.ts:948:3 › WonderBook explore feature › search matches word starts and only reads the active reading level (7.1s)
[WebServer] Assets in public directory cannot be imported from JavaScript.
  ✓  19 [tablet] › e2e/explore.spec.ts:3088:3 › WonderBook explore feature › empty search offers three story picks and Surprise Me, all Back-aware (4.0s)
  ✓  20 [tablet] › e2e/explore.spec.ts:3171:3 › WonderBook explore feature › empty search on a shelf says why, keeps shelf picks and searches all stories (3.9s)
  ✓  21 [tablet] › e2e/explore.spec.ts:3219:3 › WonderBook explore feature › empty search in My favorites names the filter and searches all stories (3.4s)
  ✓  22 [tablet] › e2e/explore.spec.ts:3324:3 › WonderBook explore feature › Rex pops in once on Word to know and guide an empty search (3.5s)
  ✓  23 [tablet] › e2e/explore.spec.ts:4287:3 › WonderBook explore feature › reader shows a Word to know glossary that search can reach (3.6s)
  ✓  24 [tablet] › e2e/explore.spec.ts:6817:3 › WonderBook progress model › typing a search tucks Today's Discovery and Welcome back away, then brings them back (4.5s)
  1 skipped
  23 passed (31.8s)
> build · deepseek-v4.1-flash-free
```
