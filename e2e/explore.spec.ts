/* The Explore home part: header, chips, cards and navigation. */
import { expect, test, type Locator } from '@playwright/test';
import {
  EXPLORE_CATEGORIES,
  orderExploreArticles,
  todaysDiscovery,
} from '../src/content/explore';
import { BADGE_RULES } from '../src/content/progress';
import { MIN_SHELF_STORIES, SHELVES } from '../src/content/shelves';
import {
  FULL_STORIES,
  PHONE,
  TABLET,
  computedToken,
  contrastRatio,
  copy,
  injectStories,
  normalizeCssColor,
  closeLevelPage,
  reloadSettled,
  seedKidMode,
  seedSeenBadges,
  showAllCards,
  trophiesButton,
  goToTrophies,
  openAllStories,
  openQuiz,
  pickShelf,
  searchBox,
  searchFor,
} from './helpers';

test.describe('WonderBook explore feature', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  const makeShelfLabelStories = () => {
    const stories = [];
    for (const shelfId of ['body', 'earth', 'machines', 'world']) {
      for (let index = 0; index < MIN_SHELF_STORIES; index += 1) {
        stories.push({
          id: `label-${shelfId}-${index}`,
          category: shelfId,
          title: `Label test ${shelfId} ${index}`,
          hook: `A short hook for the ${shelfId} label test.`,
          photo: 'blue-whale.webp',
          photoAlt: 'A blue whale swimming in the ocean',
          body: `This is a seeded ${shelfId} story for the shelf label test.`,
          scholarBody: `This is a seeded ${shelfId} story for the shelf label layout test.`,
          facts: [`The ${shelfId} shelf has a seeded story.`],
        });
      }
    }
    return stories;
  };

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

  test('phone drops the old page title so search leads Explore under one h1', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    const discovery = todaysDiscovery();
    await page.goto('/');

    // The redundant "Explore" kicker, title and blurb are gone, so the search
    // bar and first story row move up on a phone.
    await expect(page.locator('.panel__head')).toHaveCount(0);
    await expect(page.getByText(copy.tabs.explore.blurb)).toHaveCount(0);

    // One visually hidden h1 for assistive tech, then the visible h2.
    const h1 = page.locator('#tab-title-explore');
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText(copy.tabs.explore.title);
    const srStyle = await h1.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        position: style.position,
        width: style.width,
        height: style.height,
        overflow: style.overflow,
        clipPath: style.clipPath,
      };
    });
    expect(srStyle).toEqual({
      position: 'absolute',
      width: '1px',
      height: '1px',
      overflow: 'hidden',
      clipPath: 'inset(50%)',
    });
    await expect(
      page.getByRole('heading', { level: 2, name: discovery.title }),
    ).toBeVisible();

    const structure = await page.locator('h1, h2, h3').evaluateAll((nodes) =>
      nodes.map((node) => ({
        level: node.tagName,
        text: (node.textContent ?? '').trim(),
      })),
    );
    expect(structure.filter((item) => item.level === 'H1')).toHaveLength(1);
    const h1Index = structure.findIndex((item) => item.level === 'H1');
    const h2Index = structure.findIndex((item) => item.level === 'H2');
    expect(structure[h1Index]).toMatchObject({
      level: 'H1',
      text: copy.tabs.explore.title,
    });
    expect(h2Index).toBeGreaterThan(h1Index);
    expect(structure[h2Index]).toMatchObject({
      level: 'H2',
      text: discovery.title,
    });

    // Search is a round button top right on the Discovery photo; the white
    // sheet overlaps the photo's bottom edge and has no search row.
    const heroBox = await page.locator('[data-discovery-hero]').boundingBox();
    const sheetBox = await page
      .locator('[data-explore-shelf]')
      .boundingBox();
    const searchButton = await page
      .locator('[data-search-open]')
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(sheetBox).not.toBeNull();
    expect(searchButton).not.toBeNull();
    expect(Math.abs(sheetBox!.y - (heroBox!.y + heroBox!.height - 32))).toBeLessThanOrEqual(1);
    expect(searchButton!.y).toBeGreaterThanOrEqual(heroBox!.y);
    expect(searchButton!.y + searchButton!.height).toBeLessThan(heroBox!.y + heroBox!.height);
    await expect(page.locator('.shelf__search')).toHaveCount(0);
  });

  test('a new kid sees shelf sizes with no zeros and Level 1 in the header', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(`${FULL_STORIES.length} stories`);
    for (const category of EXPLORE_CATEGORIES) {
      const total = FULL_STORIES.filter(
        (article) => article.category === category,
      ).length;
      await expect(
        shelf.locator(`[data-shelf-read-progress="${category}"]`),
      ).toHaveText(`${total} stories`);
    }
    for (const count of await shelf.locator('.shelf-cat__count').allTextContents()) {
      expect(count).not.toMatch(/^0\b/);
      expect(count).not.toContain('0 of');
    }

    // The header star shows the reading level number from the start.
    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', '1');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('1');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 1');
    await expect(trigger).toHaveAccessibleName('Level 1');

    // At 390px, 1024px and 360px the full WonderBook name stays beside the
    // brass book medallion (T-POLISH17).
    await expect(page.locator('.wordmark__name')).toBeVisible();
    await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
      await expect(page.locator('.wordmark__text')).toBeVisible();
      await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);
      await expect(page.locator('.wordmark__mark')).toBeVisible();
      const mark = (await page.locator('.wordmark__mark').boundingBox())!;
      expect(Math.round(mark.width)).toBe(44);
      expect(Math.round(mark.height)).toBe(44);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    }

    // A quiz star alone stays at Level 1; removed stories never add XP.
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.stars.v1')) return;
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await reloadSettled(page);
    await expect(trigger).toHaveAttribute('data-level', '1');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 1');

    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({
          version: 1,
          stars: ['story-from-a-pack-not-loaded'],
        }),
      );
    });
    await reloadSettled(page);
    await expect(trigger).toHaveAttribute('data-level', '1');
  });

  test('phones hide the header and keep Explore controls whole at 360 with every text size (T-NEW21b)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone width only');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    for (const textSize of ['regular', 'large', 'xlarge'] as const) {
      await page.evaluate((size) => {
        window.localStorage.setItem(
          'wonderbook.preferences.v1',
          JSON.stringify({
            readingLevel: 'explorer',
            textSize: size,
            setupComplete: true,
          }),
        );
      }, textSize);
      await page.reload();
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute(
        'data-text-size',
        textSize,
      );
      await expect(page.locator('.topbar')).toHaveCount(0);
      const measured = await page.evaluate(() => {
        const search = document.querySelector('[data-search-open]')!.getBoundingClientRect();
        const trigger = document.querySelector('[data-trophies-trigger]')!.getBoundingClientRect();
        return {
          searchRight: search.right,
          searchLeft: search.left,
          triggerLeft: trigger.left,
          triggerRight: trigger.right,
        };
      });
      expect(measured.searchRight).toBeGreaterThanOrEqual(measured.searchLeft);
      expect(measured.searchRight).toBeLessThanOrEqual(360);
      expect(measured.triggerLeft).toBeGreaterThanOrEqual(0);
      expect(measured.triggerRight).toBeLessThanOrEqual(360);
      expect(measured.searchLeft).toBeGreaterThanOrEqual(measured.triggerRight);
    }
  });

  test('Explore shows 24 cards, adds 24 with Show more, and fits 8 shelves (T-SCALE7)', async ({
    page,
  }, testInfo) => {
    // Seed enough animal stories for a picked shelf to need Show more too
    // (21 Starter animals plus 30 seeded = 51), and 10 stories on each new
    // shelf so all 8 shelves show under the T-CU1 visibility rule.
    const seededStories = [];
    for (let index = 0; index < 30; index += 1) {
      seededStories.push({
        id: `scale7-animal-${index}`,
        category: 'animals',
        title: `Seeded Animal ${index}`,
        hook: `A short hook for seeded animal ${index}.`,
        photo: 'blue-whale.webp',
        photoAlt: 'A blue whale swimming in the ocean',
        body: `Seeded animal ${index} lives in the test sea. It swims and eats small fish.`,
        scholarBody: `Seeded animal ${index} lives in the test sea, where it swims and eats small fish every day.`,
        facts: [`Seeded animal ${index} is a test story.`],
      });
    }
    for (const shelfId of ['body', 'earth', 'machines', 'world']) {
      // T-CU1: every new shelf needs 10 stories before it shows up.
      for (let index = 0; index < MIN_SHELF_STORIES; index += 1) {
        seededStories.push({
          id: `scale7-${shelfId}-${index}`,
          category: shelfId,
          title: `Seeded ${shelfId} story ${index}`,
          hook: `A short hook for the seeded ${shelfId} shelf.`,
          photo: 'blue-whale.webp',
          photoAlt: 'A blue whale swimming in the ocean',
          body: `This is a seeded ${shelfId} story for the shelf test.`,
          scholarBody: `This is a seeded ${shelfId} story for the shelf layout test.`,
          facts: [`The ${shelfId} shelf has a seeded story.`],
        });
      }
    }
    await injectStories(page, seededStories);
    await page.goto('/');

    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const grid = home.locator('.shelf-tiles');
    const tiles = grid.locator('.shelf-cat');
    await expect(home.locator('[data-shelf-tiles-title]')).toHaveText(
      copy.explore.pickShelf,
    );

    const columns = 2;

    await expect(tiles).toHaveCount(EXPLORE_CATEGORIES.length);
    const tileBoxes = await tiles.evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        const label = node
          .querySelector('.shelf-cat__label')!
          .getBoundingClientRect();
        const count = node
          .querySelector('.shelf-cat__count')!
          .getBoundingClientRect();
        const ring = node
          .querySelector('[data-ring-photo]')!
          .getBoundingClientRect();
        const ringSrc =
          node.querySelector('[data-ring-photo] img')?.getAttribute('src') ?? '';
        return {
          category: node.getAttribute('data-category'),
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          labelInside:
            label.left >= box.left - 0.5 &&
            label.right <= box.right + 0.5 &&
            label.top >= box.top - 0.5,
          countInside:
            count.left >= box.left - 0.5 &&
            count.right <= box.right + 0.5 &&
            count.bottom <= box.bottom + 0.5,
          ringInside:
            ring.left >= box.left - 0.5 &&
            ring.right <= box.right + 0.5 &&
            ring.bottom <= box.bottom + 0.5,
          ringClear:
            ring.top >= label.bottom - 0.5 &&
            ring.left >= count.right - 0.5,
          ringSrc,
        };
      }),
    );
    for (const box of tileBoxes) {
      expect(box.width, box.category ?? '').toBeGreaterThanOrEqual(56);
      expect(box.height, box.category ?? '').toBeGreaterThanOrEqual(160);
      expect(box.labelInside, box.category ?? '').toBe(true);
      expect(box.countInside, box.category ?? '').toBe(true);
      expect(box.ringInside, box.category ?? '').toBe(true);
      expect(box.ringClear, box.category ?? '').toBe(true);
    }
    // Every shelf tile carries its own real shelf photo, never a shared one.
    expect(tileBoxes.every((box) => box.ringSrc.length > 0)).toBe(true);
    expect(new Set(tileBoxes.map((box) => box.ringSrc)).size).toBe(
      tileBoxes.length,
    );

    const gridLook = await grid.evaluate((node) => ({
      columns: getComputedStyle(node).gridTemplateColumns
        .split(' ')
        .filter(Boolean).length,
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));
    expect(gridLook.columns).toBe(columns);
    expect(gridLook.scrollWidth).toBeLessThanOrEqual(gridLook.clientWidth + 1);

    // Two across on phones and on the tablet right side, every tile on screen.
    const rows = new Map<number, typeof tileBoxes>();
    for (const box of tileBoxes) {
      const top = Math.round(box.y);
      rows.set(top, [...(rows.get(top) ?? []), box]);
    }
    expect(rows.size).toBe(Math.ceil(EXPLORE_CATEGORIES.length / columns));
    const viewportWidth = page.viewportSize()!.width;
    for (const row of rows.values()) {
      expect(row).toHaveLength(columns);
      for (let index = 0; index < row.length; index += 1) {
        expect(row[index].x).toBeGreaterThanOrEqual(0);
        expect(row[index].x + row[index].width).toBeLessThanOrEqual(
          viewportWidth + 1,
        );
        if (index > 0) {
          const prev = row[index - 1];
          expect(row[index].x).toBeGreaterThanOrEqual(
            prev.x + prev.width - 0.5,
          );
        }
      }
    }
    // No two tiles overlap.
    for (let i = 0; i < tileBoxes.length; i += 1) {
      for (let j = i + 1; j < tileBoxes.length; j += 1) {
        const a = tileBoxes[i];
        const b = tileBoxes[j];
        const overlap =
          a.x < b.x + b.width &&
          b.x < a.x + a.width &&
          a.y < b.y + b.height &&
          b.y < a.y + a.height;
        expect(overlap, `${a.category}/${b.category}`).toBe(false);
      }
    }

    const pageTitle = (category: string) =>
      copy.explore.categories[category as keyof typeof copy.explore.categories];
    for (const box of tileBoxes) {
      const category = box.category!;
      await grid.locator(`[data-category="${category}"]`).click();
      const opened = page.locator('[data-shelf-page]');
      await expect(opened).toBeVisible();
      await expect(opened.locator('[data-shelf-page-title]')).toHaveText(
        pageTitle(category),
      );
      await opened.locator('[data-shelf-back]').click();
      await expect(opened).toHaveCount(0);
      await expect(home).toBeVisible();
    }

    // All stories: first 24 cards, then 24 more with Show more while the
    // page scroll place stays exactly where it was.
    await pickShelf(page, 'all');
    const shelfPage = page.locator('[data-shelf-page]');
    const cards = shelfPage.locator('[data-article-card]');
    const showMore = shelfPage.locator('[data-show-more]');
    await expect(cards).toHaveCount(24);
    await expect(showMore).toBeVisible();
    await expect(showMore).toHaveText(copy.explore.showMore);
    const showMoreBox = (await showMore.boundingBox())!;
    expect(showMoreBox.height).toBeGreaterThanOrEqual(56);
    await showMore.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await showMore.click();
    await expect(cards).toHaveCount(48);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(scrollBefore);
    await expect(showMore).toBeVisible();

    // Opening a story from the 48 cards and pressing Back keeps all 48 and
    // the same scroll spot.
    const deepCard = cards.nth(30);
    await deepCard.scrollIntoViewIfNeeded();
    const storyScroll = await page.evaluate(() => window.scrollY);
    await deepCard.locator('[data-article-open]').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(cards).toHaveCount(48);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(storyScroll);

    // A shelf with more than 24 stories also shows 24 cards, then 48 after
    // Show more, keeping the page place.
    await pickShelf(page, 'animals');
    await expect(cards).toHaveCount(24);
    await expect(showMore).toBeVisible();
    await showMore.scrollIntoViewIfNeeded();
    const shelfScroll = await page.evaluate(() => window.scrollY);
    await showMore.click();
    await expect(cards).toHaveCount(48);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(shelfScroll);

    // The new button label also fits at 360x740 with Extra large text.
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.evaluate(() => {
        window.localStorage.setItem(
          'wonderbook.preferences.v1',
          JSON.stringify({
            readingLevel: 'explorer',
            textSize: 'xlarge',
            setupComplete: true,
          }),
        );
      });
      await reloadSettled(page);
      await openAllStories(page);
      const smallShelf = page.locator('[data-explore-shelf]');
      await expect(smallShelf.locator('[data-article-card]')).toHaveCount(24);
      const more = smallShelf.locator('[data-show-more]');
      await expect(more).toBeVisible();
      await expect(more).toHaveText(copy.explore.showMore);
      await more.scrollIntoViewIfNeeded();
      const box = (await more.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(
        await more.evaluate(
          (node) =>
            node.scrollWidth <= node.clientWidth + 1 &&
            node.scrollHeight <= node.clientHeight + 1,
        ),
      ).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBeLessThanOrEqual(1);
    }
  });

  for (const width of [750, 1024, 1200]) {
    for (const textSize of ['regular', 'xlarge'] as const) {
      test(`shelf names fit at ${width}px with ${textSize} text (T-CU1b)`, async ({
        page,
      }) => {
        test.skip(
          test.info().project.name !== 'phone',
          'sets its own size, so once is enough',
        );
        await injectStories(page, makeShelfLabelStories());
        await page.addInitScript((size) => {
          window.localStorage.setItem(
            'wonderbook.preferences.v1',
            JSON.stringify({
              readingLevel: 'explorer',
              textSize: size,
              setupComplete: true,
            }),
          );
        }, textSize);
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/');

        const shelf = page.locator('[data-explore-shelf]');
        const tiles = shelf.locator('.shelf-tiles .shelf-cat');
        await expect(tiles).toHaveCount(SHELVES.length);
        await page.evaluate(() => document.fonts?.ready);

        const expected = new Map<string, string>(
          SHELVES.map(
            (item) => [item.id, copy.explore.categories[item.labelKey]] as const,
          ),
        );
        const measured = await tiles.evaluateAll((nodes) =>
          nodes.map((node) => {
            const label = node.querySelector<HTMLElement>(
              '.shelf-cat__label',
            )!;
            const count = node.querySelector<HTMLElement>(
              '.shelf-cat__count',
            )!;
            const ring = node.querySelector<HTMLElement>('[data-ring-photo]')!;
            const box = node.getBoundingClientRect();
            const labelBox = label.getBoundingClientRect();
            const countBox = count.getBoundingClientRect();
            const ringBox = ring.getBoundingClientRect();
            const lineHeight =
              parseFloat(getComputedStyle(label).lineHeight) ||
              parseFloat(getComputedStyle(label).fontSize) * 1.2;
            return {
              category: node.getAttribute('data-category') ?? '',
              text: (label.textContent ?? '').trim(),
              x: box.x,
              y: box.y,
              width: box.width,
              height: box.height,
              lines: Math.round(labelBox.height / lineHeight),
              labelClipped:
                label.scrollWidth > label.clientWidth + 1 ||
                label.scrollHeight > label.clientHeight + 1,
              wordBreak: getComputedStyle(label).wordBreak,
              overflowWrap: getComputedStyle(label).overflowWrap,
              labelInside:
                labelBox.left >= box.left - 0.5 &&
                labelBox.right <= box.right + 0.5 &&
                labelBox.top >= box.top - 0.5 &&
                countBox.left >= box.left - 0.5 &&
                countBox.right <= box.right + 0.5 &&
                countBox.bottom <= box.bottom + 0.5,
              ringInside:
                ringBox.left >= box.left - 0.5 &&
                ringBox.right <= box.right + 0.5 &&
                ringBox.bottom <= box.bottom + 0.5,
              ringClear:
                ringBox.left >= box.left - 0.5 &&
                ringBox.right <= box.right + 0.5 &&
                ringBox.bottom <= box.bottom + 0.5 &&
                (ringBox.top >= labelBox.bottom - 0.5 ||
                  ringBox.left >= labelBox.right - 0.5) &&
                (ringBox.top >= countBox.bottom - 0.5 ||
                  ringBox.left >= countBox.right - 0.5),
            };
          }),
        );

        for (const tile of measured) {
          expect(tile.text, tile.category).toBe(expected.get(tile.category));
          expect(tile.width, tile.category).toBeGreaterThanOrEqual(56);
          expect(tile.height, tile.category).toBeGreaterThanOrEqual(160);
          expect(tile.labelClipped, tile.category).toBe(false);
          expect(tile.wordBreak, tile.category).not.toBe('break-all');
          expect(tile.overflowWrap, tile.category).not.toBe('anywhere');
          expect(tile.labelInside, tile.category).toBe(true);
          expect(tile.ringInside, tile.category).toBe(true);
          expect(tile.ringClear, tile.category).toBe(true);
          if (width >= 900) {
            expect(tile.lines, tile.category).toBeGreaterThanOrEqual(1);
            expect(tile.lines, tile.category).toBeLessThanOrEqual(2);
          } else if (width >= 600) {
            expect(tile.lines, tile.category).toBeGreaterThanOrEqual(1);
            expect(tile.lines, tile.category).toBeLessThanOrEqual(3);
          } else {
            expect(tile.lines, tile.category).toBe(1);
          }
        }

        // Every tile on one grid row shares the same height.
        const rows = new Map<number, typeof measured>();
        for (const tile of measured) {
          const top = Math.round(tile.y);
          rows.set(top, [...(rows.get(top) ?? []), tile]);
        }
        for (const row of rows.values()) {
          const heights = row.map((tile) => tile.height);
          expect(
            Math.max(...heights) - Math.min(...heights),
          ).toBeLessThanOrEqual(1);
        }

        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        ).toBeLessThanOrEqual(1);

        // An upright tablet at 750px keeps the phone layout with four tiles
        // across; landscape tablets use two across beside the tall photo.
        const columns = width >= 600 && width < 900 ? 4 : 2;
        expect(rows.size).toBe(Math.ceil(SHELVES.length / columns));
        const gridOverflow = await shelf
          .locator('.shelf-tiles')
          .evaluate((node) => node.scrollWidth - node.clientWidth);
        expect(gridOverflow).toBeLessThanOrEqual(1);
      });
    }
  }

  test('phone keeps Discovery, search and shelf chips above the bottom bar (T-NEW6)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    // A hearted story keeps Picked for you visible without a read badge pop-up.
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.favorites.v1')) return;
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf.locator('[data-picked-for-you]')).toBeVisible();

    const measureRow = async (width: number, height: number) => {
      await page.setViewportSize({ width, height });

      // Shelf tiles sit two across below the search row, never sideways.
      const tiles = shelf.locator('.shelf-tiles .shelf-cat');
      await expect(tiles).toHaveCount(EXPLORE_CATEGORIES.length);
      const boxes = await tiles.evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return { x: box.x, y: box.y, width: box.width, height: box.height };
        }),
      );
      expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(
        Math.ceil(EXPLORE_CATEGORIES.length / 2),
      );
      for (const box of boxes) {
        expect(box.height).toBeGreaterThanOrEqual(160);
        expect(box.width).toBeGreaterThanOrEqual(56);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      }
      const grid = await shelf.locator('.shelf-tiles').evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth + 1);

      // T-NEW10a: round Search stories sits on the photo, and Surprise me is
      // in the yellow Cannot pick? card below Picked for you.
      const search = (await page.locator('[data-search-open]').boundingBox())!;
      expect(search.width).toBeGreaterThanOrEqual(56);
      expect(search.height).toBeGreaterThanOrEqual(56);
      await expect(page.locator('.shelf__search')).toHaveCount(0);
      await expect(
        shelf.locator('[data-surprise-card] [data-surprise-me]'),
      ).toHaveCount(1);

      const tabbar = (await page.locator('.tabbar').boundingBox())!;
      const cta = (await page
        .locator('.discovery-hero__cta')
        .boundingBox())!;
      // T-NEW6: Today's Discovery shows Read story and the round Search
      // button above the bottom bar at both phone sizes.
      expect(cta.y + cta.height).toBeLessThanOrEqual(tabbar.y);
      expect(search.y + search.height).toBeLessThanOrEqual(tabbar.y);
      const firstTile = (await shelf
        .locator('.shelf-tiles .shelf-cat')
        .first()
        .boundingBox())!;
      expect(firstTile.y).toBeLessThan(tabbar.y);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    };

    await measureRow(360, 740);
    await measureRow(390, 844);
  });

  test('explore shelf searches, filters, reads a story and keeps favorites', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    await expect(shelf.locator('[data-article-card]')).toHaveCount(0);

    // The full story list lives on All stories, not the home part.
    await openAllStories(page);
    const allPage = page.locator('[data-shelf-page]');
    const allCards = allPage.locator('[data-article-card]');
    await showAllCards(allPage);
    await expect(allCards).toHaveCount(FULL_STORIES.length);

    // Every card leads with its own bundled real photo, never a remote URL.
    const plates = await allCards.evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.getAttribute('data-article-card') ?? '',
        src:
          node.querySelector('[data-article-photo]')?.getAttribute('src') ?? '',
      })),
    );
    for (const plate of plates) {
      expect(plate.src).toContain(`media/articles/${plate.id}-thumb.webp`);
      expect(plate.src).not.toMatch(/^https?:/);
    }

    // Decode each plate in the page so a missing or broken file fails loudly.
    const brokenPlates = await page.evaluate(
      async (sources) =>
        (
          await Promise.all(
            sources.map(
              (src) =>
                new Promise<string | null>((resolve) => {
                  const probe = new Image();
                  probe.onload = () => resolve(null);
                  probe.onerror = () => resolve(src);
                  probe.src = src;
                }),
            ),
          )
        ).filter((src): src is string => src !== null),
      plates.map((plate) => plate.src),
    );
    expect(brokenPlates).toEqual([]);

    // T-NEW5: the photo fills the whole card and the card is at least 4:3,
    // never a flat 16:9 strip.
    const firstPlate = allPage.locator(
      '[data-article-card="blue-whale"] [data-article-photo]',
    );
    await expect(firstPlate).toBeVisible();
    const plateBox = await firstPlate.boundingBox();
    const firstCardBox = await allPage
      .locator('[data-article-card="blue-whale"]')
      .boundingBox();
    expect(plateBox).not.toBeNull();
    expect(firstCardBox).not.toBeNull();
    expect(Math.abs(plateBox!.width - firstCardBox!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(plateBox!.height - firstCardBox!.height)).toBeLessThanOrEqual(1);
    await allPage.locator('[data-shelf-back]').click();
    await expect(allPage).toHaveCount(0);
    await expect(shelf).toBeVisible();
    const cards = shelf.locator('[data-article-card]');

    // Every subject tile is a 56px+ kid target, at least 160px high.
    const tiles = shelf.locator('.shelf-tiles .shelf-cat');
    await expect(tiles).toHaveCount(EXPLORE_CATEGORIES.length);
    for (const tile of await tiles.all()) {
      const box = await tile.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(160);
      expect(box!.width).toBeGreaterThanOrEqual(56);
    }

    // T-NEW11: two tiles across on phones and on the tablet right side, no
    // sideways scrolling and every tile fits the screen.
    const gridLook = await shelf.locator('.shelf-tiles').evaluate((node) => ({
      columns: getComputedStyle(node).gridTemplateColumns
        .split(' ')
        .filter(Boolean).length,
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));
    expect(gridLook.columns).toBe(2);
    expect(gridLook.scrollWidth).toBeLessThanOrEqual(gridLook.clientWidth + 1);
    for (const tile of await tiles.all()) {
      const box = (await tile.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(
        page.viewportSize()!.width + 1,
      );
    }

    // Search narrows the shelf and can come up empty without breaking.
    const search = await searchBox(page);
    await expect(search).toHaveAttribute(
      'placeholder',
      copy.explore.searchPlaceholder,
    );

    await search.fill('baleen');
    await expectOnlyRealMatches(cards, 'baleen');
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();
    // T-NEW5: a standard story card stays at least 4:3, never a flat 16:9 strip.
    const searchPlate = await shelf
      .locator('[data-article-card="blue-whale"] [data-article-photo]')
      .boundingBox();
    expect(searchPlate).not.toBeNull();
    expect(searchPlate!.width / searchPlate!.height).toBeLessThanOrEqual(
      4 / 3 + 0.02,
    );
    const found = await cards.count();
    await expect(shelf.locator('[data-shelf-results]')).toHaveText(
      found === 1 ? copy.explore.resultOne : `${found} stories`,
    );

    await search.fill('zzzz');
    await expect(cards).toHaveCount(0);
    await expect(shelf.locator('[data-shelf-results]')).toBeHidden();
    await expect(shelf.locator('[data-shelf-empty]')).toBeVisible();

    // The clear search control stays a chunky 56px target on both viewports.
    const clear = shelf.getByRole('button', { name: copy.explore.clearSearch });
    const clearBox = await clear.boundingBox();
    expect(clearBox).not.toBeNull();
    expect(clearBox!.width).toBeGreaterThanOrEqual(56);
    expect(clearBox!.height).toBeGreaterThanOrEqual(56);

    await clear.click();
    await expect(cards).toHaveCount(0);
    await expect(shelf.locator('[data-shelf-results]')).toHaveCount(0);
    await expect(shelf.locator('[data-surprise-card]')).toBeVisible();
    await page.locator('[data-search-back]').click();
    await expect(shelf.locator('.shelf-cat').first()).toBeVisible();

    // Subject tiles open their own page with only that shelf's stories.
    await pickShelf(page, 'space');
    const spacePage = page.locator('[data-shelf-page]');
    await expect(spacePage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.space,
    );
    await expect(spacePage.locator('[data-article-card]')).toHaveCount(
      FULL_STORIES.filter((article) => article.category === 'space').length,
    );
    // The honeybee story is an animal story, not a space story.
    await expect(
      spacePage.locator('[data-article-card="honeybee-dance"]'),
    ).toHaveCount(0);
    await pickShelf(page, 'animals');
    const animalPage = page.locator('[data-shelf-page]');
    await expect(animalPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.animals,
    );
    await expect(
      animalPage.locator('[data-article-card="honeybee-dance"]'),
    ).toBeVisible();
    await pickShelf(page, 'space');

    // Reading a story opens a Back-aware overlay.
    const saturn = FULL_STORIES.find(
      (article) => article.id === 'saturn-rings',
    )!;
    const saturnCard = spacePage.locator('[data-article-card="saturn-rings"]');
    await saturnCard.locator('[data-article-open]').click();

    const dialog = page.getByRole('dialog', { name: saturn.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(saturn.facts[0])).toBeVisible();
    // Quick Facts are calm flat soft boxes, never 3D tappable buttons.
    const factStyle = await dialog
      .locator('.story__fact')
      .first()
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          shadow: style.boxShadow,
          borderLeft: style.borderLeftWidth,
          radius: style.borderRadius,
        };
      });
    expect(factStyle.shadow).toBe('none');
    expect(parseFloat(factStyle.borderLeft)).toBe(0);
    expect(parseFloat(factStyle.radius)).toBeCloseTo(20, 0);
    await expect(dialog.locator('[data-reader-back]')).toBeVisible();
    await expect(dialog.locator('[data-overlay-close]')).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: copy.explore.readerClose }),
    ).toHaveCount(0);

    // Android / browser Back closes the story instead of leaving the app.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(saturnCard).toBeVisible();
    await expect(saturnCard.locator('[data-article-open]')).toBeFocused();

    // Favorites are saved locally and survive a cold start.
    const saturnFav = saturnCard.locator('[data-favorite-toggle]');
    await expect(saturnFav).toHaveAttribute('aria-pressed', 'false');
    await saturnFav.click();
    await expect(saturnFav).toHaveAttribute('aria-pressed', 'true');

    await reloadSettled(page);
    const reloadedShelf = page.locator('[data-explore-shelf]');
    await expect(reloadedShelf.locator('[data-article-card]')).toHaveCount(0);
    if (testInfo.project.name === 'tablet') {
      // T-NEW11: tablets use a round My favorites button with no count.
      await expect(
        reloadedShelf.locator('.shelf-head .shelf__fav-filter'),
      ).toBeVisible();
    } else {
      await expect(reloadedShelf.locator('.shelf__fav-count')).toHaveText('1');
    }
    await pickShelf(page, 'space');
    const spaceAfterReload = page.locator('[data-shelf-page]');
    await expect(
      spaceAfterReload.locator(
        '[data-article-card="saturn-rings"] [data-favorite-toggle]',
      ),
    ).toHaveAttribute('aria-pressed', 'true');
    await spaceAfterReload.locator('[data-shelf-back]').click();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(reloadedShelf).toBeVisible();

    await reloadedShelf
      .getByRole('button', { name: new RegExp(copy.explore.favorites) })
      .click();
    const favoritePage = page.locator('[data-shelf-page]');
    await expect(favoritePage).toBeVisible();
    await expect(favoritePage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    await expect(favoritePage.locator('[data-article-card]')).toHaveCount(1);
    // One result reads as "1 story", never "1 stories".
    await expect(favoritePage.locator('[data-shelf-results]')).toHaveText(
      '1 story',
    );
    await expect(
      favoritePage.locator('[data-article-card="saturn-rings"]'),
    ).toBeVisible();
  });

  test('Explore home hides the story list without search and keeps its place (T-NEW8a)', async ({
    page,
  }, testInfo) => {
    await seedSeenBadges(page);
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');

    // A new kid has no story list, count line or Show more on the home part.
    await expect(home).toBeVisible();
    await expect(home.locator('[data-article-card]')).toHaveCount(0);
    await expect(home.locator('[data-shelf-results]')).toHaveCount(0);
    await expect(home.locator('[data-show-more]')).toHaveCount(0);
    await expect(home.locator('[data-picked-for-you]')).toHaveCount(0);

    // A kid with 10 reads still sees no list, but does see Picked for you.
    const readIds = [
      ...FULL_STORIES.filter((article) => article.category === 'animals').slice(0, 3),
      ...FULL_STORIES.filter((article) => article.category === 'space').slice(0, 3),
      ...FULL_STORIES.filter((article) => article.category === 'history').slice(0, 2),
      ...FULL_STORIES.filter((article) => article.category === 'dinosaurs').slice(0, 2),
    ].map((article) => article.id);
    expect(readIds).toHaveLength(10);
    await page.evaluate((ids) => {
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, readIds);
    await reloadSettled(page);
    await closeLevelPage(page);
    await expect(home.locator('[data-article-card]')).toHaveCount(0);
    await expect(home.locator('[data-shelf-results]')).toHaveCount(0);
    await expect(home.locator('[data-show-more]')).toHaveCount(0);
    await expect(home.locator('[data-picked-for-you]')).toBeVisible();

    // The last row on the home part clears the bottom bar at the end.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    const homePlace = await page.evaluate(() => window.scrollY);
    const rowsBottom = await home
      .locator('.shelf-rows [data-category="all"]')
      .evaluate((node) => node.getBoundingClientRect().bottom);
    const viewportBottom =
      testInfo.project.name === 'phone'
        ? (await page.locator('.tabbar').boundingBox())!.y
        : page.viewportSize()!.height;
    expect(rowsBottom).toBeLessThanOrEqual(viewportBottom);

    // All stories opens the full list, and Back returns to the same place.
    await home
      .locator('.shelf-cat[data-category="all"]')
      .evaluate((node) => (node as HTMLElement).click());
    const allPage = page.locator('[data-shelf-page]');
    await expect(allPage).toBeVisible();
    await expect(allPage.locator('[data-article-card]')).toHaveCount(
      Math.min(24, FULL_STORIES.length),
    );
    await expect(allPage.locator('[data-show-more]')).toBeVisible();
    await allPage.locator('[data-shelf-back]').click();
    await expect(allPage).toHaveCount(0);
    await expect(home).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(homePlace);

    // Typing opens the search page with results; clearing shows only the
    // yellow card and Back returns home where the kid left it.
    await searchFor(page, 'whale');
    const searchPage = page.locator('[data-search-page]');
    await expect(searchPage.locator('[data-article-card]').first()).toBeVisible();
    await expect(searchPage.locator('[data-shelf-results]')).toBeVisible();
    await searchPage.getByRole('button', { name: copy.explore.clearSearch }).click();
    await expect(searchPage.locator('[data-article-card]')).toHaveCount(0);
    await expect(searchPage.locator('[data-shelf-results]')).toHaveCount(0);
    await expect(searchPage.locator('[data-surprise-card]')).toBeVisible();
    await page.locator('[data-search-back]').click();
    await expect(home).toBeVisible();
    await expect(home.locator('[data-picked-for-you]')).toBeVisible();
  });

  test('Explore starts with Blue Whale, round-robins shelves and holds order after a read (T-KID1)', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);

    const shelf = page.locator('[data-shelf-page]');
    const cardIds = () =>
      shelf
        .locator('[data-article-card]')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-article-card') ?? ''),
        );

    await showAllCards(shelf);
    const before = await cardIds();
    expect(before).toHaveLength(FULL_STORIES.length);
    expect(new Set(before).size).toBe(FULL_STORIES.length);
    expect(before).toEqual(
      orderExploreArticles(FULL_STORIES, []).map((article) => article.id),
    );
    expect(before[0]).toBe('blue-whale');
    const firstCategories = await shelf
      .locator('[data-article-card]')
      .evaluateAll(
        (nodes, count) =>
          nodes
            .slice(0, count)
            .map((node) => node.getAttribute('data-category')),
        EXPLORE_CATEGORIES.length,
      );
    expect(firstCategories).toEqual([...EXPLORE_CATEGORIES]);

    // Reading Blue Whale and coming back keeps every card where it was.
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    await reader.locator('[data-read-it]').click();
    const firstStory = page.locator('[data-badge-celebration="first-story"]');
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await page.goBack();
    await expect(reader).toBeHidden();
    expect(await cardIds()).toEqual(before);
  });

  test('Explore puts unread stories first in round-robin order with 10 reads (T-KID1)', async ({
    page,
  }) => {
    const readIds = [
      ...FULL_STORIES.filter((article) => article.category === 'animals').slice(0, 3),
      ...FULL_STORIES.filter((article) => article.category === 'space').slice(0, 3),
      ...FULL_STORIES.filter((article) => article.category === 'history').slice(0, 2),
      ...FULL_STORIES.filter((article) => article.category === 'dinosaurs').slice(0, 2),
    ].map((article) => article.id);
    expect(readIds).toHaveLength(10);
    const celebrated = BADGE_RULES.map((rule) => rule.id);
    await page.addInitScript(
      (data) => {
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(data.ids),
        );
        // Seed recent reading without a badge card covering Show more.
        window.localStorage.setItem(
          'wonderbook.badges.v1',
          JSON.stringify({
            version: 1,
            earned: {},
            celebrated: data.celebrated,
          }),
        );
      },
      { ids: readIds, celebrated },
    );
    await page.goto('/');
    await openAllStories(page);

    const shelf = page.locator('[data-shelf-page]');
    const cardIds = () =>
      shelf
        .locator('[data-article-card]')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-article-card') ?? ''),
        );
    const expected = orderExploreArticles(FULL_STORIES, readIds).map(
      (article) => article.id,
    );
    await showAllCards(shelf);
    const shown = await cardIds();
    expect(shown).toEqual(expected);
    expect(new Set(shown).size).toBe(FULL_STORIES.length);

    // Every unread story leads, then every read story follows.
    const readSet = new Set(readIds);
    const firstReadIndex = shown.findIndex((id) => readSet.has(id));
    expect(firstReadIndex).toBeGreaterThan(0);
    expect(shown.slice(0, firstReadIndex).some((id) => readSet.has(id))).toBe(
      false,
    );
    expect(shown.slice(firstReadIndex).every((id) => readSet.has(id))).toBe(
      true,
    );
    const firstCategories = await shelf
      .locator('[data-article-card]')
      .evaluateAll(
        (nodes, count) =>
          nodes
            .slice(0, count)
            .map((node) => node.getAttribute('data-category')),
        EXPLORE_CATEGORIES.length,
      );
    expect(firstCategories).toEqual([...EXPLORE_CATEGORIES]);

    // One shelf also keeps all unread stories before the read ones.
    await pickShelf(page, 'animals');
    const animalShown = await cardIds();
    const animalExpected = orderExploreArticles(FULL_STORIES, readIds)
      .filter((article) => article.category === 'animals')
      .map((article) => article.id);
    expect(animalShown).toEqual(animalExpected);
    const animalFirstRead = animalShown.findIndex((id) => readSet.has(id));
    expect(animalFirstRead).toBeGreaterThan(0);
    expect(
      animalShown.slice(0, animalFirstRead).some((id) => readSet.has(id)),
    ).toBe(false);
    expect(
      animalShown.slice(animalFirstRead).every((id) => readSet.has(id)),
    ).toBe(true);
  });

  test('cards, Picked for you and search picks use small thumbnails while the reader keeps the full photo', async ({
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
    const thumbSrc = /\/media\/articles\/[a-z0-9-]+-thumb\.webp$/;
    await expect(shelf.locator('[data-article-photo]')).toHaveCount(0);

    // A big card on a sharp phone screen loads the 800px photo. An older or
    // simpler screen gets the small 400x267 one.
    await openAllStories(page);
    const allPage = page.locator('[data-shelf-page]');
    const firstPhoto = allPage.locator('[data-article-photo]').first();
    await expect
      .poll(() => firstPhoto.evaluate((node) => (node as HTMLImageElement).currentSrc))
      .toMatch(
        (page.viewportSize()?.width ?? 0) < 900
          ? /articles\/[a-z0-9-]+(?<!-thumb)\.webp$/
          : thumbSrc,
      );

    // Every story card names its small 400x267 thumbnail as its plain photo.
    await showAllCards(allPage);
    const cardSrcs = await allPage
      .locator('[data-article-card] [data-article-photo]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('src') ?? ''));
    expect(cardSrcs).toHaveLength(FULL_STORIES.length);
    for (const src of cardSrcs) {
      expect(src).toMatch(thumbSrc);
      expect(src.endsWith('-thumb.webp')).toBe(true);
    }
    await allPage.locator('[data-shelf-back]').click();
    await expect(shelf).toBeVisible();

    // Picked for you cards use the small thumbnails too.
    const trailPhotos = shelf.locator('[data-picked-for-you] [data-trail-photo]');
    await expect(trailPhotos).toHaveCount(3);
    for (const photo of await trailPhotos.all()) {
      expect(await photo.getAttribute('src')).toMatch(thumbSrc);
    }

    // Search result cards use the small thumbnails.
    const search = await searchBox(page);
    await search.fill('whale');
    const searchPhotos = shelf.locator(
      '[data-article-card] [data-article-photo]',
    );
    expect(await searchPhotos.count()).toBeGreaterThan(0);
    for (const photo of await searchPhotos.all()) {
      expect(await photo.getAttribute('src')).toMatch(thumbSrc);
    }

    // Empty search picks use the small thumbnails.
    await search.fill('xylophone');
    const tryPhotos = shelf.locator('[data-shelf-try-card] img');
    await expect(tryPhotos).toHaveCount(3);
    for (const photo of await tryPhotos.all()) {
      expect(await photo.getAttribute('src')).toMatch(thumbSrc);
    }

    // The reader hero keeps the full 800x533 photo.
    await search.fill('whale');
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const dialog = page.getByRole('dialog');
    const hero = dialog.locator('[data-reader-photo="blue-whale"]');
    await expect(hero).toBeVisible();
    expect(await hero.getAttribute('src')).toMatch(
      /\/media\/articles\/blue-whale\.webp$/,
    );
    await expect
      .poll(() =>
        hero.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBe(800);
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('a heart tap keeps saved favorites from stories not loaded now', async ({
    page,
  }) => {
    // One favorite from a pack that is not loaded, one from the starter shelf.
    await page.addInitScript(() => {
      if (window.sessionStorage.getItem('fav-seeded')) return;
      window.sessionStorage.setItem('fav-seeded', '1');
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['pack-only-story', 'saturn-rings']),
      );
    });
    await page.goto('/');
    await openAllStories(page);

    const shelf = page.locator('[data-explore-shelf]');
    await shelf.locator('[data-favorite-toggle="blue-whale"]').click();
    await shelf.locator('[data-favorite-toggle="saturn-rings"]').click();

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.favorites.v1') ?? '[]'),
    );
    expect(stored).toEqual(['pack-only-story', 'blue-whale']);

    // After a cold start the shown favorites still skip the unknown story.
    await reloadSettled(page);
    await openAllStories(page);
    await expect(
      shelf.locator('[data-favorite-toggle="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      shelf.locator('[data-favorite-toggle="saturn-rings"]'),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  test('kid copy uses short words and no em dashes', async ({ page }) => {
    // Static guard: no bundled display string may use an em dash.
    const walk = (value: unknown, path: string): void => {
      if (typeof value === 'string') {
        expect(value, path).not.toContain('—');
        return;
      }
      if (Array.isArray(value)) {
        value.forEach((item, index) => walk(item, `${path}[${index}]`));
        return;
      }
      if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) {
          walk(item, `${path}.${key}`);
        }
      }
    };
    walk({ copy, articles: FULL_STORIES }, 'bundled');

    // US spelling stays consistent across Kid Mode copy and stories.
    expect(JSON.stringify(copy)).not.toContain('Colour');
    expect(copy.tabs.notebook.card.note).toContain('Colors');
    const articleText = JSON.stringify(FULL_STORIES).toLowerCase();
    // The Starter Pack uses metric "tonnes" in a few science stats, so the
    // shared spelling guard checks the other UK forms.
    for (const ukSpelling of [
      'metres',
      'kilometres',
      'levelled',
      'levelling',
      'recognise',
    ]) {
      expect(articleText).not.toContain(ukSpelling);
    }

    await page.goto('/');

    // The All stories row keeps its whole label beside the count badge.
    const allRow = page.locator('.shelf-rows [data-category="all"]');
    await expect(allRow.locator('.shelf-cat__label')).toHaveText(
      copy.explore.allStories,
    );
    const labelFit = await allRow
      .locator('.shelf-cat__label')
      .evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
    expect(labelFit.scrollWidth).toBeLessThanOrEqual(labelFit.clientWidth + 1);

    // Whatever the tab renders for a kid stays em-dash free too.
    expect(await page.locator('body').innerText()).not.toContain('—');

    // The Field Notebook room is hidden until T9 ships, so its "Colors" copy
    // is bundled but must never reach a kid's screen.
    await expect(page.getByText(copy.tabs.notebook.card.note)).toHaveCount(0);
    expect(await page.locator('body').innerText()).not.toContain('Colours');
  });

  test('eyebrow labels and faint ink meet WCAG AA contrast', async ({
    page,
  }) => {
    await page.goto('/');

    const measure = async (selector: string) => {
      const raw = await page.locator(selector).first().evaluate((node) => {
        let background = getComputedStyle(document.documentElement)
          .getPropertyValue('--surface-card')
          .trim();
        let current: Element | null = node;
        while (current) {
          const value = getComputedStyle(current).backgroundColor;
          if (value && !value.startsWith('rgba(0, 0, 0, 0)')) {
            background = value;
            break;
          }
          current = current.parentElement;
        }
        return {
          color: getComputedStyle(node).color,
          background,
          text: node.textContent?.trim() ?? '',
        };
      });
      return { ...raw, ratio: contrastRatio(raw.color, raw.background) };
    };

    // T-NEW6: Today's Discovery eyebrow is yellow over the dark photo fade;
    // the real-pixel test in themes.spec.ts checks its ratio on real photos.
    const eyebrowColor = await page
      .locator('.discovery-hero__eyebrow')
      .evaluate((node) => getComputedStyle(node).color);
    expect(normalizeCssColor(eyebrowColor)).toBe(
      normalizeCssColor(await computedToken(page, '--accent-gold')),
    );

    const searchSurface = await computedToken(page, '--bg-canvas');
    const placeholder = await (await searchBox(page)).evaluate((node) => ({
        color: getComputedStyle(node, '::placeholder').color,
        background: getComputedStyle(node).backgroundColor,
      }));
    expect(placeholder.background).toBe(searchSurface);
    expect(placeholder.color).toBe(await computedToken(page, '--ink-faint'));
    const faintInfo = contrastRatio(placeholder.color, placeholder.background);
    expect(faintInfo).toBeGreaterThanOrEqual(4.8);

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    // Story cards live on All stories now, so measure their topic badge here.
    const badge = await measure('.shelf-card__badge');
    expect(normalizeCssColor(badge.color)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
    );
    expect(badge.ratio).toBeGreaterThanOrEqual(4.5);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const factsLabel = await reader.locator('.story__facts-label').evaluate(
      (node) => getComputedStyle(node).color,
    );
    expect(normalizeCssColor(factsLabel)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-primary')),
    );
    await page.goBack();
    await expect(reader).toBeHidden();
    // One more Back leaves All stories for the Explore home part.
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);

    // Today's Discovery opens the same reader with a readable topic eyebrow.
    const discovery = todaysDiscovery();
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    const story = page.getByRole('dialog', { name: discovery.title });
    await expect(story).toBeVisible();
    const discoveryEyebrow = await measure('[data-reader-eyebrow]');
    expect(discoveryEyebrow.ratio).toBeGreaterThanOrEqual(4.5);
    await page.goBack();
    await expect(story).toBeHidden();
  });

  test('kid text uses the five-step type scale with a 14px floor', async ({
    page,
  }) => {
    await page.goto('/');

    const tokens = await page.evaluate(() => {
      const names = [
        '--text-sm',
        '--text-base',
        '--text-md',
        '--text-lg',
        '--text-xl',
      ];
      return names.map((name) => {
        const probe = document.createElement('span');
        probe.style.fontSize = `var(${name})`;
        document.body.append(probe);
        const size = parseFloat(getComputedStyle(probe).fontSize);
        probe.remove();
        return size;
      });
    });
    expect(tokens).toEqual([14, 16, 19, 24, 32]);

    const scale = [14, 16, 19, 24, 32];
    const sizeOf = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    const expectScaleSize = async (selector: string) => {
      const size = await sizeOf(selector);
      expect(size, selector).toBeGreaterThanOrEqual(14);
      expect(scale, selector).toContain(size);
    };

    // Today's Discovery eyebrow and category labels/counts.
    for (const selector of [
      '.discovery-hero__eyebrow',
      '.discovery-hero__title',
      '.discovery-hero__hook',
      '.discovery-hero__cta',
      '.shelf-cat__label',
      '.shelf-cat__count',
      '.tabbar__label',
    ]) {
      await expectScaleSize(selector);
    }
    expect(await sizeOf('.discovery-hero__eyebrow')).toBeGreaterThanOrEqual(14);
    expect(await sizeOf('.shelf-cat__label')).toBeGreaterThanOrEqual(14);
    expect(await sizeOf('.shelf-cat__count')).toBeGreaterThanOrEqual(14);

    // Typed search opens its page with the result count and tall result rows.
    await searchFor(page, 'whale');
    for (const selector of [
      '.shelf__results',
      '.search-row__title',
      '.search-row__shelf',
    ]) {
      await expectScaleSize(selector);
    }
    await (await searchBox(page)).fill('');

    // Reader text, Word to know and "Question 1 of 3".
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    for (const selector of [
      '.reader__back',
      '.reader__eyebrow',
      '#article-reader-title',
      '.reader__hook',
      '[data-reader-body]',
      '.story__facts-label',
      '.reader__glossary-label',
      '.reader__glossary-word',
      '.reader__glossary-meaning',
    ]) {
      await expectScaleSize(selector);
    }
    await openQuiz(page);
    await expectScaleSize('[data-quiz-progress]');
    expect(await sizeOf('[data-quiz-progress]')).toBeGreaterThanOrEqual(14);
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await page.goBack();
    await expect(reader).toBeHidden();

    // Days Old Month / Day / Year labels and hint copy (opens from My Trophies).
    await goToTrophies(page);
    const trophies = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(trophies).toBeVisible();
    await trophies.locator('[data-days-old-open]').click();
    const days = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(days).toBeVisible();
    for (const selector of [
      '.days-old__unit-label',
      '.days-old__days',
      '.days-old__fact-text',
    ]) {
      await expectScaleSize(selector);
    }
    const unitLabel = await days
      .locator('.days-old__unit-label')
      .first()
      .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    expect(unitLabel).toBeGreaterThanOrEqual(14);
    await expect(days.locator('[data-overlay-close]')).toHaveCount(0);
    await expect(days.locator('.days-old__close')).toHaveCount(0);
    await expect(
      days.getByRole('button', { name: copy.daysOld.close }),
    ).toHaveCount(1);
    await days.locator('[data-days-old-back]').click();
    await expect(days).toBeHidden();
    await expect(trophies).toBeVisible();
    await page.goBack();
    await expect(trophies).toBeHidden();
  });

  test('shelf tiles keep long names whole at 360x740 with Extra large text (T-NEW8c)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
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
    const tiles = page.locator('[data-explore-shelf] .shelf-tiles .shelf-cat');
    await expect(tiles).toHaveCount(EXPLORE_CATEGORIES.length);
    for (const category of ['dinosaurs', 'world']) {
      const fit = await page
        .locator(
          `[data-explore-shelf] .shelf-tiles .shelf-cat[data-category="${category}"]`,
        )
        .evaluate((node) => {
          const box = node.getBoundingClientRect();
          const label = node
            .querySelector<HTMLElement>('.shelf-cat__label')!;
          const count = node
            .querySelector<HTMLElement>('.shelf-cat__count')!;
          const ring = node
            .querySelector<HTMLElement>('[data-ring-photo]')!;
          const l = label.getBoundingClientRect();
          const c = count.getBoundingClientRect();
          const r = ring.getBoundingClientRect();
          const overlaps = (a: DOMRect, b: DOMRect) =>
            a.left < b.right &&
            b.left < a.right &&
            a.top < b.bottom &&
            b.top < a.bottom;
          return {
            height: box.height,
            clipped:
              label.scrollWidth > label.clientWidth + 1 ||
              l.right > box.right + 0.5 ||
              c.right > box.right + 0.5,
            wordBreak: getComputedStyle(label).wordBreak,
            overflowWrap: getComputedStyle(label).overflowWrap,
            labelRingOverlap: overlaps(l, r),
            countRingOverlap: overlaps(c, r),
            inside:
              l.left >= box.left - 0.5 &&
              c.left >= box.left - 0.5 &&
              c.bottom <= box.bottom + 0.5 &&
              r.right <= box.right + 0.5 &&
              r.bottom <= box.bottom + 0.5,
          };
        });
      expect(fit.height, category).toBeGreaterThanOrEqual(160);
      expect(fit.clipped, category).toBe(false);
      expect(fit.wordBreak, category).not.toBe('break-all');
      expect(fit.overflowWrap, category).not.toBe('anywhere');
      expect(fit.labelRingOverlap, category).toBe(false);
      expect(fit.countRingOverlap, category).toBe(false);
      expect(fit.inside, category).toBe(true);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  });

  test('shelf tile words pass contrast in both looks (T-NEW8c)', async ({
    page,
  }) => {
    await page.goto('/');
    const tiles = page.locator('.shelf-tiles .shelf-cat');
    await expect(tiles.first()).toBeVisible();
    for (const look of ['day', 'space'] as const) {
      await page.evaluate((next) => {
        if (next === 'space') {
          document.documentElement.setAttribute('data-theme', 'space');
        } else {
          document.documentElement.removeAttribute('data-theme');
        }
      }, look);
      const pairs = await tiles.evaluateAll((nodes) =>
        nodes.map((node) => {
          const tileStyle = getComputedStyle(node);
          const label = getComputedStyle(
            node.querySelector('.shelf-cat__label')!,
          );
          const count = getComputedStyle(
            node.querySelector('.shelf-cat__count')!,
          );
          return {
            category: node.getAttribute('data-category') ?? '',
            background: tileStyle.backgroundColor,
            label: label.color,
            count: count.color,
          };
        }),
      );
      for (const pair of pairs) {
        expect(
          contrastRatio(pair.label, pair.background),
          `${look} ${pair.category} label`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(pair.count, pair.background),
          `${look} ${pair.category} count`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test('category tiles stay compact, count sits above grid, favorites read as buttons', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');

    // T-NEW8c: shelf tiles are at least 160px high with a small ring photo
    // that never overlaps the name or count.
    await expect(shelf.locator('[data-shelf-tiles-title]')).toHaveText(
      copy.explore.pickShelf,
    );
    const tiles = shelf.locator('.shelf-tiles .shelf-cat');
    await expect(tiles).toHaveCount(EXPLORE_CATEGORIES.length);
    for (const tile of await tiles.all()) {
      const look = await tile.evaluate((node) => {
        const box = node.getBoundingClientRect();
        const label = node
          .querySelector('.shelf-cat__label')!
          .getBoundingClientRect();
        const count = node
          .querySelector('.shelf-cat__count')!
          .getBoundingClientRect();
        const ring = node
          .querySelector('[data-ring-photo]')!
          .getBoundingClientRect();
        const overlaps = (a: DOMRect, b: DOMRect) =>
          a.left < b.right &&
          b.left < a.right &&
          a.top < b.bottom &&
          b.top < a.bottom;
        return {
          height: box.height,
          ringWidth: ring.width,
          ringHeight: ring.height,
          ringInside:
            ring.left >= box.left - 0.5 &&
            ring.right <= box.right + 0.5 &&
            ring.top >= box.top - 0.5 &&
            ring.bottom <= box.bottom + 0.5,
          labelRingOverlap: overlaps(label, ring),
          countRingOverlap: overlaps(count, ring),
        };
      });
      expect(look.height).toBeGreaterThanOrEqual(160);
      expect(look.ringWidth).toBeLessThanOrEqual(72);
      expect(look.ringHeight).toBeLessThanOrEqual(72);
      expect(look.ringInside).toBe(true);
      expect(look.labelRingOverlap).toBe(false);
      expect(look.countRingOverlap).toBe(false);
    }

    // The home part shows no story list or count when no words are typed.
    await expect(shelf.locator('[data-shelf-results]')).toHaveCount(0);
    await expect(shelf.locator('[data-article-card]')).toHaveCount(0);

    // The count label sits directly above the story grid on All stories.
    await openAllStories(page);
    const shelfPage = page.locator('[data-shelf-page]');
    const results = shelfPage.locator('[data-shelf-results]');
    const readResults = () =>
      results.evaluate((node) => {
        const grid = node.parentElement!.querySelector('.shelf__grid')!;
        const box = node.getBoundingClientRect();
        const gridBox = grid.getBoundingClientRect();
        return {
          directlyBeforeGrid: node.nextElementSibling === grid,
          gap: gridBox.top - box.bottom,
        };
      });
    await expect(results).toHaveText(`${FULL_STORIES.length} stories`);
    const order = await readResults();
    expect(order.directlyBeforeGrid).toBe(true);
    expect(order.gap).toBeGreaterThanOrEqual(0);
    expect(order.gap).toBeLessThanOrEqual(20);

    // Filtering updates the count and keeps it above the shorter grid.
    const spaceCount = FULL_STORIES.filter(
      (article) => article.category === 'space',
    ).length;
    await pickShelf(page, 'space');
    await expect(results).toBeVisible();
    await expect(results).toHaveText(`${spaceCount} stories`);
    const filteredOrder = await readResults();
    expect(filteredOrder.directlyBeforeGrid).toBe(true);
    expect(filteredOrder.gap).toBeGreaterThanOrEqual(0);
    expect(filteredOrder.gap).toBeLessThanOrEqual(20);

    // T-NEW5: the heart is an opaque 56px white circle top right with a dark
    // heart icon, and turns to the red fill when saved.
    const card = shelfPage.locator('[data-article-card]').first();
    const cardBox = (await card.boundingBox())!;
    const fav = card.locator('[data-favorite-toggle]');
    const favBox = await fav.boundingBox();
    expect(favBox).not.toBeNull();
    expect(favBox!.width).toBeGreaterThanOrEqual(56);
    expect(favBox!.height).toBeGreaterThanOrEqual(56);
    expect(favBox!.x + favBox!.width).toBeGreaterThan(
      cardBox.x + cardBox.width * 0.75,
    );
    expect(favBox!.y).toBeLessThan(cardBox.y + 24);
    const white = await computedToken(page, '--ink-on-jewel');
    const ink = await computedToken(page, '--brand-lip');
    const savedHeart = await computedToken(page, '--heart-fill');
    const readFav = () =>
      fav.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          borderWidth: style.borderTopWidth,
          background: style.backgroundColor,
          color: style.color,
          radius: style.borderTopLeftRadius,
          shadow: style.boxShadow,
        };
      });
    const idle = await readFav();
    expect(parseFloat(idle.borderWidth)).toBe(0);
    expect(idle.background).toBe(white);
    expect(idle.color).toBe(ink);
    expect(idle.radius).toBe('50%');
    expect(idle.shadow).toBe('none');
    expect(contrastRatio(idle.color, idle.background)).toBeGreaterThanOrEqual(
      4.5,
    );
    await fav.click();
    await expect(fav).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await readFav()).color).toBe(savedHeart);
  });

  test('photo story cards open with Back while the heart only saves the story', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const firstCard = shelf.locator('[data-article-card]').first();
    const id = (await firstCard.getAttribute('data-article-card'))!;
    const title = (
      await firstCard.locator('.shelf-card__title').innerText()
    ).trim();
    const heart = firstCard.locator(`[data-favorite-toggle="${id}"]`);

    // T-NEW5: a save pops the heart once, never opens a story, and unsaving
    // removes the pop and keeps the kid on Explore.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addStyleTag({
      content: '.shelf-card__fav--pop { animation-duration: 5s !important; }',
    });
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'true');
    await expect(heart).toHaveClass(/shelf-card__fav--pop/);
    const animations = await heart.evaluate((node) =>
      node
        .getAnimations()
        .map((animation) => (animation as CSSAnimation).animationName),
    );
    expect(animations).toContain('heart-pop');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(shelf).toBeVisible();

    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await expect(heart).not.toHaveClass(/shelf-card__fav--pop/);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // The whole photo card opens the same story and Back returns to the card.
    await firstCard.locator(`[data-article-open="${id}"]`).click();
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
    await expect(
      shelf.locator(`[data-article-card="${id}"] [data-article-open="${id}"]`),
    ).toBeVisible();
  });

  test('photo story cards fit at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    await page.addInitScript((readIds) => {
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
        JSON.stringify(readIds),
      );
    }, FULL_STORIES.map((story) => story.id));
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await openAllStories(page);
    const shelf = page.locator('[data-shelf-page]');
    await expect(shelf.locator('[data-article-card]').first()).toBeVisible();
    await page.evaluate(() => document.fonts?.ready);

    const report = await shelf.evaluate((root) => {
      const cards = Array.from(
        root.querySelectorAll<HTMLElement>('[data-article-card]'),
      );
      const issues: string[] = [];
      for (const card of cards) {
        const box = card.getBoundingClientRect();
        if (box.width <= 0 || box.height <= 0) continue;
        const id = card.getAttribute('data-article-card') ?? '?';
        if (box.width / box.height > 4 / 3 + 0.02) {
          issues.push(`${id} ratio ${box.width / box.height}`);
        }
        if (box.left < -1 || box.right > window.innerWidth + 1) {
          issues.push(`${id} outside viewport`);
        }
        for (const selector of [
          '.shelf-card__badge',
          '.shelf-card__title',
          '.shelf-card__hook',
        ]) {
          const element = card.querySelector<HTMLElement>(selector);
          if (!element) continue;
          // Small shelf cards hide their hook on purpose, including at xlarge.
          if (getComputedStyle(element).display === 'none') continue;
          const rect = element.getBoundingClientRect();
          if (
            rect.left < box.left - 1 ||
            rect.right > box.right + 1 ||
            rect.top < box.top - 1 ||
            rect.bottom > box.bottom + 1
          ) {
            issues.push(`${id} ${selector} outside card`);
          }
          if (
            element.scrollWidth > element.clientWidth + 1 ||
            element.scrollHeight > element.clientHeight + 1
          ) {
            issues.push(`${id} ${selector} clipped`);
          }
        }
        const heart = card.querySelector<HTMLElement>('[data-favorite-toggle]');
        const heartBox = heart?.getBoundingClientRect();
        if (!heartBox) {
          issues.push(`${id} heart missing`);
        } else {
          if (heartBox.width < 56 || heartBox.height < 56) {
            issues.push(`${id} heart small`);
          }
          if (
            heartBox.right > box.right + 1 ||
            heartBox.top < box.top - 1 ||
            heartBox.bottom > box.bottom + 1
          ) {
            issues.push(`${id} heart outside card`);
          }
        }
      }
      const first = cards[0]?.getBoundingClientRect();
      const tabbar = root.ownerDocument
        .querySelector('.tabbar')
        ?.getBoundingClientRect();
      return {
        issues,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        // After the first story read, Picked for you comes before the cards.
        firstTop: Math.min(
          first?.top ?? Infinity,
          root.querySelector('.shelf-trail')?.getBoundingClientRect().top ??
            Infinity,
        ),
        tabbarTop: tabbar?.top ?? 0,
      };
    });
    expect(report.issues).toEqual([]);
    expect(report.overflow).toBeLessThanOrEqual(1);
    expect(report.firstTop).toBeLessThan(report.tabbarTop);

    // The yellow Read mark stays inside the card and clear of the heart.
    const readCard = shelf.locator('[data-article-card]').first();
    await readCard.scrollIntoViewIfNeeded();
    const stampFit = await readCard.evaluate((card) => {
      const cardBox = card.getBoundingClientRect();
      const stamp = card.querySelector<HTMLElement>('[data-read-stamp]');
      const heart = card.querySelector<HTMLElement>('[data-favorite-toggle]');
      const stampBox = stamp?.getBoundingClientRect();
      const heartBox = heart?.getBoundingClientRect();
      return {
        stampInside:
          Boolean(stampBox) &&
          stampBox!.left >= cardBox.left - 1 &&
          stampBox!.right <= cardBox.right + 1 &&
          stampBox!.top >= cardBox.top - 1 &&
          stampBox!.bottom <= cardBox.bottom + 1,
        stampClearOfHeart:
          Boolean(stampBox && heartBox) &&
          stampBox!.right <= heartBox!.left + 1,
      };
    });
    expect(stampFit).toEqual({ stampInside: true, stampClearOfHeart: true });
  });

  test('Explore uses one primary and one secondary style, no Try this card, and pinned Read story links', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');

    // One primary button in Explore: Today's Discovery's gold Read story.
    const gold = page.locator('.wb-btn--gold');
    await expect(gold).toHaveCount(1);
    await expect(gold).toHaveText(copy.discovery.cta);

    const tablet = testInfo.project.name === 'tablet';
    const canvas = normalizeCssColor(await computedToken(page, '--bg-canvas'));
    const allRow = shelf.locator('.shelf-rows [data-category="all"]');
    await expect(allRow).toBeVisible();
    const allRowBox = (await allRow.boundingBox())!;
    expect(allRowBox.height).toBeGreaterThanOrEqual(72);
    const allStyle = await allRow.evaluate((node) => {
      const computed = getComputedStyle(node);
      return {
        background: computed.backgroundColor,
        shadow: computed.boxShadow,
      };
    });
    expect(normalizeCssColor(allStyle.background)).toBe(canvas);
    expect(allStyle.shadow).toBe('none');
    await expect(allRow.locator('svg').last()).toBeVisible();

    if (tablet) {
      // T-NEW11: tablets swap the yellow card and My favorites row for three
      // round 56px actions beside Pick a shelf.
      await expect(page.locator('[data-surprise-card]')).toHaveCount(0);
      await expect(shelf.locator('.shelf-rows .shelf__fav-filter')).toHaveCount(0);
      const actions = shelf.locator('.shelf-head__actions button');
      await expect(actions).toHaveCount(3);
      for (const action of await actions.all()) {
        const box = (await action.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(56);
        expect(box.height).toBeGreaterThanOrEqual(56);
        const style = await action.evaluate((node) => {
          const computed = getComputedStyle(node);
          return {
            background: computed.backgroundColor,
            shadow: computed.boxShadow,
            radius: computed.borderTopLeftRadius,
          };
        });
        expect(style.background, 'round action fill').not.toBe(
          'rgba(0, 0, 0, 0)',
        );
        expect(style.shadow).toBe('none');
        expect(style.radius).toBe('50%');
      }
      const surprise = shelf.locator('.shelf-head [data-surprise-me]');
      await expect(surprise).toHaveAttribute(
        'aria-label',
        copy.explore.surpriseMe,
      );
      expect(
        normalizeCssColor(
          await surprise.evaluate((node) => getComputedStyle(node).backgroundColor),
        ),
      ).toBe(normalizeCssColor(await computedToken(page, '--accent-gold')));
      await expect(
        shelf.locator('.shelf-head .shelf__fav-filter'),
      ).toHaveAttribute('aria-label', copy.explore.favorites);
      await expect(
        shelf.locator('.shelf-head [data-search-open]'),
      ).toHaveAttribute('aria-label', copy.explore.searchLabel);
    } else {
      // T-NEW9b: Surprise me sits in the yellow Cannot pick? card with Rex
      // peeking, and its dark blue button is a 56px flat kid target.
      const surpriseCard = shelf.locator('[data-surprise-card]');
      await expect(surpriseCard).toBeVisible();
      await expect(
        surpriseCard.getByRole('heading', { name: copy.explore.cannotPick }),
      ).toBeVisible();
      const cardStyle = await surpriseCard.evaluate((node) => {
        const style = getComputedStyle(node);
        return { background: style.backgroundColor, shadow: style.boxShadow };
      });
      expect(normalizeCssColor(cardStyle.background)).toBe(
        normalizeCssColor(await computedToken(page, '--accent-gold')),
      );
      expect(cardStyle.shadow).toBe('none');
      await expect(surpriseCard.locator('[data-rex-pose="peeking"]')).toBeVisible();
      const surprise = surpriseCard.locator('[data-surprise-me]');
      await expect(surprise).toHaveText(copy.explore.surpriseMe);
      await expect(surprise).toHaveAttribute(
        'aria-label',
        copy.explore.surpriseMe,
      );
      const surpriseBox = (await surprise.boundingBox())!;
      expect(surpriseBox.height).toBeGreaterThanOrEqual(56);
      expect(surpriseBox.width).toBeGreaterThanOrEqual(56);
      const surpriseStyle = await surprise.evaluate((node) => {
        const style = getComputedStyle(node);
        return { background: style.backgroundColor, shadow: style.boxShadow };
      });
      expect(normalizeCssColor(surpriseStyle.background)).toBe(
        normalizeCssColor(await computedToken(page, '--bg-header')),
      );
      expect(surpriseStyle.shadow).toBe('none');

      // T-NEW8b: My favorites and All stories are their own canvas rows,
      // stacked in that order, at least 72px high with an arrow.
      const favRow = shelf.locator('.shelf-rows .shelf__fav-filter');
      await expect(favRow).toBeVisible();
      const favRowBox = (await favRow.boundingBox())!;
      expect(favRowBox.height).toBeGreaterThanOrEqual(72);
      expect(allRowBox.y).toBeGreaterThanOrEqual(favRowBox.y + favRowBox.height);
      const favStyle = await favRow.evaluate((node) => {
        const computed = getComputedStyle(node);
        return {
          background: computed.backgroundColor,
          shadow: computed.boxShadow,
        };
      });
      expect(normalizeCssColor(favStyle.background)).toBe(canvas);
      expect(favStyle.shadow).toBe('none');
      await expect(favRow.locator('svg').last()).toBeVisible();
    }

    // Search is a round 56px button on the photo (phone) or beside Pick a
    // shelf (tablet).
    const searchButton = (await page.locator('[data-search-open]').boundingBox())!;
    expect(searchButton.width).toBeGreaterThanOrEqual(56);
    expect(searchButton.height).toBeGreaterThanOrEqual(56);
    await expect(page.locator('[data-search-open]')).toHaveCount(1);
    await expect(shelf.locator('.shelf__search')).toHaveCount(0);

    // Days Old moved to My Trophies, so Explore has no Try this card.
    await expect(shelf.locator('[data-shelf-try-card]')).toHaveCount(0);
    await expect(shelf.locator('[data-days-old-open]')).toHaveCount(0);

    // T-NEW5: story cards have no separate Read story link; the whole photo
    // card is one button, with the text block aligned to the bottom.
    await openAllStories(page);
    const shelfPage = page.locator('[data-shelf-page]');
    const cardFav = shelfPage.locator('.shelf-card__fav').first();
    await expect(cardFav).toHaveClass(/\bwb-btn\b/);
    await expect(cardFav).toHaveClass(/\bwb-btn--ghost\b/);
    const firstCard = shelfPage.locator('[data-article-card]').first();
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
          const card = shelfPage.locator('[data-article-card]').nth(index);
          const box = (await card.boundingBox())!;
          const text = (await card.locator('.shelf-card__text').boundingBox())!;
          return {
            cardY: box.y,
            cardHeight: box.height,
            textBottom: text.y + text.height,
          };
        }),
      );
      expect(
        Math.abs(rowCards[0].cardY - rowCards[1].cardY),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(rowCards[0].cardHeight - rowCards[1].cardHeight),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(rowCards[0].textBottom - rowCards[1].textBottom),
      ).toBeLessThanOrEqual(1);
    }

  });

  test('phone keeps navigation in a slim bottom bar with big labels', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    await page.goto('/');
    // Pretend a real Android gesture bar sits below the bar.
    const safeBottom = 24;
    await page.addStyleTag({
      content: `:root { --safe-area-inset-bottom: ${safeBottom}px; }`,
    });

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const navBox = await nav.boundingBox();
    expect(navBox).not.toBeNull();
    expect(navBox!.y).toBeGreaterThan(PHONE.height * 0.7);
    expect(navBox!.width).toBeGreaterThanOrEqual(PHONE.width - 10);

    const barMetrics = await nav.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        height: node.getBoundingClientRect().height,
        paddingBottom: parseFloat(style.paddingBottom),
      };
    });
    expect(barMetrics.paddingBottom).toBeGreaterThanOrEqual(safeBottom);
    // Slim bar content stays ~71px even with a gesture bar inset.
    const intrinsicHeight = barMetrics.height - safeBottom;
    expect(intrinsicHeight).toBeGreaterThanOrEqual(64);
    expect(intrinsicHeight).toBeLessThanOrEqual(72);

    // The shell reserves the slim bar plus a ~24px gap at scroll end.
    const shellPadding = await page
      .locator('.app-shell')
      .evaluate((node) => parseFloat(getComputedStyle(node).paddingBottom));
    const gapAboveBar = shellPadding - safeBottom - intrinsicHeight;
    expect(gapAboveBar).toBeGreaterThanOrEqual(18);
    expect(gapAboveBar).toBeLessThanOrEqual(30);

    // Every tab keeps a 56px target and a 6-8 year old sized label.
    for (const button of await nav.locator('.tabbar__button').all()) {
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    const labelSize = await nav
      .locator('.tabbar__label')
      .first()
      .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    expect(labelSize).toBeGreaterThanOrEqual(13.6);
  });

  test('tablet moves navigation to a left rail beside content', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'tablet', 'tablet layout only');
    await page.goto('/');

    const topbarBox = await page.locator('.topbar').boundingBox();
    const navBox = await page
      .getByRole('navigation', { name: copy.tabs.label })
      .boundingBox();
    const titleBox = await page
      .locator('[data-discovery-hero]')
      .boundingBox();

    expect(topbarBox).not.toBeNull();
    expect(navBox).not.toBeNull();
    expect(titleBox).not.toBeNull();

    // The walnut header spans the full tablet width above the left rail.
    expect(topbarBox!.x).toBeLessThanOrEqual(1);
    expect(topbarBox!.width).toBeGreaterThanOrEqual(TABLET.width - 1);
    expect(navBox!.y).toBeGreaterThanOrEqual(
      topbarBox!.y + topbarBox!.height - 1,
    );

    expect(navBox!.x).toBeLessThan(8);
    expect(navBox!.width).toBeLessThan(200);
    expect(navBox!.height).toBeGreaterThanOrEqual(
      TABLET.height - topbarBox!.height - 20,
    );
    // The photo runs edge to edge, right up to the rail.
    expect(titleBox!.x).toBeGreaterThanOrEqual(navBox!.x + navBox!.width - 0.5);
  });

  test('read-only preview pills stay flat while tappable controls have their own fill', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator(
      '[data-explore-shelf]:not([data-shelf-page])',
    );

    // Tile counts sit in white on the flat shelf color, with no pill, lip,
    // gloss dot or shadow.
    const shelfCount = await shelf
      .locator('.shelf-tile .shelf-cat__count')
      .first()
      .evaluate((node) => {
        const style = getComputedStyle(node);
        const tileStyle = getComputedStyle(node.closest('.shelf-tile')!);
        return {
          boxShadow: style.boxShadow,
          background: style.backgroundColor,
          radius: parseFloat(style.borderTopLeftRadius),
          tileShadow: tileStyle.boxShadow,
          tileBackground: tileStyle.backgroundColor,
        };
      });
    expect(shelfCount.boxShadow).toBe('none');
    expect(shelfCount.background).toBe('rgba(0, 0, 0, 0)');
    expect(shelfCount.radius).toBe(0);
    expect(shelfCount.tileShadow).toBe('none');
    expect(shelfCount.tileBackground).not.toBe('rgba(0, 0, 0, 0)');

    // Story card badges on All stories stay flat tinted labels too.
    await openAllStories(page);
    const allPage = page.locator('[data-shelf-page]');
    const cardBadge = await allPage
      .locator('.shelf-card__badge')
      .first()
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          boxShadow: style.boxShadow,
          background: style.backgroundColor,
          radius: parseFloat(style.borderTopLeftRadius),
        };
      });
    expect(cardBadge.boxShadow).toBe('none');
    expect(cardBadge.background).not.toBe('rgba(0, 0, 0, 0)');
    expect(cardBadge.radius).toBeGreaterThan(100);
    const cardStyle = await allPage
      .locator('.shelf-card')
      .first()
      .evaluate((node) => {
        const { backgroundColor, boxShadow } = getComputedStyle(node);
        return { backgroundColor, boxShadow };
      });
    expect(cardStyle.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(cardStyle.boxShadow).not.toMatch(/0px [234]px 0px/);
    await allPage.locator('[data-shelf-back]').click();
    await expect(allPage).toHaveCount(0);

    // Placeholder preview chips and cards bundled for later rooms are flat
    // too, so only real tap targets carry the pressable bevel.
    const preview = await page.evaluate(() => {
      const host = document.createElement('div');
      host.className = 'panel';
      host.innerHTML =
        '<ul class="panel__chips"><li class="chip">Search every story</li></ul>' +
        '<div class="panel__card"><p class="panel__card-badge">Soon</p></div>';
      document.body.append(host);
      const chip = host.querySelector('.chip')!;
      const dot = getComputedStyle(chip, '::before');
      const card = host.querySelector('.panel__card')!;
      const styles = {
        chipShadow: getComputedStyle(chip).boxShadow,
        chipDotShadow: dot.boxShadow,
        chipDotBackground: dot.backgroundImage,
        cardShadow: getComputedStyle(card).boxShadow,
      };
      host.remove();
      return styles;
    });
    expect(preview.chipShadow).toBe('none');
    expect(preview.chipDotShadow).toBe('none');
    expect(preview.chipDotBackground).toBe('none');
    expect(preview.cardShadow).not.toMatch(/0px 4px 0px/);

    // Tappable controls are flat with a fill of their own.
    for (const selector of [
      '.shelf-rows [data-category="all"]',
      testInfo.project.name === 'tablet'
        ? '.shelf-head .shelf-round'
        : '.shelf-rows .shelf__fav-filter',
    ]) {
      const style = await shelf
        .locator(selector)
        .first()
        .evaluate((node) => {
          const { backgroundColor, boxShadow } = getComputedStyle(node);
          return { backgroundColor, boxShadow };
        });
      expect(style.backgroundColor, selector).not.toBe('rgba(0, 0, 0, 0)');
      expect(style.boxShadow, selector).not.toMatch(/0px [234]px 0px/);
    }

    // Empty-search story picks are 56px flat buttons with their own fill.
    await searchFor(page, 'zzzz');
    const tryCard = shelf.locator('[data-shelf-try-card]').first();
    await expect(tryCard).toBeVisible();
    const tryCardStyle = await tryCard.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return {
        background: getComputedStyle(node).backgroundColor,
        height: box.height,
      };
    });
    expect(tryCardStyle.background).not.toBe('rgba(0, 0, 0, 0)');
    expect(tryCardStyle.height).toBeGreaterThanOrEqual(56);

    // A suggested story still opens and Android / browser Back closes it.
    await tryCard.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('My favorites and All stories rows open their pages, keep counts and are not cut (T-NEW8b)', async ({
    page,
  }, testInfo) => {
    const tablet = testInfo.project.name === 'tablet';
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const shelfPage = page.locator('[data-shelf-page]');
    const favControl = (scope: typeof home) =>
      tablet
        ? scope.locator('.shelf-head .shelf__fav-filter')
        : scope.locator('.shelf-rows .shelf__fav-filter');
    const favRow = favControl(home);

    // Zero saved: the count shows 0 on phones, while tablets use a round
    // My favorites button that opens the same empty words.
    if (tablet) {
      await expect(home.locator('.shelf-rows .shelf__fav-filter')).toHaveCount(0);
      await expect(favRow).toHaveAttribute('aria-label', copy.explore.favorites);
    } else {
      await expect(favRow.locator('.shelf__fav-count')).toHaveText('0');
    }
    await page.evaluate(() => document.fonts?.ready);
    let homeScroll = 0;
    if (!tablet) {
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      homeScroll = await page.evaluate(() => window.scrollY);
    }
    await favRow.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    await expect(shelfPage.locator('[data-shelf-empty-note]')).toHaveText(
      copy.explore.favoritesEmpty,
    );
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(shelfPage).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(homeScroll);

    // One saved: the phone row count follows the saved heart.
    await page.evaluate((ids) => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(ids),
      );
    }, [FULL_STORIES[0].id]);
    await reloadSettled(page);
    const oneHome = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    if (!tablet) {
      await expect(
        oneHome.locator('.shelf-rows .shelf__fav-filter .shelf__fav-count'),
      ).toHaveText('1');
    } else {
      await expect(favControl(oneHome)).toBeVisible();
    }

    // Twelve saved: the phone count reads 12 and the last row clears the
    // bottom bar on both viewports.
    await page.evaluate((ids) => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(ids),
      );
    }, FULL_STORIES.slice(0, 12).map((article) => article.id));
    await reloadSettled(page);
    const fullHome = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const fullFavRow = favControl(fullHome);
    const fullAllRow = fullHome.locator('.shelf-rows [data-category="all"]');
    if (!tablet) {
      await expect(fullFavRow.locator('.shelf__fav-count')).toHaveText('12');
    }
    await expect(
      fullAllRow.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(`${FULL_STORIES.length} stories`);
    await page.evaluate(() => document.fonts?.ready);
    // The rows sit after Picked for you. On phones My favorites sits above
    // All stories; on tablets the round My favorites button is in the heading.
    const trailBox = (await fullHome
      .locator('[data-picked-for-you]')
      .boundingBox())!;
    const allBox = (await fullAllRow.boundingBox())!;
    expect(allBox.y).toBeGreaterThanOrEqual(trailBox.y + trailBox.height);
    if (!tablet) {
      const favBox = (await fullFavRow.boundingBox())!;
      expect(allBox.y).toBeGreaterThanOrEqual(favBox.y + favBox.height);
    } else {
      await expect(fullHome.locator('.shelf-head .shelf__fav-filter')).toBeVisible();
      await expect(fullHome.locator('.shelf-rows .shelf__fav-filter')).toHaveCount(0);
    }

    // My favorites opens its page and Back returns to the same place.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    const favScroll = await page.evaluate(() => window.scrollY);
    expect(favScroll).toBeGreaterThan(0);
    if (tablet) {
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await fullFavRow.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    if (tablet) {
      await expect(shelfPage.locator('[data-article-card]')).toHaveCount(12);
    }
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(shelfPage).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(tablet ? 0 : favScroll);

    // All stories opens its page and Back returns to the same place.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    const rowsScroll = await page.evaluate(() => window.scrollY);
    expect(rowsScroll).toBeGreaterThan(0);
    await fullAllRow.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.allStories,
    );
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(shelfPage).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(rowsScroll);

    // The last row scrolls clear above the bottom bar on both viewports.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    const lastBottom = await fullAllRow.evaluate(
      (node) => node.getBoundingClientRect().bottom,
    );
    const viewportBottom =
      testInfo.project.name === 'phone'
        ? (await page.locator('.tabbar').boundingBox())!.y
        : page.viewportSize()!.height;
    expect(lastBottom).toBeLessThanOrEqual(viewportBottom);
  });

  test('My favorites and All stories rows fit at 360x740 with Extra large text (T-NEW8b)', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'phone',
      'sets its own size, so once is enough',
    );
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
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const rows = home.locator('.shelf-rows > button');
    await expect(rows).toHaveCount(2);
    for (const row of await rows.all()) {
      const box = (await row.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(72);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360);
      const fit = await row.evaluate((node) => {
        const label = node.querySelector<HTMLElement>('.shelf-row__label')!;
        const rowBox = node.getBoundingClientRect();
        const labelBox = label.getBoundingClientRect();
        const style = getComputedStyle(label);
        return {
          clipped:
            label.scrollWidth > label.clientWidth + 1 ||
            label.scrollHeight > label.clientHeight + 1,
          inside:
            labelBox.left >= rowBox.left - 0.5 &&
            labelBox.right <= rowBox.right + 0.5 &&
            labelBox.top >= rowBox.top - 0.5 &&
            labelBox.bottom <= rowBox.bottom + 0.5,
          wrap: style.overflowWrap,
          wordBreak: style.wordBreak,
        };
      });
      expect(fit.clipped).toBe(false);
      expect(fit.inside).toBe(true);
      expect(fit.wrap).not.toBe('anywhere');
      expect(fit.wordBreak).not.toBe('break-all');
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  });

  test('shelf tiles stay inside their box and Picked for you cards swipe inside their wrap (T-NEW9a)', async ({
    page,
  }, testInfo) => {
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.favorites.v1')) return;
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf.locator('[data-picked-for-you]')).toBeVisible();

    const look = await page.evaluate(() => {
      const read = (selector: string) => {
        const node = document.querySelector(selector)!;
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return {
          left: box.left,
          right: box.right,
          top: box.top,
          bottom: box.bottom,
          width: box.width,
          height: box.height,
          paddingTop: parseFloat(style.paddingTop),
          paddingRight: parseFloat(style.paddingRight),
          paddingBottom: parseFloat(style.paddingBottom),
          paddingLeft: parseFloat(style.paddingLeft),
          overflowX: style.overflowX,
        };
      };
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        tiles: read('.shelf-tiles'),
        tile: read('.shelf-tile'),
        tileRing: read('.shelf-tile [data-ring-photo]'),
        trail: read('.shelf-trail__list'),
        trailCard: read('.shelf-trail-card'),
        trailWrap: read('.shelf-trail__wrap'),
      };
    });

    expect(look.overflow).toBeLessThanOrEqual(1);
    expect(look.tile.left).toBeGreaterThanOrEqual(look.tiles.left - 0.5);
    expect(look.tile.right).toBeLessThanOrEqual(look.tiles.right + 0.5);
    expect(look.tile.top).toBeGreaterThanOrEqual(look.tiles.top - 0.5);
    expect(look.tile.bottom).toBeLessThanOrEqual(look.tiles.bottom + 0.5);
    expect(look.tileRing.left).toBeGreaterThanOrEqual(look.tile.left - 0.5);
    expect(look.tileRing.right).toBeLessThanOrEqual(look.tile.right + 0.5);
    expect(look.tileRing.bottom).toBeLessThanOrEqual(look.tile.bottom + 0.5);
    // T-NEW11: tablet picks sit two across at 220px high like the mockup;
    // phone cards keep their 300px tall swipe row.
    expect(look.trailCard.height).toBeGreaterThanOrEqual(
      testInfo.project.name === 'phone' ? 300 : 220,
    );
    expect(look.trailCard.width).toBeGreaterThanOrEqual(200);
    expect(look.trailCard.top).toBeGreaterThanOrEqual(look.trail.top - 0.5);
    expect(look.trailCard.bottom).toBeLessThanOrEqual(look.trail.bottom + 0.5);
    if (testInfo.project.name === 'phone') {
      for (const row of [look.tiles, look.trail]) {
        expect(row.paddingTop).toBe(0);
        expect(row.paddingRight).toBe(0);
        expect(row.paddingBottom).toBe(0);
        expect(row.paddingLeft).toBe(0);
      }
      expect(look.trail.overflowX).toMatch(/auto|scroll/);
      expect(Math.abs(look.trailCard.width - 250)).toBeLessThanOrEqual(1);
      expect(look.trailCard.left).toBeGreaterThanOrEqual(
        look.trailWrap.left - 0.5,
      );
      expect(look.trailCard.right).toBeLessThanOrEqual(
        look.trailWrap.right + 0.5,
      );
    } else {
      expect(look.tiles.overflowX).toBe('visible');
      expect(look.trail.overflowX).toBe('visible');
      expect(look.tiles.paddingLeft).toBe(0);
      expect(look.trail.paddingLeft).toBe(0);
    }
  });

  for (const state of [
    { name: 'a new kid', reads: 0, favorites: 0 },
    { name: 'a kid with 10 reads', reads: 10, favorites: 3 },
    { name: 'a kid who read everything', reads: FULL_STORIES.length, favorites: 4 },
  ]) {
    test(`Explore home order and equal gaps for ${state.name} (T-NEW9b)`, async ({
      page,
    }, testInfo) => {
      await seedSeenBadges(page);
      const readIds = FULL_STORIES.slice(0, state.reads).map(
        (article) => article.id,
      );
      const favoriteIds = FULL_STORIES.slice(0, state.favorites).map(
        (article) => article.id,
      );
      await page.addInitScript(
        (data) => {
          window.localStorage.setItem(
            'wonderbook.read.v1',
            JSON.stringify(data.readIds),
          );
          window.localStorage.setItem(
            'wonderbook.favorites.v1',
            JSON.stringify(data.favoriteIds),
          );
        },
        { readIds, favoriteIds },
      );
      const tablet = testInfo.project.name === 'tablet';
      await page.goto('/');
      const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
      await expect(home).toBeVisible();
      if (tablet) {
        await expect(home.locator('[data-surprise-card]')).toHaveCount(0);
        await expect(home.locator('.shelf-head__actions button')).toHaveCount(3);
      } else {
        await expect(home.locator('[data-surprise-card]')).toBeVisible();
      }

      const layout = await home.evaluate((node, isTablet) => {
        const rectOf = (el: Element) => {
          const box = el.getBoundingClientRect();
          return {
            top: box.top,
            bottom: box.bottom,
            left: box.left,
            right: box.right,
          };
        };
        const pick = (selector: string) => {
          const el = node.querySelector(selector);
          return el ? { selector, rect: rectOf(el) } : null;
        };
        const selectors = [
          '.shelf-head',
          '.shelf-tiles',
          '[data-picked-for-you] .shelf-trail__label',
          '[data-picked-for-you] .shelf-trail__list',
          ...(isTablet
            ? []
            : ['[data-surprise-card]', '.shelf-rows .shelf__fav-filter']),
          '.shelf-rows [data-category="all"]',
        ];
        const blocks = selectors
          .map((selector) => pick(selector))
          .filter((block): block is { selector: string; rect: ReturnType<typeof rectOf> } => Boolean(block));
        return {
          blocks,
          rowGap: parseFloat(getComputedStyle(node).rowGap),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      }, tablet);

      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.blocks.length).toBeGreaterThanOrEqual(tablet ? 3 : 5);
      if (!tablet) {
        expect(layout.blocks.map((block) => block.selector)).toContain(
          '[data-surprise-card]',
        );
      }
      expect(layout.blocks.map((block) => block.selector)).toContain(
        '.shelf-rows [data-category="all"]',
      );
      // Pick a shelf heading and tiles, Picked for you (when it shows), then
      // on phones the yellow card and My favorites, then All stories.
      for (let index = 1; index < layout.blocks.length; index += 1) {
        const previous = layout.blocks[index - 1];
        const current = layout.blocks[index];
        expect(
          current.rect.top,
          `${previous.selector} -> ${current.selector}`,
        ).toBeGreaterThanOrEqual(previous.rect.bottom - 0.5);
        expect(
          current.rect.top - previous.rect.bottom,
          `${previous.selector} -> ${current.selector} gap`,
        ).toBeGreaterThanOrEqual(layout.rowGap - 1);
        expect(
          current.rect.top - previous.rect.bottom,
          `${previous.selector} -> ${current.selector} gap`,
        ).toBeLessThanOrEqual(layout.rowGap + 1);
      }

      // The last row scrolls clear above the bottom bar on both viewports.
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      const lastBottom = await home
        .locator('.shelf-rows [data-category="all"]')
        .evaluate((node) => node.getBoundingClientRect().bottom);
      const viewportBottom =
        testInfo.project.name === 'phone'
          ? (await page.locator('.tabbar').boundingBox())!.y
          : page.viewportSize()!.height;
      expect(lastBottom).toBeLessThanOrEqual(viewportBottom);
    });
  }

  test('Surprise me in the yellow card opens a story and Back keeps the place (T-NEW9b)', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'phone',
      'the yellow card is phone only (T-NEW11)',
    );
    await seedSeenBadges(page);
    await page.addInitScript((ids) => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(ids),
      );
    }, FULL_STORIES.slice(0, 3).map((article) => article.id));
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const card = home.locator('[data-surprise-card]');
    const surprise = card.locator('[data-surprise-me]');
    await expect(card).toBeVisible();
    await expect(home.locator('[data-picked-for-you]')).toBeVisible();

    // While words are typed, the yellow card hides.
    await searchFor(page, 'whale');
    await expect(card).toBeHidden();
    await page.getByRole('button', { name: copy.explore.clearSearch }).click();
    await expect(card).toBeVisible();
    await expect(surprise).toHaveText(copy.explore.surpriseMe);

    await surprise.evaluate((node) =>
      node.scrollIntoView({ block: 'center', inline: 'nearest' }),
    );
    const before = await page.evaluate(() => window.scrollY);
    await surprise.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#article-reader-title')).not.toHaveText('');
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(card).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(before);
  });

  test('yellow card words stay clear of Rex at 360x740 with Extra large text (T-NEW9b)', async ({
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
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale', 'saturn']),
      );
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    const card = page.locator('[data-surprise-card]');
    await expect(card).toBeVisible();
    await card.evaluate((node) =>
      node.scrollIntoView({ block: 'center', inline: 'nearest' }),
    );
    const fit = await card.evaluate((node) => {
      const box = (el: Element) => el.getBoundingClientRect();
      const cardBox = box(node);
      const title = box(node.querySelector('.surprise-card__title')!);
      const button = box(node.querySelector('[data-surprise-me]')!);
      const rex = box(node.querySelector('[data-rex-pose="peeking"]')!);
      const label = node.querySelector('[data-surprise-me] span') as HTMLElement;
      const labelBox = label.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        cardLeft: cardBox.left,
        cardRight: cardBox.right,
        titleIn:
          title.left >= cardBox.left - 0.5 &&
          title.right <= cardBox.right + 0.5 &&
          title.top >= cardBox.top - 0.5 &&
          title.bottom <= cardBox.bottom + 0.5,
        buttonIn:
          button.left >= cardBox.left - 0.5 &&
          button.right <= cardBox.right + 0.5 &&
          button.top >= cardBox.top - 0.5 &&
          button.bottom <= cardBox.bottom + 0.5,
        buttonHigh: button.height >= 56,
        labelIn:
          labelBox.width > 0 &&
          labelBox.left >= button.left - 0.5 &&
          labelBox.right <= button.right + 0.5,
        labelClipped:
          label.scrollWidth > label.clientWidth + 1 ||
          label.scrollHeight > label.clientHeight + 1,
        rexOverTitle:
          rex.left < title.right - 0.5 &&
          rex.right > title.left + 0.5 &&
          rex.top < title.bottom - 0.5 &&
          rex.bottom > title.top + 0.5,
        rexOverButton:
          rex.left < button.right - 0.5 &&
          rex.right > button.left + 0.5 &&
          rex.top < button.bottom - 0.5 &&
          rex.bottom > button.top + 0.5,
      };
    });
    expect(fit.overflow).toBeLessThanOrEqual(1);
    expect(fit.cardLeft).toBeGreaterThanOrEqual(0);
    expect(fit.cardRight).toBeLessThanOrEqual(360);
    expect(fit.titleIn).toBe(true);
    expect(fit.buttonIn).toBe(true);
    expect(fit.buttonHigh).toBe(true);
    expect(fit.labelIn).toBe(true);
    expect(fit.labelClipped).toBe(false);
    expect(fit.rexOverTitle).toBe(false);
    expect(fit.rexOverButton).toBe(false);
  });
});
