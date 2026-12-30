/* Search and empty search. */
import { expect, test, type Locator } from '@playwright/test';
import { filterArticleMatches, titleHasWord } from '../src/content/explore';
import { recommendStories } from '../src/content/recommend';
import {
  isStoryTextOnlyMatch,
  matchingStorySentence,
  sentenceWithMatch,
} from '../src/content/searchMatch';
import { buildStorySearch } from '../src/content/storySearch';
import { shelfById } from '../src/content/shelves';
import {
  FULL_STORIES,
  computedToken,
  copy,
  normalizeCssColor,
  reloadSettled,
  seedKidMode,
  searchBox,
  searchFor,
  tapInView,
} from './helpers';

test.describe('WonderBook explore feature: search', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  /**
   * New stories may match a search too, so a test never counts results. It
   * checks that every story found really has a word that starts this way.
   */
  const expectOnlyRealMatches = async (
    cards: Locator,
    word: string,
    level: 'explorer' | 'scholar' = 'explorer',
  ) => {
    await expect(cards.first()).toBeVisible();
    const start = new RegExp(`\\b${word}`, 'i');
    await expect(async () => {
      const ids = await cards.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-article-card')),
      );
      expect(ids.length).toBeGreaterThan(0);
      const wrong = ids.filter((id) => {
        const story = FULL_STORIES.find((article) => article.id === id)!;
        const { body, scholarBody, ...rest } = story;
        const text = level === 'scholar' ? scholarBody : body;
        return !start.test(`${text} ${JSON.stringify(rest)}`);
      });
      expect(wrong, `stories without "${word}"`).toEqual([]);
    }).toPass({ timeout: 5_000 });
  };

  test('search matches word starts and only reads the active reading level', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);
    const cards = shelf.locator('[data-article-card]');

    // "ant" starts words like "Antarctic", "ants" and "antelopes", but must
    // never land mid-word on "elephants" in the whale story.
    await search.fill('ant');
    await expectOnlyRealMatches(cards, 'ant');
    for (const id of [
      'emperor-penguin',
      'pangolin',
      'jumping-spider',
      'lions',
    ]) {
      await expect(
        shelf.locator(`[data-article-card="${id}"]`),
      ).toBeVisible();
    }
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toHaveCount(0);

    // Best matches lead, not pack order. Fuzzy only reaches a word of 4+
    // letters one small typo away, so a real match always sits on top.
    await search.fill('whale');
    await expect(cards.first()).toHaveAttribute(
      'data-article-card',
      'blue-whale',
    );
    for (const id of ['blue-whale', 'narwhal', 'megalodon']) {
      await expect(
        shelf.locator(`[data-article-card="${id}"]`),
      ).toBeVisible();
    }

    // A Scholar-tier-only word stays out of an Explorer shelf.
    await search.fill('performs');
    await expect(
      shelf.locator('[data-article-card="honeybee-dance"]'),
    ).toHaveCount(0);

    // Switching the grown-up's level to Scholar makes that same word match.
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'scholar',
          textSize: 'regular',
          setupComplete: true,
        }),
      );
    });
    await reloadSettled(page);
    await searchFor(page, 'performs');
    await expect(
      shelf.locator('[data-article-card="honeybee-dance"]'),
    ).toBeVisible();
    await expectOnlyRealMatches(
      shelf.locator('[data-article-card]'),
      'performs',
      'scholar',
    );
  });

  test('search forgives one-letter typos and shows whole shelves by name', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);
    const cards = shelf.locator('[data-article-card]');

    await search.fill('wale');
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();
    await expect(shelf.locator('[data-shelf-empty]')).toHaveCount(0);

    await search.fill('pengin');
    await expect(
      shelf.locator('[data-article-card="emperor-penguin"]'),
    ).toBeVisible();
    await expect(shelf.locator('[data-shelf-empty]')).toHaveCount(0);

    // Shelf names and starts of shelf names lead with the whole shelf, then
    // any other ranked matches.
    const shelfLead = async (total: number, category: string) => {
      const lead = await cards.evaluateAll(
        (nodes, count) =>
          nodes
            .slice(0, count)
            .map((node) => node.getAttribute('data-category')),
        total,
      );
      expect(lead).toHaveLength(total);
      expect(lead.every((value) => value === category)).toBe(true);
      await expect(
        shelf.locator(`[data-article-card][data-category="${category}"]`),
      ).toHaveCount(total);
    };

    const spaceTotal = FULL_STORIES.filter(
      (article) => article.category === 'space',
    ).length;
    await search.fill('space');
    await shelfLead(spaceTotal, 'space');
    await expect.poll(() => cards.count()).toBeGreaterThanOrEqual(spaceTotal);

    const animalTotal = FULL_STORIES.filter(
      (article) => article.category === 'animals',
    ).length;
    for (const word of ['animal', 'animals', 'anim']) {
      await search.fill(word);
      await shelfLead(animalTotal, 'animals');
      expect(await cards.count()).toBeGreaterThanOrEqual(animalTotal);
    }

    const historyTotal = FULL_STORIES.filter(
      (article) => article.category === 'history',
    ).length;
    await search.fill('history');
    await shelfLead(historyTotal, 'history');

    // A word with no story falls into the non-dead-end suggestions.
    await search.fill('xylophone');
    await expect(cards).toHaveCount(0);
    const empty = shelf.locator('[data-shelf-empty]');
    await expect(empty).toBeVisible();
    await expect(empty.locator('[data-shelf-try-card]')).toHaveCount(3);
    await expect(shelf.locator('[data-surprise-card]')).toBeVisible();
    await expect(shelf.locator('[data-surprise-me]')).toBeVisible();
  });

  test('search results are tall rows with photo, title and shelf color, two across on tablets', async ({
    page,
  }, testInfo) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);
    await search.fill('whale');

    const results = shelf.locator('.search-results');
    await expect(results.locator('.search-row').first()).toBeVisible();
    const row = results.locator('.search-row').first();
    await expect(row.locator('[data-article-card]')).toHaveCount(0);
    await expect(row).toHaveAttribute('data-article-card', /.+/);
    await expect(row.locator('[data-article-open]')).toHaveCount(1);
    await expect(row.locator('[data-favorite-toggle]')).toHaveCount(0);
    const readRow = shelf.locator('[data-article-card="blue-whale"]');
    await expect(readRow.locator('[data-read-stamp="blue-whale"]')).toBeVisible();
    await expect(readRow.locator('[data-read-stamp="blue-whale"]')).toHaveText(
      copy.explore.readStamp,
    );

    const openBox = await row.locator('.search-row__open').boundingBox();
    expect(openBox).not.toBeNull();
    expect(openBox!.height).toBeGreaterThanOrEqual(104);
    const photoBox = await row.locator('.search-row__photo').boundingBox();
    expect(photoBox).not.toBeNull();
    expect(Math.round(photoBox!.width)).toBe(116);
    expect(Math.round(photoBox!.height)).toBe(92);
    expect(photoBox!.x).toBeLessThan(
      (await row.locator('.search-row__title').boundingBox())!.x,
    );

    const category = (await row.getAttribute('data-category'))!;
    const shelfDef = shelfById(category);
    expect(shelfDef, category).toBeTruthy();
    const expectedInk = await computedToken(
      page,
      `--${shelfDef!.colorToken}-ink`,
    );
    const actualInk = await row
      .locator('.search-row__shelf')
      .evaluate((node) => getComputedStyle(node).color);
    expect(normalizeCssColor(actualInk)).toBe(normalizeCssColor(expectedInk));

    const columns = await results.evaluate(
      (node) =>
        getComputedStyle(node).gridTemplateColumns.split(' ').filter(Boolean)
          .length,
    );
    expect(columns).toBe(testInfo.project.name === 'tablet' ? 2 : 1);
  });

  test('longest search title fits at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'sets its own size');
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const longestTitle = [...FULL_STORIES].sort(
      (a, b) => b.title.length - a.title.length,
    )[0];
    const longestWord = [...FULL_STORIES].sort(
      (a, b) =>
        Math.max(...b.title.split(/\s+/).map((word) => word.length)) -
        Math.max(...a.title.split(/\s+/).map((word) => word.length)),
    )[0];
    expect(longestTitle.id).toBeTruthy();
    expect(longestWord.id).toBeTruthy();

    for (const story of [longestTitle, longestWord]) {
      const search = await searchBox(page);
      await search.fill(story.title);
      const row = page.locator(
        `[data-search-page] [data-article-card="${story.id}"]`,
      );
      await expect(row).toBeVisible();
      await expect(row.locator('.search-row__title')).toHaveText(story.title);

      const report = await row.evaluate((node) => {
        const box = node.getBoundingClientRect();
        const open = node.querySelector<HTMLElement>('.search-row__open')!;
        const title = node.querySelector<HTMLElement>('.search-row__title')!;
        const shelf = node.querySelector<HTMLElement>('.search-row__shelf')!;
        const rectOf = (element: HTMLElement) => {
          const rect = element.getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
            clipped:
              element.scrollWidth > element.clientWidth + 1 ||
              element.scrollHeight > element.clientHeight + 1,
          };
        };
        return {
          pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
          rowWidth: box.width,
          height: box.height,
          openClipped: open.scrollWidth > open.clientWidth + 1,
          title: rectOf(title),
          shelf: rectOf(shelf),
          row: { left: box.left, right: box.right },
        };
      });
      expect(report.pageOverflow).toBeLessThanOrEqual(0);
      expect(report.height).toBeGreaterThanOrEqual(104);
      expect(report.openClipped).toBe(false);
      for (const part of [report.title, report.shelf]) {
        expect(part.clipped, story.id).toBe(false);
        expect(part.left, story.id).toBeGreaterThanOrEqual(
          report.row.left - 1,
        );
        expect(part.right, story.id).toBeLessThanOrEqual(report.row.right + 1);
      }
    }
  });

  test('ranked search puts the best match first and knows shelf starts and extra words', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);
    const cards = shelf.locator('[data-article-card]');

    // Best match first, not pack order: Great White Shark leads shark.
    await search.fill('shark');
    await expect(cards.first()).toHaveAttribute(
      'data-article-card',
      'great-white-shark',
    );
    await expect(
      shelf.locator('[data-article-card="megalodon"]'),
    ).toBeVisible();

    // A tiny typo still finds the right story.
    await search.fill('pengin');
    await expect(
      shelf.locator('[data-article-card="emperor-penguin"]'),
    ).toBeVisible();

    // Shelf starts show every story of that shelf first.
    const dinoIds = FULL_STORIES.filter(
      (article) => article.category === 'dinosaurs',
    ).map((article) => article.id);
    expect(dinoIds.length).toBeGreaterThan(0);
    for (const word of ['dino', 'dinos']) {
      await search.fill(word);
      for (const id of dinoIds) {
        await expect(
          shelf.locator(`[data-article-card="${id}"]`),
        ).toBeVisible();
      }
      const lead = await cards.evaluateAll(
        (nodes, count) =>
          nodes
            .slice(0, count)
            .map((node) => node.getAttribute('data-category')),
        dinoIds.length,
      );
      expect(lead.every((value) => value === 'dinosaurs')).toBe(true);
    }

    const animalIds = FULL_STORIES.filter(
      (article) => article.category === 'animals',
    ).map((article) => article.id);
    expect(animalIds.length).toBeGreaterThan(0);
    await search.fill('anim');
    for (const id of animalIds) {
      await expect(shelf.locator(`[data-article-card="${id}"]`)).toBeVisible();
    }
    const animalLead = await cards.evaluateAll(
      (nodes, count) =>
        nodes
          .slice(0, count)
          .map((node) => node.getAttribute('data-category')),
      animalIds.length,
    );
    expect(animalLead.every((value) => value === 'animals')).toBe(true);

    // A story named with the shelf word leads that shelf: `earth` must find
    // Planet Earth before 29 Wild Earth stories once that shelf opens.
    expect(titleHasWord({ title: 'Planet Earth' }, 'earth')).toBe(true);
    expect(titleHasWord({ title: 'Earthquakes' }, 'earth')).toBe(false);
    expect(titleHasWord({ title: 'Beating Heart' }, 'eart')).toBe(false);

    // Extra search words a kid might type find the story even when the words
    // are not in the title.
    await search.fill('trex');
    await expect(
      shelf.locator('[data-article-card="tyrannosaurus-rex"]'),
    ).toBeVisible();

    await search.fill('jaws');
    await expect(
      shelf.locator('[data-article-card="great-white-shark"]'),
    ).toBeVisible();

    await search.fill('lightning bug');
    await expect(
      shelf.locator('[data-article-card="firefly-glow"]'),
    ).toBeVisible();
  });

  test('typo matching stays on titles, search words and tags, never the body', async ({
    page,
  }) => {
    await page.goto('/');

    let shelf = page.locator('[data-explore-shelf]');
    let search = await searchBox(page);

    // Typos of 4+ letters still find the right story.
    await search.fill('wale');
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();
    await search.fill('pengin');
    await expect(
      shelf.locator('[data-article-card="emperor-penguin"]'),
    ).toBeVisible();
    await search.fill('sharc');
    await expect(
      shelf.locator('[data-article-card="great-white-shark"]'),
    ).toBeVisible();

    // On Scholar, whale must find real whale stories only, never
    // stories that just say whole or while somewhere in the body.
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'scholar',
          textSize: 'regular',
          setupComplete: true,
        }),
      );
    });
    await reloadSettled(page);
    shelf = page.locator('[data-explore-shelf]');
    search = await searchBox(page);
    const cards = shelf.locator('[data-article-card]');
    await search.fill('whale');
    await expectOnlyRealMatches(cards, 'whale', 'scholar');
    for (const id of ['blue-whale', 'narwhal', 'megalodon', 'giant-squid', 'dolphins']) {
      await expect(shelf.locator(`[data-article-card="${id}"]`)).toBeVisible();
    }

    // Search stays on the Explore home part, where it looks in every story.
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
  });

  test('empty search offers three story picks and Surprise Me, all Back-aware', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);

    await search.fill('xylophone');
    const empty = shelf.locator('[data-shelf-empty]');
    await expect(empty).toBeVisible();
    await expect(empty.getByText(copy.explore.noResults)).toBeVisible();
    expect(copy.explore.noResults).toBe('Nothing found. Try one of these:');

    const expected = recommendStories(
      { readIds: [], favoriteIds: [], starIds: [] },
      3,
    ).map((pick) => pick.article.id);
    expect(expected).toHaveLength(3);
    const picks = empty.locator('[data-shelf-try-card]');
    await expect(picks).toHaveCount(3);
    expect(
      await picks.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-shelf-try-card')),
      ),
    ).toEqual(expected);

    const emptyBox = await empty.boundingBox();
    expect(emptyBox).not.toBeNull();
    const pickBoxes: { x: number; y: number; width: number; height: number }[] =
      [];
    for (let i = 0; i < 3; i++) {
      const box = await picks.nth(i).boundingBox();
      expect(box).not.toBeNull();
      // 56px kid-sized targets that stay inside the empty card.
      expect(box!.height).toBeGreaterThanOrEqual(56);
      expect(box!.x).toBeGreaterThanOrEqual(emptyBox!.x - 1);
      expect(box!.x + box!.width).toBeLessThanOrEqual(
        emptyBox!.x + emptyBox!.width + 1,
      );
      pickBoxes.push(box!);
    }

    if (testInfo.project.name === 'tablet') {
      // Roomy tablet card keeps the three picks on one tidy row.
      expect(Math.abs(pickBoxes[0].y - pickBoxes[1].y)).toBeLessThan(4);
      expect(Math.abs(pickBoxes[1].y - pickBoxes[2].y)).toBeLessThan(4);
    } else {
      // Phone stacks the picks instead of spilling off the screen.
      expect(pickBoxes[1].y).toBeGreaterThanOrEqual(
        pickBoxes[0].y + pickBoxes[0].height - 1,
      );
    }

    const surpriseCard = shelf.locator('[data-surprise-card]');
    const surprise = surpriseCard.locator('[data-surprise-me]');
    await expect(surpriseCard).toBeVisible();
    await expect(surprise).toBeVisible();
    await expect(surprise).toContainText(copy.explore.surpriseMe);
    const surpriseBox = await surprise.boundingBox();
    expect(surpriseBox).not.toBeNull();
    expect(surpriseBox!.height).toBeGreaterThanOrEqual(56);
    // The yellow card follows the picks, in place of its own Surprise button.
    const cardBox = await surpriseCard.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(cardBox!.y).toBeGreaterThan(emptyBox!.y + emptyBox!.height - 1);
    // A normal button on tablets, never a bar across the whole screen.
    if (testInfo.project.name === 'tablet') {
      expect(surpriseBox!.width).toBeLessThanOrEqual(320);
    }

    // A suggested story opens and Android / browser Back closes it.
    await picks.first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(empty).toBeVisible();

    // Surprise Me from the empty state also opens a story and steps back.
    await surprise.click();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();

    // Clearing words shows only the yellow Cannot pick? card on search.
    await search.fill('');
    await expect(shelf.locator('[data-surprise-card]')).toBeVisible();
    await expect(shelf.locator('[data-article-card]')).toHaveCount(0);
    await expect(shelf.locator('[data-shelf-empty]')).toHaveCount(0);

    // Back from search returns home; the favorites-empty state offers picks.
    await page.locator('[data-search-back]').click();
    await page.locator('.shelf__fav-filter').click();
    await expect(empty).toBeVisible();
    await expect(empty.locator('[data-shelf-try-card]')).toHaveCount(3);
    await expect(empty.locator('[data-shelf-empty-note]')).toHaveText(
      copy.explore.favoritesEmpty,
    );
  });

  test('empty search on Explore searches every story and a shelf page has no search box', async ({
    page,
  }) => {
    await page.goto('/');

    const home = page
      .locator('[data-explore-shelf]')
      .filter({ hasNot: page.locator('[data-shelf-page], [data-search-page]') });
    const search = await searchBox(page);
    const empty = page.locator('[data-explore-shelf] [data-shelf-empty]');
    const spaceChip = home.locator('.shelf-cat[data-category="space"]');

    // Search on the home part always searches every shelf, even without a
    // shelf picked first.
    await search.fill('pyramid');
    await expect(
      home.locator('[data-article-card="pyramids-of-giza"]'),
    ).toBeVisible();
    await expect(empty).toHaveCount(0);

    // No matches falls into the calm empty state with all-story picks.
    await search.fill('xylophone');
    await expect(empty).toBeVisible();
    await expect(empty.locator('[data-shelf-empty-note]')).toHaveText(
      copy.explore.noResults,
    );
    expect(copy.explore.noResults).not.toContain('—');
    const picks = empty.locator('[data-shelf-try-card]');
    await expect(picks).toHaveCount(3);
    expect(copy.explore.noResults).toBe('Nothing found. Try one of these:');

    // Back to home and open Space: a shelf page has its title and no search.
    await page.locator('[data-search-back]').click();
    await expect(home).toBeVisible();
    await spaceChip.click();
    const spacePage = page.locator('[data-shelf-page]');
    await expect(spacePage).toBeVisible();
    await expect(spacePage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.space,
    );
    await expect(await searchBox(page)).toHaveCount(0);
    await expect(spacePage.locator('[data-shelf-page-title]')).toBeFocused();
    await spacePage.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();
  });

  test('empty search in My favorites is not on the page and home search still finds every story', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['great-white-shark']),
      );
    });
    await page.goto('/');

    const home = page
      .locator('[data-explore-shelf]')
      .filter({ hasNot: page.locator('[data-shelf-page], [data-search-page]') });
    const favorites = home.locator('.shelf__fav-filter');
    await favorites.click();
    const favoritesPage = page.locator('[data-shelf-page]');
    await expect(favoritesPage).toBeVisible();
    await expect(favoritesPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    await expect(await searchBox(page)).toHaveCount(0);
    await expect(
      favoritesPage.locator('[data-article-card="great-white-shark"]'),
    ).toBeVisible();
    await expect(
      favoritesPage.locator('[data-article-card="blue-whale"]'),
    ).toHaveCount(0);

    // Back home, search still looks past My favorites at all stories.
    await favoritesPage.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();
    const search = await searchBox(page);
    await search.fill('whale');
    await expect(
      page.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();
    await expect(search).toHaveValue('whale');
  });

  test('search page focuses on tap, keeps words, Show more and place through a story, and Back clears to home with a badge waiting', async ({
    page,
  }) => {
    const stories = FULL_STORIES;
    expect(stories.length).toBeGreaterThan(24);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [stories[0].id]);
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    const home = page.locator('.shelf');
    const homePlace = await page.evaluate(() => window.scrollY);
    expect(homePlace).toBe(0);

    // The round button opens its own page and puts focus in the box in the
    // same tap. With no words typed, only the yellow Cannot pick? card shows.
    await page.locator('[data-search-open]').click();
    const searchPage = page.locator('[data-search-page]');
    await expect(searchPage).toBeVisible();
    const input = page.locator('#explore-search');
    await expect(input).toBeFocused();
    await expect(searchPage.locator('[data-surprise-card]')).toBeVisible();
    await expect(searchPage.locator('[data-article-card]')).toHaveCount(0);
    await expect(searchPage.locator('[data-shelf-results]')).toHaveCount(0);

    // Search looks in every story, Show more adds the rest, and the page
    // scrolls with the window.
    await input.fill('the');
    await expect(searchPage.locator('[data-shelf-results]')).toBeVisible();
    await expect(searchPage.locator('[data-article-card]').first()).toBeVisible();
    await expect(searchPage.locator('[data-show-more]')).toBeVisible();
    while (await searchPage.locator('[data-show-more]').count()) {
      await tapInView(searchPage.locator('[data-show-more]'));
    }
    const allResults = await searchPage.locator('[data-article-card]').count();
    expect(allResults).toBeGreaterThan(24);
    await expect(searchPage.locator('[data-show-more]')).toHaveCount(0);

    const target = searchPage.locator('[data-article-card]').last();
    const targetId = await target.getAttribute('data-article-card');
    expect(targetId).toBeTruthy();
    await target.evaluate((node) =>
      node.scrollIntoView({ block: 'center', inline: 'nearest' }),
    );
    const searchPlace = await page.evaluate(() => window.scrollY);
    expect(searchPlace).toBeGreaterThan(0);

    await target.locator('[data-article-open]').click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(searchPage).toBeVisible();
    await expect(input).toHaveValue('the');
    await expect(searchPage.locator('[data-article-card]')).toHaveCount(
      allResults,
    );
    await expect(
      searchPage.locator(`[data-article-card="${targetId}"]`),
    ).toBeVisible();
    await expect(searchPage.locator('[data-show-more]')).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(searchPlace);
    // Coming back from a story does not reopen the keyboard.
    await expect(input).not.toBeFocused();

    // Back closes the search page, clears the words and returns to the home
    // part with the badge card still waiting.
    await page.goBack();
    await expect(searchPage).toHaveCount(0);
    await expect(home).toBeVisible();
    await expect(page.locator('[data-discovery-hero]')).toBeVisible();
    await expect(badge).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
    expect(await page.evaluate(() => window.scrollY)).toBe(homePlace);

    await page.locator('[data-search-open]').click();
    await expect(page.locator('#explore-search')).toHaveValue('');
    await expect(page.locator('[data-search-page] [data-surprise-card]')).toBeVisible();
  });

  test('topic chips fill the box and find stories, clear and come back, and Back leaves Search in one step', async ({
    page,
  }) => {
    await page.goto('/');
    const search = await searchBox(page);
    const searchPage = page.locator('[data-search-page]');
    await expect(searchPage).toBeVisible();

    const topics = copy.explore.topics;
    expect(topics).toHaveLength(8);
    const section = searchPage.locator('[data-search-topics]');
    const title = section.locator('.search-topics__title');
    await expect(title).toHaveText(copy.explore.topicsTitle);
    const chips = section.locator('[data-search-topic]');
    await expect(chips).toHaveCount(topics.length);
    await expect(chips).toHaveText(topics);

    // The chips sit under the yellow Cannot pick? card.
    const card = searchPage.locator('[data-surprise-card]');
    await expect(card).toBeVisible();
    const cardBox = await card.boundingBox();
    const sectionBox = await section.boundingBox();
    expect(sectionBox!.y).toBeGreaterThanOrEqual(
      cardBox!.y + cardBox!.height - 1,
    );

    for (let i = 0; i < topics.length; i++) {
      const box = await chips.nth(i).boundingBox();
      expect(box!.height, topics[i]).toBeGreaterThanOrEqual(56);
    }

    const searchableText = (story: (typeof FULL_STORIES)[number]) =>
      [
        story.title,
        story.hook,
        ...story.facts,
        ...(story.tags ?? []),
        ...(story.search_words ?? []),
        ...(story.glossary ?? []).map(
          (entry) => `${entry.word} ${entry.meaning}`,
        ),
        story.body,
      ].join(' ');
    const wordStart = (topic: string) => {
      const lower = topic.toLowerCase();
      const stem = lower.endsWith('oes')
        ? lower.slice(0, -2)
        : lower.replace(/s$/, '');
      return new RegExp(`\\b${stem}`, 'i');
    };

    const cards = searchPage.locator('[data-article-card]');
    const resultsLine = searchPage.locator('[data-shelf-results]');
    const explorerIndex = buildStorySearch(FULL_STORIES, (story) => story.body);

    for (let i = 0; i < topics.length; i++) {
      const topic = topics[i];
      // Every topic has at least 3 stories in the encyclopedia and a real
      // search result worked out from the stories, never a fixed total.
      const inStories = FULL_STORIES.filter((story) =>
        wordStart(topic).test(searchableText(story)),
      ).length;
      expect(inStories, topic).toBeGreaterThanOrEqual(3);
      const expectedResults = filterArticleMatches({
        query: topic,
        category: 'all',
        favoritesOnly: false,
        favorites: [],
        readingLevel: 'explorer',
        searchIndex: explorerIndex,
      }).length;
      expect(expectedResults, topic).toBeGreaterThan(0);

      await tapInView(chips.nth(i));
      await expect(search).toHaveValue(topic);
      await expect(section).toHaveCount(0);
      await expect(cards.first()).toBeVisible();
      await expect(resultsLine).toBeVisible();
      await expect
        .poll(async () =>
          Number((await resultsLine.textContent())?.match(/\d+/)?.[0]),
        )
        .toBe(expectedResults);

      // Results start from the top and the keyboard does not open.
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await expect(search).not.toBeFocused();

      // Clearing the box brings the chips back.
      await searchPage
        .getByRole('button', { name: copy.explore.clearSearch })
        .click();
      await expect(search).toHaveValue('');
      await expect(section).toBeVisible();
      await expect(cards).toHaveCount(0);
    }

    // Typing hides the chips; clearing brings them back.
    await search.fill('whale');
    await expect(section).toHaveCount(0);
    await search.fill('');
    await expect(section).toBeVisible();

    // A topic tap then Back returns to Explore home in one step.
    await tapInView(chips.first());
    await expect(cards.first()).toBeVisible();
    await page.goBack();
    await expect(searchPage).toHaveCount(0);
    await expect(page.locator('[data-explore-home]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
    await searchBox(page);
    await expect(search).toHaveValue('');
    await expect(section).toBeVisible();
  });

  test('topic chips fit at 360x740 with Extra large text and scroll clear of the bottom bar', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'sets its own size');
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await searchBox(page);
    const section = page.locator('[data-search-page] [data-search-topics]');
    await expect(section).toBeVisible();
    await section.evaluate((node) =>
      node.scrollIntoView({ block: 'start', inline: 'nearest' }),
    );

    const report = await section.evaluate((node) => {
      const heading = node.querySelector<HTMLElement>('.search-topics__title')!;
      const chips = [
        ...node.querySelectorAll<HTMLElement>('[data-search-topic]'),
      ];
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        headingClipped:
          heading.scrollWidth > heading.clientWidth + 1 ||
          heading.scrollHeight > heading.clientHeight + 1,
        chips: chips.map((chip) => {
          const box = chip.getBoundingClientRect();
          return {
            text: chip.textContent ?? '',
            top: box.top,
            left: box.left,
            right: box.right,
            height: box.height,
            clipped:
              chip.scrollWidth > chip.clientWidth + 1 ||
              chip.scrollHeight > chip.clientHeight + 1,
          };
        }),
      };
    });
    expect(report.overflow).toBeLessThanOrEqual(0);
    expect(report.headingClipped).toBe(false);
    expect(report.chips).toHaveLength(copy.explore.topics.length);
    for (const chip of report.chips) {
      expect(chip.height, chip.text).toBeGreaterThanOrEqual(56);
      expect(chip.left, chip.text).toBeGreaterThanOrEqual(-0.5);
      expect(chip.right, chip.text).toBeLessThanOrEqual(360.5);
      expect(chip.clipped, chip.text).toBe(false);
    }
    const rows = new Set(report.chips.map((chip) => Math.round(chip.top)));
    expect(rows.size).toBeGreaterThan(1);

    // The last chip scrolls clear above the bottom bar.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    const lastBottom = await section
      .locator('[data-search-topic]')
      .last()
      .evaluate((node) => node.getBoundingClientRect().bottom);
    const tabbar = (await page.locator('.tabbar').boundingBox())!;
    expect(lastBottom).toBeLessThanOrEqual(tabbar.y);
  });
});

test.describe('Search loads its index on first use', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  const explorerIndex = '**/packs/starter/search-explorer.json';

  test('requests no search file before the search box is tapped', async ({
    page,
  }) => {
    const requested: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/packs/starter/search-')) {
        requested.push(request.url());
      }
    });

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf.locator('[data-article-card]')).toHaveCount(0);
    await expect(shelf.locator('[data-show-more]')).toHaveCount(0);
    expect(requested).toEqual([]);

    const responsePromise = page.waitForResponse((response) =>
      response.url().includes('/packs/starter/search-explorer.json'),
    );
    await page.locator('[data-search-open]').click();
    const search = await searchBox(page);
    await expect(search).toBeFocused();
    const response = await responsePromise;
    expect(response.ok()).toBe(true);
    await expect.poll(() => requested.length).toBe(1);
    expect(requested[0]).toContain('search-explorer.json');
    expect(requested.some((url) => url.includes('search-scholar'))).toBe(false);
  });

  test('with the search file held back, title match works at once and a body-only word waits calmly', async ({
    page,
  }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(explorerIndex, async (route) => {
      await gate;
      await route.continue();
    });

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);
    const empty = shelf.locator('[data-shelf-empty]');

    // Simple title match works before the index arrives.
    await search.fill('whale');
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();
    await expect(empty).toHaveCount(0);

    // `krill` is only in Blue Whale story text, so the quick match finds
    // nothing yet and the calm empty state must not flash.
    await search.fill('krill');
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toHaveCount(0);
    await expect(empty).toHaveCount(0);
    await expect(page.getByText(copy.explore.noResults)).toHaveCount(0);

    release();
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();
    await expect(empty).toHaveCount(0);
  });

  test('with a 404 search file, title search still works and the next focus retries the index', async ({
    page,
  }) => {
    let missing = true;
    let requests = 0;
    await page.route(explorerIndex, async (route) => {
      requests += 1;
      if (missing) {
        await route.fulfill({ status: 404, body: 'missing' });
        return;
      }
      await route.continue();
    });

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);

    await search.fill('whale');
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();
    await expect.poll(() => requests).toBe(1);

    // A typo needs the index: after the 404 settles the calm empty state shows.
    await search.fill('pengin');
    await expect(shelf.locator('[data-shelf-empty]')).toBeVisible();

    // The next focus retries the failed load and now finds the typo.
    missing = false;
    await search.blur();
    await search.focus();
    await expect.poll(() => requests).toBe(2);
    await expect(
      shelf.locator('[data-article-card="emperor-penguin"]'),
    ).toBeVisible();
    await expect(shelf.locator('[data-shelf-empty]')).toHaveCount(0);
  });
});

test.describe('Search says why', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('everyday searches put their own story first at both reading levels', async ({
    page,
  }) => {
    const everydaySearches: Array<[string, string]> = [
      ['dog', 'dogs'],
      ['cat', 'cats'],
      ['elephant', 'elephants'],
      ['dolphin', 'dolphins'],
      ['lion', 'lions'],
      ['panda', 'giant-pandas'],
      ['sun', 'sun'],
      ['earth', 'planet-earth'],
      ['pirate', 'pirates'],
    ];

    await page.goto('/');
    for (const level of ['explorer', 'scholar'] as const) {
      if (level === 'scholar') {
        await page.evaluate(() => {
          window.localStorage.setItem(
            'wonderbook.preferences.v1',
            JSON.stringify({
              readingLevel: 'scholar',
              textSize: 'regular',
              setupComplete: true,
            }),
          );
        });
        await reloadSettled(page);
      }
      const shelf = page.locator('[data-explore-shelf]');
      const search = await searchBox(page);
      const cards = shelf.locator('[data-article-card]');
      for (const [query, id] of everydaySearches) {
        await search.fill(query);
        await expect(
          cards.first(),
          `${query} at ${level} reading level`,
        ).toHaveAttribute('data-article-card', id);
        await expect(
          shelf.locator(`[data-article-card="${id}"]`),
        ).toBeVisible();
      }
    }
  });

  test('dog shows a matching sentence with dogs in bold on Mummies, and whale keeps its title row', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);

    await search.fill('dog');
    const mummies = shelf.locator(
      '[data-article-card="ancient-egyptian-mummies"]',
    );
    await expect(mummies).toBeVisible();
    const line = mummies.locator(
      '[data-search-match="ancient-egyptian-mummies"]',
    );
    await expect(line).toBeVisible();
    const strong = line.locator('strong');
    await expect(strong).toHaveText('dogs');
    expect(
      await strong.evaluate((node) =>
        Number(getComputedStyle(node).fontWeight),
      ),
    ).toBeGreaterThanOrEqual(700);
    await expect(line).toContainText('dogs');
    await expect(mummies.locator('.search-row__title')).toHaveText(
      FULL_STORIES.find(
        (article) => article.id === 'ancient-egyptian-mummies',
      )!.title,
    );

    await search.fill('whale');
    const blue = shelf.locator('[data-article-card="blue-whale"]');
    await expect(blue).toBeVisible();
    const whaleStory = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await expect(blue.locator('.search-row__title')).toHaveText('Blue Whale');
    await expect(blue.locator('.search-row__shelf')).toHaveText(
      copy.explore.categories[whaleStory.category],
    );
    await expect(blue.locator('[data-search-match]')).toHaveCount(0);
  });

  test('the matching sentence adds a third line and grows the row after it loads', async ({
    page,
  }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      '**/packs/starter/stories/ancient-egyptian-mummies.json',
      async (route) => {
        await gate;
        await route.continue();
      },
    );

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await searchFor(page, 'dog');
    const mummies = shelf.locator(
      '[data-article-card="ancient-egyptian-mummies"]',
    );
    await expect(mummies).toBeVisible();
    await expect(mummies.locator('[data-search-match]')).toHaveCount(0);
    const loadingBox = await mummies.boundingBox();
    expect(loadingBox?.height ?? 0).toBeGreaterThanOrEqual(104);

    release();
    await expect(mummies.locator('[data-search-match]')).toBeVisible();
    await expect(mummies.locator('.search-row__match strong')).toHaveText(
      'dogs',
    );
    const loadedBox = await mummies.boundingBox();
    expect(loadedBox!.height).toBeGreaterThan(loadingBox!.height + 1);
  });

  test('matching sentence finds a word at the start, middle and end of a story', () => {
    expect(
      sentenceWithMatch(
        'Dogs like to run. Cats nap in the sun. Birds sing in the trees.',
        'dog',
      ),
    ).toEqual({ before: '', match: 'Dogs', after: ' like to run.' });

    expect(
      sentenceWithMatch(
        'Kids can learn a lot from animals. Dogs can learn new tricks. Birds sing in the trees.',
        'dog',
      ),
    ).toEqual({ before: '', match: 'Dogs', after: ' can learn new tricks.' });

    expect(
      sentenceWithMatch(
        'The sun is bright. Birds sing in the trees. Dogs like to run.',
        'dog',
      ),
    ).toEqual({ before: '', match: 'Dogs', after: ' like to run.' });

    expect(
      sentenceWithMatch('Kids love to pet dogs and cats.', 'dog'),
    ).toEqual({ before: 'Kids love to pet ', match: 'dogs', after: ' and cats.' });

    expect(
      sentenceWithMatch('Kids love to pet cats and dogs.', 'dog'),
    ).toEqual({ before: 'Kids love to pet cats and ', match: 'dogs', after: '.' });

    const long = sentenceWithMatch(
      'Scientists who study very old stories often find that ancient Egyptian families kept many kinds of pets including cats and dogs in their homes near the river.',
      'dog',
    );
    expect(long).not.toBeNull();
    const line = long!.before + long!.match + long!.after;
    expect(long!.match).toBe('dogs');
    expect(line).toContain('dogs');
    expect(line.length).toBeLessThanOrEqual(100);
    expect(line.startsWith(' ')).toBe(false);
    expect(line.endsWith(' ')).toBe(false);

    expect(sentenceWithMatch('Cats nap in the sun.', 'whale')).toBeNull();
    expect(isStoryTextOnlyMatch(['facts', 'body'])).toBe(true);
    expect(isStoryTextOnlyMatch(['title', 'body'])).toBe(false);
    expect(isStoryTextOnlyMatch([])).toBe(false);
  });

  test('every Word to know gives a matching snippet on both reading levels (T-FIX63)', () => {
    let checked = 0;
    for (const story of FULL_STORIES) {
      const glossary = story.glossary ?? [];
      expect(glossary.length, story.id).toBeGreaterThan(0);
      for (const entry of glossary) {
        for (const level of ['explorer', 'scholar'] as const) {
          const line = matchingStorySentence(
            story,
            entry.word,
            level,
            ['glossary'],
          );
          expect(line, `${story.id} ${entry.word} ${level}`).not.toBeNull();
          const text = line!.before + line!.match + line!.after;
          expect(text.trim(), `${story.id} ${entry.word} ${level}`).not.toBe(
            '',
          );
          expect(line!.match.trim().length).toBeGreaterThan(0);
          if (!/\s/.test(entry.word.trim())) {
            expect(
              text.toLowerCase(),
              `${story.id} ${entry.word} ${level}`,
            ).toContain(entry.word.toLowerCase());
          }
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  test('Word to know words show a matching line with the word and meaning (T-FIX63)', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);
    const words: Array<[string, string]> = [
      ['sarsen', 'stonehenge'],
      ['moat', 'knights-and-castles'],
      ['fortification', 'great-wall'],
    ];
    for (const [word, id] of words) {
      await search.fill(word);
      const card = shelf.locator(`[data-article-card="${id}"]`);
      await expect(card, `${word} card`).toBeVisible();
      const line = card.locator(`[data-search-match="${id}"]`);
      await expect(line, `${word} snippet`).toBeVisible();
      await expect(line.locator('strong')).toHaveText(word);
      await expect(line).toContainText(`${word}:`);
    }
  });
});
