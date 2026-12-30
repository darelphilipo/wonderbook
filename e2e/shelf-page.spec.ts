/* Shelf pages, My favorites, shelf rules and colors. */
import { expect, test, type Page } from '@playwright/test';
import { EXPLORE_CATEGORIES, STARTER_ARTICLES } from '../src/content/explore';
import { MIN_SHELF_STORIES, SHELVES } from '../src/content/shelves';
import { format } from '../src/i18n';
import { buildStorySearch, searchStoryIds } from '../src/content/storySearch';
import {
  FULL_STORIES,
  computedToken,
  copy,
  normalizeCssColor,
  reloadSettled,
  seedKidMode,
  openAllStories,
  showAllCards,
  unlockParents,
  openParentsRow,
  seedSeenBadges,
  goToTrophies,
  pickShelf,
  searchBox,
} from './helpers';

test.describe('WonderBook explore feature: shelf page', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('shelf page Back closes photo, story and page one level at a time while a badge waits (T-NEW7a)', async ({
    page,
  }) => {
    const animals = FULL_STORIES.filter(
      (article) => article.category === 'animals',
    );
    const readAnimal = animals[0];
    const story = animals[1];
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [readAnimal.id]);
    await page.goto('/');
    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();

    await pickShelf(page, 'animals');
    const shelfPage = page.locator('[data-shelf-page]');
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.animals,
    );
    await expect(shelfPage.locator('[data-shelf-read-count]')).toHaveText(
      format(copy.explore.shelfReadCount, {
        current: 1,
        total: animals.length,
      }),
    );

    await shelfPage.locator(`[data-article-open="${story.id}"]`).click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();
    await reader.locator('[data-reader-photo-open]').click();
    const lightbox = page.locator('.overlay__panel--lightbox');
    await expect(lightbox).toBeVisible();
    await expect(badge).toBeVisible();

    // First Back closes only the photo.
    await page.goBack();
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(badge).toBeVisible();

    // Second Back closes only the story and returns to the same shelf page.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-shelf-page]')).toBeVisible();
    await expect(page.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.animals,
    );
    await expect(badge).toBeVisible();

    // Third Back closes the shelf page and lands on the home part.
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('.shelf-tiles')).toBeVisible();
    await expect(badge).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('shelf page opens at its top, keeps its place and returns home to its place (T-NEW7a)', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    await expect(home.locator('[data-picked-for-you]')).toBeVisible();
    await page.evaluate(() => document.fonts?.ready);
    const homePlace = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      return window.scrollY;
    });
    expect(homePlace).toBeGreaterThan(0);

    // Trigger the chip directly so Playwright never scrolls the home row.
    await home
      .locator('.shelf-cat[data-category="animals"]')
      .evaluate((node) => (node as HTMLElement).click());
    const shelfPage = page.locator('[data-shelf-page]');
    await expect(shelfPage).toBeVisible();
    await expect(page.locator('[data-shelf-page-title]')).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    // A story opened from the page returns to the same place on the page.
    const animals = FULL_STORIES.filter(
      (article) => article.category === 'animals',
    );
    const story = animals[animals.length - 1];
    const storyCard = shelfPage.locator(`[data-article-open="${story.id}"]`);
    await storyCard.scrollIntoViewIfNeeded();
    const storyPlace = await page.evaluate(() => window.scrollY);
    expect(storyPlace).toBeGreaterThan(100);
    await storyCard.click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelfPage).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(storyPlace);

    // A tab switch keeps the page and its own place.
    const pagePlace = await page.evaluate(() => {
      window.scrollTo(0, 600);
      return window.scrollY;
    });
    expect(pagePlace).toBeGreaterThan(100);
    await page.locator('.tabbar [data-tab="notebook"]').click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(page.locator('[data-shelf-page]')).toBeVisible();
    await expect(page.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.animals,
    );
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(pagePlace);

    // Back closes the page and restores the home part's separate place.
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('.shelf-tiles')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(homePlace);
  });

  for (const mode of ['none', 'some', 'all'] as const) {
    test(`shelf page ring matches the read count with ${mode} read (T-NEW7b)`, async ({
      page,
    }) => {
      const animals = STARTER_ARTICLES.filter(
        (article) => article.category === 'animals',
      );
      const readIds =
        mode === 'none'
          ? []
          : mode === 'all'
            ? animals.map((article) => article.id)
            : animals.slice(0, 3).map((article) => article.id);
      await seedSeenBadges(page);
      await page.addInitScript(
        ({ reads, favorite }) => {
          if (window.localStorage.getItem('wonderbook.read.v1') === null) {
            window.localStorage.setItem(
              'wonderbook.read.v1',
              JSON.stringify(reads),
            );
          }
          if (window.localStorage.getItem('wonderbook.favorites.v1') === null) {
            window.localStorage.setItem(
              'wonderbook.favorites.v1',
              JSON.stringify([favorite]),
            );
          }
        },
        { reads: readIds, favorite: animals[0].id },
      );
      await page.goto('/');
      await pickShelf(page, 'animals');

      const ring = page.locator('[data-shelf-page] [data-shelf-ring]');
      await expect(ring).toBeVisible();
      const ringPhoto = ring.locator('[data-ring-photo]');
      await expect(ringPhoto).toHaveAttribute('aria-hidden', 'true');
      const expected = readIds.length / animals.length;
      const done = Number(await ringPhoto.getAttribute('data-ring-done'));
      expect(done).toBeCloseTo(expected, 5);
      await expect
        .poll(() =>
          ringPhoto
            .locator('img')
            .evaluate((node) => (node as HTMLImageElement).naturalWidth),
        )
        .toBeGreaterThan(0);

      const circles = ringPhoto.locator('svg circle');
      await expect(circles).toHaveCount(mode === 'none' ? 1 : 2);
      if (mode !== 'none') {
        const stroke = await circles
          .nth(1)
          .evaluate((node) => getComputedStyle(node).stroke);
        const gold = await computedToken(page, '--accent-gold');
        expect(normalizeCssColor(stroke)).toBe(normalizeCssColor(gold));
        const dash = await circles.nth(1).getAttribute('stroke-dasharray');
        // Some read: the yellow runs along the 150 degrees a kid can see.
        // All read: the full circle.
        const full = mode === 'all' ? 100 : 150 / 3.6;
        expect(parseFloat(dash ?? '')).toBeCloseTo(expected * full, 3);
      }
    });
  }

  for (const [width, height, textSize] of [
    [390, 844, 'regular'],
    [360, 740, 'large'],
    [360, 740, 'xlarge'],
    [1024, 768, 'regular'],
    [1200, 640, 'xlarge'],
  ] as const) {
    test(`every story read shows on the shelf ring at ${width}x${height} with ${textSize} text`, async ({
      page,
    }) => {
      test.skip(
        test.info().project.name !== (width < 900 ? 'phone' : 'tablet'),
        'sets its own size, so once is enough',
      );
      const story = STARTER_ARTICLES.find(
        (article) => article.category === 'space',
      )!;
      await seedSeenBadges(page);
      await page.addInitScript(
        ({ id, size }) => {
          window.localStorage.setItem(
            'wonderbook.preferences.v1',
            JSON.stringify({
              readingLevel: 'explorer',
              textSize: size,
              setupComplete: true,
            }),
          );
          window.localStorage.setItem(
            'wonderbook.read.v1',
            JSON.stringify([id]),
          );
        },
        { id: story.id, size: textSize },
      );
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.evaluate(() => document.fonts?.ready);

      // A one line name (the sheet covers the bottom of the ring) and the
      // longest name.
      for (const shelf of ['space', 'world']) {
        await pickShelf(page, shelf);
        const hidden = await page
          .locator('[data-shelf-page] [data-ring-photo]')
          .evaluate((ring) => {
            const circle = ring.querySelector<SVGCircleElement>('circle')!;
            const box = circle.getScreenCTM()!;
            const sheet = document
              .querySelector('.shelf-page__sheet')!
              .getBoundingClientRect();
            const bad: string[] = [];
            // Every point where the yellow can end, from the first story on.
            for (let degrees = 225; degrees <= 375; degrees += 5) {
              const turn = ((degrees - 90) * Math.PI) / 180;
              const point = new DOMPoint(
                50 + 47.5 * Math.cos(turn),
                50 + 47.5 * Math.sin(turn),
              ).matrixTransform(box);
              if (point.x > window.innerWidth || point.y > sheet.top) {
                bad.push(`${degrees} at ${point.x},${point.y}`);
              }
            }
            return bad;
          });
        expect(hidden, shelf).toEqual([]);
      }

      await pickShelf(page, 'space');
      const arc = page.locator('[data-shelf-page] .ring-photo__done');
      await expect(arc).toHaveAttribute('transform', 'rotate(135 50 50)');
    });
  }

  test('All stories and My favorites shelf pages have no ring (T-NEW7b)', async ({
    page,
  }) => {
    const animal = STARTER_ARTICLES.find(
      (article) => article.category === 'animals',
    )!;
    await page.addInitScript((favorite) => {
      if (window.localStorage.getItem('wonderbook.favorites.v1') !== null) {
        return;
      }
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify([favorite]),
      );
    }, animal.id);
    await page.goto('/');
    await pickShelf(page, 'all');
    await expect(page.locator('[data-shelf-ring]')).toHaveCount(0);

    await page.locator('[data-shelf-back]').click();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await page.locator('.shelf__fav-filter').click();
    const favoritesPage = page.locator('[data-shelf-page]');
    await expect(favoritesPage).toBeVisible();
    await expect(favoritesPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    await expect(favoritesPage.locator('[data-shelf-ring]')).toHaveCount(0);
  });

  test('Kids Around the World stays clear of the ring photo at 360 with Extra large text (T-NEW7b)', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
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
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await page.evaluate(() => document.fonts?.ready);
    await pickShelf(page, 'world');

    const title = page.locator('[data-shelf-page-title]');
    await expect(title).toHaveText(copy.explore.categories.world);
    const ring = page.locator('[data-shelf-page] [data-shelf-ring]');
    await expect(ring).toBeVisible();
    const titleBox = (await title.boundingBox())!;
    const photoBox = (await ring.locator('img').boundingBox())!;
    expect(photoBox.x).toBeGreaterThanOrEqual(
      titleBox.x + titleBox.width - 1,
    );
    expect(photoBox.x + photoBox.width).toBeGreaterThan(360);
    expect(
      await title.evaluate(
        (node) => node.scrollWidth <= node.clientWidth + 1,
      ),
    ).toBe(true);
  });

  test('every home chip opens its own page with title, count, color and Back (T-NEW7a)', async ({
    page,
  }) => {
    const animalStory = FULL_STORIES.find(
      (article) => article.category === 'animals',
    )!;
    const historyStory = FULL_STORIES.find(
      (article) => article.category === 'history',
    )!;
    const spaceStory = FULL_STORIES.find(
      (article) => article.category === 'space',
    )!;
    const readIds = [animalStory.id, historyStory.id];
    const favoriteIds = [animalStory.id, spaceStory.id];
    await seedSeenBadges(page);
    await page.addInitScript(
      ({ reads, favorites }) => {
        if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(reads),
        );
        window.localStorage.setItem(
          'wonderbook.favorites.v1',
          JSON.stringify(favorites),
        );
      },
      { reads: readIds, favorites: favoriteIds },
    );
    await page.goto('/');

    const cases = [
      {
        id: 'all',
        title: copy.explore.allStories,
        total: FULL_STORIES.length,
        read: readIds.length,
        plain: true,
        category: null as string | null,
      },
      ...EXPLORE_CATEGORIES.map((category) => {
        const stories = FULL_STORIES.filter(
          (article) => article.category === category,
        );
        return {
          id: category,
          title: copy.explore.categories[category],
          total: stories.length,
          read: stories.filter((article) =>
            readIds.includes(article.id),
          ).length,
          plain: false,
          category: category as string | null,
        };
      }),
      {
        id: 'favorites',
        title: copy.explore.favorites,
        total: favoriteIds.length,
        read: favoriteIds.filter((id) => readIds.includes(id)).length,
        plain: true,
        category: null as string | null,
      },
    ];

    for (const entry of cases) {
      const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
      const chip =
        entry.id === 'favorites'
          ? home.locator('.shelf__fav-filter')
          : home.locator(`.shelf-cat[data-category="${entry.id}"]`);
      await expect(chip).toBeVisible();
      await chip.click();

      const shelfPage = page.locator('[data-shelf-page]');
      await expect(shelfPage).toBeVisible();
      await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
        entry.title,
      );
      await expect(shelfPage.locator('[data-shelf-read-count]')).toHaveText(
        format(copy.explore.shelfReadCount, {
          current: entry.read,
          total: entry.total,
        }),
      );
      await expect(await searchBox(page)).toHaveCount(0);
      await expect(shelfPage.locator('[data-shelf-results]')).toHaveText(
        entry.total === 1
          ? copy.explore.resultOne
          : format(copy.explore.results, { count: entry.total }),
      );

      const expectedColor = await computedToken(
        page,
        entry.plain
          ? '--bg-header'
          : `--${SHELVES.find((shelf) => shelf.id === entry.id)!.colorToken}-dark`,
      );
      const topColor = await shelfPage
        .locator('[data-shelf-page-top]')
        .evaluate((node) => getComputedStyle(node).backgroundColor);
      expect(normalizeCssColor(topColor)).toBe(
        normalizeCssColor(expectedColor),
      );

      const cards = shelfPage.locator('[data-article-card]');
      await expect(cards).toHaveCount(Math.min(entry.total, 24));
      if (entry.category) {
        const categories = await cards.evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-category')),
        );
        expect(new Set(categories)).toEqual(new Set([entry.category]));
      }
      if (entry.id === 'favorites') {
        for (const id of favoriteIds) {
          await expect(
            shelfPage.locator(`[data-article-card="${id}"]`),
          ).toBeVisible();
        }
      }
      if (entry.total > 24) {
        await expect(shelfPage.locator('[data-show-more]')).toBeVisible();
      }

      const back = shelfPage.locator('[data-shelf-back]');
      await expect(back).toHaveAttribute('aria-label', copy.explore.back);
      const backBox = (await back.boundingBox())!;
      expect(backBox.width).toBeGreaterThanOrEqual(56);
      expect(backBox.height).toBeGreaterThanOrEqual(56);
      await back.click();
      await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
      await expect(page.locator('.shelf-tiles')).toBeVisible();
    }
  });

  test('Dinosaurs shelf opens all its stories and a dinosaur story on phone and tablet', async ({
    page,
  }) => {
    await page.goto('/');

    const dinoStories = FULL_STORIES.filter(
      (article) => article.category === 'dinosaurs',
    );
    const dinoCount = dinoStories.length;
    expect(dinoCount).toBeGreaterThan(0);
    const dinoShelfLabel = format(copy.explore.shelfStories, {
      total: dinoCount,
    });
    const dinoResultsLabel = format(copy.explore.results, {
      count: dinoCount,
    });

    const shelf = page.locator('[data-explore-shelf]');
    const dinoChip = shelf.locator('.shelf-cat[data-category="dinosaurs"]');
    await expect(dinoChip).toBeVisible();
    await expect(
      dinoChip.locator('.shelf-cat__label'),
    ).toHaveText(copy.explore.categories.dinosaurs);
    await expect(dinoChip.locator('.shelf-cat__count')).toHaveText(
      dinoShelfLabel,
    );

    await dinoChip.click();
    const dinoPage = page.locator('[data-shelf-page]');
    await expect(dinoPage).toBeVisible();
    await expect(dinoPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.dinosaurs,
    );
    await expect(dinoPage.locator('[data-shelf-read-count]')).toHaveText(
      format(copy.explore.shelfReadCount, { current: 0, total: dinoCount }),
    );
    const dinoCards = dinoPage.locator(
      '[data-article-card][data-category="dinosaurs"]',
    );
    await expect(dinoCards).toHaveCount(dinoCount);
    await expect(
      dinoPage.locator('[data-article-card="tyrannosaurus-rex"]'),
    ).toBeVisible();

    const rex = FULL_STORIES.find(
      (article) => article.id === 'tyrannosaurus-rex',
    )!;
    await dinoPage
      .locator('[data-article-card="tyrannosaurus-rex"] [data-article-open]')
      .click();
    const dialog = page.getByRole('dialog', { name: rex.title });
    await expect(dialog).toBeVisible();
    const rexHero = dialog.locator(
      '[data-reader-photo="tyrannosaurus-rex"]',
    );
    await expect(rexHero).toBeVisible();
    const rexAlt = rex.photoAlt ?? '';
    expect(rexAlt.length).toBeGreaterThan(0);
    await expect(rexHero).toHaveAttribute('alt', rexAlt);
    expect(
      await rexHero.evaluate((node) => {
        const img = node as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }),
    ).toBe(true);
    await expect(dialog.locator('[data-reader-eyebrow]')).toHaveText(
      copy.explore.categories.dinosaurs,
    );

    // T-PHOTO2a: when a model photo became the hero, the old skeleton waits
    // first in the More photos strip, with its loaded thumbnail and caption.
    const rexExtras = rex.more_photos ?? [];
    if (rexExtras.length > 0) {
      const strip = dialog.locator('[data-reader-more-photos]');
      await expect(strip).toBeVisible();
      const thumbs = strip.locator('[data-more-photo]');
      await expect(thumbs).toHaveCount(rexExtras.length);
      const skeleton =
        rexExtras.find((photo) =>
          /skeleton|bones/i.test(`${photo.alt} ${photo.caption}`),
        ) ?? rexExtras[0];
      const skeletonThumb = strip.locator(
        `[data-more-photo="${skeleton.file}"]`,
      );
      await expect(skeletonThumb).toBeVisible();
      await expect(skeletonThumb.locator('img')).toHaveAttribute(
        'alt',
        skeleton.alt,
      );
      expect(
        await skeletonThumb.locator('img').evaluate((node) => {
          const img = node as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ).toBe(true);
      await expect(
        strip.locator('[data-more-photo-caption]').first(),
      ).toHaveText(skeleton.caption);
    }

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(dinoPage).toBeVisible();
    await expect(dinoPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.dinosaurs,
    );

    // T-PHOTO2b: every dinosaur story that gained a model photo shows it as
    // the hero and keeps its old skeleton first in More photos.
    for (const modelId of [
      'triceratops',
      'stegosaurus',
      'brachiosaurus',
      'spinosaurus',
      'quetzalcoatlus',
      'megalodon',
      'woolly-mammoth',
      'saber-toothed-cat',
    ]) {
      const modelStory = FULL_STORIES.find(
        (article) => article.id === modelId,
      )!;
      const skeletonExtra = modelStory.more_photos?.[0];
      expect(skeletonExtra?.file).toBe(`${modelId}-2.webp`);
      await dinoPage
        .locator(`[data-article-card="${modelId}"] [data-article-open]`)
        .click();
      const modelDialog = page.getByRole('dialog', {
        name: modelStory.title,
      });
      await expect(modelDialog).toBeVisible();
      const modelHero = modelDialog.locator(
        `[data-reader-photo="${modelId}"]`,
      );
      await expect(modelHero).toHaveAttribute('alt', modelStory.photoAlt ?? '');
      expect(
        await modelHero.evaluate((node) => {
          const img = node as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ).toBe(true);
      const skeletonThumb = modelDialog.locator(
        `[data-more-photo="${skeletonExtra!.file}"]`,
      );
      await expect(skeletonThumb.locator('img')).toHaveAttribute(
        'alt',
        skeletonExtra!.alt,
      );
      expect(
        await skeletonThumb.locator('img').evaluate((node) => {
          const img = node as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ).toBe(true);
      await expect(
        modelDialog.locator('[data-more-photo-caption]').first(),
      ).toHaveText(skeletonExtra!.caption);
      await page.goBack();
      await expect(modelDialog).toBeHidden();
    }

    // Back returns home, where search always looks across every story.
    await dinoPage.locator('[data-shelf-back]').click();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const search = await searchBox(page);
    await search.fill('dinosaur');
    await expect(home.locator('[data-shelf-results]')).toHaveText(
      dinoResultsLabel,
    );
    await expect(
      home.locator('[data-article-card][data-category="dinosaurs"]'),
    ).toHaveCount(dinoCount);
    await search.fill('');
  });

  test('a shelf stays hidden below 10 stories and opens with chip, color and badge at 10 (T-CU1)', async ({
    page,
  }) => {
    const earthStory = (index: number) => ({
      id: `earth-${index}`,
      category: 'earth',
      title: `Earth story ${index}`,
      hook: `A short hook for earth story ${index}.`,
      photoAlt: 'A green forest in the morning',
      body: `Earth story ${index} has a small fact about nature.`,
      scholarBody: `Earth story ${index} has a small fact about nature and the world around us.`,
      facts: [`Earth story ${index} is a nature test story.`],
    });
    const stories = Array.from(
      { length: MIN_SHELF_STORIES - 1 },
      (_, index) => earthStory(index),
    );
    await page.route('**/src/content/explore.ts*', async (route) => {
      const response = await route.fetch();
      const injected = stories.map((story) => JSON.stringify(story)).join(',\n');
      // Only the test stories are on this shelf, however many ship today.
      const body = (await response.text())
        .replace(
          'const STARTER_ARTICLES_BASE = [',
          `const STARTER_ARTICLES_BASE = [\n${injected},`,
        )
        .replace(
          'STARTER_PACK_ARTICLES.map(mapStarterPackArticle)',
          "STARTER_PACK_ARTICLES.filter((item) => item.category !== 'earth').map(mapStarterPackArticle)",
        );
      expect(body).toContain("item.category !== 'earth'");
      await route.fulfill({ response, body });
    });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale', 'earth-0']),
      );
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: ['blue-whale', 'earth-0'] }),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: {
            'first-story': '2026-12-20',
            'first-star': '2026-12-20',
          },
          celebrated: ['first-story', 'first-star'],
        }),
      );
      window.localStorage.setItem(
        'wonderbook.level.v1',
        JSON.stringify({ version: 2, highest: 5, celebrated: 5 }),
      );
    });

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    // 9 stories: still hidden from Explore, stamps and My Trophies.
    await expect(shelf.locator('.shelf-cat[data-category="earth"]')).toHaveCount(0);
    await expect(shelf.locator('[data-article-card^="earth-"]')).toHaveCount(0);
    const savedBefore = await page.evaluate(() =>
      ['wonderbook.read.v1', 'wonderbook.stars.v1', 'wonderbook.badges.v1', 'wonderbook.level.v1'].map(
        (key) => window.localStorage.getItem(key),
      ),
    );

    await goToTrophies(page);
    const trophies = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(trophies).toBeVisible();
    await expect(trophies.locator('[data-trophy-stat="stories"]')).toContainText('1');
    await expect(trophies.locator('[data-trophy-stat="stars"]')).toContainText('1');
    await expect(trophies.locator('[data-trophy-shelf="earth"]')).toHaveCount(0);
    await expect(trophies.locator('[data-trophy-badge="earth-expert"]')).toHaveCount(0);
    await expect(trophies.locator('[data-trophies-stamps-count]')).toContainText(
      `1 of ${STARTER_ARTICLES.filter((item) => item.category !== 'earth').length} stamps`,
    );
    await trophies.locator('[data-trophies-stamps-see-all]').click();
    const stamps = page.getByRole('dialog', { name: copy.trophies.stampsTitle });
    await expect(stamps).toBeVisible();
    await expect(stamps.locator('[data-stamp-shelf="earth"]')).toHaveCount(0);
    await page.goBack();
    await expect(stamps).toBeHidden();
    await page.goBack();
    await expect(trophies).toBeHidden();

    // Opening the shelf at 10 stories never wipes saved reads, stars, badges or levels.
    stories.push(earthStory(MIN_SHELF_STORIES - 1));
    await reloadSettled(page);
    const shelfOpen = page.locator('[data-explore-shelf]');
    const earthChip = shelfOpen.locator('.shelf-cat[data-category="earth"]');
    await expect(earthChip).toBeVisible();
    await expect(earthChip).toContainText(copy.explore.categories.earth);
    await expect(earthChip.locator('[data-shelf-read-progress="earth"]')).toHaveText(
      `1 of ${MIN_SHELF_STORIES}`,
    );
    await earthChip.click();
    const earthCard = shelfOpen.locator('[data-article-card="earth-1"]');
    await expect(earthCard).toBeVisible();
    await expect(earthCard.locator('.shelf-card__badge')).toHaveText(
      copy.explore.categories.earth,
    );
    const cardDark = await earthCard.evaluate((node) =>
      getComputedStyle(node).getPropertyValue('--cat-dark').trim(),
    );
    expect(normalizeCssColor(cardDark)).toBe(
      normalizeCssColor(await computedToken(page, '--jewel-earth-dark')),
    );
    const savedAfter = await page.evaluate(() =>
      ['wonderbook.read.v1', 'wonderbook.stars.v1', 'wonderbook.badges.v1', 'wonderbook.level.v1'].map(
        (key) => window.localStorage.getItem(key),
      ),
    );
    expect(savedAfter).toEqual(savedBefore);

    await goToTrophies(page);
    const openTrophies = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(openTrophies).toBeVisible();
    await expect(openTrophies.locator('[data-trophy-stat="stories"]')).toContainText('2');
    await expect(openTrophies.locator('[data-trophy-stat="stars"]')).toContainText('2');
    const earthRow = openTrophies.locator('[data-trophy-shelf="earth"]');
    await expect(earthRow.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves.earth,
    );
    await expect(earthRow.locator('.trophies__shelf-count')).toHaveText(
      `1 of ${MIN_SHELF_STORIES}`,
    );
    const earthBadge = openTrophies.locator('[data-trophy-badge="earth-expert"]');
    await expect(earthBadge).toBeVisible();
    await expect(
      earthBadge.locator('[data-trophy-left="earth-expert"]'),
    ).toContainText('9 more stories to go');
  });

  test('every shelf in shelves.ts has its words, examples and its own Expert badge icon (T-CU1)', async ({
    page,
  }) => {
    for (const shelf of SHELVES) {
      expect(copy.explore.categories[shelf.labelKey]).toBeTruthy();
      expect(copy.trophies.shelves[shelf.id]).toBeTruthy();
      const example = copy.explore.factCardPlaceholders[shelf.id];
      expect(example?.name.trim().length).toBeGreaterThan(0);
      expect(example?.habitat.trim().length).toBeGreaterThan(0);
      expect(example?.fact.trim().length).toBeGreaterThan(0);
      const badge = copy.progress.badges[`${shelf.id}-expert`];
      expect(badge?.title.length).toBeGreaterThan(0);
      expect(badge?.hint.length).toBeGreaterThan(0);
      expect(badge?.praise.length).toBeGreaterThan(0);
      expect(badge?.unitOne.length).toBeGreaterThan(0);
      expect(badge?.unitMany.length).toBeGreaterThan(0);
      const shelfReason =
        copy.explore.trail.reasons.shelfReason[shelf.id];
      expect(shelfReason.length).toBeGreaterThan(0);
      expect(shelfReason).not.toContain('—');
    }
    expect(copy.explore.trail.reasons.shelfReason.animals).toBe('More animals');
    expect(copy.explore.trail.reasons.shelfReason.body).toBe(
      'More about your body',
    );
    expect(new Set(SHELVES.map((shelf) => shelf.photoStory)).size).toBe(
      SHELVES.length,
    );

    // Every shelf Expert badge has its own icon, never shared with another badge.
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.badges.v1')) return;
      const earned = Object.fromEntries(
        ids.map((id) => [id, '2026-12-20']),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({ version: 1, earned, celebrated: ids }),
      );
    }, SHELVES.map((shelf) => `${shelf.id}-expert`));
    await page.goto('/');
    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    const icons: string[] = [];
    for (const shelf of SHELVES) {
      const medallion = dialog.locator(
        `[data-trophy-medallion="${shelf.id}-expert"]`,
      );
      await expect(medallion).toBeVisible();
      icons.push(await medallion.evaluate((node) => node.innerHTML));
    }
    expect(new Set(icons).size).toBe(icons.length);
  });

  test('chip row holds only shelves while the two rows sit last at every look (T-NEW8b)', async ({
    page,
  }, testInfo) => {
    const tablet = testInfo.project.name === 'tablet';
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const chipCategories = await home
      .locator('.shelf-tiles .shelf-cat')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-category')));
    expect(chipCategories).toEqual([...EXPLORE_CATEGORIES]);
    await expect(home.locator('.shelf-tiles .shelf__fav-filter')).toHaveCount(0);
    await expect(home.locator('.shelf__search')).toHaveCount(0);
    await expect(home.locator('.shelf-tiles')).toBeVisible();
    const rows = await home
      .locator('.shelf-rows > button')
      .evaluateAll((nodes) =>
        nodes.map((node) => ({
          category: node.getAttribute('data-category'),
          isFavorite: node.classList.contains('shelf__fav-filter'),
        })),
      );
    const chipBox = (await home.locator('.shelf-tiles').boundingBox())!;
    const allBox = (await home.locator('.shelf-rows [data-category="all"]').boundingBox())!;
    expect(allBox.y).toBeGreaterThanOrEqual(chipBox.y + chipBox.height);
    expect(allBox.height).toBeGreaterThanOrEqual(72);
    if (tablet) {
      // T-NEW11: tablets have only All stories as a row; My favorites is one
      // of three round buttons beside Pick a shelf.
      expect(rows).toEqual([{ category: 'all', isFavorite: false }]);
      const actions = home.locator('.shelf-head__actions button');
      await expect(actions).toHaveCount(3);
      for (const action of await actions.all()) {
        const box = (await action.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(56);
        expect(box.height).toBeGreaterThanOrEqual(56);
      }
      await expect(home.locator('.shelf-head .shelf__fav-filter')).toBeVisible();
      await expect(home.locator('.shelf-head [data-surprise-me]')).toBeVisible();
      await expect(home.locator('.shelf-head [data-search-open]')).toBeVisible();
    } else {
      expect(rows).toEqual([
        { category: null, isFavorite: true },
        { category: 'all', isFavorite: false },
      ]);
      const favBox = (await home.locator('.shelf-rows .shelf__fav-filter').boundingBox())!;
      expect(favBox.y).toBeGreaterThanOrEqual(chipBox.y + chipBox.height);
      expect(allBox.y).toBeGreaterThanOrEqual(favBox.y + favBox.height);
      expect(favBox.height).toBeGreaterThanOrEqual(72);
    }
  });

  test('favorites use the same heart on cards, filter and reader', async ({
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
    const filterHeart = shelf.locator(
      testInfo.project.name === 'tablet'
        ? '.shelf-head .shelf__fav-filter svg'
        : '.shelf-rows .shelf__fav-filter .shelf-row__icon--heart',
    );
    await expect(filterHeart).toBeVisible();
    const pathMarkup = (locator: typeof filterHeart) =>
      locator.evaluate((node) => node.innerHTML);
    const filterMarkup = await pathMarkup(filterHeart);
    await openAllStories(page);
    const cardHeart = shelf.locator(
      '[data-article-card="blue-whale"] [data-favorite-toggle] svg',
    );
    await expect(cardHeart).toBeVisible();
    expect(filterMarkup).toBe(await pathMarkup(cardHeart));

    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const dialog = page.getByRole('dialog');
    const readerHeart = dialog.locator('[data-reader-favorite] svg');
    await expect(readerHeart).toBeVisible();
    expect(await pathMarkup(readerHeart)).toBe(await pathMarkup(cardHeart));

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('My favorites shows every saved story on its own page, whatever shelf was opened', async ({
    page,
  }) => {
    await page.goto('/');

    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const shelfPage = page.locator('[data-shelf-page]');
    const favorites = home.locator('.shelf__fav-filter');
    const historyChip = home.locator('.shelf-cat[data-category="history"]');
    const animalsChip = home.locator('.shelf-cat[data-category="animals"]');
    const blueWhale = shelfPage.locator('[data-article-card="blue-whale"]');

    // A kid hearts Blue Whale on All stories, then walks over to History.
    await openAllStories(page);
    await page.locator('[data-favorite-toggle="blue-whale"]').click();
    await expect(
      page.locator('[data-favorite-toggle="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(home).toBeVisible();
    await historyChip.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.history,
    );
    await expect(blueWhale).toHaveCount(0);

    // T-FIX21: My favorites is its own page and shows every saved story.
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();
    await favorites.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    await expect(blueWhale).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-empty]')).toHaveCount(0);
    await expect(shelfPage.locator('[data-shelf-results]')).toHaveText(
      copy.explore.resultOne,
    );

    // Opening a shelf page shows that shelf's full list; home chips stay quiet.
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();
    await expect(
      home.locator('.shelf-tiles [aria-pressed], .shelf-tiles [data-active]'),
    ).toHaveCount(0);
    await animalsChip.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.animals,
    );
    await expect(blueWhale).toBeVisible();
    await expect(
      shelfPage.locator(`[data-article-card="${FULL_STORIES[0].id}"]`),
    ).toHaveCount(1);
  });

  for (const [width, textSize] of [
    [390, 'regular'],
    [360, 'large'],
    [360, 'xlarge'],
  ] as const) {
    test(`tile counts stay on one line at ${width}px with ${textSize} text`, async ({
      page,
    }) => {
      test.skip(
        test.info().project.name !== 'phone',
        'sets its own size, so once is enough',
      );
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
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      const counts = page.locator('.shelf-tile .shelf-cat__count');
      await expect(counts.first()).toBeVisible();
      await page.evaluate(() => document.fonts?.ready);
      const bad = await counts.evaluateAll((nodes) =>
        nodes
          .filter((node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            const tile = node.closest('.shelf-tile')!.getBoundingClientRect();
            const words = range.getBoundingClientRect();
            const line = parseFloat(getComputedStyle(node).lineHeight);
            return words.height > line * 1.5 || words.right > tile.right - 8;
          })
          .map((node) => node.textContent),
      );
      expect(bad).toEqual([]);
    });
  }

  test('subject tiles keep white words, ring photos and open their shelf page', async ({
    page,
  }) => {
    await page.goto('/');

    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const quietTile = home.locator('.shelf-tile[data-category="space"]');
    await expect(home.locator('[data-shelf-tiles-title]')).toHaveText(
      copy.explore.pickShelf,
    );
    await expect(
      home.locator('.shelf-tiles [aria-pressed], .shelf-tiles [data-active]'),
    ).toHaveCount(0);

    const readTile = (selector: string) =>
      page.locator(selector).evaluate((node) => {
        const style = getComputedStyle(node);
        const badge = node.querySelector('.shelf-cat__count')!;
        const label = node.querySelector('.shelf-cat__label')!;
        const ring = node.querySelector('[data-ring-photo]')!;
        const badgeStyle = getComputedStyle(badge);
        const labelStyle = getComputedStyle(label);
        const tile = node.getBoundingClientRect();
        const badgeBox = badge.getBoundingClientRect();
        const labelBox = label.getBoundingClientRect();
        const ringBox = ring.getBoundingClientRect();
        return {
          background: style.backgroundColor,
          borderWidth: style.borderTopWidth,
          badgeText: badge.textContent?.trim() ?? '',
          badgeFontSize: parseFloat(badgeStyle.fontSize),
          badgeColor: badgeStyle.color,
          labelColor: labelStyle.color,
          ringWidth: ringBox.width,
          ringHasPhoto: !!ring.querySelector('img'),
          insideTile:
            badgeBox.left >= tile.left - 0.5 &&
            badgeBox.right <= tile.right + 0.5 &&
            badgeBox.bottom <= tile.bottom + 0.5 &&
            labelBox.left >= tile.left - 0.5 &&
            labelBox.right <= tile.right + 0.5 &&
            ringBox.right <= tile.right + 0.5 &&
            ringBox.bottom <= tile.bottom + 0.5,
          clearOfRing:
            badgeBox.right <= ringBox.left + 0.5 &&
            labelBox.bottom <= ringBox.top + 0.5,
          minHeight: tile.height,
        };
      });

    const animals = await readTile('.shelf-tile[data-category="animals"]');
    const space = await readTile('.shelf-tile[data-category="space"]');
    const animalsToken = SHELVES.find(
      (shelf) => shelf.id === 'animals',
    )!.colorToken;
    const spaceColorToken = SHELVES.find((shelf) => shelf.id === 'space')!.colorToken;
    expect(normalizeCssColor(animals.background)).toBe(
      normalizeCssColor(await computedToken(page, `--${animalsToken}-dark`)),
    );
    expect(normalizeCssColor(space.background)).toBe(
      normalizeCssColor(await computedToken(page, `--${spaceColorToken}-dark`)),
    );
    for (const tile of [animals, space]) {
      expect(tile.borderWidth).toBe('0px');
      expect(tile.badgeText).toMatch(/^\d+ stories$/);
      expect(tile.badgeFontSize).toBeGreaterThanOrEqual(14);
      expect(tile.badgeColor).toBe('rgb(255, 255, 255)');
      expect(tile.labelColor).toBe('rgb(255, 255, 255)');
      expect(tile.ringWidth).toBeLessThanOrEqual(72);
      expect(tile.ringHasPhoto).toBe(true);
      expect(tile.insideTile).toBe(true);
      expect(tile.clearOfRing).toBe(true);
      expect(tile.minHeight).toBeGreaterThanOrEqual(160);
    }
    expect(animals.badgeText).toBe(
      `${FULL_STORIES.filter((article) => article.category === 'animals').length} stories`,
    );
    expect(space.badgeText).toBe(
      `${FULL_STORIES.filter((article) => article.category === 'space').length} stories`,
    );

    // Tapping Space opens its page in the Space color with its title and count.
    await quietTile.click();
    const spacePage = page.locator('[data-shelf-page]');
    await expect(spacePage).toBeVisible();
    await expect(spacePage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.space,
    );
    const spaceTotal = FULL_STORIES.filter(
      (article) => article.category === 'space',
    ).length;
    await expect(spacePage.locator('[data-shelf-read-count]')).toHaveText(
      format(copy.explore.shelfReadCount, { current: 0, total: spaceTotal }),
    );
    const spaceToken = SHELVES.find((shelf) => shelf.id === 'space')!.colorToken;
    const expectedTop = await computedToken(page, `--${spaceToken}-dark`);
    const topColor = await spacePage
      .locator('[data-shelf-page-top]')
      .evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(normalizeCssColor(topColor)).toBe(normalizeCssColor(expectedTop));
    await expect(spacePage.locator('.shelf-tiles')).toHaveCount(0);

    // A story still opens a Back-aware reader and Back returns to the page.
    await spacePage.locator('[data-article-open="saturn-rings"]').click();
    const dialog = page.getByRole('dialog', {
      name: FULL_STORIES.find((article) => article.id === 'saturn-rings')!
        .title,
    });
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(spacePage).toBeVisible();
    await expect(spacePage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.space,
    );
  });

  test('shelf chips stay quiet and open their own page with no lingering picked tint', async ({
    page,
  }) => {
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const chips = home.locator('.shelf-tiles .shelf-cat');
    await expect(chips).toHaveCount(EXPLORE_CATEGORIES.length);

    type ChipStyle = {
      category: string | null;
      active: string | null;
      background: string;
      border: string;
      transition: string;
    };
    const readChips = () =>
      chips.evaluateAll((nodes): ChipStyle[] =>
        nodes.map((node) => {
          const style = getComputedStyle(node);
          return {
            category: node.getAttribute('data-category'),
            active: node.getAttribute('data-active'),
            background: style.backgroundColor,
            border: style.borderTopColor,
            transition: style.transitionProperty,
          };
        }),
      );

    const before = await readChips();
    for (const chip of before) {
      // Only the press animates; each tile wears its own flat shelf color.
      expect(chip.transition).toBe('transform');
      expect(chip.active).toBeNull();
      expect(chip.background).not.toBe('rgba(0, 0, 0, 0)');
      expect(chip.border).toBe(before[0].border);
    }
    expect(new Set(before.map((chip) => chip.background)).size).toBeGreaterThan(
      1,
    );
    await expect(chips.locator('[aria-pressed]')).toHaveCount(0);

    // Tap Space: its page opens on the very next frame with the Space color.
    const opened = await page.evaluate((): Promise<{
      pageVisible: boolean;
      title: string;
      top: string;
      chips: number;
    }> => {
      const target = document.querySelector(
        '.shelf-cat[data-category="space"]',
      ) as HTMLElement | null;
      if (!target) throw new Error('Space shelf chip missing');
      target.click();
      return new Promise((resolve) => {
        requestAnimationFrame(() => {
          const pageNode = document.querySelector<HTMLElement>(
            '[data-shelf-page]',
          );
          resolve({
            pageVisible: !!pageNode,
            title:
              pageNode
                ?.querySelector('[data-shelf-page-title]')
                ?.textContent?.trim() ?? '',
            top: pageNode
              ? getComputedStyle(
                  pageNode.querySelector<HTMLElement>('[data-shelf-page-top]')!,
                ).backgroundColor
              : '',
            chips: document.querySelectorAll('.shelf-tiles .shelf-cat').length,
          });
        });
      });
    });
    expect(opened.pageVisible).toBe(true);
    expect(opened.title).toBe(copy.explore.categories.space);
    expect(opened.chips).toBe(0);
    const spaceToken = SHELVES.find((shelf) => shelf.id === 'space')!.colorToken;
    const expectedTop = await computedToken(page, `--${spaceToken}-dark`);
    expect(normalizeCssColor(opened.top)).toBe(normalizeCssColor(expectedTop));

    // Back returns home with every chip still in its quiet resting look.
    await page.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();
    const after = await readChips();
    expect(after).toEqual(before);
  });

  test('Explore keeps its shelf page, My favorites and search words across a Notebook switch and reset opens on All (T-FIX49)', async ({
    page,
  }) => {
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const shelfPage = page.locator('[data-shelf-page]');
    const notebookTab = page.locator('.tabbar [data-tab="notebook"]');
    const exploreTab = page.locator('.tabbar [data-tab="explore"]');
    const spaceStories = FULL_STORIES.filter(
      (article) => article.category === 'space',
    );
    const waterCount = searchStoryIds(
      buildStorySearch(FULL_STORIES, (article) => article.body),
      'water',
    ).length;
    expect(waterCount).toBeGreaterThan(0);
    const scrollToEnd = () =>
      page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        return window.scrollY;
      });

    // Open Space, scroll down, switch to Notebook and back: the page stays
    // open with its title and lands at the same scroll place.
    const spaceChip = home.locator('.shelf-tiles [data-category="space"]');
    await spaceChip.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.space,
    );
    await expect(shelfPage.locator('[data-article-card]')).toHaveCount(
      spaceStories.length,
    );
    const spaceScroll = await scrollToEnd();
    expect(spaceScroll).toBeGreaterThan(0);
    await notebookTab.click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await exploreTab.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.space,
    );
    const restoredSpaceCategories = await shelfPage
      .locator('[data-article-card]')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-category')),
      );
    expect(restoredSpaceCategories).toHaveLength(spaceStories.length);
    expect(new Set(restoredSpaceCategories)).toEqual(new Set(['space']));
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(spaceScroll);

    // Back from the page returns home, then My favorites opens its own page
    // and comes back after a Notebook switch too.
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();
    await openAllStories(page);
    await page.locator('[data-favorite-toggle]').first().click();
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();
    const favoritesFilter = home.locator('.shelf__fav-filter');
    await favoritesFilter.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    await expect(shelfPage.locator('[data-article-card]')).toHaveCount(1);
    await notebookTab.click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await exploreTab.click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    await expect(shelfPage.locator('[data-article-card]')).toHaveCount(1);
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();

    // Search words come back on their own page with the full list and place.
    const search = await searchBox(page);
    const searchPage = page.locator('[data-search-page]');
    await search.fill('water');
    await expect(searchPage.locator('[data-shelf-results]')).toHaveText(
      format(copy.explore.results, { count: waterCount }),
    );
    // T-FIX53: fact-only matches swap their hook for a matching sentence
    // after the index loads; wait for that layout before reading the scroll.
    await expect(searchPage.locator('[data-search-match]').first()).toBeVisible();
    await showAllCards(searchPage);
    await expect(searchPage.locator('[data-article-card]')).toHaveCount(waterCount);
    const searchScroll = await scrollToEnd();
    expect(searchScroll).toBeGreaterThan(0);
    await notebookTab.click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await exploreTab.click();
    await expect(searchPage).toBeVisible();
    await expect(await searchBox(page)).toHaveValue('water');
    await expect(searchPage.locator('[data-article-card]')).toHaveCount(waterCount);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(searchScroll);

    // A local reset forgets every remembered filter and opens on the home
    // part with no picked chip.
    await unlockParents(page);
    const resetRow = await openParentsRow(page, 'reset');
    await resetRow.locator('[data-parents-reset-button]').click();
    await resetRow.locator('[data-parents-reset-confirm-button]').click();
    await expect(page.locator('[data-parent-setup]')).toBeVisible();
    await page.getByRole('button', { name: copy.setup.cta }).click();
    await expect(home).toBeVisible();
    await expect(shelfPage).toHaveCount(0);
    await expect(
      home.locator('.shelf-tiles [aria-pressed], .shelf-tiles [data-active]'),
    ).toHaveCount(0);
    await expect(page.locator('[data-search-page]')).toHaveCount(0);
    await expect(home.locator('[data-article-card]')).toHaveCount(0);
    await expect(home.locator('[data-show-more]')).toHaveCount(0);
    await expect(home.locator('.shelf-cat').first()).toBeVisible();
  });

  test('phone Explore keeps its shelf page place on return and Picked for you uses the shared row fade (T-POLISH20b)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const row = home.locator('.shelf-tiles');
    const dino = row.locator('[data-category="dinosaurs"]');

    // Picked for you hides its scroll bar and shows its edge fade, only at
    // edges that still have cards past them.
    const trail = home.locator('[data-picked-for-you]');
    await expect(trail).toBeVisible();
    const trailList = trail.locator('.shelf-trail__list');
    const trailWrap = trail.locator('.shelf-trail__wrap');
    expect(
      await trailList.evaluate((node) => getComputedStyle(node).scrollbarWidth),
    ).toBe('none');
    await expect(trailWrap).toHaveAttribute('data-fade-left', 'false');
    await expect(trailWrap).toHaveAttribute('data-fade-right', 'true');
    // T-NEW5: compact trail cards leave only two snap stops, so turn snap off
    // just for this middle-position check that both edges can fade at once.
    await trailList.evaluate((node) => {
      node.style.scrollSnapType = 'none';
      node.scrollLeft = (node.scrollWidth - node.clientWidth) / 2;
    });
    await expect(trailWrap).toHaveAttribute('data-fade-left', 'true');
    await expect(trailWrap).toHaveAttribute('data-fade-right', 'true');
    await trailList.evaluate((node) => {
      node.style.scrollSnapType = '';
      node.scrollLeft = 0;
    });
    await expect(trailWrap).toHaveAttribute('data-fade-left', 'false');

    // Remember the home place, then open Dinosaurs from the chip row.
    const homePlace = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      return window.scrollY;
    });
    expect(homePlace).toBeGreaterThan(0);
    const dinoCount = FULL_STORIES.filter(
      (article) => article.category === 'dinosaurs',
    ).length;
    await dino.evaluate((node) => (node as HTMLElement).click());
    const shelfPage = page.locator('[data-shelf-page]');
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.dinosaurs,
    );
    await expect(shelfPage.locator('[data-shelf-page-title]')).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(shelfPage.locator('[data-article-card]')).toHaveCount(dinoCount);

    // Scroll the page down, switch tabs and come back to the same page place.
    const scrollPlace = await page.evaluate(() => {
      window.scrollTo(
        0,
        Math.min(420, document.documentElement.scrollHeight - window.innerHeight),
      );
      return window.scrollY;
    });
    expect(scrollPlace).toBe(420);
    await page.locator('.tabbar [data-tab="notebook"]').click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.dinosaurs,
    );
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(scrollPlace);
    await expect(shelfPage.locator('[data-article-card]')).toHaveCount(dinoCount);

    // Back returns to the separate home place, not the shelf page place.
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(shelfPage).toHaveCount(0);
    await expect(home).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(homePlace);
  });

  test('every shelf chip opens its own page at the top and a Space Expert jump opens Space at 390 and 360 (T-POLISH25)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.favorites.v1')) return;
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    const titleFor = (category: string) =>
      copy.explore.categories[category as keyof typeof copy.explore.categories];
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
    ]) {
      await page.setViewportSize(size);
      await page.goto('/');
      const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
      const row = home.locator('.shelf-tiles');
      await expect(row).toBeVisible();

      // Picked for you keeps its snaps while the shelf tiles are a plain grid.
      await expect
        .poll(() =>
          home
            .locator('.shelf-trail__list')
            .evaluate((node) => getComputedStyle(node).scrollSnapType),
        )
        .toBe('x mandatory');
      await expect
        .poll(() =>
          row.evaluate((node) => getComputedStyle(node).display),
        )
        .toBe('grid');

      // Every shelf chip opens its own page at the top, with its name at the
      // top and the title focused, then Back returns to the home row.
      for (const category of EXPLORE_CATEGORIES) {
        await row
          .locator(`[data-category="${category}"]`)
          .evaluate((node) => (node as HTMLElement).click());
        const shelfPage = page.locator('[data-shelf-page]');
        await expect(shelfPage).toBeVisible();
        await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
          titleFor(category),
        );
        await expect(shelfPage.locator('[data-shelf-page-title]')).toBeFocused();
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
        await shelfPage.locator('[data-shelf-back]').click();
        await expect(shelfPage).toHaveCount(0);
        await expect(home).toBeVisible();
      }

      // The All stories row opens the same page from the end of home.
      await home
        .locator('.shelf-rows [data-category="all"]')
        .evaluate((node) => (node as HTMLElement).click());
      const allShelfPage = page.locator('[data-shelf-page]');
      await expect(allShelfPage).toBeVisible();
      await expect(allShelfPage.locator('[data-shelf-page-title]')).toHaveText(
        copy.explore.allStories,
      );
      await expect(allShelfPage.locator('[data-shelf-page-title]')).toBeFocused();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await allShelfPage.locator('[data-shelf-back]').click();
      await expect(allShelfPage).toHaveCount(0);
      await expect(home).toBeVisible();

      // Space Expert in My Trophies opens the Space shelf page at the top.
      await goToTrophies(page);
      const trophies = page.getByRole('dialog', { name: copy.trophies.title });
      await expect(trophies).toBeVisible();
      await trophies.locator('[data-trophy-open="space-expert"]').click();
      const spacePage = page.locator('[data-shelf-page]');
      await expect(spacePage).toBeVisible();
      await expect(spacePage.locator('[data-shelf-page-title]')).toHaveText(
        copy.explore.categories.space,
      );
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBe(0);
      await expect(spacePage.locator('[data-article-card]').first()).toBeVisible();
      await spacePage.locator('[data-shelf-back]').click();
      await expect(spacePage).toHaveCount(0);
      await expect(home).toBeVisible();
    }
  });

  test('My favorites opens its own page and stays open after a tab switch at 390 and 360 (T-FIX63)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
    ]) {
      await page.setViewportSize(size);
      await page.goto('/');
      const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
      const favorites = home.locator('.shelf-rows .shelf__fav-filter');
      await expect(favorites).toBeVisible();
      // No home shelf chip looks picked any more.
      await expect(
        home.locator('.shelf-tiles [aria-pressed], .shelf-tiles [data-active]'),
      ).toHaveCount(0);

      // Trigger the chip directly so Playwright never scrolls the row for us.
      await favorites.evaluate((node) => (node as HTMLElement).click());
      const shelfPage = page.locator('[data-shelf-page]');
      await expect(shelfPage).toBeVisible();
      await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
        copy.explore.favorites,
      );
      await expect(shelfPage.locator('[data-shelf-page-title]')).toBeFocused();
      await expect(shelfPage.locator('[data-shelf-empty]')).toBeVisible();
      await expect(shelfPage.locator('[data-shelf-empty-note]')).toHaveText(
        copy.explore.favoritesEmpty,
      );

      // Coming back from another tab keeps My favorites open.
      await page.locator('.tabbar [data-tab="notebook"]').click();
      await expect(page.locator('[data-notebook]')).toBeVisible();
      await page.locator('.tabbar [data-tab="explore"]').click();
      await expect(shelfPage).toBeVisible();
      await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
        copy.explore.favorites,
      );

      // Back returns home where no chip is picked.
      await shelfPage.locator('[data-shelf-back]').click();
      await expect(shelfPage).toHaveCount(0);
      await expect(home).toBeVisible();
      await expect(
        home.locator('.shelf-tiles [aria-pressed], .shelf-tiles [data-active]'),
      ).toHaveCount(0);
    }
  });

  test('shelf page Surprise me and My favorites switch work and stay on the shelf (T-NEW7c)', async ({
    page,
  }) => {
    const animal = FULL_STORIES.find(
      (article) => article.category === 'animals',
    )!;
    const otherShelf = FULL_STORIES.find(
      (article) => article.category === 'space',
    )!;
    await page.addInitScript(
      (ids) => {
        if (window.localStorage.getItem('wonderbook.favorites.v1') !== null) {
          return;
        }
        window.localStorage.setItem(
          'wonderbook.favorites.v1',
          JSON.stringify(ids),
        );
      },
      [animal.id, otherShelf.id],
    );
    await seedSeenBadges(page);
    await page.goto('/');
    await pickShelf(page, 'animals');

    const shelfPage = page.locator('[data-shelf-page]');
    const surprise = shelfPage.locator('[data-surprise-me]');
    const favoritesToggle = shelfPage.locator(
      '[data-shelf-favorites-toggle]',
    );
    const cards = shelfPage.locator('[data-article-card]');
    await expect(surprise).toBeVisible();
    await expect(surprise).toContainText(copy.explore.surpriseMe);
    await expect(favoritesToggle).toBeVisible();
    await expect(favoritesToggle).toHaveAttribute('aria-pressed', 'false');
    await expect(favoritesToggle).toContainText(copy.explore.favorites);

    // On: only this shelf's saved stories show.
    await favoritesToggle.click();
    await expect(favoritesToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(cards).toHaveCount(1);
    await expect(shelfPage.locator(`[data-article-card="${animal.id}"]`)).toBeVisible();

    // The choice stays after opening and closing a story.
    await shelfPage.locator(`[data-article-open="${animal.id}"]`).click();
    const reader = page.getByRole('dialog', { name: animal.title });
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toBeVisible();
    await expect(favoritesToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(cards).toHaveCount(1);

    // The choice stays across a tab change.
    await page.locator('.tabbar [data-tab="notebook"]').click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.animals,
    );
    await expect(favoritesToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(cards).toHaveCount(1);

    // Off: the whole shelf comes back.
    await favoritesToggle.click();
    await expect(favoritesToggle).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => cards.count()).toBeGreaterThan(1);

    // Surprise me picks from this shelf and leaves the shelf page behind it.
    await surprise.click();
    const surpriseReader = page.getByRole('dialog');
    await expect(surpriseReader).toBeVisible();
    await expect(
      surpriseReader.locator('[data-reader-eyebrow]'),
    ).toHaveAttribute('data-category', 'animals');
    await page.goBack();
    await expect(surpriseReader).toBeHidden();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.animals,
    );
    await expect(surprise).toBeVisible();
    await expect(favoritesToggle).toBeVisible();
  });

  test('shelf page hides My favorites with no saved story and empties My favorites on All and My favorites pages (T-NEW7c)', async ({
    page,
  }) => {
    await page.goto('/');
    await pickShelf(page, 'animals');
    const shelfPage = page.locator('[data-shelf-page]');
    const actions = shelfPage.locator('[data-shelf-page-actions]');
    const surprise = shelfPage.locator('[data-surprise-me]');
    await expect(shelfPage.locator('[data-shelf-favorites-toggle]')).toHaveCount(0);
    await expect(surprise).toBeVisible();
    const rowBox = (await actions.boundingBox())!;
    const surpriseBox = (await surprise.boundingBox())!;
    expect(Math.abs(surpriseBox.width - rowBox.width)).toBeLessThanOrEqual(1);

    // All stories has only Surprise me.
    await shelfPage.locator('[data-shelf-back]').click();
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    await home.locator('.shelf-cat[data-category="all"]').click();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.allStories,
    );
    await expect(shelfPage.locator('[data-surprise-me]')).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-favorites-toggle]')).toHaveCount(0);

    // An empty My favorites page has neither button.
    await shelfPage.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();
    await home.locator('.shelf__fav-filter').click();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    await expect(shelfPage.locator('[data-shelf-empty-note]')).toHaveText(
      copy.explore.favoritesEmpty,
    );
    await expect(shelfPage.locator('[data-shelf-page-actions]')).toHaveCount(0);
    await expect(shelfPage.locator('[data-surprise-me]')).toHaveCount(0);
    await expect(shelfPage.locator('[data-shelf-favorites-toggle]')).toHaveCount(0);
  });

  test('shelf page buttons stay whole at 360 with Extra large text (T-NEW7c)', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    const animal = FULL_STORIES.find(
      (article) => article.category === 'animals',
    )!;
    await page.addInitScript((id) => {
      if (window.localStorage.getItem('wonderbook.favorites.v1') === null) {
        window.localStorage.setItem(
          'wonderbook.favorites.v1',
          JSON.stringify([id]),
        );
      }
    }, animal.id);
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
    await page.evaluate(() => document.fonts?.ready);
    await pickShelf(page, 'animals');

    const buttons = page.locator('[data-shelf-page-actions] .wb-btn');
    await expect(buttons).toHaveCount(2);
    const boxes = [
      (await buttons.nth(0).boundingBox())!,
      (await buttons.nth(1).boundingBox())!,
    ];
    for (const box of boxes) {
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360.5);
    }
    expect(boxes[0].x + boxes[0].width).toBeLessThanOrEqual(boxes[1].x + 1);
    const overflow = await buttons.evaluateAll((nodes) =>
      nodes.map((node) => ({
        clientWidth: node.clientWidth,
        scrollWidth: node.scrollWidth,
        clientHeight: node.clientHeight,
        scrollHeight: node.scrollHeight,
        spanFits: Array.from(node.querySelectorAll('span')).every(
          (span) => span.scrollWidth <= span.clientWidth + 1,
        ),
      })),
    );
    for (const box of overflow) {
      expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth + 1);
      expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight + 1);
      expect(box.spanFits).toBe(true);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
  });

  test('shelf page mixes big and small cards and keeps them after Show more (T-NEW7d)', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await seedSeenBadges(page);
    await pickShelf(page, 'all');
    const shelfPage = page.locator('[data-shelf-page]');
    const grid = shelfPage.locator('.shelf__grid');
    const cards = grid.locator('[data-article-card]');
    await expect(cards.first()).toBeVisible();
    const tablet = testInfo.project.name === 'tablet';

    const readLayout = () =>
      grid.evaluate((node) => {
        const box = (el: Element) => {
          const r = el.getBoundingClientRect();
          return {
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
          };
        };
        const cards = Array.from(
          node.querySelectorAll<HTMLElement>(':scope > .shelf-card'),
        );
        return {
          columns: getComputedStyle(node).gridTemplateColumns
            .split(' ')
            .filter(Boolean).length,
          cards: cards.map((card) => {
            const hook = card.querySelector<HTMLElement>('.shelf-card__hook');
            const heart = card.querySelector<HTMLElement>('.shelf-card__fav');
            return {
              ...box(card),
              hookShown:
                !!hook &&
                getComputedStyle(hook).display !== 'none' &&
                hook.getBoundingClientRect().height > 0,
              heart: heart ? box(heart) : null,
            };
          }),
        };
      });

    const first = await readLayout();
    const [c0, c1, c2, c3, c4, c5] = first.cards;
    for (const card of first.cards.slice(0, 6)) {
      expect(card.heart, 'each card keeps its heart').not.toBeNull();
      expect(card.heart!.width).toBeGreaterThanOrEqual(56);
      expect(card.heart!.height).toBeGreaterThanOrEqual(56);
      expect(card.heart!.left).toBeGreaterThanOrEqual(card.left - 0.5);
      expect(card.heart!.right).toBeLessThanOrEqual(card.right + 0.5);
      expect(card.heart!.top).toBeGreaterThanOrEqual(card.top - 0.5);
      expect(card.heart!.bottom).toBeLessThanOrEqual(card.bottom + 0.5);
    }

    if (tablet) {
      expect(first.columns).toBe(3);
      expect(c1.left).toBeGreaterThan(c0.left);
      expect(c2.left).toBeGreaterThan(c1.left);
      expect(Math.abs(c0.top - c1.top)).toBeLessThanOrEqual(1);
      expect(Math.abs(c1.top - c2.top)).toBeLessThanOrEqual(1);
      expect(Math.abs(c0.width - c1.width)).toBeLessThanOrEqual(1);
      expect(c0.hookShown && c1.hookShown && c2.hookShown).toBe(true);
      expect(c3.top).toBeGreaterThan(c0.bottom - 1);
    } else {
      expect(first.columns).toBe(2);
      expect(c0.width).toBeGreaterThan(c1.width + 40);
      expect(c0.hookShown).toBe(true);
      expect(Math.abs(c1.top - c2.top)).toBeLessThanOrEqual(1);
      expect(c2.left).toBeGreaterThan(c1.left);
      expect(Math.abs(c1.width - c2.width)).toBeLessThanOrEqual(1);
      expect(c1.hookShown).toBe(false);
      expect(c2.hookShown).toBe(false);
      expect(c3.top).toBeGreaterThan(c1.bottom - 1);
      expect(Math.abs(c3.top - c4.top)).toBeLessThanOrEqual(1);
      expect(c3.hookShown).toBe(false);
      expect(Math.abs(c5.width - c0.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(c5.left - c0.left)).toBeLessThanOrEqual(1);
      expect(c5.top).toBeGreaterThan(c3.bottom - 1);
      expect(c5.hookShown).toBe(true);
      expect(c0.height).toBeGreaterThanOrEqual(249);
      expect(c1.height).toBeGreaterThanOrEqual(209);
      expect(c0.height).toBeGreaterThan(c1.height);
    }

    const more = shelfPage.locator('[data-show-more]');
    const before = await cards.count();
    await more.click();
    await expect(cards).not.toHaveCount(before);
    const after = await readLayout();
    expect(after.cards.length).toBeGreaterThan(25);
    if (tablet) {
      expect(after.columns).toBe(3);
      expect(Math.abs(after.cards[25].width - after.cards[0].width)).toBeLessThanOrEqual(1);
    } else {
      expect(after.columns).toBe(2);
      // The fifth card after Show more is 26th in the list, so it starts a row full width.
      expect(Math.abs(after.cards[25].width - after.cards[0].width)).toBeLessThanOrEqual(1);
      expect(after.cards[25].hookShown).toBe(true);
      expect(after.cards[26].hookShown).toBe(false);
      expect(after.cards[26].width).toBeLessThan(after.cards[25].width - 40);
    }
  });

  test('shelf page titles stay whole at 360 with Extra large text (T-NEW7d)', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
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
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await page.evaluate(() => document.fonts?.ready);
    await pickShelf(page, 'world');
    const shelfPage = page.locator('[data-shelf-page]');
    await showAllCards(shelfPage);

    const result = await shelfPage.locator('.shelf__grid').evaluate((grid) => {
      const bad: string[] = [];
      const cards = Array.from(
        grid.querySelectorAll<HTMLElement>('[data-article-card]'),
      );
      for (const card of cards) {
        const title = card.querySelector<HTMLElement>('.shelf-card__title')!;
        const cardBox = card.getBoundingClientRect();
        const titleBox = title.getBoundingClientRect();
        if (
          title.scrollWidth > title.clientWidth + 1 ||
          title.scrollHeight > title.clientHeight + 1 ||
          titleBox.left < cardBox.left - 0.5 ||
          titleBox.right > cardBox.right + 0.5 ||
          titleBox.top < cardBox.top - 0.5 ||
          titleBox.bottom > cardBox.bottom + 0.5
        ) {
          bad.push(title.textContent ?? '');
        }
      }
      return { bad, count: cards.length };
    });
    expect(result.count).toBeGreaterThan(24);
    expect(result.bad).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
  });
});

test.describe('Explore card glide', () => {
  // The rest of the suite runs with reduced motion; this one checks the glide.
  test.use({ reducedMotion: 'no-preference' });

  test('un-hearting a story in My favorites glides its card away', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale', 'great-white-shark']),
      );
    });
    await page.goto('/');

    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const favorites = home.locator('.shelf__fav-filter');
    await favorites.click();
    const shelfPage = page.locator('[data-shelf-page]');
    await expect(shelfPage).toBeVisible();
    await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );

    const whaleCard = shelfPage.locator('[data-article-card="blue-whale"]');
    const sharkCard = shelfPage.locator(
      '[data-article-card="great-white-shark"]',
    );
    await expect(whaleCard).toHaveCount(1);
    await expect(sharkCard).toHaveCount(1);

    await shelfPage.locator('[data-favorite-toggle="blue-whale"]').click();
    // AutoAnimate keeps the card mounted for the ~220ms fade, then removes it.
    await expect(whaleCard).toHaveCount(0);
    await expect(sharkCard).toHaveCount(1);

    const saved = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.favorites.v1') ?? '[]',
      ),
    );
    expect(saved).toEqual(['great-white-shark']);
  });

  test('the story stamp lands with one short press-down move when motion is on', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    const readIt = reader.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();
    await readIt.locator('[data-read-it]').click();
    const stamp = readIt.locator('[data-read-it-stamp="blue-whale"]');
    await expect(stamp).toBeVisible();
    const motion = await stamp.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        name: style.animationName,
        duration: parseFloat(style.animationDuration),
      };
    });
    expect(motion.name).toBe('reader-stamp-land');
    expect(motion.duration).toBeGreaterThan(0.1);
    expect(motion.duration).toBeLessThanOrEqual(0.6);
  });
});

type ShelfColors = Record<string, { light: string; dark: string; lip: string }>;

/** Every shelf's colors, read from its token so a new color needs no new test. */
async function readShelfColors(page: Page): Promise<ShelfColors> {
  const colors: ShelfColors = {};
  const tokens = [['all', 'jewel-dino'], ...SHELVES.map((shelf) => [shelf.id, shelf.colorToken])];
  for (const [id, token] of tokens) {
    colors[id] = {
      light: await computedToken(page, `--${token}-light`),
      dark: await computedToken(page, `--${token}-dark`),
      lip: await computedToken(page, `--${token}-lip`),
    };
  }
  return colors;
}

test.describe('Shelf colors come from the shelf list', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('chips, cards, trail cards and reader badges keep their shelf colors', async ({
    page,
  }) => {
    await page.goto('/');
    const SHELF_COLORS = await readShelfColors(page);
    const usedColors = Object.values(SHELF_COLORS).map((color) => color.dark);
    // `All` shares the Dinosaurs color, every other shelf has its own.
    expect(new Set(usedColors).size).toBe(usedColors.length - 1);
    const shelf = page.locator('[data-explore-shelf]');

    for (const category of EXPLORE_CATEGORIES) {
      const tile = shelf.locator(
        `.shelf-tiles .shelf-cat[data-category="${category}"]`,
      );
      await expect(tile).toBeVisible();
      const colors = await tile.evaluate((node) => {
        const style = getComputedStyle(node);
        const label = getComputedStyle(
          node.querySelector('.shelf-cat__label')!,
        );
        const count = getComputedStyle(
          node.querySelector('.shelf-cat__count')!,
        );
        return {
          background: style.backgroundColor,
          label: label.color,
          count: count.color,
          hasRing: !!node.querySelector('[data-ring-photo] img'),
        };
      });
      const expected = SHELF_COLORS[category];
      expect(
        normalizeCssColor(colors.background),
        `${category} tile background`,
      ).toBe(normalizeCssColor(expected.dark));
      expect(
        normalizeCssColor(colors.label),
        `${category} tile label`,
      ).toBe(normalizeCssColor('rgb(255, 255, 255)'));
      expect(
        normalizeCssColor(colors.count),
        `${category} tile count`,
      ).toBe(normalizeCssColor('rgb(255, 255, 255)'));
      expect(colors.hasRing, `${category} tile ring`).toBe(true);
    }

    await openAllStories(page);
    const allPage = page.locator('[data-shelf-page]');
    for (const category of EXPLORE_CATEGORIES) {
      const card = allPage
        .locator(`[data-article-card][data-category="${category}"]`)
        .first();
      await expect(card).toBeVisible();
      const badge = await card.locator('.shelf-card__badge').evaluate((node) => {
        const style = getComputedStyle(node);
        return { color: style.color, background: style.backgroundColor };
      });
      expect(normalizeCssColor(badge.background), `${category} card badge`).toBe(
        normalizeCssColor(SHELF_COLORS[category].dark),
      );
      expect(normalizeCssColor(badge.color), `${category} card badge ink`).toBe(
        normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
      );
    }

    // Heart a story so Picked for you appears with its shelf badge.
    const heartStory = FULL_STORIES.find(
      (article) => article.category === 'space',
    )!;
    await allPage
      .locator(`[data-favorite-toggle="${heartStory.id}"]`)
      .click();
    await allPage.locator('[data-shelf-back]').click();
    await expect(allPage).toHaveCount(0);
    const trail = shelf.locator('[data-picked-for-you]');
    await expect(trail).toBeVisible();
    const trailCard = trail.locator('[data-trail-card]').first();
    const trailCategory = (await trailCard.getAttribute('data-category'))!;
    const trailBadge = await trailCard
      .locator('.shelf-trail-card__badge')
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return { color: style.color, background: style.backgroundColor };
      });
    expect(normalizeCssColor(trailBadge.background), 'trail card badge').toBe(
      normalizeCssColor(SHELF_COLORS[trailCategory].dark),
    );
    expect(normalizeCssColor(trailBadge.color), 'trail card badge ink').toBe(
      normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
    );

    // Reader eyebrow and Keep exploring badges keep their shelf colors. On
    // every size the eyebrow is only for screen readers and is as white as the
    // title (T-NEW12a/T-NEW16).
    await openAllStories(page);
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: 'Blue Whale' });
    await expect(reader).toBeVisible();
    const eyebrow = reader.locator('[data-reader-eyebrow]');
    expect(await eyebrow.getAttribute('data-category')).toBe('animals');
    expect(
      normalizeCssColor(
        await eyebrow.evaluate((node) => getComputedStyle(node).color),
      ),
      'reader eyebrow',
    ).toBe(normalizeCssColor(await computedToken(page, '--ink-on-jewel')));
    const nextBadge = reader.locator('[data-reader-next] .shelf-card__badge').first();
    await expect(nextBadge).toBeVisible();
    const nextCategory = (await nextBadge.evaluate((node) =>
      node.closest('[data-category]')!.getAttribute('data-category'),
    ))!;
    expect(
      normalizeCssColor(
        await nextBadge.evaluate((node) => getComputedStyle(node).backgroundColor),
      ),
      'next story badge',
    ).toBe(normalizeCssColor(SHELF_COLORS[nextCategory].dark));
    expect(
      normalizeCssColor(
        await nextBadge.evaluate((node) => getComputedStyle(node).color),
      ),
      'next story badge ink',
    ).toBe(normalizeCssColor(await computedToken(page, '--ink-on-jewel')));

    await page.goBack();
    await expect(reader).toBeHidden();
  });
});

test('tapping Explore on a shelf or on Search goes back to the shelves', async ({ page }) => {
  await seedKidMode(page);
  await page.goto('/');
  const explore = page.locator('.tabbar [data-tab="explore"]');
  await pickShelf(page, 'space');
  await expect(page.locator('[data-shelf-page]')).toBeVisible();

  // Back from a story lands on the shelf first.
  await page.locator('[data-shelf-page] [data-article-open]').first().click();
  await expect(page.locator('[data-reader-favorite]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-reader-favorite]')).toHaveCount(0);
  await expect(page.locator('[data-shelf-page]')).toBeVisible();

  await explore.click();
  await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
  await expect(page.locator('.shelf-cat').first()).toBeVisible();

  await page.locator('[data-search-open]').first().click();
  await expect(page.locator('[data-search-page]')).toBeVisible();
  await explore.click();
  await expect(page.locator('[data-search-page]')).toHaveCount(0);

  // Back still opens and closes a shelf in one step afterwards.
  await pickShelf(page, 'space');
  await expect(page.locator('[data-shelf-page]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
  await expect(page.locator('.shelf-cat').first()).toBeVisible();
});
