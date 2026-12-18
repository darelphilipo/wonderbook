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
        format(copy.explore.trail.reasons.newShelf, {
          shelf: copy.explore.categories[pick.article.category],
        }),
      );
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
    expect(trailReasonText(fourth.pick.reason)).toBe('Something new from Space');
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
        reasonText: 'Something new from Animals',
      },
      {
        id: 'saturn-rings',
        category: 'space',
        reasonText: 'Something new from Space',
      },
      {
        id: 'great-wall',
        category: 'history',
        reasonText: 'Something new from History',
      },
    ]);
  });
});
