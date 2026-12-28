# WonderBook Last Run Digest — Run #525
- **Timestamp (UTC):** 2026-12-28T09:54:49.041Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 161 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M DESIGN_SYSTEM.md
 M e2e/design-rules.spec.ts
 M e2e/explore.spec.ts
 M e2e/helpers.ts
 M e2e/levels.spec.ts
 M e2e/orrery.spec.ts
 M e2e/sound.spec.ts
 M src/App.tsx
 M src/components/ExploreControls.tsx
 M src/components/ExploreShelf.tsx
 M src/components/explorePlace.ts
 M src/i18n/en.json
 M src/main.tsx
 M src/styles/explore.css
?? src/components/ShelfPage.tsx
?? src/styles/shelf-page.css
```

## OpenCode Signal / Error Tail
```
2429:    await shelf.locator('[data-article-open="blue-whale"]').click();
    await page.waitForTimeout(120);
    await page.waitForTimeout(90);
      await page.waitForTimeout(90);
    await page.waitForTimeout(100);
4. **Tests keep guarding.** A test that checks an old color, shadow or place is changed to check the new one in the same run. A test that checks size, overlap, Back, sound, saving or contrast is never made weaker. If one fails, the new layout is wrong.
| Late screens flash empty or break | `lazyPart`, the `warm()` list, and a small error boundary for each part | `every tab opens with no blank page` |
    // Decode each plate in the page so a missing or broken file fails loudly.
                  probe.onerror = () => resolve(src);
5990:      if (!target) throw new Error('Space shelf chip missing');
    await expect(shelf.locator('[data-shelf-try-card]')).toHaveCount(0);
    await expect(shelf.locator('[data-days-old-open]')).toHaveCount(0);
    // T-NEW5: story cards have no separate Read story link; the whole photo
    // card is one button, with the text block aligned to the bottom.
    const firstCard = shelf.locator('[data-article-card]').first();
    const cardBox = (await firstCard.boundingBox())!;
    await expect(firstCard.locator('[class$="__more"]')).toHaveCount(0);
    await expect(
      firstCard.getByText(copy.explore.openStory, { exact: true }),
    ).toHaveCount(0);
    const openButton = firstCard.locator('[data-article-open]');
    const openBox = (await openButton.boundingBox())!;
    expect(Math.abs(openBox.x - cardBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(openBox.y - cardBox.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(openBox.width - cardBox.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(openBox.height - cardBox.height)).toBeLessThanOrEqual(1);
    const textBox = (await firstCard.locator('.shelf-card__text').boundingBox())!;
    const textGap = cardBox.y + cardBox.height - (textBox.y + textBox.height);
    expect(textGap).toBeGreaterThanOrEqual(12);
    expect(textGap).toBeLessThanOrEqual(24);
    // On tablet cards share a row and their bottom text lines up too.
    if (testInfo.project.name === 'tablet') {
      const rowCards = await Promise.all(
        [0, 1].map(async (index) => {
> build · deepseek-v4.1-flash-free
```
