import { expect, test } from '@playwright/test';
import { STARTER_ARTICLES } from '../src/content/explore';
import {
  SURPRISE_HISTORY_LIMIT,
  leastExploredCategory,
  pickSurpriseRecommendation,
  recommendStories,
  scoreCandidates,
  trailReasonText,
} from '../src/content/recommend';
import { format } from '../src/i18n';
import { copy, seedKidMode } from './helpers';

test.describe('Wonder Trail recommendation engine', () => {
  test('scores related stories, shared tags and shelf streaks', () => {
    // Manifest tags and tiers ride along on the bundled stories.
    const whale = STARTER_ARTICLES.find((item) => item.id === 'blue-whale')!;
    expect(whale.tier).toBe('iconic');
    expect(whale.tags).toContain('ocean');

    // A hearted story links related ideas (+3) and shared tags (+1.5 each).
    const picks = scoreCandidates({
      readIds: [],
      favoriteIds: ['blue-whale'],
      starIds: [],
    });
    const emperor = picks.find((pick) => pick.article.id === 'emperor-penguin')!;
    expect(emperor.score).toBeCloseTo(3 + 1.5 + 0.5, 5);
    expect(emperor.reason).toEqual({ kind: 'liked', title: 'Blue Whale' });
    expect(trailReasonText(emperor.reason)).toBe(
      format(copy.explore.trail.reasons.liked, { title: 'Blue Whale' }),
    );

    const honeybee = picks.find((pick) => pick.article.id === 'honeybee-dance')!;
    expect(honeybee.score).toBeCloseTo(1.5 + 0.5, 5);
    expect(honeybee.reason).toEqual({ kind: 'likeStory', title: 'Blue Whale' });

    // Quiz stars count as liked stories too.
    const starred = scoreCandidates({
      readIds: [],
      favoriteIds: [],
      starIds: ['saturn-rings'],
    });
    const olympus = starred.find((pick) => pick.article.id === 'olympus-mons')!;
    expect(olympus.score).toBeCloseTo(1.5, 5);
    expect(olympus.reason).toEqual({
      kind: 'likeStory',
      title: 'Saturn’s Rings',
    });

    // Recently read links (+3), shared read tags (+0.5 each) and a same-shelf
    // streak (-1) all apply to unread stories only.
    const streak = scoreCandidates({
      readIds: ['great-wall', 'pyramids-of-giza', 'petra'],
      favoriteIds: [],
      starIds: [],
    });
    expect(streak.some((pick) => pick.article.id === 'great-wall')).toBe(false);
    const roman = streak.find((pick) => pick.article.id === 'roman-aqueducts')!;
    expect(roman.score).toBeCloseTo(3 + 1 - 1, 5);
    expect(roman.reason).toEqual({
      kind: 'read',
      title: 'The Great Wall of China',
    });
    expect(trailReasonText(roman.reason)).toBe(
      format(copy.explore.trail.reasons.read, {
        title: 'The Great Wall of China',
      }),
    );
  });

  test('cold start shows iconic stories from every shelf', () => {
    const picks = recommendStories({
      readIds: [],
      favoriteIds: [],
      starIds: [],
    });
    expect(picks).toHaveLength(3);
    expect(picks.map((pick) => pick.article.category)).toEqual([
      'animals',
      'space',
      'history',
    ]);
    for (const pick of picks) {
      expect(pick.article.tier).toBe('iconic');
      expect(pick.reason).toEqual({
        kind: 'newShelf',
        category: pick.article.category,
      });
      const text = trailReasonText(pick.reason);
      expect(text).toBe(
        format(copy.explore.trail.reasons.moreShelf, {
          shelf: copy.explore.categories[pick.article.category].toLowerCase(),
        }),
      );
      expect(text).toMatch(/^More (animals|space|history)$/);
      expect(text).not.toContain('—');
    }
  });

  test('every fourth Surprise Me pick comes from the least-explored shelf', () => {
    // Animals and History are explored; Space has zero reads.
    const signals = {
      readIds: [
        'blue-whale',
        'emperor-penguin',
        'cheetah',
        'great-wall',
        'pyramids-of-giza',
        'petra',
      ],
      favoriteIds: [],
      starIds: [],
    };
    expect(leastExploredCategory(signals)).toBe('space');

    const fourth = pickSurpriseRecommendation(signals, [], 4, () => 0);
    expect(fourth.pick.article.category).toBe('space');
    expect(fourth.pick.reason).toEqual({ kind: 'newShelf', category: 'space' });
    expect(trailReasonText(fourth.pick.reason)).toBe('More space');
    expect(fourth.nextSurpriseIds).toEqual([fourth.pick.article.id]);

    // A non-fourth pick is free to come from any shelf and skips history.
    const next = pickSurpriseRecommendation(
      signals,
      fourth.nextSurpriseIds,
      5,
      () => 0,
    );
    expect(next.pick.article.id).not.toBe(fourth.pick.article.id);
    expect(next.nextSurpriseIds).toHaveLength(2);
  });

  test('seeded local records drive picks and reason lines', async ({ page }) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['great-wall', 'pyramids-of-giza', 'petra']),
      );
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: ['cheetah'] }),
      );
    });
    await page.goto('/');

    const picks: Array<{ id: string; score: number; reasonText: string }> =
      await page.evaluate(async (modulePath) => {
        const mod = await import(modulePath);
        return mod.recommendFromStorage(3).map((pick: {
          article: { id: string };
          reason: unknown;
          score: number;
        }) => ({
          id: pick.article.id,
          score: pick.score,
          reasonText: mod.trailReasonText(pick.reason),
        }));
      }, '/src/content/recommend.ts');

    expect(picks).toHaveLength(3);
    expect(picks.map((pick) => pick.id)).toEqual([
      'emperor-penguin',
      'roman-aqueducts',
      'honeybee-dance',
    ]);
    expect(picks[0].reasonText).toBe('Because you liked Blue Whale');
    for (const pick of picks) {
      expect(pick.reasonText.length).toBeGreaterThan(0);
      expect(pick.reasonText).not.toContain('—');
    }
  });

  test('remembers the last 5 Surprise Me picks from storage', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.surprise.v1',
        JSON.stringify([
          'blue-whale',
          'emperor-penguin',
          'cheetah',
          'honeybee-dance',
          'axolotl',
          'saturn-rings',
        ]),
      );
    });
    await page.goto('/');

    const result = await page.evaluate(async (modulePath) => {
      const mod = await import(modulePath);
      const loaded = mod.loadRecentSurpriseIds();
      const picked = mod.pickSurpriseFromStorage(1, () => 0);
      return {
        limit: mod.SURPRISE_HISTORY_LIMIT,
        loaded,
        saved: mod.loadRecentSurpriseIds(),
        pickedId: picked.pick.article.id,
        pickedReason: mod.trailReasonText(picked.pick.reason),
      };
    }, '/src/content/recommend.ts');

    const seeded = [
      'emperor-penguin',
      'cheetah',
      'honeybee-dance',
      'axolotl',
      'saturn-rings',
    ];
    expect(result.limit).toBe(SURPRISE_HISTORY_LIMIT);
    expect(result.loaded).toEqual(seeded);
    expect(result.saved).toHaveLength(SURPRISE_HISTORY_LIMIT);
    expect(result.saved).toEqual([
      'cheetah',
      'honeybee-dance',
      'axolotl',
      'saturn-rings',
      result.pickedId,
    ]);
    expect(seeded).not.toContain(result.pickedId);
    expect(result.pickedReason).not.toContain('—');
  });

  test('cold start picks come from storage when nothing is saved', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const picks: Array<{ id: string; category: string; reasonText: string }> =
      await page.evaluate(async (modulePath) => {
        const mod = await import(modulePath);
        return mod.recommendFromStorage(3).map((pick: {
          article: { id: string; category: string };
          reason: unknown;
        }) => ({
          id: pick.article.id,
          category: pick.article.category,
          reasonText: mod.trailReasonText(pick.reason),
        }));
      }, '/src/content/recommend.ts');

    expect(picks).toEqual([
      {
        id: 'blue-whale',
        category: 'animals',
        reasonText: 'More animals',
      },
      {
        id: 'saturn-rings',
        category: 'space',
        reasonText: 'More space',
      },
      {
        id: 'great-wall',
        category: 'history',
        reasonText: 'More history',
      },
    ]);
  });
});

test.describe('Wonder Trail in the app', () => {
  test('Picked for you shows three reason cards and Back closes a picked story', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const trail = shelf.locator('[data-picked-for-you]');
    await expect(trail).toBeVisible();
    await expect(trail.locator('.shelf-trail__label')).toHaveText(
      copy.explore.pickedForYou,
    );
    expect(copy.explore.pickedForYou).not.toContain('—');

    const cards = trail.locator('[data-trail-card]');
    await expect(cards).toHaveCount(3);
    // A seeded heart steers the first pick and its reason line from en.json.
    const firstCard = cards.nth(0);
    await expect(firstCard).toHaveAttribute(
      'data-trail-card',
      'emperor-penguin',
    );
    await expect(firstCard.locator('[data-trail-reason]')).toHaveText(
      format(copy.explore.trail.reasons.liked, { title: 'Blue Whale' }),
    );

    for (const card of await cards.all()) {
      const reason = await card.locator('[data-trail-reason]').innerText();
      expect(reason.length).toBeGreaterThan(0);
      expect(reason).not.toContain('—');
      const box = await card.locator('[data-trail-open]').boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
      expect(box!.width).toBeGreaterThanOrEqual(56);
    }

    // Hearts stay the only like button on the Picked for you row.
    const favorites = trail.locator('[data-trail-favorite]');
    await expect(favorites).toHaveCount(3);
    for (const button of await favorites.all()) {
      await expect(button).toHaveAttribute('aria-pressed', /^(true|false)$/);
      expect(await button.getAttribute('aria-label')).toContain('favorites');
    }
    await expect(trail.locator('button[aria-pressed]')).toHaveCount(3);
    await expect(
      trail.locator('button[aria-pressed]:not([data-trail-favorite])'),
    ).toHaveCount(0);

    // Phone scrolls horizontally; tablet fits all 3 picks in one row.
    const list = trail.locator('.shelf-trail__list');
    const boxes = await Promise.all(
      (await cards.all()).map((card) => card.boundingBox()),
    );
    for (const box of boxes) expect(box).not.toBeNull();
    expect(Math.abs(boxes[1]!.y - boxes[0]!.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(boxes[2]!.y - boxes[0]!.y)).toBeLessThanOrEqual(2);
    expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x);
    expect(boxes[2]!.x).toBeGreaterThan(boxes[1]!.x);
    const metrics = await list.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
        overflowX: style.overflowX,
      };
    });
    if (testInfo.project.name === 'phone') {
      expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
      expect(['auto', 'scroll']).toContain(metrics.overflowX);
    } else {
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
      expect(metrics.overflowX).toBe('visible');
    }

    // The heart on a picked card saves to the same local favorites list.
    const heart = trail.locator('[data-trail-favorite="emperor-penguin"]');
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'true');
    await expect
      .poll(() =>
        page.evaluate(() =>
          JSON.parse(
            window.localStorage.getItem('wonderbook.favorites.v1') ?? '[]',
          ),
        ),
      )
      .toContain('emperor-penguin');

    // Opening a picked story shows its reason and Back returns to Explore.
    const picked = trail.locator('[data-trail-card]').first();
    const pickedTitle = (
      await picked.locator('.shelf-trail-card__title').innerText()
    ).trim();
    const pickedReason = (
      await picked.locator('[data-trail-reason]').innerText()
    ).trim();
    await picked.locator('[data-trail-open]').click();
    const dialog = page.getByRole('dialog', { name: pickedTitle });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#article-reader-title')).toHaveText(
      pickedTitle,
    );
    await expect(dialog.locator('[data-reader-reason]')).toHaveText(
      pickedReason,
    );
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
    await expect(trail).toBeVisible();
  });

  test('hearting a Picked card keeps the same three cards so it can be undone', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');

    const trail = page.locator('[data-picked-for-you]');
    await expect(trail).toBeVisible();
    const cardIds = () =>
      trail
        .locator('[data-trail-card]')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-trail-card')),
        );
    const before = await cardIds();
    expect(before).toHaveLength(3);

    // T-FIX19: a heart tapped by mistake must not swap the row, so the kid can
    // tap the same heart again to undo it.
    const first = before[0]!;
    const heart = trail.locator(`[data-trail-favorite="${first}"]`);
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'true');
    expect(await cardIds()).toEqual(before);
    await expect(trail).toBeVisible();

    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    expect(await cardIds()).toEqual(before);
    const saved = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.favorites.v1') ?? '[]'),
    );
    expect(saved).not.toContain(first);

    // Opening and closing a picked story keeps the same row too.
    await trail.locator('[data-trail-open]').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toBeHidden();
    expect(await cardIds()).toEqual(before);

    // Coming back from a finished story works out fresh picks, so the story
    // the kid just read leaves the row.
    await trail.locator('[data-trail-open]').first().click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    await reader.locator('[data-read-it]').click();
    await expect(reader.locator('[data-read-it-done]')).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    const after = await cardIds();
    expect(after).toHaveLength(3);
    expect(after).not.toContain(first);
  });

  test('phone Picked cards show full titles and short plain reasons', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['cheetah']),
      );
    });
    await page.goto('/');

    const trail = page.locator('[data-picked-for-you]');
    await expect(trail).toBeVisible();
    const cards = trail.locator('[data-trail-card]');
    await expect(cards).toHaveCount(3);

    for (const size of [
      { width: 360, height: 740 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      for (const card of await cards.all()) {
        const title = card.locator('.shelf-trail-card__title');
        const metrics = await title.evaluate((node) => ({
          scrollWidth: node.scrollWidth,
          clientWidth: node.clientWidth,
        }));
        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
        const reason = card.locator('[data-trail-reason]');
        await expect(reason).toBeVisible();
        const text = (await reason.innerText()).trim();
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toContain('—');
      }
    }

    // Shelf reasons stay short and read More + lower-case shelf name.
    const reasons = await cards
      .locator('[data-trail-reason]')
      .allInnerTexts();
    expect(reasons.map((text) => text.trim())).toContain('More animals');

    // Reasons are plain 14px text, not a pill.
    const reasonStyle = await cards
      .first()
      .locator('[data-trail-reason]')
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          fontSize: style.fontSize,
          borderTopWidth: style.borderTopWidth,
          borderRadius: style.borderRadius,
          backgroundColor: style.backgroundColor,
        };
      });
    expect(reasonStyle.fontSize).toBe('14px');
    expect(reasonStyle.borderTopWidth).toBe('0px');
    expect(reasonStyle.borderRadius).toBe('0px');
    expect(reasonStyle.backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  test('Surprise Me and Keep exploring show engine reason lines with Back', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const whale = STARTER_ARTICLES.find(
      (article) => article.id === 'blue-whale',
    )!;

    // A story opened from the grid has no trail note, while both Keep
    // exploring cards show a short reason from the engine.
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-reason]')).toHaveCount(0);
    const nextCards = reader.locator('[data-reader-next-story]');
    await expect(nextCards).toHaveCount(2);
    for (const card of await nextCards.all()) {
      const reason = card.locator('[data-reader-next-reason]');
      await expect(reason).toBeVisible();
      const text = (await reason.innerText()).trim();
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toContain('—');
    }
    await page.goBack();
    await expect(reader).toBeHidden();

    // Surprise Me comes from the Wonder Trail engine and shows its pick reason.
    await shelf.locator('[data-surprise-me]').click();
    const surprise = page.getByRole('dialog');
    await expect(surprise).toBeVisible();
    const reason = surprise.locator('[data-reader-reason]');
    await expect(reason).toBeVisible();
    const text = (await reason.innerText()).trim();
    expect(text.length).toBeGreaterThan(0);
    expect(text).not.toContain('—');
    const saved = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.surprise.v1') ?? '[]'),
    );
    expect(saved).toHaveLength(1);
    await page.goBack();
    await expect(surprise).toBeHidden();
    await expect(shelf).toBeVisible();
  });
});
