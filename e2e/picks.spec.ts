/* Picked for you and Surprise me. */
import { expect, test } from '@playwright/test';
import {
  EXPLORE_CATEGORIES,
  READER_RELATED_COUNT,
  STARTER_ARTICLES,
  markStoryRead,
  relatedStories,
  todaysDiscovery,
} from '../src/content/explore';
import {
  createSeededRandom,
  explainStory,
  explorePicks,
  leastExploredCategory,
  nextReadReasonText,
  pickSurpriseRecommendation,
  recommendStories,
  scoreCandidates,
  trailReasonText,
} from '../src/content/recommend';
import { format } from '../src/i18n';
import {
  FULL_STORIES,
  copy,
  openAllStories,
  seedKidMode,
  showAllCards,
  seedSeenBadges,
} from './helpers';

test.describe('WonderBook explore feature: picks', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('Picked for you waits for a first heart, skips Discovery, and tablet grid has two columns', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const discovery = todaysDiscovery();

    // A new kid sees no story grid or Picked for you row on the home part.
    await expect(shelf.locator('[data-picked-for-you]')).toHaveCount(0);
    await expect(
      shelf.getByRole('heading', { name: copy.explore.pickedForYou }),
    ).toHaveCount(0);
    await expect(shelf.locator('[data-article-card]')).toHaveCount(0);
    await expect(shelf.locator('[data-show-more]')).toHaveCount(0);

    // Heart one story from the same shelf as Today's Discovery on All stories.
    const discoveryArticle = FULL_STORIES.find(
      (article) => article.id === discovery.id,
    )!;
    const heartStory = FULL_STORIES.find(
      (article) =>
        article.category === discoveryArticle.category &&
        article.id !== discovery.id,
    )!;
    expect(heartStory).toBeTruthy();
    await openAllStories(page);
    const allPage = page.locator('[data-shelf-page]');
    const columnsOf = (scope: typeof shelf, selector: string) =>
      scope.locator(selector).evaluate((node) => {
        const value = getComputedStyle(node).gridTemplateColumns;
        return value.split(' ').filter(Boolean).length;
      });
    if (testInfo.project.name === 'tablet') {
      expect(await columnsOf(allPage, '.shelf__grid')).toBe(3);
    }
    await allPage
      .locator(`[data-favorite-toggle="${heartStory.id}"]`)
      .click();
    await allPage.locator('[data-shelf-back]').click();
    await expect(allPage).toHaveCount(0);
    await expect(shelf).toBeVisible();

    const trail = shelf.locator('[data-picked-for-you]');
    await expect(trail).toBeVisible();
    const cards = trail.locator('[data-trail-card]');
    await expect(cards).toHaveCount(3);
    await expect(
      trail.getByRole('heading', {
        level: 2,
        name: copy.explore.pickedForYou,
      }),
    ).toBeVisible();

    // Today's Discovery never repeats in Picked for you, and every card has a
    // real reason (never a cold-start shelf filler).
    await expect(
      trail.locator(`[data-trail-card="${discovery.id}"]`),
    ).toHaveCount(0);
    for (const card of await cards.all()) {
      await expect(card).not.toHaveAttribute(
        'data-trail-card',
        discovery.id,
      );
      const reason = (
        await card.locator('[data-trail-reason]').innerText()
      ).trim();
      expect(reason.length).toBeGreaterThan(0);
      expect(reason).not.toContain('Something new');
      expect(reason).not.toContain('—');
    }

    if (testInfo.project.name === 'tablet') {
      // T-NEW11: the tablet right side fits two picks across.
      expect(await columnsOf(shelf, '.shelf-trail__list')).toBe(2);
    }
  });

  test('Surprise Me opens a random unread story and stays Back-aware', async ({
    page,
  }, testInfo) => {
    await seedSeenBadges(page);
    // Pure helpers: the read list only grows, and Surprise Me keeps its own
    // cycle list separate from read.v1.
    const onlyUnread = FULL_STORIES[3];
    const allButOne = FULL_STORIES.filter(
      (article) => article.id !== onlyUnread.id,
    ).map((article) => article.id);
    expect(markStoryRead(allButOne, onlyUnread.id)).toEqual([
      ...allButOne,
      onlyUnread.id,
    ]);
    expect(markStoryRead([], onlyUnread.id)).toEqual([onlyUnread.id]);
    expect(markStoryRead([onlyUnread.id], onlyUnread.id)).toEqual([
      onlyUnread.id,
    ]);

    // Seed every other story as read so the only unread one opens first.
    // Keep the target off Today's Discovery, which Surprise Me now skips.
    const discoveryId = todaysDiscovery().id;
    const target =
      FULL_STORIES[5].id === discoveryId ? FULL_STORIES[6] : FULL_STORIES[5];
    const seededRead = FULL_STORIES.filter(
      (article) => article.id !== target.id,
    ).map((article) => article.id);
    await page.addInitScript((ids) => {
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, seededRead);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const favorites = shelf.locator('.shelf__fav-filter');
    const surprise = shelf.locator('[data-surprise-me]');
    const tablet = testInfo.project.name === 'tablet';
    await expect(favorites).toBeVisible();
    await expect(surprise).toBeVisible();
    expect(copy.explore.surpriseMe).not.toContain('—');

    if (tablet) {
      // T-NEW11: tablets use three round 56px actions beside Pick a shelf.
      await expect(surprise).toHaveAttribute('aria-label', copy.explore.surpriseMe);
      await expect(favorites).toHaveAttribute('aria-label', copy.explore.favorites);
      await expect(page.locator('[data-surprise-card]')).toHaveCount(0);
      await expect(page.locator('[data-search-open]')).toHaveCount(1);
      for (const action of await shelf.locator('.shelf-head__actions button').all()) {
        const box = (await action.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(56);
        expect(box.height).toBeGreaterThanOrEqual(56);
      }
    } else {
      await expect(surprise).toHaveText(copy.explore.surpriseMe);

      // T-NEW9b: Surprise me lives in the yellow card above My favorites, and
      // the search box takes the whole row on its own.
      const favBox = await favorites.boundingBox();
      const surpriseBox = await surprise.boundingBox();
      const cardBox = await shelf.locator('[data-surprise-card]').boundingBox();
      expect(favBox).not.toBeNull();
      expect(surpriseBox).not.toBeNull();
      expect(cardBox).not.toBeNull();
      expect(favBox!.width).toBeGreaterThanOrEqual(56);
      expect(favBox!.height).toBeGreaterThanOrEqual(72);
      expect(surpriseBox!.width).toBeGreaterThanOrEqual(56);
      expect(surpriseBox!.height).toBeGreaterThanOrEqual(56);
      expect(favBox!.y).toBeGreaterThanOrEqual(cardBox!.y + cardBox!.height);
    }
    const searchButton = (await page.locator('[data-search-open]').boundingBox())!;
    expect(searchButton.width).toBeGreaterThanOrEqual(56);
    expect(searchButton.height).toBeGreaterThanOrEqual(56);

    await surprise.click();
    const dialog = page.getByRole('dialog', { name: target.title });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.locator(`[data-reader-photo="${target.id}"]`),
    ).toBeVisible();

    // Opening a story keeps read.v1 at its full list, and the Surprise Me
    // cycle is saved separately in surprise.v1.
    await expect
      .poll(() =>
        page.evaluate(() =>
          JSON.parse(
            window.localStorage.getItem('wonderbook.surprise.v1') ?? '[]',
          ),
        ),
      )
      .toEqual({ version: 2, cycle: [target.id], picks: 1 });
    await expect
      .poll(() =>
        page.evaluate(() =>
          JSON.parse(
            window.localStorage.getItem('wonderbook.read.v1') ?? '[]',
          ),
        ),
      )
      .toEqual(seededRead);

    // Android / browser Back closes the surprise story one level.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();

    // The next Surprise Me pick skips the story from the current cycle.
    await surprise.click();
    const nextDialog = page.getByRole('dialog');
    await expect(nextDialog).toBeVisible();
    await expect(nextDialog.locator('#article-reader-title')).not.toHaveText(
      target.title,
    );
    await page.goBack();
    await expect(nextDialog).toBeHidden();
  });

  test('8 Surprise Me taps open 8 different stories and Back returns to Explore', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const surprise = shelf.locator('[data-surprise-me]');
    const seenTitles = new Set<string>();

    for (let tap = 0; tap < 8; tap += 1) {
      await expect(surprise).toBeVisible();
      await surprise.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      const title = (
        await dialog.locator('#article-reader-title').innerText()
      ).trim();
      expect(title.length).toBeGreaterThan(0);
      expect(seenTitles.has(title)).toBe(false);
      seenTitles.add(title);
      await page.goBack();
      await expect(dialog).toBeHidden();
      await expect(shelf).toBeVisible();
    }
    expect(seenTitles.size).toBe(8);
  });

  test('Surprise Me opens different stories from Explore home and keeps the cycle', async ({
    page,
  }, testInfo) => {
    const favorites = ['animals', 'history', 'dinosaurs'].map((category) =>
      FULL_STORIES.find((article) => article.category === category)!,
    );
    await page.addInitScript((ids) => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(ids),
      );
    }, favorites.map((article) => article.id));
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const favoritesButton = home.locator('.shelf__fav-filter');
    const surprise = home.locator('[data-surprise-me]');
    const dialog = page.getByRole('dialog');
    const tablet = testInfo.project.name === 'tablet';
    await expect(favoritesButton).toBeVisible();
    await expect(surprise).toBeVisible();
    expect(copy.explore.surpriseMe).not.toContain('—');

    if (tablet) {
      // T-NEW11: the round Surprise me action opens the same cycle.
      await expect(surprise).toHaveAttribute('aria-label', copy.explore.surpriseMe);
      await expect(page.locator('[data-surprise-card]')).toHaveCount(0);
      const surpriseBox = await surprise.boundingBox();
      const favBox = await favoritesButton.boundingBox();
      expect(favBox).not.toBeNull();
      expect(surpriseBox).not.toBeNull();
      expect(favBox!.width).toBeGreaterThanOrEqual(56);
      expect(favBox!.height).toBeGreaterThanOrEqual(56);
      expect(surpriseBox!.width).toBeGreaterThanOrEqual(56);
      expect(surpriseBox!.height).toBeGreaterThanOrEqual(56);
    } else {
      await expect(surprise).toHaveText(copy.explore.surpriseMe);

      // T-NEW9b: Surprise me is a chunky 56px+ kid target in the yellow card
      // above My favorites and All stories, and search owns the whole row.
      const favBox = await favoritesButton.boundingBox();
      const surpriseBox = await surprise.boundingBox();
      const cardBox = await home.locator('[data-surprise-card]').boundingBox();
      expect(favBox).not.toBeNull();
      expect(surpriseBox).not.toBeNull();
      expect(cardBox).not.toBeNull();
      expect(favBox!.width).toBeGreaterThanOrEqual(56);
      expect(favBox!.height).toBeGreaterThanOrEqual(72);
      expect(surpriseBox!.width).toBeGreaterThanOrEqual(56);
      expect(surpriseBox!.height).toBeGreaterThanOrEqual(56);
      expect(favBox!.y).toBeGreaterThanOrEqual(cardBox!.y + cardBox!.height);
    }
    const searchButton = (await page.locator('[data-search-open]').boundingBox())!;
    expect(searchButton.width).toBeGreaterThanOrEqual(56);
    expect(searchButton.height).toBeGreaterThanOrEqual(56);

    const readSeeded = await page.evaluate(() =>
      window.localStorage.getItem('wonderbook.read.v1'),
    );
    await surprise.click();
    await expect(dialog).toBeVisible();
    const firstTitle = (
      await dialog.locator('#article-reader-title').innerText()
    ).trim();
    expect(firstTitle.length).toBeGreaterThan(0);

    // Opening a story still keeps the Surprise Me cycle in surprise.v1.
    await expect
      .poll(() =>
        page.evaluate(() =>
          JSON.parse(
            window.localStorage.getItem('wonderbook.surprise.v1') ?? '[]',
          ),
        ),
      )
      .toMatchObject({ version: 2, picks: 1 });
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.localStorage.getItem('wonderbook.read.v1'),
        ),
      )
      .toBe(readSeeded);

    // Android / browser Back closes the surprise story one level.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(home).toBeVisible();

    // The next Surprise Me pick skips the story from the current cycle.
    await surprise.click();
    const nextDialog = page.getByRole('dialog');
    await expect(nextDialog).toBeVisible();
    await expect(nextDialog.locator('#article-reader-title')).not.toHaveText(
      firstTitle,
    );
    await page.goBack();
    await expect(nextDialog).toBeHidden();
  });

  test('un-hearting a liked story works out the picks again', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const trail = shelf.locator('[data-picked-for-you]');
    const oldReason = format(copy.explore.trail.reasons.liked, {
      title: 'Blue Whale',
    });
    await expect(trail).toBeVisible();
    await expect(trail.locator('[data-trail-reason]').first()).toHaveText(
      oldReason,
    );

    // The story list no longer lives on Explore home, so open My favorites
    // and un-heart the saved story on its card.
    await page.locator('.shelf__fav-filter').click();
    const shelfPage = page.locator('[data-shelf-page]');
    await expect(shelfPage).toBeVisible();
    const heart = shelfPage.locator('[data-favorite-toggle="blue-whale"]');
    await expect(heart).toHaveAttribute('aria-pressed', 'true');
    await heart.click();
    await expect(
      shelfPage.locator('[data-article-card="blue-whale"]'),
    ).toHaveCount(0);
    await page.locator('[data-shelf-back]').click();
    // The old "Because you liked Blue Whale" line is gone and, with no hearts
    // or reads left, so is the Picked for you row.
    await expect(page.getByText(oldReason)).toHaveCount(0);
    await expect(trail).toHaveCount(0);
  });
});

test.describe('Wonder Trail recommendation engine', () => {
  test('scores related stories, shared tags and shelf streaks', () => {
    // Manifest tags and tiers ride along on the bundled stories.
    const whale = FULL_STORIES.find((item) => item.id === 'blue-whale')!;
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
    expect(olympus.score).toBeCloseTo(1.5 * 2, 5);
    expect(olympus.reason).toEqual({
      kind: 'likeStory',
      title: "Saturn's Rings",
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

  test('seeded ties vary the top three and keep picks on read and liked topics', () => {
    const readOnly = ['great-wall', 'pyramids-of-giza', 'petra'];
    const scenarios = [
      {
        signals: {
          readIds: readOnly,
          favoriteIds: ['blue-whale'],
          starIds: ['cheetah'],
        },
      },
      {
        signals: { readIds: readOnly, favoriteIds: [], starIds: [] },
      },
      {
        signals: { readIds: [], favoriteIds: ['blue-whale'], starIds: [] },
      },
      {
        signals: { readIds: [], favoriteIds: [], starIds: ['cheetah'] },
      },
    ];
    const byTitle = new Map(
      FULL_STORIES.map((article) => [article.title, article]),
    );

    let ties = 0;
    for (const { signals } of scenarios) {
      const readIds = new Set(signals.readIds);
      const likedIds = new Set([...signals.favoriteIds, ...signals.starIds]);
      const topThree = new Set<string>();

      for (let seed = 1; seed <= 50; seed += 1) {
        const picks = recommendStories(signals, 3, createSeededRandom(seed));
        expect(picks).toHaveLength(3);
        expect(new Set(picks.map((pick) => pick.article.id)).size).toBe(3);
        topThree.add(picks.map((pick) => pick.article.id).join(','));

        for (const pick of picks) {
          expect(readIds.has(pick.article.id)).toBe(false);
          if (pick.reason.kind === 'newShelf') {
            throw new Error(`${pick.article.id} fell back to a new shelf`);
          }
          if (pick.reason.kind === 'moreShelf') {
            expect(pick.article.category).toBe(pick.reason.category);
            continue;
          }
          const source = byTitle.get(pick.reason.title)!;
          expect(source).toBeTruthy();
          if (pick.reason.kind === 'liked' || pick.reason.kind === 'likeStory') {
            expect(likedIds.has(source.id)).toBe(true);
          } else {
            expect(readIds.has(source.id)).toBe(true);
          }
          if (pick.reason.kind === 'liked' || pick.reason.kind === 'read') {
            expect(
              source.related?.includes(pick.article.id) ||
                pick.article.related?.includes(source.id),
            ).toBe(true);
          } else {
            expect(
              source.tags?.some((tag) => pick.article.tags?.includes(tag)),
            ).toBe(true);
          }
        }
      }

      // Only a tie for third place can vary, and that depends on the links.
      const scores = scoreCandidates(signals)
        .map((pick) => pick.score)
        .sort((a, b) => b - a);
      if (scores[2] === scores[3]) {
        ties += 1;
        expect(topThree.size).toBeGreaterThan(1);
      }
    }
    expect(ties).toBeGreaterThan(1);

    const signals = scenarios[0].signals;
    const seeded = recommendStories(signals, 3, createSeededRandom(7));
    expect(
      recommendStories(signals, 3, createSeededRandom(7)).map(
        (pick) => pick.article.id,
      ),
    ).toEqual(seeded.map((pick) => pick.article.id));
  });

  test('top three picks keep at least two shelves when scores allow', () => {
    // Find a liked story whose three best matches are all on one shelf.
    const topThree = (id: string) =>
      scoreCandidates(
        { readIds: [], favoriteIds: [id], starIds: [] },
        createSeededRandom(1),
      ).slice(0, 3);
    const liked = STARTER_ARTICLES.find(
      ({ id }) =>
        new Set(topThree(id).map((pick) => pick.article.category)).size === 1,
    )!;
    expect(liked).toBeTruthy();
    const signals = { readIds: [], favoriteIds: [liked.id], starIds: [] };
    const raw = topThree(liked.id);

    const picks = recommendStories(signals, 3, createSeededRandom(1));
    expect(picks).toHaveLength(3);
    expect(picks.slice(0, 2).map((pick) => pick.article.id)).toEqual(
      raw.slice(0, 2).map((pick) => pick.article.id),
    );
    expect(
      new Set(picks.map((pick) => pick.article.category)).size,
    ).toBeGreaterThanOrEqual(2);
    for (const pick of picks) expect(pick.reason.kind).not.toBe('newShelf');

    const explore = explorePicks({
      signals,
      limit: 3,
      random: createSeededRandom(1),
    });
    expect(explore).toHaveLength(3);
    expect(
      new Set(explore.map((pick) => pick.article.category)).size,
    ).toBeGreaterThanOrEqual(2);
  });

  test('T-FIX61: Easter Island suggests Stonehenge with a reason that makes sense', () => {
    const easter = FULL_STORIES.find(
      (item) => item.id === 'easter-island-moai',
    )!;
    const stonehenge = FULL_STORIES.find(
      (item) => item.id === 'stonehenge',
    )!;
    const signals = {
      readIds: [],
      favoriteIds: ['giant-squid'],
      starIds: [],
    };

    // Old bug: both stories shared `deep-mysteries`, so the pick named Giant
    // Squid. The score stays the same, just the shelf reason is used instead.
    const pick = scoreCandidates(signals).find(
      (item) => item.article.id === 'stonehenge',
    )!;
    expect(pick.score).toBeCloseTo(1.5, 5);
    expect(pick.reason).toEqual({ kind: 'moreShelf', category: 'history' });
    expect(trailReasonText(pick.reason)).toBe('More history');

    // At the end of Easter Island, Stonehenge is listed in related_ids, so
    // the next card always says it goes well with this story.
    expect(easter.related).toContain('stonehenge');
    expect(nextReadReasonText(easter, stonehenge, signals)).toBe(
      copy.explore.trail.reasons.goesWell,
    );

    // Every next card listed in the open story's related_ids says it goes well.
    for (const open of FULL_STORIES) {
      for (const next of relatedStories(open)) {
        if (open.related?.includes(next.id)) {
          expect(nextReadReasonText(open, next, signals)).toBe(
            copy.explore.trail.reasons.goesWell,
          );
        }
      }
    }
  });

  test('T-FIX61: reasons only name another shelf when related_ids links them', () => {
    const byTitle = new Map(FULL_STORIES.map((item) => [item.title, item]));
    const linked = (
      source: (typeof FULL_STORIES)[number],
      candidate: (typeof FULL_STORIES)[number],
    ) =>
      Boolean(
        source.related?.includes(candidate.id) ||
          candidate.related?.includes(source.id),
      );
    // A kid who read one story from every shelf.
    const readIds = EXPLORE_CATEGORIES.map(
      (category) => FULL_STORIES.find((item) => item.category === category)!.id,
    );

    const check = (signals: {
      readIds: string[];
      favoriteIds: string[];
      starIds: string[];
    }) => {
      for (const article of FULL_STORIES) {
        const reason = explainStory(article, signals).reason;
        if (
          reason.kind === 'liked' ||
          reason.kind === 'read' ||
          reason.kind === 'likeStory'
        ) {
          const named = byTitle.get(reason.title);
          if (!named) throw new Error(`Unknown reason title ${reason.title}`);
          if (named.category !== article.category && !linked(named, article)) {
            throw new Error(
              `${article.id} names ${named.id} with no shelf or related link`,
            );
          }
        }
      }
    };

    check({ readIds, favoriteIds: [], starIds: [] });
    // Every story as a liked source covers cross-shelf `likeStory` reasons.
    for (const source of FULL_STORIES) {
      check({ readIds, favoriteIds: [source.id], starIds: [] });
    }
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
        copy.explore.trail.reasons.shelfReason[pick.article.category],
      );
      expect(text).toMatch(/^More (animals|space|history|dinosaurs)$/);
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

    // The tap count keeps counting past 5, so the 8th pick is forced again.
    let cycle = next.nextSurpriseIds;
    for (let pickNumber = 6; pickNumber <= 7; pickNumber += 1) {
      cycle = pickSurpriseRecommendation(
        signals,
        cycle,
        pickNumber,
        () => 0,
      ).nextSurpriseIds;
    }
    const eighth = pickSurpriseRecommendation(signals, cycle, 8, () => 0);
    expect(eighth.pick.article.category).toBe('space');
    expect(eighth.pick.reason).toEqual({ kind: 'newShelf', category: 'space' });
    expect(eighth.nextSurpriseIds).toHaveLength(5);
  });

  test('Surprise Me remembers other shelves after a scoped pick (T-FIX49)', () => {
    const signals = { readIds: [], favoriteIds: [], starIds: [] };
    let seed = 20261222;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let value = seed;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };

    let cycle: string[] = [];
    let pickNumber = 0;
    const order: string[] = [];
    const pick = (scope: { category?: 'all' | 'space' } = {}) => {
      pickNumber += 1;
      const result = pickSurpriseRecommendation(
        signals,
        cycle,
        pickNumber,
        random,
        scope,
      );
      cycle = result.nextSurpriseIds;
      order.push(result.pick.article.id);
      return result;
    };

    // 20 picks on All, 1 on Space, then enough more on All to show every
    // bundled story once.
    const firstAllPicks = Math.min(20, FULL_STORIES.length - 2);
    const remainingPicks = FULL_STORIES.length - firstAllPicks - 1;
    for (let index = 0; index < firstAllPicks; index += 1) pick();
    const spacePick = pick({ category: 'space' });
    expect(spacePick.pick.article.category).toBe('space');
    for (let index = 0; index < remainingPicks; index += 1) pick();

    expect(order).toHaveLength(FULL_STORIES.length);
    expect(new Set(order).size).toBe(FULL_STORIES.length);
    expect([...order].sort()).toEqual(
      FULL_STORIES.map((article) => article.id).sort(),
    );
  });

  test('Surprise Me cycles through every story without repeats', () => {
    const signals = { readIds: [], favoriteIds: [], starIds: [] };
    const poolSize = FULL_STORIES.length;
    let seed = 42;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let value = seed;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };

    let cycle: string[] = [];
    const order: string[] = [];
    for (let pickNumber = 1; pickNumber <= poolSize; pickNumber += 1) {
      const result = pickSurpriseRecommendation(
        signals,
        cycle,
        pickNumber,
        random,
      );
      cycle = result.nextSurpriseIds;
      order.push(result.pick.article.id);
    }
    expect(new Set(order).size).toBe(poolSize);
    expect(cycle).toHaveLength(poolSize);

    const next = pickSurpriseRecommendation(
      signals,
      cycle,
      poolSize + 1,
      random,
    );
    expect(next.pick.article.id).not.toBe(order[order.length - 1]);
    expect(next.nextSurpriseIds).toEqual([next.pick.article.id]);
  });

  test('Surprise Me shows unread stories before read ones in a cycle', () => {
    const unread = new Set(
      FULL_STORIES.slice(0, 2).map((article) => article.id),
    );
    const signals = {
      readIds: FULL_STORIES.filter(
        (article) => !unread.has(article.id),
      ).map((article) => article.id),
      favoriteIds: [],
      starIds: [],
    };
    let cycle: string[] = [];
    for (let pickNumber = 1; pickNumber <= 2; pickNumber += 1) {
      const result = pickSurpriseRecommendation(
        signals,
        cycle,
        pickNumber,
        () => 0,
      );
      expect(unread.has(result.pick.article.id)).toBe(true);
      cycle = result.nextSurpriseIds;
    }
    expect(new Set(cycle).size).toBe(2);
    const third = pickSurpriseRecommendation(signals, cycle, 3, () => 0);
    expect(unread.has(third.pick.article.id)).toBe(false);
    expect(cycle).not.toContain(third.pick.article.id);
  });

  test('Surprise Me skips Today\'s Discovery while other stories remain', async ({
    page,
  }) => {
    const discovery = todaysDiscovery();
    const signals = { readIds: [], favoriteIds: [], starIds: [] };
    let seed = 20261222;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let value = seed;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };

    let cycle: string[] = [];
    const picked: string[] = [];
    const total = FULL_STORIES.length;
    for (let pickNumber = 1; pickNumber < total; pickNumber += 1) {
      const result = pickSurpriseRecommendation(
        signals,
        cycle,
        pickNumber,
        random,
        { skipId: discovery.id },
      );
      cycle = result.nextSurpriseIds;
      picked.push(result.pick.article.id);
    }
    expect(picked).not.toContain(discovery.id);
    expect(new Set(picked).size).toBe(total - 1);

    // The Discovery story still counts toward showing every story: once it is
    // the only one left, it gets its turn.
    const last = pickSurpriseRecommendation(
      signals,
      cycle,
      total,
      random,
      { skipId: discovery.id },
    );
    expect(last.pick.article.id).toBe(discovery.id);
    expect(new Set(last.nextSurpriseIds).size).toBe(total);

    // In the app, a fresh Surprise Me tap never opens Today's Discovery.
    await seedKidMode(page);
    await page.goto('/');
    await page.locator('[data-surprise-me]').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#article-reader-title')).not.toHaveText(
      discovery.title,
    );
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('seeded local records drive picks and reason lines', async ({ page }) => {
    await seedSeenBadges(page);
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
        return mod.recommendFromStorage(3, mod.createSeededRandom(1)).map((pick: {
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
    // New stories can change which ones win, so check what must stay true.
    const ids = picks.map((pick) => pick.id);
    expect(new Set(ids).size).toBe(3);
    for (const id of ['blue-whale', 'great-wall', 'pyramids-of-giza', 'petra']) {
      expect(ids).not.toContain(id);
    }
    expect(picks[0].reasonText).toBe('Because you liked Blue Whale');
    for (const pick of picks) {
      expect(pick.reasonText.length).toBeGreaterThan(0);
      expect(pick.reasonText).not.toContain('—');
    }
  });

  test('keeps a full Surprise Me cycle and reads old saved lists', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.surprise.v1',
        JSON.stringify([
          'blue-whale',
          'emperor-penguin',
          'gone-story',
          'cheetah',
          'honeybee-dance',
          'axolotl',
        ]),
      );
    });
    await page.goto('/');

    const result = await page.evaluate(async (modulePath) => {
      const mod = await import(modulePath);
      const legacy = mod.loadSurpriseState();
      const picked = mod.pickSurpriseFromStorage(() => 0);
      return {
        legacy,
        saved: mod.loadSurpriseState(),
        stored: JSON.parse(
          window.localStorage.getItem(mod.SURPRISE_KEY) ?? 'null',
        ),
        pickedId: picked.pick.article.id,
        pickedReason: mod.trailReasonText(picked.pick.reason),
      };
    }, '/src/content/recommend.ts');

    const legacyCycle = [
      'blue-whale',
      'emperor-penguin',
      'cheetah',
      'honeybee-dance',
      'axolotl',
    ];
    expect(result.legacy).toEqual({ cycleIds: legacyCycle, picks: 5 });
    expect(legacyCycle).not.toContain(result.pickedId);
    expect(result.saved.cycleIds).toEqual([...legacyCycle, result.pickedId]);
    expect(result.saved.picks).toBe(6);
    expect(result.stored).toEqual({
      version: 2,
      cycle: [...legacyCycle, result.pickedId],
      picks: 6,
    });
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
    const firstCardId = await firstCard.getAttribute('data-trail-card');
    expect(firstCardId).not.toBeNull();
    expect(firstCardId).not.toBe('blue-whale');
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

    // Phone scrolls horizontally; on tablets the first pick is wide and
    // the next two sit side by side under it, so no hole is left.
    const list = trail.locator('.shelf-trail__list');
    const boxes = await Promise.all(
      (await cards.all()).map((card) => card.boundingBox()),
    );
    for (const box of boxes) expect(box).not.toBeNull();
    if (testInfo.project.name === 'phone') {
      expect(Math.abs(boxes[1]!.y - boxes[0]!.y)).toBeLessThanOrEqual(2);
      expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x);
      expect(Math.abs(boxes[2]!.y - boxes[0]!.y)).toBeLessThanOrEqual(2);
      expect(boxes[2]!.x).toBeGreaterThan(boxes[1]!.x);
    } else {
      expect(boxes[1]!.y).toBeGreaterThanOrEqual(boxes[0]!.y + boxes[0]!.height);
      expect(Math.abs(boxes[2]!.y - boxes[1]!.y)).toBeLessThanOrEqual(2);
      expect(boxes[1]!.x).toBeCloseTo(boxes[0]!.x, 0);
      expect(boxes[2]!.x + boxes[2]!.width).toBeCloseTo(
        boxes[0]!.x + boxes[0]!.width,
        0,
      );
      // Tiles, picks and All stories share one left and one right edge.
      const edges = await shelf.evaluate((root) =>
        ['.shelf-tiles', '.shelf-trail__list', '.shelf-rows [data-category="all"]'].map(
          (selector) => {
            const box = root.querySelector(selector)!.getBoundingClientRect();
            return [Math.round(box.left), Math.round(box.right)];
          },
        ),
      );
      expect(edges[1]).toEqual(edges[0]);
      expect(edges[2]).toEqual(edges[0]);
    }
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
      // T-POLISH20b: the picked row hides its scroll bar like the shelf row.
      const scrollbarWidth = await list.evaluate(
        (node) => getComputedStyle(node).scrollbarWidth,
      );
      expect(scrollbarWidth).toBe('none');
    } else {
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
      expect(metrics.overflowX).toBe('visible');
    }

    // The heart on a picked card saves to the same local favorites list.
    const heart = trail.locator(`[data-trail-favorite="${firstCardId}"]`);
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
      .toContain(firstCardId);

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
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await page.goBack();
    await expect(reader).toBeHidden();
    const after = await cardIds();
    expect(after).toHaveLength(3);
    expect(after).not.toContain(first);
  });

  test('phone Picked cards show full titles and short plain reasons', async ({
    page,
  }, testInfo) => {
    await seedSeenBadges(page);
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.read.v1',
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

    // The Cheetah read reason stays short and uses the shared copy.
    const reasons = await cards
      .locator('[data-trail-reason]')
      .allInnerTexts();
    expect(reasons.map((text) => text.trim())).toContain(
      format(copy.explore.trail.reasons.read, { title: 'Cheetah' }),
    );

    // Reasons are plain 16px text, not a pill.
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
    expect(reasonStyle.fontSize).toBe('16px');
    expect(reasonStyle.borderTopWidth).toBe('0px');
    expect(reasonStyle.borderRadius).toBe('0px');
    expect(reasonStyle.backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  test('Surprise Me and Keep exploring show engine reason lines with Back', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;

    // A story opened from the grid has no trail note, while both Keep
    // exploring cards show a short reason from the engine.
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-reason]')).toHaveCount(0);
    const nextCards = reader.locator('[data-reader-next-story]');
    await expect(nextCards).toHaveCount(READER_RELATED_COUNT);
    for (const card of await nextCards.all()) {
      const reason = card.locator('[data-reader-next-reason]');
      await expect(reason).toBeVisible();
      const text = (await reason.innerText()).trim();
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toContain('—');
    }
    await page.goBack();
    await expect(reader).toBeHidden();
    // One more Back leaves the All stories page for the Explore home part.
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(shelf).toBeVisible();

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
    expect(saved).toMatchObject({ version: 2, picks: 1 });
    expect(saved.cycle).toHaveLength(1);
    await page.goBack();
    await expect(surprise).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('Keep exploring never names the open story in its reason line', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    // Pure helper: a reason that names the open story uses the shared copy.
    for (const reason of [
      { kind: 'liked', title: whale.title },
      { kind: 'read', title: whale.title },
      { kind: 'likeStory', title: whale.title },
    ] as const) {
      expect(trailReasonText(reason, whale.title)).toBe(
        copy.explore.trail.reasons.goesWell,
      );
    }
    expect(copy.explore.trail.reasons.goesWell).not.toContain('—');

    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const reasons = reader.locator('[data-reader-next-reason]');
    await expect(reasons).toHaveCount(READER_RELATED_COUNT);
    for (const reason of await reasons.all()) {
      const text = (await reason.innerText()).trim();
      expect(text).not.toContain(whale.title);
      expect(text).not.toBe(
        format(copy.explore.trail.reasons.liked, { title: whale.title }),
      );
    }
    await expect(reasons.first()).toHaveText(
      copy.explore.trail.reasons.goesWell,
    );
    await expect(reasons.nth(1)).toHaveText(
      copy.explore.trail.reasons.goesWell,
    );
    await page.goBack();
    await expect(reader).toBeHidden();
    // One more Back leaves the All stories page for Explore home.
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('Easter Island next cards never name Giant Squid and Back closes the story (T-FIX61)', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['giant-squid']),
      );
    });
    await page.goto('/');
    await openAllStories(page);
    await showAllCards(page.locator('[data-explore-shelf]'));
    await page.locator('[data-article-open="easter-island-moai"]').first().click();
    const reader = page.getByRole('dialog', {
      name: "Easter Island's Giant Statues",
    });
    await expect(reader).toBeVisible();
    const stonehenge = reader.locator(
      '[data-reader-next-story="stonehenge"]',
    );
    await expect(stonehenge).toBeVisible();
    const reason = stonehenge.locator('[data-reader-next-reason]');
    await expect(reason).toHaveText(copy.explore.trail.reasons.goesWell);
    expect(await reason.innerText()).not.toContain('Giant Squid');
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });
});

test.describe('New Look: Picked for you cards (T-NEW9a)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('Picked for you uses the Pick a shelf heading and big photo cards', async ({
    page,
  }, testInfo) => {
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

    const heading = trail.getByRole('heading', {
      level: 2,
      name: copy.explore.pickedForYou,
    });
    await expect(heading).toBeVisible();
    const textStyle = (locator: typeof heading) =>
      locator.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          fontFamily: style.fontFamily,
          color: style.color,
          letterSpacing: style.letterSpacing,
          lineHeight: style.lineHeight,
        };
      });
    expect(await textStyle(heading)).toEqual(
      await textStyle(shelf.locator('[data-shelf-tiles-title]')),
    );

    const gaps = await shelf.evaluate((root) => {
      const rect = (selector: string) =>
        root.querySelector(selector)!.getBoundingClientRect();
      // T-NEW11: the heading row holds the round tablet actions too, so use
      // the whole row to measure the gap above the tiles.
      const shelfHeading = rect('.shelf-head');
      const tiles = rect('.shelf-tiles');
      const trailHeading = rect('.shelf-trail__label');
      const trailList = rect('.shelf-trail__list');
      return {
        tiles: tiles.top - shelfHeading.bottom,
        trail: trailList.top - trailHeading.bottom,
      };
    });
    expect(Math.abs(gaps.trail - gaps.tiles)).toBeLessThanOrEqual(1);

    const cards = trail.locator('[data-trail-card]');
    await expect(cards).toHaveCount(3);
    for (const card of await cards.all()) {
      const box = (await card.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(
        testInfo.project.name === 'phone' ? 300 : 220,
      );
      if (testInfo.project.name === 'phone') {
        expect(Math.abs(box.width - 250)).toBeLessThanOrEqual(1);
      } else {
        expect(box.width).toBeGreaterThanOrEqual(200);
      }
      const fit = await card.evaluate((node) => {
        const cardBox = node.getBoundingClientRect();
        const title = node.querySelector<HTMLElement>(
          '.shelf-trail-card__title',
        )!;
        const reason = node.querySelector<HTMLElement>(
          '[data-trail-reason]',
        )!;
        const titleBox = title.getBoundingClientRect();
        const reasonBox = reason.getBoundingClientRect();
        return {
          titleClipped:
            title.scrollWidth > title.clientWidth + 1 ||
            title.scrollHeight > title.clientHeight + 1,
          reasonClipped:
            reason.scrollWidth > reason.clientWidth + 1 ||
            reason.scrollHeight > reason.clientHeight + 1,
          inside:
            titleBox.left >= cardBox.left - 1 &&
            titleBox.right <= cardBox.right + 1 &&
            reasonBox.left >= cardBox.left - 1 &&
            reasonBox.right <= cardBox.right + 1 &&
            reasonBox.bottom <= cardBox.bottom + 1,
        };
      });
      expect(fit.titleClipped).toBe(false);
      expect(fit.reasonClipped).toBe(false);
      expect(fit.inside).toBe(true);
    }

    const list = trail.locator('.shelf-trail__list');
    const metrics = await list.evaluate((node) => ({
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
      overflowX: getComputedStyle(node).overflowX,
    }));
    if (testInfo.project.name === 'phone') {
      expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
      expect(['auto', 'scroll']).toContain(metrics.overflowX);
    } else {
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
      expect(metrics.overflowX).toBe('visible');
    }
  });

  test('Picked for you shows heading and cards for a kid with 10 reads', async ({
    page,
  }, testInfo) => {
    await seedSeenBadges(page);
    const reads = [
      ...FULL_STORIES.filter((article) => article.category === 'animals').slice(
        0,
        3,
      ),
      ...FULL_STORIES.filter((article) => article.category === 'space').slice(
        0,
        3,
      ),
      ...FULL_STORIES.filter((article) => article.category === 'history').slice(
        0,
        2,
      ),
      ...FULL_STORIES.filter(
        (article) => article.category === 'dinosaurs',
      ).slice(0, 2),
    ].map((article) => article.id);
    expect(reads).toHaveLength(10);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, reads);
    await page.goto('/');

    const trail = page.locator(
      '[data-explore-shelf] [data-picked-for-you]',
    );
    await expect(trail).toBeVisible();
    await expect(
      trail.getByRole('heading', {
        level: 2,
        name: copy.explore.pickedForYou,
      }),
    ).toBeVisible();
    const cards = trail.locator('[data-trail-card]');
    await expect(cards).toHaveCount(3);
    for (const card of await cards.all()) {
      const box = (await card.boundingBox())!;
      // T-NEW11: the tablet right side uses 220px tall cards.
      expect(box.height).toBeGreaterThanOrEqual(
        testInfo.project.name === 'phone' ? 300 : 220,
      );
      expect(box.width).toBeGreaterThanOrEqual(200);
      const reason = (
        await card.locator('[data-trail-reason]').innerText()
      ).trim();
      expect(reason.length).toBeGreaterThan(0);
      expect(reason).not.toContain('—');
    }
  });

  test('Picked for you still shows heading and read cards when every story is read', async ({
    page,
  }, testInfo) => {
    await seedSeenBadges(page);
    const allIds = FULL_STORIES.map((article) => article.id);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, allIds);
    await page.goto('/');

    const trail = page.locator(
      '[data-explore-shelf] [data-picked-for-you]',
    );
    await expect(trail).toBeVisible();
    await expect(
      trail.getByRole('heading', {
        level: 2,
        name: copy.explore.pickedForYou,
      }),
    ).toBeVisible();
    const cards = trail.locator('[data-trail-card]');
    await expect(cards).toHaveCount(3);
    for (const card of await cards.all()) {
      const box = (await card.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(
        testInfo.project.name === 'phone' ? 300 : 220,
      );
      expect(box.width).toBeGreaterThanOrEqual(200);
      const id = await card.getAttribute('data-trail-card');
      expect(id).not.toBeNull();
      await expect(card.locator(`[data-read-stamp="${id}"]`)).toBeVisible();
      const reason = (
        await card.locator('[data-trail-reason]').innerText()
      ).trim();
      expect(reason.length).toBeGreaterThan(0);
    }
  });

  for (const size of [
    { width: 390, height: 844, textSize: 'regular' },
    { width: 360, height: 740, textSize: 'xlarge' },
  ] as const) {
    test(`Picked for you cards fit and swipe clear of the fade at ${size.width}x${size.height} ${size.textSize} text`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'phone layout only');
      await page.addInitScript(
        ({ textSize }) => {
          window.localStorage.setItem(
            'wonderbook.preferences.v1',
            JSON.stringify({
              readingLevel: 'explorer',
              textSize,
              setupComplete: true,
            }),
          );
          window.localStorage.setItem(
            'wonderbook.favorites.v1',
            JSON.stringify(['blue-whale']),
          );
        },
        { textSize: size.textSize },
      );
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute(
        'data-text-size',
        size.textSize,
      );
      await page.evaluate(() => document.fonts?.ready);

      const trail = page.locator(
        '[data-explore-shelf] [data-picked-for-you]',
      );
      await expect(
        trail.getByRole('heading', {
          level: 2,
          name: copy.explore.pickedForYou,
        }),
      ).toBeVisible();
      const cards = trail.locator('[data-trail-card]');
      await expect(cards).toHaveCount(3);

      const layout = await trail.evaluate((root) => {
        const list = root.querySelector<HTMLElement>('.shelf-trail__list')!;
        const rows = [
          ...root.querySelectorAll<HTMLElement>('[data-trail-card]'),
        ].map((card) => {
          const box = card.getBoundingClientRect();
          const title = card.querySelector<HTMLElement>(
            '.shelf-trail-card__title',
          )!;
          const reason = card.querySelector<HTMLElement>(
            '[data-trail-reason]',
          )!;
          const text = card.querySelector<HTMLElement>(
            '.shelf-trail-card__text',
          )!;
          const textBox = text.getBoundingClientRect();
          const titleStyle = getComputedStyle(title);
          const reasonStyle = getComputedStyle(reason);
          return {
            width: box.width,
            height: box.height,
            titleClipped:
              title.scrollWidth > title.clientWidth + 1 ||
              title.scrollHeight > title.clientHeight + 1,
            reasonClipped:
              reason.scrollWidth > reason.clientWidth + 1 ||
              reason.scrollHeight > reason.clientHeight + 1,
            textInside:
              textBox.left >= box.left - 1 &&
              textBox.right <= box.right + 1 &&
              textBox.top >= box.top - 1 &&
              textBox.bottom <= box.bottom + 1,
            titleOverflow: titleStyle.overflow,
            titleTextOverflow: titleStyle.textOverflow,
            titleLineClamp: titleStyle.getPropertyValue('-webkit-line-clamp'),
            titleWrap: titleStyle.overflowWrap,
            titleWordBreak: titleStyle.wordBreak,
            reasonOverflow: reasonStyle.overflow,
            reasonTextOverflow: reasonStyle.textOverflow,
            reasonLineClamp:
              reasonStyle.getPropertyValue('-webkit-line-clamp'),
            reasonWrap: reasonStyle.overflowWrap,
            reasonWordBreak: reasonStyle.wordBreak,
          };
        });
        return {
          listHeight: list.getBoundingClientRect().height,
          rows,
          overflow:
            document.documentElement.scrollWidth - window.innerWidth,
        };
      });

      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.rows).toHaveLength(3);
      for (const row of layout.rows) {
        expect(Math.abs(row.width - 250)).toBeLessThanOrEqual(1);
        expect(row.height).toBeGreaterThanOrEqual(300);
        expect(row.titleClipped).toBe(false);
        expect(row.reasonClipped).toBe(false);
        expect(row.textInside).toBe(true);
        expect(row.titleOverflow).not.toMatch(/hidden|clip/);
        expect(row.reasonOverflow).not.toMatch(/hidden|clip/);
        expect(row.titleTextOverflow).not.toBe('ellipsis');
        expect(row.reasonTextOverflow).not.toBe('ellipsis');
        expect(row.titleLineClamp).not.toMatch(/[1-9]/);
        expect(row.reasonLineClamp).not.toMatch(/[1-9]/);
        expect(row.titleWrap).not.toBe('anywhere');
        expect(row.reasonWrap).not.toBe('anywhere');
        expect(row.titleWordBreak).not.toBe('break-all');
        expect(row.reasonWordBreak).not.toBe('break-all');
      }
      expect(layout.listHeight).toBeGreaterThanOrEqual(
        Math.max(...layout.rows.map((row) => row.height)) - 1,
      );

      const list = trail.locator('.shelf-trail__list');
      const wrap = trail.locator('.shelf-trail__wrap');
      for (let index = 0; index < 3; index += 1) {
        const card = cards.nth(index);
        await list.evaluate((node, itemIndex) => {
          const element = node as HTMLElement;
          const item = element.querySelectorAll<HTMLElement>(
            '[data-trail-card]',
          )[itemIndex];
          const raw = item.offsetLeft - 28;
          element.scrollTo({
            left: Math.max(
              0,
              Math.min(raw, element.scrollWidth - element.clientWidth),
            ),
            behavior: 'instant',
          });
        }, index);
        await expect
          .poll(() =>
            card.evaluate((element) => {
              const elementList = element.closest(
                '.shelf-trail__list',
              ) as HTMLElement;
              const elementWrap = element.closest(
                '.shelf-trail__wrap',
              ) as HTMLElement;
              const box = element.getBoundingClientRect();
              const listBox = elementList.getBoundingClientRect();
              const leftFade =
                elementWrap.dataset.fadeLeft === 'true' ? 28 : 0;
              const rightFade =
                elementWrap.dataset.fadeRight === 'true' ? 28 : 0;
              return (
                box.left >= listBox.left + leftFade - 1 &&
                box.right <= listBox.right - rightFade + 1 &&
                box.top >= listBox.top - 1 &&
                box.bottom <= listBox.bottom + 1
              );
            }),
          )
          .toBe(true);
        const fade = await wrap.evaluate((node) => ({
          left: (node as HTMLElement).dataset.fadeLeft,
          right: (node as HTMLElement).dataset.fadeRight,
        }));
        if (index === 0) expect(fade.left).toBe('false');
        if (index === 2) expect(fade.right).toBe('false');
      }
    });
  }

  test('Back from a picked story keeps the same place and card', async ({
    page,
  }, testInfo) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const trail = shelf.locator('[data-picked-for-you]');
    const list = trail.locator('.shelf-trail__list');
    const cards = trail.locator('[data-trail-card]');
    await expect(trail).toBeVisible();
    await expect(cards).toHaveCount(3);

    const phone = testInfo.project.name === 'phone';
    const index = phone ? 1 : 0;
    if (phone) {
      await list.evaluate((node, itemIndex) => {
        const element = node as HTMLElement;
        const item = element.querySelectorAll<HTMLElement>(
          '[data-trail-card]',
        )[itemIndex];
        element.scrollTo({
          left: Math.max(0, item.offsetLeft - 28),
          behavior: 'instant',
        });
      }, index);
      const targetCard = cards.nth(index);
      await expect
        .poll(async () => {
          const [cardBox, listBox] = await Promise.all([
            targetCard.boundingBox(),
            list.boundingBox(),
          ]);
          return Math.round(cardBox!.x - listBox!.x);
        })
        .toBe(28);
    }
    await trail.scrollIntoViewIfNeeded();
    const target = cards.nth(index);
    const id = await target.getAttribute('data-trail-card');
    expect(id).not.toBeNull();
    const before = (await target.boundingBox())!;
    const beforeScrollLeft = await list.evaluate((node) => node.scrollLeft);
    const beforePageY = await page.evaluate(() => window.scrollY);

    await target.locator('[data-trail-open]').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
    await expect(trail).toBeVisible();

    const sameCard = trail.locator(`[data-trail-card="${id}"]`);
    await expect(sameCard).toBeVisible();
    const after = (await sameCard.boundingBox())!;
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(2);
    expect(await list.evaluate((node) => node.scrollLeft)).toBe(
      beforeScrollLeft,
    );
    expect(await page.evaluate(() => window.scrollY)).toBe(beforePageY);
  });
});
