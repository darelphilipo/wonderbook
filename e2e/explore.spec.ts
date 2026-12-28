import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  DISCOVERY_ROTATION,
  spreadShelves,
  titleHasWord,
  EXPLORE_CATEGORIES,
  READER_RELATED_COUNT,
  STARTER_ARTICLES,
  articlePhotoAlt,
  markStoryRead,
  orderExploreArticles,
  relatedStories,
  todaysDiscovery,
} from '../src/content/explore';
import { factsWithoutSizeRepeats } from '../src/content/articleText';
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
import {
  BADGES_KEY,
  BADGE_RULES,
  SHELF_BADGE_GOAL,
  calculateProgress,
  evaluateBadges,
  nextBadge,
  shelfBadgeGoal,
  uncelebratedBadges,
  visibleBadges,
  type ProgressReport,
  type ProgressSnapshot,
} from '../src/content/progress';
import { MIN_SHELF_STORIES, SHELVES, type ShelfDefinition } from '../src/content/shelves';
import {
  birthdayInfo,
  daysBetween,
  daysInMonth,
  factForDate,
} from '../src/content/daysOld';
import { format } from '../src/i18n';
import { loadStory, peekStory, preloadStory } from '../src/content/storyLoader';
import {
  buildStorySearch,
  searchStoryIds,
} from '../src/content/storySearch';
import {
  isStoryTextOnlyMatch,
  matchingStorySentence,
  sentenceWithMatch,
} from '../src/content/searchMatch';
import blueWhaleStoryFile from '../public/packs/starter/stories/blue-whale.json' with { type: 'json' };
import { VISIBLE_TAB_IDS } from '../src/tabs';
import { calculateLevel, xpFromRecords } from '../src/content/levels';
import {
  FULL_STORIES,
  PHONE,
  TABLET,
  computedToken,
  contrastRatio,
  copy,
  injectStories,
  normalizeCssColor,
  reloadSettled,
  seedKidMode,
  expectBalancedLastRow,
  showAllCards,
  unlockParents,
  seedSeenBadges,
  trophiesButton,
  goToTrophies,
  soundButton,
  parentsButton,
  pickShelf,
} from './helpers';

// ---- Explore, reader and overlays (merged from e2e/explore.spec.ts) ----
{
/** Escapes visible copy so it can be matched inside an accessible-name RegExp. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Checks a reader body against story text, with or without chunk headings. */
async function expectReaderBody(reader: Locator, text: string): Promise<void> {
  const body = reader.locator('[data-reader-body]');
  const chunkTexts = body.locator('.reader__chunk-text');
  if ((await chunkTexts.count()) > 0) {
    const paragraphs = text
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);
    await expect(chunkTexts).toHaveCount(paragraphs.length);
    for (let index = 0; index < paragraphs.length; index += 1) {
      await expect(chunkTexts.nth(index)).toHaveText(paragraphs[index]);
    }
    return;
  }
  await expect(body).toHaveText(text);
}

test.describe('WonderBook explore feature', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('Discovery leads Explore as an edge-to-edge photo with a white sheet and no parent marketing', async ({
    page,
  }, testInfo) => {
    const discovery = todaysDiscovery();
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();

    const photo = hero.getByRole('img', { name: discovery.photoAlt });
    await expect(photo).toBeVisible();
    const photoInfo = await photo.evaluate((node) => {
      const img = node as HTMLImageElement;
      const style = getComputedStyle(img);
      return {
        loaded: img.complete && img.naturalWidth > 0,
        radius: style.borderTopLeftRadius,
        fit: style.objectFit,
        loading: img.loading,
        position: style.objectPosition,
      };
    });
    expect(photoInfo.loaded).toBe(true);
    expect(photoInfo.radius).toBe('0px');
    expect(photoInfo.fit).toBe('cover');
    expect(photoInfo.loading).toBe('eager');
    expect(photoInfo.position).toBe(discovery.photoFocus ?? '50% 50%');
    await expect(photo).toHaveAttribute(
      'srcset',
      new RegExp(`${discovery.photoThumbSrc.replace(/^\.\//, '.*')} 400w`),
    );
    await expect(photo).toHaveAttribute(
      'srcset',
      new RegExp(`${discovery.photoSrc.replace(/^\.\//, '.*')} 800w`),
    );

    const heroBox = (await hero.boundingBox())!;
    const photoBox = (await photo.boundingBox())!;
    expect(photoBox.x).toBeCloseTo(heroBox.x, 0);
    expect(photoBox.y).toBeCloseTo(heroBox.y, 0);
    expect(photoBox.width).toBeCloseTo(heroBox.width, 0);
    expect(photoBox.height).toBeCloseTo(heroBox.height, 0);
    if (testInfo.project.name === 'phone') {
      expect(heroBox.x).toBeLessThanOrEqual(1);
      expect(heroBox.width).toBeGreaterThanOrEqual(
        (page.viewportSize()?.width ?? 0) - 1,
      );
    }

    await expect(
      hero.getByRole('button', { name: copy.discovery.cta }),
    ).toBeVisible();
    const heart = hero.locator('[data-discovery-favorite]');
    await expect(heart).toBeVisible();
    const heartBox = (await heart.boundingBox())!;
    expect(Math.round(heartBox.width)).toBe(56);
    expect(Math.round(heartBox.height)).toBe(56);

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await expect(nav.locator('.wb-medallion')).toHaveCount(
      VISIBLE_TAB_IDS.length,
    );
    for (const phrase of [
      '100% offline',
      'Offline field guide',
      'No ads',
      'Shelf being stocked',
    ]) {
      await expect(page.getByText(phrase, { exact: false })).toHaveCount(0);
    }
  });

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

    // Search sits on the white sheet, which overlaps the photo's bottom edge.
    const heroBox = await page.locator('[data-discovery-hero]').boundingBox();
    const sheetBox = await page
      .locator('[data-explore-shelf]')
      .boundingBox();
    const searchBox = await page
      .locator('[data-explore-shelf] form')
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(sheetBox).not.toBeNull();
    expect(searchBox).not.toBeNull();
    expect(Math.abs(sheetBox!.y - (heroBox!.y + heroBox!.height - 32))).toBeLessThanOrEqual(1);
    expect(searchBox!.y).toBeGreaterThan(sheetBox!.y);
    expect(searchBox!.y).toBeLessThan(heroBox!.y + heroBox!.height);
  });

  test('Discovery photo is 432px on phones with a --surface-card sheet 32px over it (T-NEW6)', async ({
    page,
  }, testInfo) => {
    const discovery = todaysDiscovery();
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();
    const heroBox = (await hero.boundingBox())!;
    const photoBox = (await hero
      .getByRole('img', { name: discovery.photoAlt })
      .boundingBox())!;
    const cta = hero.getByRole('button', { name: copy.discovery.cta });
    const ctaBox = (await cta.boundingBox())!;
    const heart = hero.locator('[data-discovery-favorite]');
    const heartBox = (await heart.boundingBox())!;
    const heartStyle = await heart.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        background: style.backgroundColor,
        color: style.color,
        radius: style.borderTopLeftRadius,
      };
    });
    const sheet = page.locator('[data-explore-shelf]');
    const sheetBox = (await sheet.boundingBox())!;
    const sheetStyle = await sheet.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        background: style.backgroundColor,
        radiusLeft: style.borderTopLeftRadius,
        radiusRight: style.borderTopRightRadius,
        marginTop: style.marginTop,
      };
    });
    const searchRowBox = (await sheet.locator('.shelf__search-row').boundingBox())!;

    // The photo box fills the whole hero, edge to edge in the content column.
    expect(photoBox.x).toBeCloseTo(heroBox.x, 0);
    expect(photoBox.y).toBeCloseTo(heroBox.y, 0);
    expect(photoBox.width).toBeCloseTo(heroBox.width, 0);
    expect(photoBox.height).toBeCloseTo(heroBox.height, 0);

    // Yellow Read story is a 56px+ target, beside the white 56px heart.
    expect(ctaBox.height).toBeGreaterThanOrEqual(56);
    expect(Math.round(heartBox.width)).toBe(56);
    expect(Math.round(heartBox.height)).toBe(56);
    expect(heartStyle.radius).toBe('50%');
    expect(normalizeCssColor(heartStyle.background)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
    );
    expect(normalizeCssColor(heartStyle.color)).toBe(
      normalizeCssColor(await computedToken(page, '--brand-lip')),
    );
    expect(heartBox.x).toBeGreaterThanOrEqual(ctaBox.x + ctaBox.width);
    expect(Math.abs(heartBox.y + heartBox.height / 2 - (ctaBox.y + ctaBox.height / 2))).toBeLessThanOrEqual(3);

    // The white sheet slides 32px over the photo with round top corners.
    expect(sheetStyle.background).toBe(await computedToken(page, '--surface-card'));
    expect(sheetStyle.background).toBe(
      normalizeCssColor(await computedToken(page, '--surface-card')),
    );
    expect(sheetStyle.radiusLeft).toBe('32px');
    expect(sheetStyle.radiusRight).toBe('32px');
    expect(sheetStyle.marginTop).toBe('-32px');
    expect(Math.abs(sheetBox.y - (heroBox.y + heroBox.height - 32))).toBeLessThanOrEqual(1);
    expect(sheetBox.x).toBeCloseTo(heroBox.x, 0);
    expect(sheetBox.width).toBeCloseTo(heroBox.width, 0);

    // T-POLISH5: slim header, one-line app name and no tagline.
    const bar = (await page.locator('.topbar').boundingBox())!;
    expect(bar.height).toBeLessThanOrEqual(64);
    await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);

    if (testInfo.project.name === 'phone') {
      expect(heroBox.y).toBeGreaterThanOrEqual(bar.height - 1);
      expect(heroBox.x).toBeLessThanOrEqual(1);
      expect(heroBox.width).toBeGreaterThanOrEqual(
        (page.viewportSize()?.width ?? 0) - 1,
      );
      expect(heroBox.height).toBeGreaterThanOrEqual(431);
      expect(heroBox.height).toBeLessThanOrEqual(433);
      // At 390x844 Read story and the search row both show above the bar.
      const navBox = (await page.locator('.tabbar').boundingBox())!;
      expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(navBox.y);
      expect(searchRowBox.y).toBeGreaterThan(sheetBox.y);
      expect(searchRowBox.y + searchRowBox.height).toBeLessThanOrEqual(navBox.y);
    } else {
      expect(heroBox.height).toBeLessThanOrEqual(300);
      expect(heroBox.height).toBeGreaterThanOrEqual(299);
      const railBox = (await page.locator('.tabbar').boundingBox())!;
      expect(heroBox.x).toBeCloseTo(railBox.x + railBox.width, 0);
      expect(heroBox.x + heroBox.width).toBeCloseTo(
        page.viewportSize()!.width,
        0,
      );
    }
  });

  test('Discovery tablet keeps the white sheet and shelves at 1200x640 (T-NEW6)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'tablet', 'tablet layout only');
    await page.setViewportSize({ width: 1200, height: 640 });
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();
    const sheet = page.locator('[data-explore-shelf]');
    await expect(sheet).toBeVisible();
    const heroBox = (await hero.boundingBox())!;
    const sheetBox = (await sheet.boundingBox())!;
    const searchBox = (await sheet.locator('.shelf__search-row').boundingBox())!;
    const firstCardBox = (await sheet.locator('[data-article-card]').first().boundingBox())!;

    expect(heroBox.height).toBeLessThanOrEqual(300);
    expect(Math.abs(sheetBox.y - (heroBox.y + heroBox.height - 32))).toBeLessThanOrEqual(1);
    expect(searchBox.y).toBeGreaterThanOrEqual(0);
    expect(searchBox.y + searchBox.height).toBeLessThanOrEqual(640);
    // The shelf starts showing, with part of its first story card on screen.
    expect(firstCardBox.y).toBeLessThan(640);
  });

  test('Discovery text never overlaps the Read story button or the sheet on small phones', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    const discovery = todaysDiscovery();

    for (const viewport of [
      { width: 360, height: 740 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      const hero = page.locator('[data-discovery-hero]');
      await expect(hero).toBeVisible();
      const sheet = page.locator('[data-explore-shelf]');

      const box = async (selector: string) => {
        const value = await hero.locator(selector).boundingBox();
        expect(value, selector).not.toBeNull();
        return value!;
      };
      const card = (await hero.boundingBox())!;
      const sheetBox = (await sheet.boundingBox())!;
      const photo = (await hero
        .getByRole('img', { name: discovery.photoAlt })
        .boundingBox())!;
      const eyebrow = await box('.discovery-hero__eyebrow');
      const title = await box('.discovery-hero__title');
      const hook = await box('.discovery-hero__hook');
      const cta = (await hero
        .getByRole('button', { name: copy.discovery.cta })
        .boundingBox())!;
      const heart = await box('.discovery-hero__fav');

      // All text and actions sit inside the photo and above the white sheet.
      for (const textBox of [eyebrow, title, hook, cta, heart]) {
        expect(textBox.x).toBeGreaterThanOrEqual(card.x - 0.5);
        expect(textBox.x + textBox.width).toBeLessThanOrEqual(
          card.x + card.width + 0.5,
        );
        expect(textBox.y).toBeGreaterThanOrEqual(card.y - 0.5);
        expect(textBox.y + textBox.height).toBeLessThanOrEqual(
          sheetBox.y + 0.5,
        );
      }
      expect(title.y).toBeGreaterThanOrEqual(eyebrow.y + eyebrow.height - 0.5);
      expect(hook.y).toBeGreaterThanOrEqual(title.y + title.height - 0.5);
      expect(cta.y).toBeGreaterThanOrEqual(hook.y + hook.height - 0.5);

      // The photo is the full edge-to-edge backdrop and Read story is 56px+.
      expect(photo.x).toBeCloseTo(card.x, 0);
      expect(photo.y).toBeCloseTo(card.y, 0);
      expect(photo.width).toBeGreaterThanOrEqual(viewport.width - 1);
      expect(photo.height).toBeCloseTo(card.height, 0);
      expect(cta.height).toBeGreaterThanOrEqual(56);
      expect(cta.x).toBeGreaterThanOrEqual(card.x + 20);

      // No sideways overflow and no truncated tagline on narrow phones.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);

      // An empty favorites count stays hidden until a story is hearted.
      await expect(page.locator('.shelf__fav-count')).toHaveCount(0);
    }
  });

  test('Discovery grows with Extra large text at 360x740 without cutting text (T-NEW6)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    // The pick with the tallest Extra large layout in the bundled rotation.
    const pickId = 'ancient-egyptian-mummies';
    let pickDate: Date | null = null;
    for (let day = 0; day < 400; day += 1) {
      const date = new Date(2026, 0, 1 + day, 12);
      if (todaysDiscovery(date).id === pickId) {
        pickDate = date;
        break;
      }
    }
    expect(pickDate).not.toBeNull();
    const discovery = todaysDiscovery(pickDate!);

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
    await page.clock.install({ time: pickDate!.getTime() });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await page.evaluate(() => document.fonts?.ready);
    const hero = page.locator('[data-discovery-hero]');
    await expect(
      hero.getByRole('heading', { level: 2, name: discovery.title }),
    ).toBeVisible();
    await expect(hero.locator('.discovery-hero__hook')).toHaveText(
      discovery.hook,
    );

    const layout = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('[data-discovery-hero]')!;
      const heroBox = root.getBoundingClientRect();
      const sheet = document
        .querySelector<HTMLElement>('[data-explore-shelf]')!
        .getBoundingClientRect();
      const boxes = [
        '.discovery-hero__eyebrow',
        '.discovery-hero__title',
        '.discovery-hero__hook',
        '.discovery-hero__actions',
      ].map((selector) => {
        const element = root.querySelector<HTMLElement>(selector)!;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const range = document.createRange();
        range.selectNodeContents(element);
        const textRects = [...range.getClientRects()].map((line) => ({
          left: line.left,
          right: line.right,
          top: line.top,
          bottom: line.bottom,
        }));
        return {
          selector,
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          scrollWidth: element.scrollWidth,
          clientWidth: element.clientWidth,
          overflow: style.overflow,
          lineClamp: style.getPropertyValue('-webkit-line-clamp'),
          textRects,
        };
      });
      const cta = root
        .querySelector<HTMLElement>('.discovery-hero__cta')!
        .getBoundingClientRect();
      const searchRow = document
        .querySelector<HTMLElement>('.shelf__search-row')!
        .getBoundingClientRect();
      const tabbar = document
        .querySelector<HTMLElement>('.tabbar')!
        .getBoundingClientRect();
      return {
        hero: {
          left: heroBox.left,
          right: heroBox.right,
          top: heroBox.top,
          bottom: heroBox.bottom,
          width: heroBox.width,
          height: heroBox.height,
        },
        sheetTop: sheet.top,
        boxes,
        ctaBottom: cta.bottom,
        searchBottom: searchRow.bottom,
        tabbarTop: tabbar.top,
      };
    });

    // With Extra large text the photo part grows past its 432px phone height.
    expect(layout.hero.height).toBeGreaterThan(432);
    expect(layout.hero.left).toBeLessThanOrEqual(1);
    expect(layout.hero.width).toBeGreaterThanOrEqual(359);
    expect(
      Math.abs(layout.sheetTop - (layout.hero.bottom - 32)),
    ).toBeLessThanOrEqual(1);

    for (const box of layout.boxes) {
      const label = box.selector;
      expect(box.left, label).toBeGreaterThanOrEqual(layout.hero.left - 1);
      expect(box.right, label).toBeLessThanOrEqual(layout.hero.right + 1);
      expect(box.top, label).toBeGreaterThanOrEqual(layout.hero.top - 1);
      expect(box.bottom, label).toBeLessThanOrEqual(layout.sheetTop + 0.5);
      expect(box.scrollWidth, label).toBeLessThanOrEqual(box.clientWidth + 1);
      expect(box.overflow, label).not.toMatch(/hidden|clip/);
      expect(box.lineClamp, label).not.toMatch(/[1-9]/);
      for (const line of box.textRects) {
        expect(line.left, label).toBeGreaterThanOrEqual(layout.hero.left - 1);
        expect(line.right, label).toBeLessThanOrEqual(layout.hero.right + 1);
        expect(line.top, label).toBeGreaterThanOrEqual(layout.hero.top - 1);
        expect(line.bottom, label).toBeLessThanOrEqual(layout.hero.bottom + 1);
      }
    }
    for (let index = 1; index < layout.boxes.length; index += 1) {
      expect(layout.boxes[index].top).toBeGreaterThanOrEqual(
        layout.boxes[index - 1].bottom - 0.5,
      );
    }
    expect(layout.ctaBottom).toBeLessThanOrEqual(layout.sheetTop);
    expect(layout.searchBottom).toBeLessThanOrEqual(layout.tabbarTop);
  });

  test('Discovery heart saves the story and shows pressed on its shelf card (T-NEW6)', async ({
    page,
  }) => {
    const discovery = todaysDiscovery();
    await page.goto('/');
    const heroHeart = page.locator('[data-discovery-favorite]');
    await expect(heroHeart).toBeVisible();
    await expect(heroHeart).toHaveAttribute(
      'data-discovery-favorite',
      discovery.id,
    );
    await expect(heroHeart).toHaveAttribute('aria-pressed', 'false');
    expect(
      (await heroHeart.getAttribute('class'))?.split(' '),
    ).toContain('shelf-card__fav');

    await heroHeart.click();
    await expect(heroHeart).toHaveAttribute('aria-pressed', 'true');
    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem('wonderbook.favorites.v1')),
      )
      .toContain(discovery.id);

    // Find the same story's own card through search and check its heart.
    const shelf = page.locator('[data-explore-shelf]');
    await shelf.getByRole('searchbox').fill(discovery.title);
    await expect(page.locator('[data-discovery-hero]')).toHaveCount(0);
    const card = shelf.locator(`[data-article-card="${discovery.id}"]`);
    await expect(card).toBeVisible();
    const cardHeart = card.locator(
      `[data-favorite-toggle="${discovery.id}"]`,
    );
    await expect(cardHeart).toHaveAttribute('aria-pressed', 'true');
    expect(
      (await cardHeart.getAttribute('class'))?.split(' '),
    ).toContain('shelf-card__fav');

    // Reloading keeps the shared heart saved on the hero and the card.
    await page.reload();
    await expect(page.locator('[data-discovery-favorite]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await shelf.getByRole('searchbox').fill(discovery.title);
    await expect(
      shelf.locator(`[data-article-card="${discovery.id}"] [data-favorite-toggle]`),
    ).toHaveAttribute('aria-pressed', 'true');

    // Bringing the hero back and tapping its heart again unsaves the story.
    await shelf
      .getByRole('button', { name: copy.explore.clearSearch })
      .click();
    await expect(page.locator('[data-discovery-hero]')).toBeVisible();
    await page.locator('[data-discovery-favorite]').click();
    await expect(page.locator('[data-discovery-favorite]')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem('wonderbook.favorites.v1')),
      )
      .not.toContain(discovery.id);
    await shelf.getByRole('searchbox').fill(discovery.title);
    await expect(
      shelf.locator(`[data-article-card="${discovery.id}"] [data-favorite-toggle]`),
    ).toHaveAttribute('aria-pressed', 'false');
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

  test('WonderBook name stays whole in the header at 360px with every text size (T-POLISH25)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone header width only');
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
      const name = page.locator('.wordmark__name');
      await expect(name).toHaveText(copy.app.name);
      const measured = await name.evaluate((node) => {
        const style = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        const star = document
          .querySelector('[data-trophies-trigger]')!
          .getBoundingClientRect();
        return {
          fontSize: style.fontSize,
          scrollWidth: node.scrollWidth,
          clientWidth: node.clientWidth,
          gap: star.left - box.right,
        };
      });
      // Below 390px the app name keeps its Regular 19px logo size.
      expect(measured.fontSize).toBe('19px');
      expect(measured.scrollWidth).toBeLessThanOrEqual(
        measured.clientWidth + 1,
      );
      expect(measured.gap).toBeGreaterThanOrEqual(5.5);
    }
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
    await expect(page.locator('.shelf__cats')).toBeVisible();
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
    await page.goto('/');
    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const homePlace = await page.evaluate(() => {
      window.scrollTo(0, 360);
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
    await expect(page.locator('.shelf__cats')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(homePlace);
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
      await expect(shelfPage.getByRole('searchbox')).toHaveCount(0);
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
      await expect(page.locator('.shelf__cats')).toBeVisible();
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
    const search = home.getByRole('searchbox');
    await search.fill('dinosaur');
    await expect(home.locator('[data-shelf-results]')).toHaveText(
      dinoResultsLabel,
    );
    await expect(
      home.locator('[data-article-card][data-category="dinosaurs"]'),
    ).toHaveCount(dinoCount);
    await search.fill('');
  });

  test('Picked for you waits for a first heart, skips Discovery, and tablet grid has three columns', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const discovery = todaysDiscovery();

    // A new kid sees the plain story grid, with no Picked for you row yet.
    await expect(shelf.locator('[data-picked-for-you]')).toHaveCount(0);
    await expect(shelf.locator('[data-article-card]')).toHaveCount(
      Math.min(24, FULL_STORIES.length),
    );
    await expect(shelf.locator('[data-show-more]')).toBeVisible();

    // Heart one story from the same shelf as Today's Discovery.
    const discoveryArticle = FULL_STORIES.find(
      (article) => article.id === discovery.id,
    )!;
    const heartStory = FULL_STORIES.find(
      (article) =>
        article.category === discoveryArticle.category &&
        article.id !== discovery.id,
    )!;
    expect(heartStory).toBeTruthy();
    await shelf
      .locator(`[data-favorite-toggle="${heartStory.id}"]`)
      .click();

    const trail = shelf.locator('[data-picked-for-you]');
    await expect(trail).toBeVisible();
    const cards = trail.locator('[data-trail-card]');
    await expect(cards).toHaveCount(3);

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
      const columnsOf = (selector: string) =>
        shelf.locator(selector).evaluate((node) => {
          const value = getComputedStyle(node).gridTemplateColumns;
          return value.split(' ').filter(Boolean).length;
        });
      expect(await columnsOf('.shelf__grid')).toBe(3);
      expect(await columnsOf('.shelf-trail__list')).toBe(3);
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
    const chips = home.locator('.shelf__cats .shelf-cat');
    const row = home.locator('.shelf__cats');

    // All 8 shelves plus All, each a 56px target. Phones keep one swipeable
    // row and tablets wrap into at most two rows with every chip on screen.
    await expect(chips).toHaveCount(9);
    const chipBoxes = await chips.evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        return {
          category: node.getAttribute('data-category'),
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        };
      }),
    );
    for (const box of chipBoxes) {
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.width).toBeGreaterThanOrEqual(56);
    }
    // T-CU1: every shelf chip has its own medallion icon, never shared.
    const chipIcons = await chips.evaluateAll((nodes) =>
      nodes.map((node) => node.querySelector('.shelf-cat__mark')?.innerHTML ?? ''),
    );
    expect(chipIcons.every((icon) => icon.length > 0)).toBe(true);
    expect(new Set(chipIcons).size).toBe(chipIcons.length);
    const pageTitle = (category: string) =>
      category === 'all'
        ? copy.explore.allStories
        : copy.explore.categories[category as keyof typeof copy.explore.categories];
    if (testInfo.project.name === 'phone') {
      expect(new Set(chipBoxes.map((box) => Math.round(box.y))).size).toBe(1);
      const measure = await row.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(measure.scrollWidth).toBeGreaterThan(measure.clientWidth);
      for (const box of chipBoxes) {
        const category = box.category!;
        await row.locator(`[data-category="${category}"]`).click();
        const opened = page.locator('[data-shelf-page]');
        await expect(opened).toBeVisible();
        await expect(opened.locator('[data-shelf-page-title]')).toHaveText(
          pageTitle(category),
        );
        await opened.locator('[data-shelf-back]').click();
        await expect(opened).toHaveCount(0);
        await expect(home).toBeVisible();
      }
      const favChip = home.locator('.shelf-fav-chip');
      await expect(favChip).toBeVisible();
      const favBox = (await favChip.boundingBox())!;
      expect(favBox.height).toBeGreaterThanOrEqual(56);
      expect(favBox.width).toBeGreaterThanOrEqual(56);
      await favChip.click();
      const favPage = page.locator('[data-shelf-page]');
      await expect(favPage).toBeVisible();
      await expect(favPage.locator('[data-shelf-page-title]')).toHaveText(
        copy.explore.favorites,
      );
      // A tab switch and return keeps My favorites open.
      await page.locator('.tabbar [data-tab="notebook"]').click();
      await expect(page.locator('[data-notebook]')).toBeVisible();
      await page.locator('.tabbar [data-tab="explore"]').click();
      await expect(favPage).toBeVisible();
      await expect(favPage.locator('[data-shelf-page-title]')).toHaveText(
        copy.explore.favorites,
      );
      await favPage.locator('[data-shelf-back]').click();
      await expect(favPage).toHaveCount(0);
      await expect(home).toBeVisible();
    } else {
      const rowCount = new Set(chipBoxes.map((box) => Math.round(box.y))).size;
      expect(rowCount).toBeLessThanOrEqual(2);
      const measure = await row.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(measure.scrollWidth).toBeLessThanOrEqual(measure.clientWidth + 1);
      for (const box of chipBoxes) {
        expect(box.x + box.width).toBeLessThanOrEqual(TABLET.width);
      }
      for (const box of chipBoxes) {
        const category = box.category!;
        await row.locator(`[data-category="${category}"]`).click();
        const opened = page.locator('[data-shelf-page]');
        await expect(opened).toBeVisible();
        await expect(opened.locator('[data-shelf-page-title]')).toHaveText(
          pageTitle(category),
        );
        await opened.locator('[data-shelf-back]').click();
        await expect(opened).toHaveCount(0);
        await expect(home).toBeVisible();
      }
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
        const chips = shelf.locator('.shelf-cat');
        await expect(chips).toHaveCount(SHELVES.length + 1);
        await page.evaluate(() => document.fonts?.ready);

        const expected = new Map<string, string>([
          ['all', copy.explore.allSubjects],
          ...SHELVES.map(
            (item) => [item.id, copy.explore.categories[item.labelKey]] as const,
          ),
        ]);
        const measured = await chips.evaluateAll((nodes) =>
          nodes.map((node) => {
            const label = node.querySelector<HTMLElement>(
              '.shelf-cat__label',
            )!;
            const count = node.querySelector<HTMLElement>(
              '.shelf-cat__count',
            )!;
            const box = node.getBoundingClientRect();
            const labelBox = label.getBoundingClientRect();
            const countBox = count.getBoundingClientRect();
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
              labelClipped: label.scrollWidth > label.clientWidth + 1,
              labelInside:
                labelBox.left >= box.left - 0.5 &&
                labelBox.right <= box.right + 0.5 &&
                countBox.left >= box.left - 0.5 &&
                countBox.right <= box.right + 0.5 &&
                countBox.bottom <= box.bottom + 0.5,
            };
          }),
        );

        for (const chip of measured) {
          expect(chip.text, chip.category).toBe(expected.get(chip.category));
          expect(chip.width, chip.category).toBeGreaterThanOrEqual(56);
          expect(chip.height, chip.category).toBeGreaterThanOrEqual(56);
          expect(chip.labelClipped, chip.category).toBe(false);
          expect(chip.labelInside, chip.category).toBe(true);
          if (width >= 900) {
            expect(chip.lines, chip.category).toBeGreaterThanOrEqual(1);
            expect(chip.lines, chip.category).toBeLessThanOrEqual(2);
          } else {
            expect(chip.lines, chip.category).toBe(1);
          }
        }

        // Every tile on one grid row shares the same height.
        const rows = new Map<number, typeof measured>();
        for (const chip of measured) {
          const top = Math.round(chip.y);
          rows.set(top, [...(rows.get(top) ?? []), chip]);
        }
        for (const row of rows.values()) {
          const heights = row.map((chip) => chip.height);
          expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(
            1,
          );
        }

        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        ).toBeLessThanOrEqual(1);

        if (width >= 900) {
          expect(rows.size).toBeGreaterThanOrEqual(1);
          expect(measured.some((chip) => chip.lines === 2)).toBe(true);
          const rowOverflow = await shelf
            .locator('.shelf__cats')
            .evaluate(
              (node) => node.scrollWidth - node.clientWidth,
            );
          expect(rowOverflow).toBeLessThanOrEqual(1);
        } else {
          expect(rows.size).toBe(1);
        }
      });
    }
  }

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
      expect(shelf.icon.length).toBeGreaterThan(0);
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
    expect(new Set(SHELVES.map((shelf) => shelf.icon)).size).toBe(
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

      // Four 56px shelf chips share one sideways-scrolling row, All first.
      const chips = shelf.locator('.shelf-cat');
      await expect(chips).toHaveCount(EXPLORE_CATEGORIES.length + 1);
      await expect(chips.first()).toHaveAttribute('data-category', 'all');
      const boxes = [];
      for (const chip of await chips.all()) {
        boxes.push((await chip.boundingBox())!);
      }
      for (const box of boxes) {
        expect(box.height).toBeGreaterThanOrEqual(56);
        expect(box.height).toBeLessThanOrEqual(60);
        expect(Math.abs(box.y - boxes[0].y)).toBeLessThan(1);
      }
      for (let index = 1; index < boxes.length; index += 1) {
        expect(boxes[index].x).toBeGreaterThan(boxes[index - 1].x);
      }
      const cats = await shelf.locator('.shelf__cats').evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(cats.scrollWidth).toBeGreaterThan(cats.clientWidth);

      // My favorites is the chip right after All in the same shelf row.
      const fav = (await shelf.locator('.shelf__fav-filter').boundingBox())!;
      expect(fav.height).toBeGreaterThanOrEqual(56);
      expect(fav.height).toBeLessThanOrEqual(60);
      expect(Math.abs(fav.y - boxes[0].y)).toBeLessThan(1);
      expect(fav.x).toBeGreaterThanOrEqual(boxes[0].x + boxes[0].width);
      expect(fav.x + fav.width).toBeLessThanOrEqual(boxes[1].x);

      // Surprise me sits to the right of the search box in the same row.
      const search = (await shelf.locator('.shelf__search').boundingBox())!;
      const surprise = (await shelf
        .locator('[data-surprise-me]')
        .boundingBox())!;
      expect(Math.abs(surprise.y - search.y)).toBeLessThan(1);
      expect(surprise.x).toBeGreaterThanOrEqual(search.x + search.width);
      expect(search.height).toBeGreaterThanOrEqual(56);
      expect(surprise.height).toBeGreaterThanOrEqual(56);

      const tabbar = (await page.locator('.tabbar').boundingBox())!;
      const cta = (await page
        .locator('.discovery-hero__cta')
        .boundingBox())!;
      // T-NEW6: Today's Discovery shows Read story and the white sheet's
      // search row above the bottom bar at both phone sizes.
      expect(cta.y + cta.height).toBeLessThanOrEqual(tabbar.y);
      expect(search.y + search.height).toBeLessThanOrEqual(tabbar.y);
      expect(surprise.y + surprise.height).toBeLessThanOrEqual(tabbar.y);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    };

    await measureRow(360, 740);
    await measureRow(390, 844);
  });

  test('rotates Today\'s Discovery by local date from bundled stories', async ({
    page,
  }) => {
    // Pure date math: same local day is stable, the next local day advances
    // by one, and a full cycle visits every bundled pick without repeats.
    const morning = new Date(2026, 0, 1, 0, 30);
    const lateNight = new Date(2026, 0, 1, 23, 30);
    const nextMorning = new Date(2026, 0, 2, 0, 30);
    expect(todaysDiscovery(morning)).toBe(todaysDiscovery(lateNight));
    const first = todaysDiscovery(morning);
    const second = todaysDiscovery(nextMorning);
    expect(second).not.toBe(first);

    const firstIndex = DISCOVERY_ROTATION.indexOf(first);
    expect(DISCOVERY_ROTATION.indexOf(second)).toBe(
      (firstIndex + 1) % DISCOVERY_ROTATION.length,
    );

    const bundledIds = new Set(
      FULL_STORIES.map((article) => article.id),
    );
    expect(DISCOVERY_ROTATION).toHaveLength(bundledIds.size);
    const seen = new Set<string>();
    for (let day = 0; day < DISCOVERY_ROTATION.length; day++) {
      const pick = todaysDiscovery(new Date(2026, 0, 1 + day, 12));
      expect(bundledIds.has(pick.id)).toBe(true);
      const pickStory = FULL_STORIES.find((article) => article.id === pick.id)!;
      expect(pickStory.facts.length).toBeGreaterThanOrEqual(3);
      expect(JSON.stringify(pick)).not.toContain('—');
      seen.add(pick.id);
    }
    expect(seen.size).toBe(DISCOVERY_ROTATION.length);

    // T-CU1b: one shelf at a time in turn, never the same shelf on two days
    // in a row while more than one shelf still has stories in that round.
    const categoryOf = new Map(
      FULL_STORIES.map((article) => [article.id, article.category]),
    );
    const rotationShelves = DISCOVERY_ROTATION.map(
      (pick) => categoryOf.get(pick.id)!,
    );
    expect(new Set(rotationShelves.slice(0, 4)).size).toBe(4);
    for (let index = 0; index < rotationShelves.length; index += 1) {
      const remaining =
        index === rotationShelves.length - 1
          ? new Set(rotationShelves)
          : new Set(rotationShelves.slice(index + 1));
      if (remaining.size <= 1) continue;
      const next = rotationShelves[(index + 1) % rotationShelves.length];
      expect(next, `day ${index + 1} after ${rotationShelves[index]}`).not.toBe(
        rotationShelves[index],
      );
    }

    // Shelves of very different sizes are spread out, also over the last days.
    const uneven = Object.entries({ a: 21, b: 17, c: 16, d: 15, e: 40 }).flatMap(
      ([category, count]) =>
        Array.from({ length: count }, (_, index) => ({ category, index })),
    );
    const spread = spreadShelves(uneven);
    expect(new Set(spread).size).toBe(uneven.length);
    spread.forEach((story, index) => {
      expect(story.category, `spread day ${index + 1}`).not.toBe(
        spread[(index + 1) % spread.length].category,
      );
    });
    expect(spreadShelves(uneven.slice(0, 3))).toHaveLength(3);
    expect(spreadShelves([])).toEqual([]);

    // The banner and the overlay both show today's pick, and Back closes it.
    const discovery = todaysDiscovery();
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    await expect(
      hero.getByRole('heading', { level: 2, name: discovery.title }),
    ).toBeVisible();
    await expect(hero).toContainText(discovery.hook);
    const heroPhoto = hero.getByRole('img', { name: discovery.photoAlt });
    await expect(heroPhoto).toBeVisible();
    const expectedPath = discovery.photoSrc.replace(/^\.?\//, '');
    expect(await heroPhoto.getAttribute('src')).toContain(expectedPath);

    await hero.getByRole('button', { name: copy.discovery.cta }).click();
    const dialog = page.getByRole('dialog', { name: discovery.title });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.locator(`[data-reader-photo="${discovery.id}"]`),
    ).toBeVisible();
    const discoveryArticle = FULL_STORIES.find(
      (article) => article.id === discovery.id,
    )!;
    await expectReaderBody(dialog, discoveryArticle.body);
    await expect(dialog).toContainText(
      factsWithoutSizeRepeats(discoveryArticle)[0],
    );

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(
      hero.getByRole('heading', { level: 2, name: discovery.title }),
    ).toBeVisible();
  });

  test('Today\'s Discovery opens the full reader and counts toward shelves', async ({
    page,
  }) => {
    const discovery = todaysDiscovery();
    const article = FULL_STORIES.find(
      (item) => item.id === discovery.id,
    )!;
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const allProgress = shelf.locator('[data-shelf-read-progress="all"]');
    const shelfProgress = shelf.locator(
      `[data-shelf-read-progress="${article.category}"]`,
    );
    const shelfTotal = FULL_STORIES.filter(
      (item) => item.category === article.category,
    ).length;
    await expect(allProgress).toHaveText(`${FULL_STORIES.length} stories`);
    await expect(shelfProgress).toHaveText(`${shelfTotal} stories`);

    const trigger = page.getByRole('button', { name: copy.discovery.cta });
    await trigger.click();
    const reader = page.getByRole('dialog', { name: discovery.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-read-it]')).toBeVisible();

    await reader.locator('[data-read-it]').click();
    await expect(reader.locator('[data-read-it-done]')).toBeVisible();

    await reader.locator('[data-reader-back]').click();
    await expect(reader).toBeHidden();
    await expect(allProgress).toHaveText(
      `1 of ${FULL_STORIES.length}`,
    );
    await expect(shelfProgress).toHaveText(`1 of ${shelfTotal}`);

    // Reopen from Today's Discovery and close it with Android/browser Back.
    await trigger.click();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('Today\'s Discovery photo, title and hook open the story once and Back closes it', async ({
    page,
  }) => {
    const discovery = todaysDiscovery();
    await page.goto('/');
    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();

    for (const selector of [
      '[data-discovery-photo]',
      '[data-discovery-title]',
      '[data-discovery-hook]',
    ]) {
      await hero.locator(selector).click();
      const dialog = page.getByRole('dialog', { name: discovery.title });
      await expect(dialog).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await expect(
        dialog.locator(`[data-reader-photo="${discovery.id}"]`),
      ).toBeVisible();
      await page.goBack();
      await expect(dialog).toBeHidden();
      await expect(hero).toBeVisible();
    }

    // The one real button for keyboard and screen readers still opens once.
    await hero.getByRole('button', { name: copy.discovery.cta }).click();
    const dialog = page.getByRole('dialog', { name: discovery.title });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(hero).toBeVisible();
  });

  test('refreshes Today\'s Discovery when returning after local midnight', async ({
    page,
  }) => {
    const beforeMidnight = new Date(2026, 0, 1, 23, 59, 30);
    const first = todaysDiscovery(beforeMidnight);
    const second = todaysDiscovery(new Date(2026, 0, 2, 0, 0, 30));
    expect(second.id).not.toBe(first.id);

    await page.clock.install({ time: beforeMidnight.getTime() });
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    const heading = hero.getByRole('heading', { level: 2 });
    await expect(heading).toHaveText(first.title);
    await expect(
      hero.getByRole('img', { name: first.photoAlt }),
    ).toBeVisible();

    // Simulate a phone locked overnight: hidden at midnight, visible next day.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.fastForward(60_000);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await expect(heading).toHaveText(second.title);
    await expect(hero).toContainText(second.hook);
    await expect(
      hero.getByRole('img', { name: second.photoAlt }),
    ).toBeVisible();

    await hero.getByRole('button', { name: copy.discovery.cta }).click();
    const dialog = page.getByRole('dialog', { name: second.title });
    await expect(
      dialog.locator(`[data-reader-photo="${second.id}"]`),
    ).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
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

  test('explore shelf searches, filters, reads a story and keeps favorites', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();

    const cards = shelf.locator('[data-article-card]');
    await showAllCards(shelf);
    await expect(cards).toHaveCount(FULL_STORIES.length);

    // Every card leads with its own bundled real photo, never a remote URL.
    const plates = await cards.evaluateAll((nodes) =>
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
    const firstPlate = shelf.locator(
      '[data-article-card="blue-whale"] [data-article-photo]',
    );
    await expect(firstPlate).toBeVisible();
    const plateBox = await firstPlate.boundingBox();
    const firstCardBox = await shelf
      .locator('[data-article-card="blue-whale"]')
      .boundingBox();
    expect(plateBox).not.toBeNull();
    expect(firstCardBox).not.toBeNull();
    expect(plateBox!.width / plateBox!.height).toBeLessThanOrEqual(4 / 3 + 0.02);
    expect(Math.abs(plateBox!.width - firstCardBox!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(plateBox!.height - firstCardBox!.height)).toBeLessThanOrEqual(1);

    // Every subject tile plus "All" is a 56px+ kid target.
    const tiles = shelf.locator('.shelf-cat');
    await expect(tiles).toHaveCount(EXPLORE_CATEGORIES.length + 1);
    for (const tile of await tiles.all()) {
      const box = await tile.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // T-POLISH8a: both layouts keep the tiles in one row with All first;
    // tablets fit them all, phones scroll sideways.
    const firstTile = await shelf
      .locator('.shelf-cat[data-category="all"]')
      .boundingBox();
    const lastTile = await shelf
      .locator('.shelf-cat[data-category="dinosaurs"]')
      .boundingBox();
    expect(firstTile).not.toBeNull();
    expect(lastTile).not.toBeNull();
    expect(Math.abs(lastTile!.y - firstTile!.y)).toBeLessThan(4);
    expect(lastTile!.x).toBeGreaterThan(firstTile!.x);
    const catsRow = await shelf.locator('.shelf__cats').evaluate((node) => ({
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));

    if (testInfo.project.name === 'tablet') {
      expect(lastTile!.x + lastTile!.width).toBeLessThanOrEqual(
        TABLET.width,
      );
      expect(catsRow.scrollWidth).toBeLessThanOrEqual(catsRow.clientWidth + 1);
    } else {
      expect(catsRow.scrollWidth).toBeGreaterThan(catsRow.clientWidth);
    }

    // Search narrows the shelf and can come up empty without breaking.
    const search = shelf.getByRole('searchbox');
    await expect(search).toHaveAttribute(
      'placeholder',
      copy.explore.searchPlaceholder,
    );

    await search.fill('baleen');
    await expectOnlyRealMatches(cards, 'baleen');
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();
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
    await showAllCards(shelf);
    await expect(cards).toHaveCount(FULL_STORIES.length);
    if (testInfo.project.name === 'phone') {
      await expect(shelf.locator('[data-shelf-results]')).toBeHidden();
    } else {
      await expect(shelf.locator('[data-shelf-results]')).toBeVisible();
    }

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
    // Quick Facts are calm flat callouts, never 3D tappable buttons.
    const factStyle = await dialog
      .locator('.story__fact')
      .first()
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return { shadow: style.boxShadow, borderLeft: style.borderLeftWidth };
      });
    expect(factStyle.shadow).toBe('none');
    expect(parseFloat(factStyle.borderLeft)).toBeGreaterThanOrEqual(2);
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
    await expect(reloadedShelf.locator('.shelf__fav-count')).toHaveText('1');
    await expect(
      reloadedShelf.locator(
        '[data-article-card="saturn-rings"] [data-favorite-toggle]',
      ),
    ).toHaveAttribute('aria-pressed', 'true');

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

  test('Explore starts with Blue Whale, round-robins shelves and holds order after a read (T-KID1)', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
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

    const shelf = page.locator('[data-explore-shelf]');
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

  test('My favorites chip stays last on phones until a start with a saved heart (T-KID1)', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    const rowIds = (scope: Locator) =>
      scope
        .locator('.shelf__cats .shelf-cat, .shelf__cats .shelf__fav-filter')
        .evaluateAll((nodes) =>
          nodes.map(
            (node) => node.getAttribute('data-category') ?? 'favorites',
          ),
        );

    const shelf = page.locator('[data-explore-shelf]');
    if (testInfo.project.name === 'phone') {
      expect(await rowIds(shelf)).toEqual([
        'all',
        ...EXPLORE_CATEGORIES,
        'favorites',
      ]);
      // Saving a first heart keeps the same row for this app start.
      await shelf.locator('[data-favorite-toggle="blue-whale"]').click();
      expect(await rowIds(shelf)).toEqual([
        'all',
        ...EXPLORE_CATEGORIES,
        'favorites',
      ]);
      // The next app start puts My favorites right after All.
      await reloadSettled(page);
      const reloaded = page.locator('[data-explore-shelf]');
      expect(await rowIds(reloaded)).toEqual([
        'all',
        'favorites',
        ...EXPLORE_CATEGORIES,
      ]);
      const allBox = (await reloaded
        .locator('.shelf__cats [data-category="all"]')
        .boundingBox())!;
      const favBox = (await reloaded
        .locator('.shelf__cats .shelf__fav-filter')
        .boundingBox())!;
      const animalsBox = (await reloaded
        .locator('.shelf__cats [data-category="animals"]')
        .boundingBox())!;
      expect(Math.abs(favBox.y - allBox.y)).toBeLessThanOrEqual(1);
      expect(favBox.x).toBeGreaterThanOrEqual(allBox.x + allBox.width);
      expect(favBox.x + favBox.width).toBeLessThanOrEqual(animalsBox.x);
    } else {
      // Tablets keep My favorites beside search, not in the shelf row.
      expect(await rowIds(shelf)).toEqual(['all', ...EXPLORE_CATEGORIES]);
      await expect(
        shelf.locator('.shelf__search-row .shelf__fav-filter'),
      ).toHaveCount(1);
      await shelf.locator('[data-favorite-toggle="blue-whale"]').click();
      await reloadSettled(page);
      const reloaded = page.locator('[data-explore-shelf]');
      await expect(
        reloaded.locator('.shelf__search-row .shelf__fav-filter'),
      ).toHaveCount(1);
      await expect(
        reloaded.locator('.shelf__search-row .shelf__fav-count'),
      ).toHaveText('1');
    }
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

    // A big card on a sharp phone screen loads the 800px photo. An older or
    // simpler screen gets the small 400x267 one.
    const firstPhoto = shelf.locator('[data-article-photo]').first();
    await expect
      .poll(() => firstPhoto.evaluate((node) => (node as HTMLImageElement).currentSrc))
      .toMatch(
        (page.viewportSize()?.width ?? 0) < 900
          ? /articles\/[a-z0-9-]+(?<!-thumb)\.webp$/
          : thumbSrc,
      );

    // Every story card names its small 400x267 thumbnail as its plain photo.
    await showAllCards(shelf);
    const cardSrcs = await shelf
      .locator('[data-article-card] [data-article-photo]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('src') ?? ''));
    expect(cardSrcs).toHaveLength(FULL_STORIES.length);
    for (const src of cardSrcs) {
      expect(src).toMatch(thumbSrc);
      expect(src.endsWith('-thumb.webp')).toBe(true);
    }

    // Picked for you cards use the small thumbnails too.
    const trailPhotos = shelf.locator('[data-picked-for-you] [data-trail-photo]');
    await expect(trailPhotos).toHaveCount(3);
    for (const photo of await trailPhotos.all()) {
      expect(await photo.getAttribute('src')).toMatch(thumbSrc);
    }

    // Search result cards use the small thumbnails.
    const search = shelf.getByRole('searchbox');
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

  test('search matches word starts and only reads the active reading level', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = shelf.getByRole('searchbox');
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
    await shelf.getByRole('searchbox').fill('performs');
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
    const search = shelf.getByRole('searchbox');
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
    await expect(empty.locator('[data-shelf-empty-surprise]')).toBeVisible();
  });

  test('ranked search puts the best match first and knows shelf starts and extra words', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = shelf.getByRole('searchbox');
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
    let search = shelf.getByRole('searchbox');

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
    search = shelf.getByRole('searchbox');
    const cards = shelf.locator('[data-article-card]');
    await search.fill('whale');
    await expectOnlyRealMatches(cards, 'whale', 'scholar');
    for (const id of ['blue-whale', 'narwhal', 'megalodon', 'giant-squid', 'dolphins']) {
      await expect(shelf.locator(`[data-article-card="${id}"]`)).toBeVisible();
    }

    // Search stays on the Explore home part, where it looks in every story.
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
  });

  test('favorites use the same heart on cards, filter and reader', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const cardHeart = shelf.locator(
      '[data-favorite-toggle="blue-whale"] svg',
    );
    const filterHeart = shelf.locator('.shelf__fav-filter svg');
    await expect(cardHeart).toBeVisible();
    await expect(filterHeart).toBeVisible();
    const pathMarkup = (locator: typeof cardHeart) =>
      locator.evaluate((node) => node.innerHTML);
    expect(await pathMarkup(filterHeart)).toBe(await pathMarkup(cardHeart));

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
    await expect(favorites).toBeVisible();
    await expect(surprise).toBeVisible();
    await expect(surprise).toHaveText(copy.explore.surpriseMe);
    expect(copy.explore.surpriseMe).not.toContain('—');

    // Both are chunky 56px+ kid targets in their phone or tablet slots.
    const favBox = await favorites.boundingBox();
    const surpriseBox = await surprise.boundingBox();
    expect(favBox).not.toBeNull();
    expect(surpriseBox).not.toBeNull();
    for (const box of [favBox!, surpriseBox!]) {
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
    }
    if (testInfo.project.name === 'tablet') {
      const barBox = await shelf.locator('.shelf__search-row').boundingBox();
      expect(barBox).not.toBeNull();
      for (const box of [favBox!, surpriseBox!]) {
        expect(box.x).toBeGreaterThanOrEqual(barBox!.x - 1);
        expect(box.x + box.width).toBeLessThanOrEqual(
          barBox!.x + barBox!.width + 1,
        );
      }
      expect(favBox!.x + favBox!.width).toBeLessThanOrEqual(surpriseBox!.x + 1);
    } else {
      const searchBox = (await shelf.locator('.shelf__search').boundingBox())!;
      const allBox = (await shelf
        .locator('.shelf__cats [data-category="all"]')
        .boundingBox())!;
      expect(Math.abs(surpriseBox!.y - searchBox.y)).toBeLessThan(1);
      expect(surpriseBox!.x).toBeGreaterThanOrEqual(
        searchBox.x + searchBox.width,
      );
      expect(Math.abs(favBox!.y - allBox.y)).toBeLessThan(1);
      expect(favBox!.x).toBeGreaterThanOrEqual(allBox.x + allBox.width);
    }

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
    await expect(favoritesButton).toBeVisible();
    await expect(surprise).toBeVisible();
    await expect(surprise).toHaveText(copy.explore.surpriseMe);
    expect(copy.explore.surpriseMe).not.toContain('—');

    // Both are chunky 56px+ kid targets in their phone or tablet slots.
    const favBox = await favoritesButton.boundingBox();
    const surpriseBox = await surprise.boundingBox();
    expect(favBox).not.toBeNull();
    expect(surpriseBox).not.toBeNull();
    for (const box of [favBox!, surpriseBox!]) {
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
    }
    if (testInfo.project.name === 'tablet') {
      const barBox = await home.locator('.shelf__search-row').boundingBox();
      expect(barBox).not.toBeNull();
      for (const box of [favBox!, surpriseBox!]) {
        expect(box.x).toBeGreaterThanOrEqual(barBox!.x - 1);
        expect(box.x + box.width).toBeLessThanOrEqual(
          barBox!.x + barBox!.width + 1,
        );
      }
      expect(favBox!.x + favBox!.width).toBeLessThanOrEqual(surpriseBox!.x + 1);
    } else {
      const searchBox = (await home.locator('.shelf__search').boundingBox())!;
      const allBox = (await home
        .locator('.shelf__cats [data-category="all"]')
        .boundingBox())!;
      expect(Math.abs(surpriseBox!.y - searchBox.y)).toBeLessThan(1);
      expect(surpriseBox!.x).toBeGreaterThanOrEqual(
        searchBox.x + searchBox.width,
      );
      expect(Math.abs(favBox!.y - allBox.y)).toBeLessThan(1);
      expect(favBox!.x).toBeGreaterThanOrEqual(allBox.x + allBox.width);
    }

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

    const shelf = page.locator('[data-explore-shelf]');
    await shelf.locator('[data-favorite-toggle="blue-whale"]').click();
    await shelf.locator('[data-favorite-toggle="saturn-rings"]').click();

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.favorites.v1') ?? '[]'),
    );
    expect(stored).toEqual(['pack-only-story', 'blue-whale']);

    // After a cold start the shown favorites still skip the unknown story.
    await reloadSettled(page);
    await expect(
      shelf.locator('[data-favorite-toggle="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      shelf.locator('[data-favorite-toggle="saturn-rings"]'),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  test('reader uses the grown-up level, grows type, then Back closes', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;

    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();

    let dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();

    // T-READER1a: the reader is a real full page, not a dimmed pop-up. It
    // sits below the slim header with no backdrop or sheet rounding and no
    // top-right X: a pinned solid bar above a separate scrolling body.
    await expect(dialog).toHaveAttribute('data-modal-variant', 'page');
    const overlayChrome = await dialog.evaluate((panel) => {
      const style = getComputedStyle(panel.parentElement!);
      return {
        background: style.backgroundColor,
        backdropFilter: style.backdropFilter,
      };
    });
    expect(overlayChrome.background).toBe('rgba(0, 0, 0, 0)');
    expect(overlayChrome.backdropFilter).toBe('none');

    const topbarBox = (await page.locator('.topbar').boundingBox())!;
    const viewport = page.viewportSize()!;
    const sheetBox = await dialog.boundingBox();
    expect(sheetBox).not.toBeNull();
    expect(
      await dialog.evaluate((node) => getComputedStyle(node).borderRadius),
    ).toBe('0px');
    expect(sheetBox!.y).toBeGreaterThanOrEqual(
      topbarBox.y + topbarBox.height - 1,
    );
    expect(sheetBox!.y).toBeLessThanOrEqual(
      topbarBox.y + topbarBox.height + 1,
    );
    expect(sheetBox!.y + sheetBox!.height).toBeGreaterThanOrEqual(
      viewport.height - 1,
    );
    if (testInfo.project.name === 'phone') {
      expect(sheetBox!.x).toBeLessThanOrEqual(1);
      expect(sheetBox!.width).toBeGreaterThanOrEqual(PHONE.width - 1);
    } else {
      // Tablet: fills the content area beside the left navigation rail.
      const railBox = (await page.locator('.tabbar').boundingBox())!;
      expect(sheetBox!.x).toBeGreaterThanOrEqual(
        railBox.x + railBox.width - 1,
      );
      expect(sheetBox!.x).toBeLessThanOrEqual(
        railBox.x + railBox.width + 1,
      );
      expect(sheetBox!.width).toBeGreaterThanOrEqual(
        TABLET.width - 148 - 1,
      );
    }
    const modalBar = dialog.locator('[data-modal-bar]');
    const modalBody = dialog.locator('[data-modal-body]');
    const barChrome = await modalBar.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        background: style.backgroundColor,
        borderBottomWidth: style.borderBottomWidth,
        borderBottomStyle: style.borderBottomStyle,
      };
    });
    // Polls, because a bar redraw tints it for a moment.
    await expect(modalBar).toHaveCSS(
      'background-color',
      await computedToken(page, '--surface-card'),
    );
    expect(barChrome.borderBottomWidth).toBe('1px');
    expect(barChrome.borderBottomStyle).toBe('solid');
    const modalBarBox = await modalBar.boundingBox();
    const modalBodyBox = await modalBody.boundingBox();
    expect(modalBarBox).not.toBeNull();
    expect(modalBodyBox).not.toBeNull();
    expect(modalBarBox!.y + modalBarBox!.height).toBeLessThanOrEqual(
      modalBodyBox!.y + 1,
    );

    // T-POLISH12: the reader opens on the story's whole photo in its own 3:2
    // shape (no crop), capped at 45% of the screen height and centered.
    const hero = dialog.locator('[data-reader-photo="blue-whale"]');
    await expect(hero).toBeVisible();
    const heroInfo = await hero.evaluate((node) => {
      const img = node as HTMLImageElement;
      const box = img.getBoundingClientRect();
      const frame = img.closest('.reader__hero')!.getBoundingClientRect();
      return {
        loaded: img.complete && img.naturalWidth > 0,
        src: img.currentSrc,
        width: box.width,
        height: box.height,
        center: box.x + box.width / 2,
        frameCenter: frame.x + frame.width / 2,
        frameWidth: frame.width,
        naturalRatio: img.naturalWidth / img.naturalHeight,
        shownRatio: box.width / box.height,
        fitted: getComputedStyle(img).objectFit,
        viewportHeight: window.innerHeight,
      };
    });
    expect(heroInfo.loaded).toBe(true);
    expect(heroInfo.src).toContain('media/articles/blue-whale.webp');
    expect(heroInfo.fitted).toBe('contain');
    expect(
      Math.abs(heroInfo.shownRatio - heroInfo.naturalRatio) /
        heroInfo.naturalRatio,
    ).toBeLessThanOrEqual(0.02);
    expect(heroInfo.height).toBeLessThanOrEqual(
      heroInfo.viewportHeight * 0.45 + 1,
    );
    expect(heroInfo.width).toBeLessThanOrEqual(sheetBox!.width - 2);
    expect(heroInfo.width).toBeLessThanOrEqual(
      heroInfo.viewportHeight * 0.45 * 1.5 + 2,
    );
    expect(Math.abs(heroInfo.center - heroInfo.frameCenter)).toBeLessThanOrEqual(
      1,
    );
    expect(heroInfo.frameWidth).toBeLessThanOrEqual(heroInfo.width + 4);

    // The reader hero describes what the photo shows for screen readers, and
    // every Starter story ships a real description instead of an empty alt.
    await expect(hero).toHaveAttribute('alt', whale.photoAlt!);
    for (const article of FULL_STORIES) {
      expect(article.photoAlt?.trim().length ?? 0).toBeGreaterThan(12);
      expect(article.photoAlt).not.toContain('—');
    }

    const heroBox = await hero.boundingBox();
    const titleBox = await dialog
      .locator('#article-reader-title')
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(heroBox!.y).toBeLessThan(titleBox!.y);

    // The reader bar leads with one Back button on the left and keeps a
    // favorite heart plus a compact Aa size toggle on the right, above the photo.
    const bar = dialog.locator('.reader__bar');
    await expect(bar).toBeVisible();
    const back = bar.locator('[data-reader-back]');
    const heart = bar.locator('[data-reader-favorite]');
    const sizeToggle = bar.locator('[data-reader-size-toggle]');
    await expect(back).toBeVisible();
    await expect(back).toHaveText(copy.explore.readerBack);
    await expect(heart).toBeVisible();
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await expect(sizeToggle).toBeVisible();
    await expect(sizeToggle).toHaveAttribute('aria-expanded', 'false');
    // The old 3-button A-/Size/A+ bar is gone until the Aa toggle is tapped.
    await expect(dialog.locator('[data-reader-size-pop]')).toHaveCount(0);
    await expect(dialog.locator('[data-reader-font]')).toHaveCount(0);

    // One way out: Back on the left; the top-right X and bottom close are gone.
    await expect(dialog.locator('[data-overlay-close]')).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: copy.explore.readerClose }),
    ).toHaveCount(0);

    const barBox = await bar.boundingBox();
    expect(barBox).not.toBeNull();
    expect(barBox!.y).toBeLessThan(heroBox!.y);

    // Back on the left, then heart and Aa: all 56px kid targets on one row.
    const backBox = await back.boundingBox();
    const heartBox = await heart.boundingBox();
    const sizeToggleBox = await sizeToggle.boundingBox();
    expect(backBox).not.toBeNull();
    expect(heartBox).not.toBeNull();
    expect(sizeToggleBox).not.toBeNull();
    expect(backBox!.x).toBeLessThan(heartBox!.x);
    expect(heartBox!.x).toBeLessThan(sizeToggleBox!.x);
    for (const box of [backBox!, heartBox!, sizeToggleBox!]) {
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.y + box.height).toBeLessThanOrEqual(barBox!.y + barBox!.height + 1);
    }
    expect(backBox!.x + backBox!.width).toBeLessThanOrEqual(heartBox!.x + 1);
    expect(heartBox!.x + heartBox!.width).toBeLessThanOrEqual(
      sizeToggleBox!.x + 1,
    );

    // No tool row between the hook and the story: the text starts right after.
    const hookBox = await dialog.locator('.reader__hook').boundingBox();
    const bodyBox = await dialog.locator('[data-reader-body]').boundingBox();
    expect(hookBox).not.toBeNull();
    expect(bodyBox).not.toBeNull();
    expect(bodyBox!.y - (hookBox!.y + hookBox!.height)).toBeLessThan(24);
    expect(dialog.locator('.reader__tools')).toHaveCount(0);

    // On a 390x844 phone the whole 3:2 photo is taller than the old strip, so
    // the story title stays in the first half and the body in the first
    // two-thirds of the page.
    if (testInfo.project.name === 'phone') {
      const panelBox = await dialog.boundingBox();
      expect(panelBox).not.toBeNull();
      expect(bodyBox!.y - panelBox!.y).toBeLessThan(panelBox!.height * 0.65);
      const titleBox = await dialog
        .locator('#article-reader-title')
        .boundingBox();
      expect(titleBox).not.toBeNull();
      expect(titleBox!.y - panelBox!.y).toBeLessThan(panelBox!.height * 0.55);
    }

    // No per-story Explorer / Scholar row: the grown-up's level decides, so
    // the title and hook sit higher on a phone screen.
    await expect(dialog.locator('[data-reader-level]')).toHaveCount(0);
    await expect(dialog.locator('.reader__levels')).toHaveCount(0);

    // Explorer text is the default because that is the grown-up's level.
    const body = dialog.locator('[data-reader-body]');
    await expectReaderBody(dialog, whale.body);
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );

    // Compact Aa popover: one tap opens the size group with both 56px targets.
    await sizeToggle.click();
    await expect(sizeToggle).toHaveAttribute('aria-expanded', 'true');
    const pop = dialog.locator('[data-reader-size-pop]');
    await expect(pop).toBeVisible();
    await expect(
      dialog.getByRole('group', { name: copy.explore.readerTextLabel }),
    ).toBeVisible();
    const popBox = await pop.boundingBox();
    expect(popBox).not.toBeNull();
    expect(popBox!.width).toBeLessThanOrEqual(sheetBox!.width);
    await expect(dialog.locator('[data-reader-font-value]')).toHaveText(
      'Size 2 of 4',
    );
    for (const size of ['smaller', 'larger'] as const) {
      const box = await dialog
        .locator(`[data-reader-font="${size}"]`)
        .boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // Escape closes only the popover, not the story.
    await dialog.locator('[data-modal-bar]').click({ position: { x: 1, y: 1 } });
    await expect(pop).toHaveCount(0);
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await sizeToggle.focus();
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(sizeToggle).toBeFocused();

    // A+ scales the story text; A− steps it back down below the baseline.
    const fontSize = () =>
      body.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    const baseSize = await fontSize();

    await sizeToggle.click();
    await dialog.locator('[data-reader-font="larger"]').click();
    await expect(dialog.locator('[data-reader-font-value]')).toHaveText(
      'Size 3 of 4',
    );
    expect(await fontSize()).toBeGreaterThan(baseSize);

    await dialog.locator('[data-reader-font="smaller"]').click();
    await dialog.locator('[data-reader-font="smaller"]').click();
    await expect(dialog.locator('[data-reader-font-value]')).toHaveText(
      'Size 1 of 4',
    );
    expect(await fontSize()).toBeLessThan(baseSize);

    // Heart saves the story to favorites and the card heart follows along; a
    // tap outside the popover closes it without touching the story.
    await expect(pop).toBeVisible();
    await heart.click();
    await expect(pop).toHaveCount(0);
    await expect(sizeToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(heart).toHaveAttribute('aria-pressed', 'true');
    await expect(
      shelf.locator('[data-favorite-toggle="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await expect(
      shelf.locator('[data-favorite-toggle="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'false');

    // Android / browser Back closes the reader instead of leaving the app.
    await page.goBack();
    await expect(dialog).toBeHidden();

    // The kid's text size is local-only and survives reopening, while the
    // story text still follows the grown-up's level.
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, whale.body);
    expect(
      await dialog
        .locator('[data-reader-body]')
        .evaluate((node) => parseFloat(getComputedStyle(node).fontSize)),
    ).toBeLessThan(baseSize);

    // The left Back button closes the reader the same way Android Back does.
    await dialog.locator('[data-reader-back]').click();
    await expect(dialog).toBeHidden();
    await expect(
      shelf.locator('[data-article-card="blue-whale"] [data-article-open]'),
    ).toBeFocused();

    // T-READER1a: Android/browser Back returns to the shelf at the same scroll
    // position instead of jumping to the top.
    const scrolledTo = await page.evaluate(() => {
      const first = document.querySelector<HTMLElement>('[data-article-open]');
      const firstTop = first
        ? first.getBoundingClientRect().top + window.scrollY
        : 0;
      window.scrollTo(0, Math.max(0, firstTop - 110));
      return window.scrollY;
    });
    expect(scrolledTo).toBeGreaterThan(0);
    const visibleStory = await page.evaluate(() => {
      const bottomLimit =
        window.innerHeight -
        (window.matchMedia('(min-width: 900px)').matches ? 8 : 88);
      const cards = Array.from(
        document.querySelectorAll<HTMLElement>('[data-article-open]'),
      );
      const card = cards.find((node) => {
        const box = node.getBoundingClientRect();
        return box.top >= 70 && box.bottom <= bottomLimit;
      });
      return card?.getAttribute('data-article-open') ?? null;
    });
    expect(visibleStory).not.toBeNull();
    await page.locator(`[data-article-open="${visibleStory}"]`).click();
    const reopened = page.getByRole('dialog');
    await expect(reopened).toBeVisible();
    await page.goBack();
    await expect(reopened).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolledTo);
  });

  test('Back closes only the text size panel and closing it by tap leaves no extra history step (T-FIX25)', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const openStory = async () => {
      await shelf
        .locator('[data-article-card="blue-whale"] [data-article-open]')
        .click();
      const dialog = page.getByRole('dialog', { name: whale.title });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    // Back closes only the panel, the story stays open and focus returns to Aa.
    let dialog = await openStory();
    let sizeToggle = dialog.locator('[data-reader-size-toggle]');
    let pop = dialog.locator('[data-reader-size-pop]');
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await page.goBack();
    await expect(pop).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(sizeToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(sizeToggle).toBeFocused();

    // A second Back closes the story and lands back on Explore.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();

    // Closing the panel by tapping Aa trims its history step.
    dialog = await openStory();
    sizeToggle = dialog.locator('[data-reader-size-toggle]');
    pop = dialog.locator('[data-reader-size-pop]');
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await sizeToggle.click();
    await expect(pop).toHaveCount(0);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();

    // Tapping outside the panel also leaves no extra history step behind.
    dialog = await openStory();
    sizeToggle = dialog.locator('[data-reader-size-toggle]');
    pop = dialog.locator('[data-reader-size-pop]');
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await dialog.locator('[data-reader-favorite]').click();
    await expect(pop).toHaveCount(0);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();

    // Escape closes the panel the same way, with one Back still closing the story.
    dialog = await openStory();
    sizeToggle = dialog.locator('[data-reader-size-toggle]');
    pop = dialog.locator('[data-reader-size-pop]');
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await sizeToggle.focus();
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('Explorer kids can try the Scholar version after finishing a story without changing their level', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const cheetah = FULL_STORIES.find(
      (article) => article.id === 'cheetah',
    )!;

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const openStory = async (id: string, title: string) => {
      await shelf
        .locator(`[data-article-card="${id}"] [data-article-open]`)
        .click();
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    let dialog = await openStory(whale.id, whale.title);
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, whale.body);
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(0);

    // Finishing the story shows First Story over the open reader.
    await dialog.locator('[data-read-it]').click();
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);

    // Finishing the story reveals the Scholar offer under I read it!.
    const offer = dialog.locator('[data-try-scholar]');
    await expect(offer).toBeVisible();
    await expect(offer).toHaveText(copy.explore.tryScholar);
    expect(copy.explore.tryScholar).not.toContain('—');

    const readBox = await dialog
      .locator('[data-reader-read-it]')
      .boundingBox();
    const offerBox = await offer.boundingBox();
    const nextBox = await dialog.locator('[data-reader-next]').boundingBox();
    expect(readBox).not.toBeNull();
    expect(offerBox).not.toBeNull();
    expect(nextBox).not.toBeNull();
    expect(offerBox!.width).toBeGreaterThanOrEqual(56);
    expect(offerBox!.height).toBeGreaterThanOrEqual(56);
    expect(offerBox!.y).toBeGreaterThanOrEqual(
      readBox!.y + readBox!.height - 1,
    );
    expect(nextBox!.y).toBeGreaterThanOrEqual(
      offerBox!.y + offerBox!.height - 1,
    );

    // Tapping it swaps the same reader to Scholar text, jumps to the top and
    // hides the offer, while the saved Explorer level stays untouched.
    const bodyScroll = dialog.locator('[data-modal-body]');
    await bodyScroll.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    expect(await bodyScroll.evaluate((node) => node.scrollTop)).toBeGreaterThan(
      0,
    );
    await offer.click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expectReaderBody(dialog, whale.scholarBody);
    await expect(dialog.locator('[data-reader-scholar]')).toHaveAttribute(
      'data-reader-scholar',
      'true',
    );
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(0);
    await expect
      .poll(() => bodyScroll.evaluate((node) => node.scrollTop))
      .toBe(0);

    // T-FIX51: the shorter-story button sits at the top of the text and again
    // after the facts, so the kid is never stuck in the longer story.
    const shorterTop = dialog.locator('[data-read-shorter="top"]');
    const shorterBottom = dialog.locator('[data-read-shorter="bottom"]');
    await expect(shorterTop).toBeVisible();
    await expect(shorterBottom).toBeVisible();
    await expect(shorterTop).toHaveText(copy.explore.readShorter);
    await expect(shorterBottom).toHaveText(copy.explore.readShorter);
    expect(copy.explore.readShorter).not.toContain('—');
    for (const button of [shorterTop, shorterBottom]) {
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    const topBox = await shorterTop.boundingBox();
    const bottomBox = await shorterBottom.boundingBox();
    const longerBodyBox = await dialog
      .locator('[data-reader-body]')
      .boundingBox();
    const factsBox = await dialog.locator('[data-reader-facts]').boundingBox();
    expect(topBox).not.toBeNull();
    expect(bottomBox).not.toBeNull();
    expect(longerBodyBox).not.toBeNull();
    expect(factsBox).not.toBeNull();
    expect(topBox!.y + topBox!.height).toBeLessThanOrEqual(
      longerBodyBox!.y + 1,
    );
    expect(bottomBox!.y).toBeGreaterThanOrEqual(
      factsBox!.y + factsBox!.height - 1,
    );

    // The bottom button swaps back to the shorter text and jumps to the top.
    await bodyScroll.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await shorterBottom.click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, whale.body);
    await expect(dialog.locator('[data-read-shorter]')).toHaveCount(0);
    await expect(dialog.locator('[data-try-scholar]')).toBeVisible();
    await expect
      .poll(() => bodyScroll.evaluate((node) => node.scrollTop))
      .toBe(0);

    // Going longer again and tapping the top button brings the shorter story
    // back too.
    await dialog.locator('[data-try-scholar]').click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await shorterTop.click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, whale.body);
    await expect(dialog.locator('[data-try-scholar]')).toBeVisible();
    await expect
      .poll(() => bodyScroll.evaluate((node) => node.scrollTop))
      .toBe(0);

    const saved = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.preferences.v1') ?? '{}',
      ),
    );
    expect(saved.readingLevel).toBe('explorer');

    // Back steps out one level; the next story still opens in Explorer text.
    await page.goBack();
    await expect(dialog).toBeHidden();
    dialog = await openStory(cheetah.id, cheetah.title);
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, cheetah.body);
    await page.goBack();
    await expect(dialog).toBeHidden();

    // Scholar-level kids follow the grown-up's level and get no extra button.
    await page.evaluate(() =>
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await expect(shelf).toBeVisible();
    await showAllCards(shelf);
    dialog = await openStory(whale.id, whale.title);
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expectReaderBody(dialog, whale.scholarBody);
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(0);
    await expect(dialog.locator('[data-read-shorter]')).toHaveCount(0);
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Longer story needs its own I read it! tap and Back still closes in one step', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const scholarKey = 'wonderbook.scholar.v1';
    const storedScholar = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? '[]'),
        scholarKey,
      );

    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const dialog = page.getByRole('dialog', { name: whale.title });
    const bodyScroll = dialog.locator('[data-modal-body]');

    // Finish the shorter story, close First Story, then open the longer one.
    await dialog.locator('[data-read-it]').click();
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await dialog.locator('[data-try-scholar]').click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expectReaderBody(dialog, whale.scholarBody);

    // Opening the longer story alone does not count it, and it gets its own
    // I read it! button at the end of the longer text.
    expect(await storedScholar()).toEqual([]);
    const readIt = dialog.locator('[data-reader-read-it]');
    await expect(readIt).toHaveAttribute('data-scholar-read', 'false');
    await expect(readIt.locator('[data-read-it]')).toBeVisible();
    await expect(readIt.locator('[data-read-it]')).toHaveText(
      copy.explore.readItButton,
    );

    // Back closes the story in one step while the longer text is showing.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // Reopen and tap I read it! in the longer story: now it counts once.
    await page.locator('[data-article-open="blue-whale"]').click();
    const again = page.getByRole('dialog', { name: whale.title });
    await again.locator('[data-try-scholar]').click();
    await expect(again.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    expect(await storedScholar()).toEqual([]);
    await bodyScroll.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await again.locator('[data-read-it]').click();
    await expect.poll(storedScholar).toEqual(['blue-whale']);
    await expect(
      again.locator('[data-reader-read-it]'),
    ).toHaveAttribute('data-scholar-read', 'true');
    await expect(again.locator('[data-read-it-done]')).toContainText(
      copy.explore.readItDone,
    );
    const levelCard = page.locator('[data-level-celebration="2"]');
    await expect(levelCard).toBeVisible();
    await levelCard.locator('[data-badge-dismiss]').click();
    await expect(levelCard).toHaveCount(0);
    await page.goBack();
    await expect(again).toBeHidden();

    // Already-counted longer stories stay counted after a reload, and the
    // kid sees the done line instead of another counting button.
    await reloadSettled(page);
    expect(await storedScholar()).toEqual(['blue-whale']);
    await showAllCards(page.locator('[data-explore-shelf]'));
    await page.locator('[data-article-open="blue-whale"]').click();
    const third = page.getByRole('dialog', { name: whale.title });
    await third.locator('[data-try-scholar]').click();
    const thirdReadIt = third.locator('[data-reader-read-it]');
    await expect(thirdReadIt).toHaveAttribute('data-scholar-read', 'true');
    await expect(thirdReadIt.locator('[data-read-it]')).toHaveCount(0);
    await expect(thirdReadIt.locator('[data-read-it-done]')).toBeVisible();
    await page.goBack();
    await expect(third).toBeHidden();

    // A Scholar-level kid still finishes straight from the shorter flow with
    // no shorter-story buttons anywhere.
    await page.evaluate(() =>
      localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await page.locator('[data-article-open="cheetah"]').click();
    const cheetah = FULL_STORIES.find(
      (article) => article.id === 'cheetah',
    )!;
    const scholarReader = page.getByRole('dialog', { name: cheetah.title });
    await expect(scholarReader.locator('[data-read-shorter]')).toHaveCount(0);
    await expect(
      scholarReader.locator('[data-try-scholar]'),
    ).toHaveCount(0);
    await scholarReader.locator('[data-read-it]').click();
    await expect.poll(storedScholar).toEqual(['blue-whale', 'cheetah']);
    await page.goBack();
    await expect(scholarReader).toBeHidden();
  });

  test('Still a mystery! card shows between Word to know and Quick quiz only when a story has mystery', async ({
    page,
  }) => {
    const mysteryText =
      'Scientists still do not know why the test sky glows at night.';
    const testStory = {
      id: 'test-mystery',
      category: 'space',
      title: 'Test Mystery Story',
      hook: 'Why does the test sky glow at night?',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test sky glows at night. Kids can read this short test story.',
      scholarBody:
        'The test sky glows at night, and scientists keep asking why. This is the longer test story for older readers.',
      facts: ['The test sky glows at night.'],
      glossary: [{ word: 'Glow', meaning: 'A soft light in the dark.' }],
      mystery: mysteryText,
    };
    const testQuiz = [
      {
        prompt: 'What glows at night?',
        choices: ['The test sky', 'The test rock', 'The test tree'],
        answer: 0,
        because: 'The test sky glows at night.',
      },
    ];
    const plainStory = {
      ...testStory,
      id: 'test-no-mystery',
      title: 'Test No Mystery Story',
      mystery: undefined,
    };

    // Inject one story with mystery and one without into the dev module only.
    await injectStories(page, [
      { ...testStory, quiz: testQuiz },
      plainStory,
    ]);

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await expect(
      shelf.locator('[data-article-card="test-mystery"]'),
    ).toBeVisible();

    // A story without mystery shows no card at all.
    await shelf
      .locator('[data-article-card="test-no-mystery"] [data-article-open]')
      .click();
    let reader = page.getByRole('dialog', { name: 'Test No Mystery Story' });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-mystery]')).toHaveCount(0);
    await page.goBack();
    await expect(reader).toBeHidden();

    const openTestStory = async (): Promise<Locator> => {
      await shelf
        .locator('[data-article-card="test-mystery"] [data-article-open]')
        .click();
      const dialog = page.getByRole('dialog', { name: 'Test Mystery Story' });
      await expect(dialog).toBeVisible();
      return dialog;
    };
    const expectMysteryCard = async (dialog: Locator) => {
      const card = dialog.locator('[data-reader-mystery]');
      await card.scrollIntoViewIfNeeded();
      await expect(card).toBeVisible();
      await expect(card.locator('[data-reader-mystery-label]')).toHaveText(
        copy.explore.mysteryLabel,
      );
      await expect(card.locator('[data-reader-mystery-text]')).toHaveText(
        mysteryText,
      );
      expect(copy.explore.mysteryLabel).not.toContain('—');
      expect(mysteryText).not.toContain('—');

      // Jewel medallion with a question mark icon, then 16px or larger text.
      const mark = card.locator('.wb-medallion');
      await expect(mark).toBeVisible();
      await expect(mark.locator('svg')).toBeVisible();
      const textSize = await card
        .locator('[data-reader-mystery-text]')
        .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
      expect(textSize).toBeGreaterThanOrEqual(16);

      // Reading order: Word to know, then Still a mystery!, then Quick quiz.
      const order = await dialog.evaluate((node) => {
        const glossary = node.querySelector('[data-reader-glossary]');
        const mystery = node.querySelector('[data-reader-mystery]');
        const quiz = node.querySelector('[data-reader-quiz]');
        if (!glossary || !mystery || !quiz) return false;
        const follows = (a: Element, b: Element) =>
          Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        return follows(glossary, mystery) && follows(mystery, quiz);
      });
      expect(order).toBe(true);

      // Nothing runs past the viewport edge or the card box.
      const fit = await card.evaluate((node) => {
        const box = node.getBoundingClientRect();
        return {
          left: box.left,
          right: box.right,
          width: box.width,
          viewport: window.innerWidth,
          contentOverflow: node.scrollWidth - node.clientWidth,
          pageOverflow:
            document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(fit.left).toBeGreaterThanOrEqual(0);
      expect(fit.right).toBeLessThanOrEqual(fit.viewport + 1);
      expect(fit.width).toBeLessThanOrEqual(640);
      expect(fit.contentOverflow).toBeLessThanOrEqual(1);
      expect(fit.pageOverflow).toBeLessThanOrEqual(1);

      // On tablet the card shares the centered 640px column with Word to know.
      if ((page.viewportSize()?.width ?? 0) >= 900) {
        const glossaryBox = await dialog
          .locator('[data-reader-glossary]')
          .boundingBox();
        const cardBox = await card.boundingBox();
        expect(glossaryBox).not.toBeNull();
        expect(cardBox).not.toBeNull();
        expect(Math.abs(cardBox!.x - glossaryBox!.x)).toBeLessThanOrEqual(1);
        expect(cardBox!.width).toBeCloseTo(glossaryBox!.width, 0);
      }
    };

    // Short Explorer story.
    reader = await openTestStory();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectMysteryCard(reader);

    // Small phone check: nothing cut off at 360x740.
    if ((page.viewportSize()?.width ?? 0) < 900) {
      await page.setViewportSize({ width: 360, height: 740 });
      await expectMysteryCard(reader);
    }

    // Back still closes the story.
    await page.goBack();
    await expect(reader).toBeHidden();

    // Longer Scholar story keeps the same card.
    await page.evaluate(() =>
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await expect(shelf).toBeVisible();
    reader = await openTestStory();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(reader.locator('[data-reader-body]')).toHaveText(
      testStory.scholarBody,
    );
    await expectMysteryCard(reader);
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('story chunks show headings above paragraphs and size_it_up leads Quick facts only when present', async ({
    page,
  }) => {
    const chunkStory = {
      id: 'test-chunks',
      category: 'space',
      title: 'Test Chunk Story',
      hook: 'What makes a test sky glow?',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test sky glows at night.\n\nTiny bits of ice bounce the light.\n\nThe glow can be seen from far away.',
      scholarBody:
        'The test sky glows at night because tiny ice crystals scatter moonlight.\n\nThe ice crystals bounce light in every direction like a mirror.\n\nScientists can see the glow from a small telescope.',
      chunk_headings: ['What is it?', 'How does it work?', 'Wow!'],
      size_it_up: 'It is about as wide as a school bus.',
      facts: ['The test sky glows at night.'],
      glossary: [{ word: 'Glow', meaning: 'A soft light in the dark.' }],
    };
    const plainStory = {
      id: 'test-plain',
      category: 'space',
      title: 'Test Plain Story',
      hook: 'A story with no extra parts.',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The plain test story has one short paragraph.',
      scholarBody: 'The plain test story has one longer Scholar paragraph.',
      facts: ['A plain fact for the test.'],
    };

    // Inject one story with both parts and one with neither into the dev module.
    await injectStories(page, [chunkStory, plainStory]);

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await expect(
      shelf.locator('[data-article-card="test-chunks"]'),
    ).toBeVisible();

    const openStory = async (id: string, title: string): Promise<Locator> => {
      await shelf
        .locator(`[data-article-card="${id}"] [data-article-open]`)
        .click();
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    const expectChunks = async (dialog: Locator, paragraphs: string[]) => {
      const headings = dialog.locator('[data-reader-chunk-heading]');
      await expect(headings).toHaveCount(chunkStory.chunk_headings.length);
      for (let i = 0; i < chunkStory.chunk_headings.length; i += 1) {
        await expect(headings.nth(i)).toHaveText(chunkStory.chunk_headings[i]);
      }

      const chunks = await dialog.evaluate((node) =>
        Array.from(node.querySelectorAll('[data-reader-chunk]')).map((chunk) => {
          const heading = chunk.querySelector('[data-reader-chunk-heading]')!;
          const text = chunk.querySelector('.reader__chunk-text')!;
          const headingStyle = getComputedStyle(heading);
          const headingBox = heading.getBoundingClientRect();
          const textBox = text.getBoundingClientRect();
          const bodyBox = node
            .querySelector('[data-reader-body]')!
            .getBoundingClientRect();
          return {
            heading: heading.textContent?.trim(),
            text: text.textContent?.trim(),
            headingFontSize: parseFloat(headingStyle.fontSize),
            headingWeight: Number(headingStyle.fontWeight),
            headingColor: headingStyle.color,
            headingBelow: headingBox.bottom <= textBox.top + 1,
            headingLeft: headingBox.left,
            textLeft: textBox.left,
            textWidth: textBox.width,
            bodyLeft: bodyBox.left,
            bodyWidth: bodyBox.width,
            viewport: window.innerWidth,
            pageOverflow:
              document.documentElement.scrollWidth - window.innerWidth,
          };
        }),
      );
      expect(chunks).toHaveLength(paragraphs.length);
      const ink = await dialog.evaluate((node) =>
        getComputedStyle(node.querySelector('[data-reader-body]')!).color,
      );
      chunks.forEach((chunk, index) => {
        expect(chunk.heading).toBe(chunkStory.chunk_headings[index]);
        expect(chunk.text).toBe(paragraphs[index]);
        // Heading sits right above its own paragraph, 19px bold ink.
        expect(chunk.headingBelow).toBe(true);
        expect(chunk.headingFontSize).toBeCloseTo(19, 0);
        expect(chunk.headingWeight).toBeGreaterThanOrEqual(700);
        expect(chunk.headingColor).toBe(ink);
        // Same 640px reading column, nothing past the viewport edge.
        expect(chunk.textWidth).toBeLessThanOrEqual(640.5);
        expect(chunk.headingLeft).toBeCloseTo(chunk.textLeft, 0);
        expect(chunk.headingLeft).toBeGreaterThanOrEqual(0);
        expect(chunk.headingLeft + chunk.textWidth).toBeLessThanOrEqual(
          chunk.viewport + 1,
        );
        expect(chunk.pageOverflow).toBeLessThanOrEqual(1);
      });
      if ((page.viewportSize()?.width ?? 0) >= 900) {
        expect(chunks[0].bodyWidth).toBeGreaterThanOrEqual(639);
        expect(chunks[0].bodyLeft).toBeCloseTo(chunks[0].textLeft, 0);
      }
    };

    const expectSizeItUp = async (dialog: Locator) => {
      const facts = dialog.locator('[data-reader-facts] .story__fact');
      const first = facts.first();
      await expect(first).toHaveAttribute('data-reader-size-it-up', 'true');
      await expect(first).toContainText(chunkStory.size_it_up);
      await expect(facts).toHaveCount(1 + chunkStory.facts.length);
      await expect(
        dialog.locator('[data-reader-facts] .story__fact svg'),
      ).toHaveCount(0);
      const metrics = await dialog
        .locator('[data-reader-facts]')
        .evaluate((node) => {
          const items = Array.from(
            node.querySelectorAll<HTMLElement>('.story__fact'),
          );
          const firstStyle = getComputedStyle(items[0]);
          const boxes = items.map((item) => item.getBoundingClientRect());
          return {
            fontSize: parseFloat(firstStyle.fontSize),
            lefts: boxes.map((box) => box.left),
            rights: boxes.map((box) => box.right),
            icons: node.querySelectorAll('.story__fact svg').length,
            viewport: window.innerWidth,
            pageOverflow:
              document.documentElement.scrollWidth - window.innerWidth,
          };
        });
      expect(metrics.fontSize).toBeGreaterThanOrEqual(16);
      expect(metrics.icons).toBe(0);
      for (const left of metrics.lefts) {
        expect(Math.abs(left - metrics.lefts[0])).toBeLessThanOrEqual(1);
      }
      for (const right of metrics.rights) {
        expect(right).toBeLessThanOrEqual(metrics.viewport + 1);
      }
      expect(metrics.pageOverflow).toBeLessThanOrEqual(1);
    };

    // Story with both parts, Explorer text.
    let reader = await openStory('test-chunks', chunkStory.title);
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectChunks(
      reader,
      chunkStory.body.split('\n\n'),
    );
    await expectSizeItUp(reader);
    if ((page.viewportSize()?.width ?? 0) < 900) {
      await page.setViewportSize({ width: 360, height: 740 });
      await expectChunks(reader, chunkStory.body.split('\n\n'));
      await expectSizeItUp(reader);
    }
    await page.goBack();
    await expect(reader).toBeHidden();

    // Story with neither part keeps today's single paragraph and plain facts.
    reader = await openStory('test-plain', plainStory.title);
    await expect(reader.locator('[data-reader-chunk-heading]')).toHaveCount(0);
    await expect(reader.locator('[data-reader-size-it-up]')).toHaveCount(0);
    await expect(reader.locator('[data-reader-body]')).toHaveText(
      plainStory.body,
    );
    await expect(
      reader.locator('[data-reader-facts] .story__fact'),
    ).toHaveText(plainStory.facts);
    await page.goBack();
    await expect(reader).toBeHidden();

    // Back in phone/tablet size, Scholar text chunks with the same headings.
    await page.setViewportSize(
      (page.viewportSize()?.width ?? 0) < 900 ? { width: 390, height: 844 } : { width: 1024, height: 768 },
    );
    await page.evaluate(() =>
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await expect(shelf).toBeVisible();
    reader = await openStory('test-chunks', chunkStory.title);
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expectChunks(reader, chunkStory.scholarBody.split('\n\n'));
    await expectSizeItUp(reader);
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('Quick facts skips bullets that repeat a size_it_up number', async ({
    page,
  }) => {
    const dedupeStory = {
      id: 'test-fact-dedupe',
      category: 'space',
      title: 'Test Fact Dedupe Story',
      hook: 'A test story for quick facts.',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test story checks which facts show.',
      scholarBody: 'The test story checks which facts show for older readers.',
      size_it_up:
        'The test tower is about 2,430 m tall, about as tall as two school buses.',
      facts: [
        'The test tower is 2430 m high.',
        'About as tall as two school buses.',
        'No two test towers look the same.',
        'Builders used 250,000 stones.',
        'It took 9 years to build.',
      ],
    };

    await injectStories(page, [dedupeStory]);

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="test-fact-dedupe"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: dedupeStory.title });
    await expect(reader).toBeVisible();

    // T-POLISH16a: the ruler row keeps its numbers, and only bullets with a
    // new number or meaning survive (commas compare as the same value).
    const facts = reader.locator('[data-reader-facts] .story__fact');
    await expect(facts).toHaveCount(4);
    await expect(facts.nth(0)).toHaveAttribute('data-reader-size-it-up', 'true');
    await expect(facts.nth(0)).toContainText(dedupeStory.size_it_up);
    await expect(facts.nth(1)).toHaveText('No two test towers look the same.');
    await expect(facts.nth(2)).toHaveText('Builders used 250,000 stones.');
    await expect(facts.nth(3)).toHaveText('It took 9 years to build.');

    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('Weird but true! shows open above Quick facts and Keep exploring shows question hooks', async ({
    page,
  }, testInfo) => {
    const weirdFact =
      'A test star hums a quiet song that radio dishes can hear.';
    const questionHook =
      'Why does the test sky glow and wrap around the whole test planet on a very dark night while tiny test stars hum a quiet song that never stops?';
    const weirdStory = {
      id: 'test-weird',
      category: 'space',
      title: 'Test Weird Story',
      hook: 'A plain test hook with no question mark.',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test sky glows at night. Kids can read this short test story.',
      scholarBody:
        'The test sky glows at night, and scientists keep asking why. This is the longer test story for older readers.',
      facts: ['The test sky glows at night.'],
      weird_but_true: weirdFact,
      glossary: [{ word: 'Glow', meaning: 'A soft light in the dark.' }],
    };
    const questionStory = {
      id: 'test-question',
      category: 'space',
      title: 'Test Question Story',
      hook: questionHook,
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test question story has a plain short body.',
      scholarBody: 'The test question story has a longer Scholar body.',
      facts: ['A question test fact.'],
    };
    const hostStory = {
      id: 'test-host',
      category: 'space',
      title: 'Test Host Story',
      hook: 'A host story with no weird fact.',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The host story points at its next reads.',
      scholarBody: 'The host story points at its next reads for older readers.',
      facts: ['A host test fact.'],
      related: [questionStory.id, weirdStory.id],
    };

    // Inject stories into the dev module only.
    // T-MOTION1: the suite defaults to reduced motion; opt in to check flips.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await injectStories(page, [weirdStory, questionStory, hostStory]);

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await expect(
      shelf.locator('[data-article-card="test-weird"]'),
    ).toBeVisible();

    const openStory = async (id: string, title: string): Promise<Locator> => {
      await shelf
        .locator(`[data-article-card="${id}"] [data-article-open]`)
        .click();
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    const expectWeirdCard = async (dialog: Locator) => {
      const card = dialog.locator('[data-reader-weird]');
      await card.scrollIntoViewIfNeeded();
      await expect(card.locator('[data-reader-weird-label]')).toHaveText(
        copy.explore.weirdLabel,
      );
      expect(copy.explore.weirdLabel).not.toContain('—');
      expect(weirdFact).not.toContain('—');
      // Always open: the fact shows with no tap.
      await expect(card.getByRole('button')).toHaveCount(0);
      const fact = card.locator('[data-reader-weird-text]');
      await expect(fact).toBeVisible();
      await expect(fact).toHaveText(weirdFact);
      const textSize = await fact.evaluate((node) =>
        parseFloat(getComputedStyle(node).fontSize),
      );
      expect(textSize).toBeGreaterThanOrEqual(16);

      // Sits after the story and before Quick facts, with even gaps.
      const gaps = await dialog.evaluate((node) => {
        const box = (selector: string) =>
          node.querySelector(selector)!.getBoundingClientRect();
        const weird = box('[data-reader-weird]');
        const before = node
          .querySelector('[data-reader-weird]')!
          .previousElementSibling!.getBoundingClientRect();
        return {
          above: weird.top - before.bottom,
          below: box('[data-reader-facts]').top - weird.bottom,
        };
      });
      expect(gaps.above).toBeGreaterThanOrEqual(12);
      expect(gaps.below).toBeGreaterThanOrEqual(12);
      expect(Math.abs(gaps.above - gaps.below)).toBeLessThanOrEqual(4);

      const fit = await card.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          width: rect.width,
          viewport: window.innerWidth,
          contentOverflow: node.scrollWidth - node.clientWidth,
          pageOverflow:
            document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(fit.left).toBeGreaterThanOrEqual(0);
      expect(fit.right).toBeLessThanOrEqual(fit.viewport + 1);
      expect(fit.width).toBeLessThanOrEqual(640);
      expect(fit.contentOverflow).toBeLessThanOrEqual(1);
      expect(fit.pageOverflow).toBeLessThanOrEqual(1);
    };

    // Story with weird_but_true shows the card before Quick facts.
    let reader = await openStory('test-weird', weirdStory.title);
    await expectWeirdCard(reader);

    // Small phone check: nothing cut off at 360x740.
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
      await expectWeirdCard(reader);
      await page.setViewportSize({ width: 390, height: 844 });
    }

    // Back still closes the story in one step.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();

    // A story without weird_but_true shows no Weird card.
    reader = await openStory('test-host', hostStory.title);
    await expect(reader.locator('[data-reader-weird]')).toHaveCount(0);

    // Keep exploring shows a question hook, capped at 2 lines, and hides a
    // plain hook that is not a question.
    const nextSection = reader.locator('[data-reader-next]');
    const questionCard = nextSection.locator(
      `[data-reader-next-story="${questionStory.id}"]`,
    );
    await expect(questionCard).toBeVisible();
    const question = questionCard.locator('[data-reader-next-hook]');
    await expect(question).toHaveText(questionHook);
    const hookStyle = await question.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        lineClamp: style.webkitLineClamp,
        overflow: style.overflow,
        clientHeight: node.clientHeight,
        scrollHeight: node.scrollHeight,
        lineHeight: parseFloat(style.lineHeight),
      };
    });
    expect(hookStyle.lineClamp).toBe('2');
    expect(hookStyle.overflow).toBe('hidden');
    expect(hookStyle.clientHeight).toBeLessThanOrEqual(
      hookStyle.lineHeight * 2 + 2,
    );
    expect(hookStyle.scrollHeight).toBeGreaterThan(hookStyle.clientHeight);

    const plainCard = nextSection.locator(
      `[data-reader-next-story="${weirdStory.id}"]`,
    );
    await expect(plainCard).toBeVisible();
    await expect(plainCard.locator('[data-reader-next-hook]')).toHaveCount(0);

    // T-POLISH16a: `Read story` pins to the bottom of each card, and the two
    // tablet cards stretch to the same height even with one question hook.
    const questionMore = questionCard.locator('[data-reader-next-more]');
    const plainMore = plainCard.locator('[data-reader-next-more]');
    await expect(questionMore).toHaveText(copy.explore.openStory);
    await expect(plainMore).toHaveText(copy.explore.openStory);
    const questionBox = await questionCard.boundingBox();
    const plainBox = await plainCard.boundingBox();
    const questionMoreBox = await questionMore.boundingBox();
    const plainMoreBox = await plainMore.boundingBox();
    expect(questionBox).not.toBeNull();
    expect(plainBox).not.toBeNull();
    expect(questionMoreBox).not.toBeNull();
    expect(plainMoreBox).not.toBeNull();
    for (const [cardBox, moreBox] of [
      [questionBox!, questionMoreBox!],
      [plainBox!, plainMoreBox!],
    ]) {
      const gapAtBottom = cardBox.y + cardBox.height - (moreBox.y + moreBox.height);
      expect(gapAtBottom).toBeGreaterThanOrEqual(8);
      expect(gapAtBottom).toBeLessThanOrEqual(22);
    }
    if (testInfo.project.name === 'phone') {
      expect(plainBox!.y).toBeGreaterThanOrEqual(
        questionBox!.y + questionBox!.height - 1,
      );
    } else {
      expect(Math.abs(questionBox!.height - plainBox!.height)).toBeLessThanOrEqual(
        2,
      );
      expect(
        Math.abs(questionMoreBox!.y - plainMoreBox!.y),
      ).toBeLessThanOrEqual(2);
      expect(plainBox!.x).toBeGreaterThanOrEqual(
        questionBox!.x + questionBox!.width - 1,
      );
    }

    const nextFit = await nextSection.evaluate((node) => ({
      overflow: node.scrollWidth - node.clientWidth,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(nextFit.overflow).toBeLessThanOrEqual(1);
    expect(nextFit.pageOverflow).toBeLessThanOrEqual(1);

    // Back closes the host story too.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('story page keeps the header controls and tabs live while Back returns to the story', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;

    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    // T-FIX20: only the page content is inert, so the shell controls stay
    // live and the page panel never announces aria-modal.
    await expect(reader).not.toHaveAttribute('aria-modal');
    expect(
      await page
        .locator('main.content')
        .evaluate((node) => node.hasAttribute('inert')),
    ).toBe(true);
    expect(
      await page
        .locator('.app-shell')
        .evaluate((node) => node.hasAttribute('inert')),
    ).toBe(false);

    // Sound toggles on a story page and the story stays open.
    const sound = soundButton(page);
    const soundBefore = await sound.getAttribute('data-sound-state');
    await sound.click();
    await expect(sound).not.toHaveAttribute('data-sound-state', soundBefore!);
    await expect(reader).toBeVisible();

    // The star opens My Trophies on top of the story; Back returns to it.
    await goToTrophies(page);
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();
    await expect(reader).toBeVisible();

    // The lock opens the parent gate on top; Back returns to the story.
    await parentsButton(page).click();
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();
    await page.goBack();
    await expect(gate).toBeHidden();
    await expect(reader).toBeVisible();

    // Tapping Notebook closes the story page through the overlay history and
    // shows the notebook, so Back never reopens the hidden story.
    await page.locator('.tabbar [data-tab="notebook"]').click();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => window.history.state?.wonderbookOverlay ?? null),
      )
      .toBeNull();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();

    // Tapping the active Explore tab closes an open story too.
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(shelf).toBeVisible();
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reopened = page.getByRole('dialog', { name: whale.title });
    await expect(reopened).toBeVisible();
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(reopened).toBeHidden();
    await expect(shelf).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => window.history.state?.wonderbookOverlay ?? null),
      )
      .toBeNull();
    await page.goBack();
    await expect(reopened).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('modals portal out of the inert shell, restore focus, and keep primary ink at Extra large text', async ({
    page,
  }) => {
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
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const opener = page.locator(
      '[data-article-card="blue-whale"] [data-article-open]',
    );
    await opener.click();
    const dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();

    // T-FIX20: the portal sits outside the shell, so a page story keeps the
    // header and tabs live while only the page content is made inert.
    const placement = await dialog.evaluate((panel) => ({
      insideShell: panel.closest('.app-shell') !== null,
      portalParentIsBody: panel.parentElement?.parentElement === document.body,
      shellInert:
        document.querySelector('.app-shell')?.hasAttribute('inert') ?? false,
      contentInert:
        document
          .querySelector('main.content')
          ?.hasAttribute('inert') ?? false,
      dialogInert: panel.closest('[inert]') !== null,
    }));
    expect(placement.insideShell).toBe(false);
    expect(placement.portalParentIsBody).toBe(true);
    expect(placement.shellInert).toBe(false);
    expect(placement.contentInert).toBe(true);
    expect(placement.dialogInert).toBe(false);

    // Story text reads in primary ink instead of faded secondary ink.
    const inkPrimary = await computedToken(page, '--ink-primary');
    await expect
      .poll(() =>
        dialog
          .locator('[data-reader-text]')
          .evaluate((node) => getComputedStyle(node).color),
      )
      .toBe(inkPrimary);
    expect(
      await dialog
        .locator('[data-reader-body]')
        .evaluate((node) => getComputedStyle(node).color),
    ).toBe(inkPrimary);

    // At Extra large text the single 56px Back button stays aligned in the top bar.
    await expect(dialog.locator('[data-overlay-close]')).toHaveCount(0);
    const back = dialog.locator('[data-reader-back]');
    const backBox = await back.boundingBox();
    const barBox = await dialog.locator('[data-modal-bar]').boundingBox();
    const panelBox = await dialog.boundingBox();
    expect(backBox).not.toBeNull();
    expect(barBox).not.toBeNull();
    expect(panelBox).not.toBeNull();
    expect(backBox!.width).toBeGreaterThanOrEqual(56);
    expect(backBox!.height).toBeGreaterThanOrEqual(56);
    expect(backBox!.x).toBeGreaterThanOrEqual(panelBox!.x - 1);
    expect(backBox!.x + backBox!.width).toBeLessThanOrEqual(
      panelBox!.x + panelBox!.width + 1,
    );
    expect(backBox!.y).toBeGreaterThanOrEqual(barBox!.y - 1);
    expect(backBox!.y + backBox!.height).toBeLessThanOrEqual(
      barBox!.y + barBox!.height + 1,
    );
    expect(
      Math.abs(
        backBox!.y +
          backBox!.height / 2 -
          (barBox!.y + barBox!.height / 2),
      ),
    ).toBeLessThanOrEqual(2);

    // Escape closes the portal, lifts inert, and returns focus to the opener.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    expect(
      await page
        .locator('.app-shell')
        .evaluate((shell) => shell.hasAttribute('inert')),
    ).toBe(false);
    expect(
      await page
        .locator('main.content')
        .evaluate((content) => content.hasAttribute('inert')),
    ).toBe(false);

    // Android/browser Back still closes the portal and restores focus.
    await opener.click();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('reader title and hook step with the text size under a flat eyebrow', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;

    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();

    const dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();

    // The category label left the photo: it is a flat uppercase eyebrow
    // between the hero plate and the title.
    const eyebrow = dialog.locator('[data-reader-eyebrow]');
    await expect(eyebrow).toHaveText(copy.explore.categories.animals);
    const eyebrowStyle = await eyebrow.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        transform: style.textTransform,
        background: style.backgroundColor,
        radius: style.borderTopLeftRadius,
        borderWidth: style.borderTopWidth,
        color: style.color,
        surface: getComputedStyle(
          node.closest('[data-modal-body]') ?? document.body,
        ).backgroundColor,
      };
    });
    expect(eyebrowStyle.transform).toBe('uppercase');
    expect(eyebrowStyle.background).toBe('rgba(0, 0, 0, 0)');
    expect(parseFloat(eyebrowStyle.radius)).toBe(0);
    expect(parseFloat(eyebrowStyle.borderWidth)).toBe(0);
    expect(
      contrastRatio(eyebrowStyle.color, eyebrowStyle.surface),
    ).toBeGreaterThanOrEqual(4.5);

    const heroBox = await dialog
      .locator('[data-reader-photo="blue-whale"]')
      .boundingBox();
    const eyebrowBox = await eyebrow.boundingBox();
    const titleBox = await dialog
      .locator('#article-reader-title')
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(eyebrowBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(heroBox!.y + heroBox!.height).toBeLessThanOrEqual(
      eyebrowBox!.y + 1,
    );
    expect(eyebrowBox!.y + eyebrowBox!.height).toBeLessThanOrEqual(
      titleBox!.y + 1,
    );

    // Title, hook and body use the shared type scale: a 32px title, a 24px
    // line box (1.15 ratio) and a bold 19px hook over the 19px Explorer body.
    const metrics = () =>
      dialog.evaluate((node) => {
        const size = (selector: string) =>
          parseFloat(
            getComputedStyle(node.querySelector(selector)!).fontSize,
          );
        const title = node.querySelector('#article-reader-title')!;
        const titleSize = parseFloat(getComputedStyle(title).fontSize);
        return {
          body: size('[data-reader-body]'),
          title: titleSize,
          titleLine: parseFloat(getComputedStyle(title).lineHeight),
          hook: size('.reader__hook'),
        };
      });

    const base = await metrics();
    expect(base.body).toBeCloseTo(19, 0);
    expect(base.title).toBeCloseTo(32, 0);
    expect(base.title / base.body).toBeCloseTo(32 / 19, 2);
    expect(base.titleLine / base.title).toBeCloseTo(1.15, 1);
    expect(base.hook).toBeCloseTo(19, 0);

    // A+ grows the whole hierarchy, so the page keeps the same rhythm.
    await dialog.locator('[data-reader-size-toggle]').click();
    await dialog.locator('[data-reader-font="larger"]').click();
    const bigger = await metrics();
    expect(bigger.body).toBeGreaterThan(base.body);
    expect(bigger.title).toBeGreaterThan(base.title);
    expect(bigger.title / bigger.body).toBeCloseTo(32 / 19, 2);
    expect(bigger.hook).toBeGreaterThan(base.hook);

    // T-FIX25: the open Aa panel owns the first Back press, so it closes
    // only the panel and the story stays open.
    await page.goBack();
    await expect(dialog.locator('[data-reader-size-pop]')).toHaveCount(0);
    await expect(dialog).toBeVisible();

    // Android / browser Back still closes the reader one level.
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('reader caps line length, matches facts weight, focuses Blue Whale and keeps meanings readable', async ({
    page,
  }, testInfo) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    expect(whale.photoFocus).toBe('65% 60%');

    await page.goto('/');
    // The shelf card and the reader hero both honor the story focus point.
    const cardPhoto = page.locator('[data-article-photo="blue-whale"]');
    expect(
      await cardPhoto.evaluate((node) => getComputedStyle(node).objectPosition),
    ).toBe('65% 60%');

    await page.locator('[data-article-open="blue-whale"]').click();
    const dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();
    expect(
      await dialog
        .locator('[data-reader-photo]')
        .evaluate((node) => getComputedStyle(node).objectPosition),
    ).toBe('65% 60%');

    // A story without photoFocus keeps the default calm focus point.
    const otherCard = page.locator('[data-article-photo="petra"]');
    expect(
      await otherCard.evaluate((node) => getComputedStyle(node).objectPosition),
    ).not.toBe('65% 60%');

    // Story prose and Word to know cap at 640px, centered in the sheet.
    const textBox = await dialog
      .locator('[data-reader-text]')
      .boundingBox();
    const glossaryBox = await dialog
      .locator('[data-reader-glossary]')
      .boundingBox();
    const sheetBox = await dialog.locator('.modal__body').boundingBox();
    expect(textBox).not.toBeNull();
    expect(glossaryBox).not.toBeNull();
    expect(sheetBox).not.toBeNull();
    expect(textBox!.width).toBeLessThanOrEqual(640.5);
    expect(glossaryBox!.width).toBeLessThanOrEqual(640.5);
    if (testInfo.project.name === 'tablet') {
      expect(textBox!.width).toBeGreaterThanOrEqual(639);
      expect(glossaryBox!.width).toBeGreaterThanOrEqual(639);
    }
    const sheetCenter = sheetBox!.x + sheetBox!.width / 2;
    expect(
      Math.abs(textBox!.x + textBox!.width / 2 - sheetCenter),
    ).toBeLessThanOrEqual(2);
    expect(
      Math.abs(glossaryBox!.x + glossaryBox!.width / 2 - sheetCenter),
    ).toBeLessThanOrEqual(2);

    // Quick facts read with the same weight and size as the story body, and
    // Word to know meanings never drop under 16px.
    const type = await dialog.evaluate((node) => {
      const body = node.querySelector('[data-reader-body]')!;
      const fact = node.querySelector('[data-reader-facts] .story__fact')!;
      const meaning = node.querySelector('.reader__glossary-meaning')!;
      const bodyStyle = getComputedStyle(body);
      const factStyle = getComputedStyle(fact);
      return {
        bodyWeight: bodyStyle.fontWeight,
        factWeight: factStyle.fontWeight,
        bodySize: parseFloat(bodyStyle.fontSize),
        factSize: parseFloat(factStyle.fontSize),
        meaningSize: parseFloat(getComputedStyle(meaning).fontSize),
      };
    });
    expect(type.factWeight).toBe(type.bodyWeight);
    expect(type.factSize).toBe(type.bodySize);
    expect(type.meaningSize).toBeGreaterThanOrEqual(16);

    // The dialog body scrolls with a thin scrollbar on every viewport.
    expect(
      await dialog
        .locator('.modal__body')
        .evaluate((node) => getComputedStyle(node).scrollbarWidth),
    ).toBe('thin');

    // Android / browser Back still closes the reader one level.
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Brachiosaurus keeps its head in the phone crop and updated photo alts are set', async ({
    page,
  }) => {
    const brachiosaurus = FULL_STORIES.find(
      (article) => article.id === 'brachiosaurus',
    )!;
    const ankylosaurus = FULL_STORIES.find(
      (article) => article.id === 'ankylosaurus',
    )!;
    const stegosaurus = FULL_STORIES.find(
      (article) => article.id === 'stegosaurus',
    )!;
    const therizinosaurus = FULL_STORIES.find(
      (article) => article.id === 'therizinosaurus',
    )!;
    expect(brachiosaurus.photoFocus).toBe('40% 0%');
    expect(ankylosaurus.photoAlt).toBe(
      'A life-size Ankylosaurus model with armor plates and a tail club in a museum',
    );
    expect(ankylosaurus.photoFocus).toBe('50% 50%');
    expect(stegosaurus.photoFocus).toBe('50% 100%');
    expect(therizinosaurus.photoAlt).toBe(
      'Therizinosaurus arm bones in a museum',
    );

    await page.goto('/');
    await showAllCards(page.locator('[data-explore-shelf]'));
    const cardPhoto = page.locator('[data-article-photo="brachiosaurus"]');
    await expect(cardPhoto).toBeVisible();
    expect(
      await cardPhoto.evaluate((node) => getComputedStyle(node).objectPosition),
    ).toBe('40% 0%');
  });

  test('tablet story blocks share one centered 640px left edge', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'tablet', 'tablet layout only');
    await page.goto('/');

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const blocks = await reader.evaluate((node) => {
      const selectors = {
        eyebrow: '[data-reader-eyebrow]',
        title: '#article-reader-title',
        hook: '.reader__hook',
        prose: '[data-reader-body]',
        facts: '[data-reader-facts]',
        quiz: '[data-reader-quiz]',
        next: '[data-reader-next]',
      };
      return Object.fromEntries(
        Object.entries(selectors).map(([name, selector]) => {
          const box = node.querySelector(selector)!.getBoundingClientRect();
          return [name, { x: box.x, width: box.width }];
        }),
      ) as Record<string, { x: number; width: number }>;
    });
    for (const [name, box] of Object.entries(blocks)) {
      expect(Math.abs(box.x - blocks.title.x), name).toBeLessThanOrEqual(2);
      expect(box.width, name).toBeLessThanOrEqual(640.5);
    }
    expect(Math.abs(blocks.prose.width - 640)).toBeLessThanOrEqual(2);
    expect(Math.abs(blocks.quiz.width - 640)).toBeLessThanOrEqual(2);
    expect(Math.abs(blocks.next.width - 640)).toBeLessThanOrEqual(2);

    await page.goBack();
    await expect(reader).toBeHidden();

    // Today's Discovery reuses the same reader and single left edge too.
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    const discovery = page.getByRole('dialog');
    await expect(discovery).toBeVisible();
    const discoveryBlocks = await discovery.evaluate((node) => {
      const selectors = {
        eyebrow: '[data-reader-eyebrow]',
        title: '#article-reader-title',
        prose: '[data-reader-body]',
        facts: '[data-reader-facts]',
      };
      return Object.fromEntries(
        Object.entries(selectors).map(([name, selector]) => {
          const box = node.querySelector(selector)!.getBoundingClientRect();
          return [name, { x: box.x, width: box.width }];
        }),
      ) as Record<string, { x: number; width: number }>;
    });
    for (const [name, box] of Object.entries(discoveryBlocks)) {
      expect(
        Math.abs(box.x - discoveryBlocks.title.x),
        name,
      ).toBeLessThanOrEqual(2);
    }
    expect(Math.abs(discoveryBlocks.prose.width - 640)).toBeLessThanOrEqual(2);
    await page.goBack();
    await expect(discovery).toBeHidden();
  });

  test('empty search offers three story picks and Surprise Me, all Back-aware', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = shelf.getByRole('searchbox');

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

    const surprise = empty.locator('[data-shelf-empty-surprise]');
    await expect(surprise).toBeVisible();
    await expect(surprise).toContainText(copy.explore.surpriseMe);
    const surpriseBox = await surprise.boundingBox();
    expect(surpriseBox).not.toBeNull();
    expect(surpriseBox!.height).toBeGreaterThanOrEqual(56);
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

    // The favorites-empty state also offers picks and Surprise Me.
    await search.fill('');
    await shelf.locator('.shelf__fav-filter').click();
    await expect(empty).toBeVisible();
    await expect(empty.locator('[data-shelf-try-card]')).toHaveCount(3);
    await expect(empty.locator('[data-shelf-empty-surprise]')).toBeVisible();
  });

  test('empty search on Explore searches every story and a shelf page has no search box', async ({
    page,
  }) => {
    await page.goto('/');

    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const search = home.getByRole('searchbox');
    const empty = home.locator('[data-shelf-empty]');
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
    await search.fill('');
    await spaceChip.click();
    const spacePage = page.locator('[data-shelf-page]');
    await expect(spacePage).toBeVisible();
    await expect(spacePage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.space,
    );
    await expect(spacePage.getByRole('searchbox')).toHaveCount(0);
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

    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const favorites = home.locator('.shelf__fav-filter');
    const search = home.getByRole('searchbox');
    await favorites.click();
    const favoritesPage = page.locator('[data-shelf-page]');
    await expect(favoritesPage).toBeVisible();
    await expect(favoritesPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.favorites,
    );
    await expect(favoritesPage.getByRole('searchbox')).toHaveCount(0);
    await expect(
      favoritesPage.locator('[data-article-card="great-white-shark"]'),
    ).toBeVisible();
    await expect(
      favoritesPage.locator('[data-article-card="blue-whale"]'),
    ).toHaveCount(0);

    // Back home, search still looks past My favorites at all stories.
    await favoritesPage.locator('[data-shelf-back]').click();
    await expect(home).toBeVisible();
    await search.fill('whale');
    await expect(home.locator('[data-article-card="blue-whale"]')).toBeVisible();
    await expect(search).toHaveValue('whale');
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

    const heart = shelf.locator('[data-favorite-toggle="blue-whale"]');
    await expect(heart).toHaveAttribute('aria-pressed', 'true');
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    // The old "Because you liked Blue Whale" line is gone and, with no hearts
    // or reads left, so is the Picked for you row.
    await expect(page.getByText(oldReason)).toHaveCount(0);
    await expect(trail).toHaveCount(0);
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

    // A kid hearts Blue Whale, then walks over to the History shelf page.
    await home.locator('[data-favorite-toggle="blue-whale"]').click();
    await expect(
      home.locator('[data-favorite-toggle="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'true');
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
      home.locator('.shelf__cats [aria-pressed], .shelf__cats [data-active]'),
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

  test('Rex pops in once on Word to know and guide an empty search', async ({
    page,
  }, testInfo) => {
    // T-MOTION1: this test checks the one-shot pop-in before turning it off.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = shelf.getByRole('searchbox');

    // Empty search: the magnifying Rex turns a typo into a next step.
    await search.fill('zzzz');
    const empty = shelf.locator('[data-shelf-empty]');
    await expect(empty).toBeVisible();
    const emptyRex = empty.locator('[data-rex-pose="magnifying"]');
    await expect(emptyRex).toBeVisible();
    await expect(emptyRex).toHaveAttribute('alt', '');
    await expect(emptyRex).toHaveAttribute('aria-hidden', 'true');

    const emptyInfo = await emptyRex.evaluate((node) => {
      const img = node as HTMLImageElement;
      const style = getComputedStyle(img);
      return {
        loaded: img.complete && img.naturalWidth > 0,
        src: img.getAttribute('src') ?? '',
        sameOrigin: new URL(img.currentSrc).origin === window.location.origin,
        animation: style.animationName,
        duration: style.animationDuration,
        iterations: style.animationIterationCount,
        // Layout width, not the shrinking pop-in transform.
        width: parseFloat(style.width),
      };
    });
    expect(emptyInfo.loaded).toBe(true);
    expect(emptyInfo.src).toContain('media/mascot/rex-magnifying.webp');
    expect(emptyInfo.src).not.toMatch(/^https?:/);
    // The pose is bundled with the app, never fetched from a CDN.
    expect(emptyInfo.sameOrigin).toBe(true);
    // One crisp 350ms pop-in, never a looping cartoon.
    expect(emptyInfo.animation).toBe('rex-pop-in');
    expect(emptyInfo.duration).toBe('0.35s');
    expect(emptyInfo.iterations).toBe('1');
    expect(emptyInfo.width).toBeGreaterThanOrEqual(100);
    if (testInfo.project.name === 'tablet') {
      expect(emptyInfo.width).toBeGreaterThanOrEqual(120);
    }

    // Clearing the search removes the fallback and its mascot.
    await search.fill('');
    await expect(empty).toHaveCount(0);

    // Reader: one Rex per story. The peeking mascot on Word to know stays;
    // Quick facts carry no mascot at all.
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const facts = reader.locator('[data-reader-facts]');
    await expect(facts).toBeVisible();
    await expect(reader.locator('[data-rex-pose]')).toHaveCount(1);
    await expect(facts.locator('[data-rex-pose]')).toHaveCount(0);
    const peek = reader.locator(
      '[data-reader-glossary] [data-rex-pose="peeking"]',
    );
    await expect(peek).toBeVisible();
    await expect(peek).toHaveAttribute('alt', '');

    // Reduced motion turns the pop-in off completely.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(
      await peek.evaluate((node) => getComputedStyle(node).animationName),
    ).toBe('none');

    // Android / browser Back still closes the reader one level.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('full-screen views close from one Back exit and compact dialogs from a 56px X', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const heading = page.getByRole('heading', {
      level: 1,
      name: copy.tabs.explore.title,
    });

    // Today's Discovery: one tap on Back leaves the story; no X or bottom close.
    const discovery = todaysDiscovery();
    const trigger = page.getByRole('button', { name: copy.discovery.cta });
    const story = page.getByRole('dialog', {
      name: discovery.title,
    });

    await trigger.click();
    await expect(story).toBeVisible();
    await expect(story).toHaveAttribute('data-modal-variant', 'page');
    const discoveryOverlay = await story.evaluate((panel) => {
      const style = getComputedStyle(panel.parentElement!);
      return {
        background: style.backgroundColor,
        backdropFilter: style.backdropFilter,
      };
    });
    expect(discoveryOverlay.background).toBe('rgba(0, 0, 0, 0)');
    expect(discoveryOverlay.backdropFilter).toBe('none');
    const storyBox = await story.boundingBox();
    const discoveryTopbar = (await page.locator('.topbar').boundingBox())!;
    expect(storyBox).not.toBeNull();
    expect(storyBox!.y).toBeGreaterThanOrEqual(
      discoveryTopbar.y + discoveryTopbar.height - 1,
    );
    expect(storyBox!.y + storyBox!.height).toBeGreaterThanOrEqual(
      page.viewportSize()!.height - 1,
    );
    if (testInfo.project.name === 'phone') {
      expect(storyBox!.x).toBeLessThanOrEqual(1);
      expect(storyBox!.width).toBeGreaterThanOrEqual(PHONE.width - 1);
    } else {
      const discoveryRail = (await page.locator('.tabbar').boundingBox())!;
      expect(storyBox!.x).toBeGreaterThanOrEqual(
        discoveryRail.x + discoveryRail.width - 1,
      );
      expect(storyBox!.width).toBeGreaterThanOrEqual(TABLET.width - 148 - 1);
    }

    await expect(story.locator('[data-overlay-close]')).toHaveCount(0);
    expect(copy.explore.readerBack).toBe('Back');
    const back = story.locator('[data-reader-back]');
    await expect(back).toHaveText(copy.explore.readerBack);

    const backBox = await back.boundingBox();
    const panelBox = await story.boundingBox();
    expect(backBox).not.toBeNull();
    expect(panelBox).not.toBeNull();
    expect(backBox!.width).toBeGreaterThanOrEqual(56);
    expect(backBox!.height).toBeGreaterThanOrEqual(56);
    // The one exit sits on the left side of the pinned top bar.
    expect(backBox!.x).toBeLessThan(panelBox!.x + panelBox!.width / 2);
    expect(backBox!.y).toBeLessThan(panelBox!.y + 64);

    await back.click();
    await expect(story).toBeHidden();
    await expect(heading).toBeVisible();
    await expect(trigger).toBeFocused();

    // T-READER1b: the discovery page has no dimmed backdrop, so a corner tap
    // stays on the page and Android/browser Back closes it in one step.
    await trigger.click();
    await expect(story).toBeVisible();
    await page.locator('.overlay').click({ position: { x: 4, y: 4 } });
    await expect(story).toBeVisible();
    await page.goBack();
    await expect(story).toBeHidden();
    await expect(heading).toBeVisible();

    // The Explore reader carries the same single Back exit, and the pinned top
    // bar keeps its place while a long story scrolls in the body wrapper.
    // A short story fits a phone screen, so cap the body to force scrolling.
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-overlay-close]')).toHaveCount(0);

    const readerBody = reader.locator('[data-modal-body]');
    const scrolled = await readerBody.evaluate((body) => {
      (body as HTMLElement).style.maxHeight = '300px';
      body.scrollTop = body.scrollHeight;
      return body.scrollTop;
    });
    expect(scrolled).toBeGreaterThan(0);

    const readerPanel = await reader.boundingBox();
    const readerBar = await reader.locator('[data-modal-bar]').boundingBox();
    const readerBodyBox = await readerBody.boundingBox();
    const readerBack = await reader
      .locator('[data-reader-back]')
      .boundingBox();
    expect(readerPanel).not.toBeNull();
    expect(readerBar).not.toBeNull();
    expect(readerBodyBox).not.toBeNull();
    expect(readerBack).not.toBeNull();
    expect(readerBack!.y).toBeLessThan(readerPanel!.y + 64);
    // The pinned bar ends before the scrollable body begins, so scrolled body
    // text can never slide under the top controls.
    expect(readerBar!.y + readerBar!.height).toBeLessThanOrEqual(
      readerBodyBox!.y + 1,
    );
    expect(readerBack!.y + readerBack!.height).toBeLessThanOrEqual(
      readerBodyBox!.y + 1,
    );

    await reader.locator('[data-reader-back]').click();
    await expect(reader).toBeHidden();
    await expect(heading).toBeVisible();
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

    // The shortest shelf label, so it never slides under the count badge.
    const allTile = page.locator('.shelf-cat[data-category="all"]');
    await expect(allTile.locator('.shelf-cat__label')).toHaveText(
      copy.explore.allSubjects,
    );
    const labelFit = await allTile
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

    const gold = await computedToken(page, '--accent-gold-ink');
    // T-NEW6: Today's Discovery eyebrow is yellow over the dark photo fade;
    // the real-pixel test in themes.spec.ts checks its ratio on real photos.
    const eyebrowColor = await page
      .locator('.discovery-hero__eyebrow')
      .evaluate((node) => getComputedStyle(node).color);
    expect(normalizeCssColor(eyebrowColor)).toBe(
      normalizeCssColor(await computedToken(page, '--accent-gold')),
    );

    const badge = await measure('.shelf-card__badge');
    expect(normalizeCssColor(badge.color)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
    );
    expect(badge.ratio).toBeGreaterThanOrEqual(4.5);

    const surfaceCard = await computedToken(page, '--surface-card');
    const placeholder = await page
      .locator('#explore-search')
      .evaluate((node) => ({
        color: getComputedStyle(node, '::placeholder').color,
        background: getComputedStyle(node).backgroundColor,
      }));
    expect(placeholder.background).toBe(surfaceCard);
    expect(placeholder.color).toBe(await computedToken(page, '--ink-faint'));
    const faintInfo = contrastRatio(placeholder.color, placeholder.background);
    expect(faintInfo).toBeGreaterThanOrEqual(4.8);

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const factsLabel = await reader.locator('.story__facts-label').evaluate(
      (node) => getComputedStyle(node).color,
    );
    expect(normalizeCssColor(factsLabel)).toBe(normalizeCssColor(gold));
    await page.goBack();
    await expect(reader).toBeHidden();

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
      '.shelf__results',
      '.shelf-card__badge',
      '.shelf-card__title',
      '.shelf-card__hook',
      '.tabbar__label',
    ]) {
      await expectScaleSize(selector);
    }
    expect(await sizeOf('.discovery-hero__eyebrow')).toBeGreaterThanOrEqual(14);
    expect(await sizeOf('.shelf-cat__label')).toBeGreaterThanOrEqual(14);
    expect(await sizeOf('.shelf-cat__count')).toBeGreaterThanOrEqual(14);

    // Reader text, Word to know and "Question 1 of 3".
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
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
      '[data-quiz-progress]',
    ]) {
      await expectScaleSize(selector);
    }
    expect(await sizeOf('[data-quiz-progress]')).toBeGreaterThanOrEqual(14);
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

  test('subject chips keep quiet edges with read progress pills and open their shelf page', async ({
    page,
  }) => {
    await page.goto('/');

    const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
    const quietChip = home.locator('.shelf-cat[data-category="space"]');
    await expect(
      home.locator('.shelf__cats [aria-pressed], .shelf__cats [data-active]'),
    ).toHaveCount(0);

    const readChip = (selector: string) =>
      page.locator(selector).evaluate((node) => {
        const style = getComputedStyle(node);
        const badge = node.querySelector('.shelf-cat__count')!;
        const label = node.querySelector('.shelf-cat__label')!;
        const mark = node.querySelector('.shelf-cat__mark')!;
        const badgeStyle = getComputedStyle(badge);
        const chip = node.getBoundingClientRect();
        const badgeBox = badge.getBoundingClientRect();
        const labelBox = label.getBoundingClientRect();
        const markBox = mark.getBoundingClientRect();
        return {
          borderWidth: style.borderTopWidth,
          borderColor: style.borderTopColor,
          badgeText: badge.textContent?.trim() ?? '',
          badgeFontSize: parseFloat(badgeStyle.fontSize),
          badgePadding: parseFloat(badgeStyle.paddingRight),
          badgeHeight: badgeBox.height,
          badgeWidth: badgeBox.width,
          badgeWhiteSpace: badgeStyle.whiteSpace,
          // Progress stacks under the label, left aligned beside the medallion.
          gapFromLabel: badgeBox.top - labelBox.bottom,
          leftAlign: Math.abs(badgeBox.left - labelBox.left),
          insideChip:
            badgeBox.left >= chip.left - 0.5 &&
            badgeBox.right <= chip.right + 0.5,
          clearOfMark: badgeBox.left >= markBox.right - 1,
        };
      });

    const active = await readChip('.shelf-cat[data-category="all"]');
    const quiet = await readChip('.shelf-cat[data-category="space"]');

    // T-NEW7a: every home chip has the same quiet 1.5px edge, never a picked one.
    // Chromium floors fractional border widths, so a 1.5px quiet edge computes to 1px.
    for (const chip of [active, quiet]) {
      expect(parseFloat(chip.borderWidth)).toBeGreaterThanOrEqual(1);
      expect(parseFloat(chip.borderWidth)).toBeLessThan(2);
    }
    expect(active.borderColor).toBe(quiet.borderColor);

    // Fresh local data shows each shelf's size with no zeros.
    expect(active.badgeText).toBe(`${FULL_STORIES.length} stories`);
    expect(quiet.badgeText).toBe(
      `${
        FULL_STORIES.filter((article) => article.category === 'space')
          .length
      } stories`,
    );

    for (const chip of [active, quiet]) {
      // Progress pills stay readable (14px floor), one line, under the label.
      expect(chip.badgeText).toMatch(/^\d+ stories$/);
      expect(chip.badgeFontSize).toBeGreaterThanOrEqual(14);
      expect(chip.badgeWhiteSpace).toBe('nowrap');
      expect(chip.badgePadding).toBeLessThanOrEqual(7.5);
      expect(chip.badgeHeight).toBeLessThanOrEqual(26);
      // 90px leaves room for a wider fallback font before Atkinson swaps in.
      expect(chip.badgeWidth).toBeLessThanOrEqual(90);
      expect(chip.gapFromLabel).toBeGreaterThanOrEqual(-1);
      expect(chip.gapFromLabel).toBeLessThanOrEqual(4);
      expect(chip.leftAlign).toBeLessThanOrEqual(1);
      expect(chip.insideChip).toBe(true);
      expect(chip.clearOfMark).toBe(true);
    }

    // Tapping Space opens its page in the Space color with its title and count.
    await quietChip.click();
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
    await expect(spacePage.locator('.shelf__cats')).toHaveCount(0);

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
    const chips = home.locator('.shelf-cat');
    await expect(chips).toHaveCount(EXPLORE_CATEGORIES.length + 1);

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
    const idle = before.find((chip) => chip.category === 'space')!;
    for (const chip of before) {
      // Only the press animates; every home chip shares the same quiet look.
      expect(chip.transition).toBe('transform');
      expect(chip.active).toBeNull();
      expect(chip.background).toBe(idle.background);
      expect(chip.border).toBe(idle.border);
    }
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
            chips: document.querySelectorAll('.shelf__cats .shelf-cat').length,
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

  test('category tiles stay compact, count sits above grid, favorites read as buttons', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');

    // Compact category tiles: the 56px floor is covered above; verify the
    // new upper bounds and compact medallion footprint here.
    for (const tile of await shelf.locator('.shelf-cat').all()) {
      const box = await tile.boundingBox();
      expect(box).not.toBeNull();
      // Every name on one line keeps the row at 60px; a long shelf name may
      // take two lines and then its whole row grows with it.
      const lines = Math.max(
        ...(await shelf.locator('.shelf-cat__label').evaluateAll((nodes) =>
          nodes.map((node) =>
            Math.round(
              node.getBoundingClientRect().height /
                parseFloat(getComputedStyle(node).lineHeight),
            ),
          ),
        )),
      );
      expect(lines).toBeLessThanOrEqual(2);
      expect(box!.height).toBeLessThanOrEqual(lines === 2 ? 76 : 60);
      const mark = await tile.locator('.shelf-cat__mark').boundingBox();
      expect(mark).not.toBeNull();
      expect(mark!.width).toBeLessThanOrEqual(38);
      expect(mark!.height).toBeLessThanOrEqual(38);
    }

    // Count label sits directly above the story grid, and is hidden on a
    // phone when no search or filter is on because the All chip has the count.
    const results = shelf.locator('[data-shelf-results]');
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
    if (testInfo.project.name === 'phone') {
      await expect(results).toBeHidden();
    } else {
      await expect(results).toHaveText(`${FULL_STORIES.length} stories`);
      const order = await readResults();
      expect(order.directlyBeforeGrid).toBe(true);
      expect(order.gap).toBeGreaterThanOrEqual(0);
      expect(order.gap).toBeLessThanOrEqual(20);
    }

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
    const card = shelf.locator('[data-article-card]').first();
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
    const shelf = page.locator('[data-explore-shelf]');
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
    await shelf.getByRole('searchbox').fill('Blue Whale');
    const readCard = shelf.locator('[data-article-card="blue-whale"]');
    await expect(readCard).toBeVisible();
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

    // Every other Explore shortcut shares the cream .wb-btn--ghost style.
    // On phones My favorites is the shelf chip right after All instead.
    const ghostSelectors =
      testInfo.project.name === 'phone'
        ? ['[data-surprise-me]', '.shelf-card__fav']
        : ['.shelf__fav-filter', '[data-surprise-me]', '.shelf-card__fav'];
    for (const selector of ghostSelectors) {
      const control = shelf.locator(selector).first();
      await expect(control).toHaveClass(/\bwb-btn\b/);
      await expect(control).toHaveClass(/\bwb-btn--ghost\b/);
    }
    const readButtonStyle = (selector: string) =>
      shelf
        .locator(selector)
        .first()
        .evaluate((node) => {
          const style = getComputedStyle(node);
          return {
            background: style.backgroundColor,
            border: style.borderTopColor,
            shadow: style.boxShadow,
          };
        });
    if (testInfo.project.name === 'tablet') {
      const secondaryStyles = await Promise.all([
        readButtonStyle('.shelf__fav-filter'),
        readButtonStyle('[data-surprise-me]'),
      ]);
      for (const style of secondaryStyles) {
        expect(style).toEqual(secondaryStyles[0]);
      }
    } else {
      const favChip = shelf.locator('.shelf__fav-filter').first();
      await expect(favChip).toHaveClass(/\bshelf-fav-chip\b/);
      const favBox = await favChip.boundingBox();
      expect(favBox!.height).toBeGreaterThanOrEqual(56);
    }

    if (testInfo.project.name === 'tablet') {
      // Tablet: search, My favorites and Surprise Me share one row, so the
      // first row of story photos shows more.
      const searchBox = (await shelf.locator('.shelf__search').boundingBox())!;
      const favBox = (await shelf.locator('.shelf__fav-filter').boundingBox())!;
      const surpriseBox = (await shelf
        .locator('[data-surprise-me]')
        .boundingBox())!;
      expect(Math.abs(favBox.y - searchBox.y)).toBeLessThanOrEqual(1);
      expect(searchBox.width).toBeGreaterThanOrEqual(300);
      const favGap = favBox.x - (searchBox.x + searchBox.width);
      expect(favGap).toBeGreaterThanOrEqual(7);
      expect(favGap).toBeLessThanOrEqual(9);
      expect(Math.abs(surpriseBox.y - favBox.y)).toBeLessThanOrEqual(1);
      const gap = surpriseBox.x - (favBox.x + favBox.width);
      expect(gap).toBeGreaterThanOrEqual(7);
      expect(gap).toBeLessThanOrEqual(9);
    } else {
      // Phone: Surprise Me sits beside search; with no saved heart yet,
      // favorites sits last after the topic shelves (T-KID1).
      const searchBox = (await shelf.locator('.shelf__search').boundingBox())!;
      const surpriseBox = (await shelf
        .locator('[data-surprise-me]')
        .boundingBox())!;
      expect(Math.abs(surpriseBox.y - searchBox.y)).toBeLessThanOrEqual(1);
      const searchGap = surpriseBox.x - (searchBox.x + searchBox.width);
      expect(searchGap).toBeGreaterThanOrEqual(7);
      expect(searchGap).toBeLessThanOrEqual(9);
      const lastShelfBox = (await shelf
        .locator(
          `.shelf__cats [data-category="${EXPLORE_CATEGORIES.at(-1)}"]`,
        )
        .boundingBox())!;
      const favBox = (await shelf.locator('.shelf__fav-filter').boundingBox())!;
      expect(Math.abs(favBox.y - lastShelfBox.y)).toBeLessThanOrEqual(1);
      const favGap = favBox.x - (lastShelfBox.x + lastShelfBox.width);
      expect(favGap).toBeGreaterThanOrEqual(7);
      expect(favGap).toBeLessThanOrEqual(9);
    }

    // Days Old moved to My Trophies, so Explore has no Try this card.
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
          const card = shelf.locator('[data-article-card]').nth(index);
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
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');

    // Read-only pills on cards, subject tiles and the favorites filter are
    // flat tinted labels: no hard bottom lip, gloss dot or shadow.
    for (const selector of ['.shelf-card__badge', '.shelf-cat__count']) {
      const pill = await shelf
        .locator(selector)
        .first()
        .evaluate((node) => {
          const style = getComputedStyle(node);
          return {
            boxShadow: style.boxShadow,
            background: style.backgroundColor,
            radius: parseFloat(style.borderTopLeftRadius),
          };
        });
      expect(pill.boxShadow, selector).toBe('none');
      expect(pill.background, selector).not.toBe('rgba(0, 0, 0, 0)');
      expect(pill.radius, selector).toBeGreaterThan(100);
    }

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
      '.shelf-cat[data-category="all"]',
      '.shelf__fav-filter',
      '.shelf-card',
    ]) {
      const style = await page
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
    await shelf.getByRole('searchbox').fill('zzzz');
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

  test('reader shows a Word to know glossary that search can reach', async ({
    page,
  }, testInfo) => {
    // T-MOTION1: this test checks the peeking Rex pop-in animation.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Every Starter story ships at least one word, so no reader ends empty.
    for (const article of FULL_STORIES) {
      expect(article.glossary?.length, article.id).toBeGreaterThan(0);
      for (const entry of article.glossary ?? []) {
        expect(entry.word.trim(), article.id).not.toBe('');
        expect(entry.meaning.trim(), article.id).not.toBe('');
        expect(entry.meaning, article.id).not.toContain('—');
      }
    }

    const petra = FULL_STORIES.find((article) => article.id === 'petra')!;
    const glossary = petra.glossary ?? [];

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const search = shelf.getByRole('searchbox');

    // In Petra "pressed" is only in the glossary meaning, so a hit proves the
    // mini-glossary is part of search and not just reader decoration.
    await search.fill('pressed');
    await expectOnlyRealMatches(
      shelf.locator('[data-article-card]'),
      'pressed',
    );
    await expect(
      shelf.locator('[data-article-card="petra"]'),
    ).toBeVisible();
    await search.fill('');
    await expect(shelf.locator('[data-article-card]')).toHaveCount(
      Math.min(24, FULL_STORIES.length),
    );

    await showAllCards(shelf);
    await shelf
      .locator('[data-article-card="petra"] [data-article-open]')
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const card = dialog.locator('[data-reader-glossary]');
    await expect(card).toBeVisible();
    await expect(card.locator('[data-reader-glossary-label]')).toHaveText(
      copy.explore.wordToKnow,
    );

    const items = card.locator('.reader__glossary-item');
    await expect(items).toHaveCount(glossary.length);
    for (const entry of glossary) {
      const item = card.locator(`[data-glossary-word="${entry.word}"]`);
      await expect(item).toBeVisible();
      await expect(item.locator('dt')).toHaveText(entry.word);
      await expect(item.locator('dd')).toHaveText(entry.meaning);
    }
    expect(await card.innerText()).not.toContain('—');

    // A flat read-only card with a readable word/meaning step, never a
    // pressable bevel, and no sideways overflow on either viewport.
    const layout = await card.evaluate((node) => {
      const style = getComputedStyle(node);
      const word = node.querySelector('dt')!;
      const meaning = node.querySelector('dd')!;
      return {
        shadow: style.boxShadow,
        overflow: node.scrollWidth - node.clientWidth,
        width: node.getBoundingClientRect().width,
        wordSize: parseFloat(getComputedStyle(word).fontSize),
        meaningSize: parseFloat(getComputedStyle(meaning).fontSize),
        meaningColor: getComputedStyle(meaning).color,
        background: getComputedStyle(node).backgroundColor,
      };
    });
    expect(layout.shadow).toBe('none');
    expect(layout.overflow).toBeLessThanOrEqual(1);
    expect(layout.wordSize).toBeGreaterThan(layout.meaningSize);
    expect(layout.meaningSize).toBeGreaterThanOrEqual(16);
    expect(
      contrastRatio(layout.meaningColor, layout.background),
    ).toBeGreaterThanOrEqual(4.5);

    const panelBox = await dialog.boundingBox();
    expect(panelBox).not.toBeNull();
    expect(layout.width).toBeLessThanOrEqual(panelBox!.width);

    // Rex peeks over the Word to know card, bundled and decorative.
    const peek = card.locator('[data-rex-pose="peeking"]');
    await expect(peek).toBeVisible();
    await expect(peek).toHaveAttribute('alt', '');
    await expect(peek).toHaveAttribute('aria-hidden', 'true');
    const peekInfo = await peek.evaluate((node) => {
      const img = node as HTMLImageElement;
      const style = getComputedStyle(img);
      return {
        loaded: img.complete && img.naturalWidth > 0,
        src: img.getAttribute('src') ?? '',
        animation: style.animationName,
        iterations: style.animationIterationCount,
        width: parseFloat(style.width),
      };
    });
    expect(peekInfo.loaded).toBe(true);
    expect(peekInfo.src).toContain('media/mascot/rex-peeking.webp');
    expect(peekInfo.src).not.toMatch(/^https?:/);
    expect(peekInfo.animation).toBe('rex-pop-in');
    expect(peekInfo.iterations).toBe('1');
    expect(peekInfo.width).toBeGreaterThanOrEqual(56);

    // Let the one-shot pop-in settle, then check Rex never covers the meanings.
    await peek.evaluate(async (node) => {
      await Promise.all(
        node.getAnimations().map((animation) =>
          animation.finished.catch(() => undefined),
        ),
      );
    });
    const peekBox = await peek.boundingBox();
    const cardBox = await card.boundingBox();
    expect(peekBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    expect(peekBox!.x).toBeGreaterThanOrEqual(panelBox!.x);
    expect(peekBox!.x + peekBox!.width).toBeLessThanOrEqual(
      panelBox!.x + panelBox!.width,
    );
    for (const entry of glossary) {
      const itemBox = await card
        .locator(`[data-glossary-word="${entry.word}"]`)
        .boundingBox();
      expect(itemBox).not.toBeNull();
      const overlaps =
        peekBox!.x < itemBox!.x + itemBox!.width &&
        itemBox!.x < peekBox!.x + peekBox!.width &&
        peekBox!.y < itemBox!.y + itemBox!.height &&
        itemBox!.y < peekBox!.y + peekBox!.height;
      expect(overlaps).toBe(false);
    }

    // On a phone, Rex peeks above the list so definitions get the full width.
    if (testInfo.project.name === 'phone') {
      const listBox = await card.locator('.reader__glossary-list').boundingBox();
      const meaningBox = await card
        .locator('.reader__glossary-meaning')
        .first()
        .boundingBox();
      expect(listBox).not.toBeNull();
      expect(meaningBox).not.toBeNull();
      expect(listBox!.y).toBeGreaterThanOrEqual(peekBox!.y + peekBox!.height - 1);
      expect(meaningBox!.width).toBeGreaterThan(cardBox!.width - 50);
    }

    // Back steps out of the story instead of leaving the app.
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('a Space story shows its question hook on a Keep exploring card', async ({
    page,
  }) => {
    const spaceStory = FULL_STORIES.find(
      (article) => article.id === 'sun',
    )!;
    const pick = relatedStories(spaceStory).find(
      (candidate) =>
        candidate.category === 'space' &&
        candidate.hook.trim().endsWith('?'),
    )!;
    expect(pick).toBeTruthy();

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await showAllCards(shelf);
    await shelf
      .locator('[data-article-card="sun"] [data-article-open]')
      .click();
    const dialog = page.getByRole('dialog', { name: spaceStory.title });
    await expect(dialog).toBeVisible();
    const card = dialog.locator(`[data-reader-next-story="${pick.id}"]`);
    await expect(card).toBeVisible();
    await expect(card.locator('[data-reader-next-hook]')).toHaveText(
      pick.hook.trim(),
    );
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('reader ends with two Keep exploring cards that open the next story at the top', async ({
    page,
  }, testInfo) => {
    // Every Starter story suggests two other real stories, never itself.
    for (const article of FULL_STORIES) {
      const picks = relatedStories(article);
      expect(picks).toHaveLength(READER_RELATED_COUNT);
      expect(new Set(picks.map((pick) => pick.id)).size).toBe(
        READER_RELATED_COUNT,
      );
      for (const pick of picks) {
        expect(pick.id).not.toBe(article.id);
      }
      // Stable order so reopening a story never shuffles its cards.
      expect(relatedStories(article).map((pick) => pick.id)).toEqual(
        picks.map((pick) => pick.id),
      );
    }

    // A pack's own `related` ids lead, and unknown ids fill from the shelf.
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const custom = relatedStories({
      ...whale,
      related: ['petra', 'not-a-real-story'],
    });
    expect(custom[0].id).toBe('petra');
    expect(custom).toHaveLength(READER_RELATED_COUNT);
    expect(custom[1].id).not.toBe('petra');
    expect(custom[1].id).not.toBe('blue-whale');
    expect(FULL_STORIES.map((article) => article.id)).toContain(
      custom[1].id,
    );

    // T-FIX24: the story just left is skipped when other picks can fill both
    // cards, so hops never ping-pong straight back.
    const avoiding = relatedStories(
      { ...whale, related: ['petra', 'giant-squid', 'narwhal'] },
      READER_RELATED_COUNT,
      ['petra'],
    );
    expect(avoiding).toHaveLength(READER_RELATED_COUNT);
    expect(avoiding.map((pick) => pick.id)).not.toContain('petra');

    const next = relatedStories(whale);

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const section = dialog.locator('[data-reader-next]');
    await expect(section).toBeVisible();
    await expect(section.locator('[data-reader-next-label]')).toHaveText(
      copy.explore.keepExploring,
    );
    expect(await section.innerText()).not.toContain('—');

    const cards = section.locator('[data-reader-next-story]');
    await expect(cards).toHaveCount(READER_RELATED_COUNT);
    for (const pick of next) {
      const card = section.locator(`[data-reader-next-story="${pick.id}"]`);
      await expect(card).toBeVisible();
      const badge = copy.explore.categories[pick.category];
      // The accessible name comes from the visible badge, title and CTA, so
      // speech-input users can read what is on screen (WCAG 2.5.3).
      expect(await card.getAttribute('aria-label')).toBeNull();
      await expect(card).toHaveAccessibleName(
        new RegExp(
          `${escapeRegExp(badge)}.*${escapeRegExp(pick.title)}.*${escapeRegExp(
            copy.explore.openStory,
          )}`,
        ),
      );
      await expect(card).toContainText(badge);
      await expect(card).toContainText(pick.title);
      if (pick.hook.trim().endsWith('?')) {
        await expect(card.locator('[data-reader-next-hook]')).toHaveText(
          pick.hook.trim(),
        );
      } else {
        await expect(card.locator('[data-reader-next-hook]')).toHaveCount(0);
      }
    }

    // Both cards are chunky 56px targets that fit the reading sheet.
    const panelBox = await dialog.boundingBox();
    const firstBox = await cards.nth(0).boundingBox();
    const secondBox = await cards.nth(1).boundingBox();
    expect(panelBox).not.toBeNull();
    expect(firstBox).not.toBeNull();
    expect(secondBox).not.toBeNull();
    for (const box of [firstBox!, secondBox!]) {
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.width).toBeLessThanOrEqual(panelBox!.width);
    }
    const overflow = await section.evaluate(
      (node) => node.scrollWidth - node.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Phone stacks the cards; tablet puts them side by side.
    if (testInfo.project.name === 'phone') {
      expect(secondBox!.y).toBeGreaterThanOrEqual(
        firstBox!.y + firstBox!.height - 1,
      );
    } else {
      expect(Math.abs(secondBox!.y - firstBox!.y)).toBeLessThan(2);
      expect(secondBox!.x).toBeGreaterThanOrEqual(
        firstBox!.x + firstBox!.width - 1,
      );
    }

    // Reading down the story, then tapping a card swaps the story and lands
    // back at the top of the new one in the same single dialog.
    const modalBody = dialog.locator('[data-modal-body]');
    await modalBody.evaluate((node) => {
      node.scrollTop = 300;
    });
    expect(
      await modalBody.evaluate((node) => node.scrollTop),
    ).toBeGreaterThan(0);

    const pick = next[1];
    await section.locator(`[data-reader-next-story="${pick.id}"]`).click();

    await expect(dialog.locator('#article-reader-title')).toHaveText(pick.title);
    const pickStory = FULL_STORIES.find((article) => article.id === pick.id)!;
    await expectReaderBody(dialog, pickStory.body);
    await expect(
      dialog.locator(`[data-reader-photo="${pick.id}"]`),
    ).toBeVisible();
    expect(await page.getByRole('dialog').count()).toBe(1);
    await expect
      .poll(() => modalBody.evaluate((node) => node.scrollTop))
      .toBe(0);
    expect(await modalBody.innerText()).not.toContain('—');

    // T-FIX24: each swap adds one history step, so Back returns to the story
    // the kid came from, and one more Back closes the reader to Explore.
    await page.goBack();
    await expect(dialog.locator('#article-reader-title')).toHaveText(
      whale.title,
    );
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('T-READER5: Keep exploring cards show loaded thumbnails and the reader photo has a quiet caption line', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
    const next = relatedStories(whale);

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // The quiet line sits directly under the hero photo, matches the photo's
    // checked alt text, and stays hidden from screen readers so it is not
    // spoken twice. It is 14px at the default reading size.
    const heroButton = dialog.locator('[data-reader-photo-open]');
    const hero = dialog.locator('[data-reader-photo="blue-whale"]');
    const expectedAlt = articlePhotoAlt(whale);
    await expect(hero).toHaveAttribute('alt', expectedAlt);
    const caption = dialog.locator('[data-reader-photo-caption]');
    await expect(caption).toHaveText(expectedAlt);
    await expect(caption).toHaveAttribute('aria-hidden', 'true');
    const heroBox = await heroButton.boundingBox();
    const captionBox = await caption.boundingBox();
    expect(heroBox).not.toBeNull();
    expect(captionBox).not.toBeNull();
    expect(captionBox!.y).toBeGreaterThanOrEqual(
      heroBox!.y + heroBox!.height - 1,
    );
    const captionFontSize = await caption.evaluate(
      (node) => getComputedStyle(node).fontSize,
    );
    expect(captionFontSize).toBe('14px');

    // Both next-read cards carry their story's small thumbnail, with empty
    // alt text because the title sits beside it, using the shelf photo shape
    // and crop.
    const section = dialog.locator('[data-reader-next]');
    await expect(section).toBeVisible();
    const cards = section.locator('[data-reader-next-story]');
    await expect(cards).toHaveCount(next.length);
    expect(next).toHaveLength(READER_RELATED_COUNT);
    for (const pick of next) {
      const card = section.locator(`[data-reader-next-story="${pick.id}"]`);
      const photo = card.locator(`[data-reader-next-photo="${pick.id}"]`);
      await expect(photo).toBeVisible();
      await expect(photo).toHaveAttribute('alt', '');
      await expect
        .poll(() =>
          photo.evaluate((node) => {
            const img = node as HTMLImageElement;
            return img.complete && img.naturalWidth > 0;
          }),
        )
        .toBe(true);
      const photoInfo = await photo.evaluate((node) => {
        const img = node as HTMLImageElement;
        const style = getComputedStyle(img);
        const box = img.getBoundingClientRect();
        return {
          src: img.currentSrc || img.src,
          objectFit: style.objectFit,
          ratio: box.width / box.height,
          width: box.width,
        };
      });
      // A sharp phone screen loads the 800px photo, others the small one.
      expect(photoInfo.src).toMatch(new RegExp(`${pick.id}(-thumb)?\\.webp$`));
      expect(photoInfo.objectFit).toBe('cover');
      expect(
        Math.abs(photoInfo.ratio - 3 / 2),
        `${pick.id} thumbnail shape`,
      ).toBeLessThanOrEqual(0.03);
      expect(photoInfo.width).toBeGreaterThan(0);
      const photoBox = await photo.boundingBox();
      const titleBox = await card
        .locator('.reader__next-title')
        .boundingBox();
      expect(photoBox).not.toBeNull();
      expect(titleBox).not.toBeNull();
      expect(photoBox!.y + photoBox!.height).toBeLessThanOrEqual(
        titleBox!.y + 1,
      );
      const cardBox = await card.boundingBox();
      expect(cardBox!.height).toBeGreaterThanOrEqual(56);
      expect(cardBox!.width).toBeLessThanOrEqual(photoBox!.width + 34);
    }

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('Back steps through 3 Keep exploring hops in order, then returns to Explore at the same scroll (T-FIX24)', async ({
    page,
  }) => {
    const titleFor = (id: string) =>
      FULL_STORIES.find((article) => article.id === id)!.title;
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const reader = page.getByRole('dialog');

    // Keep Explore scrolled down before opening Pyramids of Giza, the start of
    // the known Pyramids to Petra ping-pong pair.
    const scrolledTo = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>(
        '[data-article-open="pyramids-of-giza"]',
      );
      const cardTop = card
        ? card.getBoundingClientRect().top + window.scrollY
        : 0;
      window.scrollTo(0, Math.max(0, cardTop - 120));
      return window.scrollY;
    });
    expect(scrolledTo).toBeGreaterThan(0);

    await shelf.locator('[data-article-open="pyramids-of-giza"]').click();
    await expect(reader).toBeVisible();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('pyramids-of-giza'),
    );
    // Record the Explore scroll position once the story is open, then make sure
    // the whole trail returns to exactly that spot.
    const keptScroll = await page.evaluate(() => window.scrollY);
    expect(keptScroll).toBeGreaterThan(0);

    const visited = ['pyramids-of-giza'];
    // Hop 1 lands on Petra, whose default related ids point back at Pyramids.
    await reader.locator('[data-reader-next-story="petra"]').click();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('petra'),
    );
    await expect(
      reader.locator('[data-reader-next-story="pyramids-of-giza"]'),
    ).toHaveCount(0);
    visited.push('petra');

    // Two more hops pick the first offered card each time.
    for (let hop = 0; hop < 2; hop += 1) {
      const previousId = visited[visited.length - 1];
      const cards = reader.locator('[data-reader-next-story]');
      await expect(cards).toHaveCount(READER_RELATED_COUNT);
      const nextId = await cards.first().getAttribute('data-reader-next-story');
      expect(nextId).not.toBeNull();
      expect(nextId).not.toBe(previousId);
      await cards.first().click();
      await expect(reader.locator('#article-reader-title')).toHaveText(
        titleFor(nextId!),
      );
      // The story just left is never offered back while other picks exist.
      await expect(
        reader.locator(`[data-reader-next-story="${previousId}"]`),
      ).toHaveCount(0);
      await expect(cards).toHaveCount(READER_RELATED_COUNT);
      visited.push(nextId!);
    }

    // 3 hops: Back lands on each earlier story in order.
    for (let step = visited.length - 2; step >= 0; step -= 1) {
      await page.goBack();
      await expect(reader).toBeVisible();
      await expect(reader.locator('#article-reader-title')).toHaveText(
        titleFor(visited[step]),
      );
    }

    // The 4th Back returns to Explore with its scroll position kept.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(keptScroll);
  });

  test('Explore keeps the kid place across a Notebook tab switch and a 3-story Keep exploring chain (T-FIX38b)', async ({
    page,
  }) => {
    const titleFor = (id: string) =>
      FULL_STORIES.find((article) => article.id === id)!.title;
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');

    // Switching to Notebook and back restores the shelf scroll position.
    const scrolledTo = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>(
        '[data-article-open="blue-whale"]',
      );
      const cardTop = card
        ? card.getBoundingClientRect().top + window.scrollY
        : 0;
      window.scrollTo(0, Math.max(0, cardTop - 110));
      return window.scrollY;
    });
    expect(scrolledTo).toBeGreaterThan(0);
    await page.locator('.tabbar [data-tab="notebook"]').click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(shelf).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolledTo);

    // A fresh kid has no Picked for you row yet. Open a card lower down and
    // heart the story, which makes that row appear above the grid.
    const openedTop = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>(
        '[data-article-open="pyramids-of-giza"]',
      );
      const cardTop = card
        ? card.getBoundingClientRect().top + window.scrollY
        : 0;
      window.scrollTo(0, Math.max(0, cardTop - 120));
      return (
        document
          .querySelector<HTMLElement>('[data-article-open="pyramids-of-giza"]')!
          .getBoundingClientRect().top
      );
    });
    const beforeChain = await page.evaluate(() => window.scrollY);
    expect(beforeChain).toBeGreaterThan(0);
    await expect(shelf.locator('[data-picked-for-you]')).toHaveCount(0);

    await shelf.locator('[data-article-open="pyramids-of-giza"]').click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    const heart = reader.locator('[data-reader-favorite]');
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'true');

    // 3 stories: Pyramids of Giza -> Petra -> one more Keep exploring hop.
    await reader.locator('[data-reader-next-story="petra"]').click();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('petra'),
    );
    const nextCards = reader.locator('[data-reader-next-story]');
    const nextId = await nextCards.first().getAttribute('data-reader-next-story');
    expect(nextId).not.toBeNull();
    await nextCards.first().click();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor(nextId!),
    );

    // Back walks the whole chain and then returns to Explore.
    await page.goBack();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('petra'),
    );
    await page.goBack();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('pyramids-of-giza'),
    );
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();

    // Picked for you now appears, moving the grid down. The opened card stays
    // at the same height on screen instead of landing about 110px off.
    await expect(shelf.locator('[data-picked-for-you]')).toBeVisible();
    const cardTop = () =>
      page.evaluate(() => {
        const card = document.querySelector<HTMLElement>(
          '[data-article-open="pyramids-of-giza"]',
        );
        return card ? card.getBoundingClientRect().top : 0;
      });
    await expect
      .poll(async () => Math.abs((await cardTop()) - openedTop))
      .toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(
      beforeChain,
    );

    // Closing from the reader's Back button works the same way when clearing
    // the heart makes Picked for you disappear again.
    await shelf.locator('[data-article-open="pyramids-of-giza"]').click();
    await expect(reader).toBeVisible();
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await reader.locator('[data-reader-back]').click();
    await expect(reader).toBeHidden();
    await expect(shelf.locator('[data-picked-for-you]')).toHaveCount(0);
    await expect
      .poll(async () => Math.abs((await cardTop()) - openedTop))
      .toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => window.scrollY)).toBe(beforeChain);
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
    const spaceChip = home.locator('.shelf__cats [data-category="space"]');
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
    await home.locator('[data-favorite-toggle]').first().click();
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

    // Search words on home come back with the full result list and scroll place.
    const search = home.getByRole('searchbox');
    await search.fill('water');
    await expect(home.locator('[data-shelf-results]')).toHaveText(
      format(copy.explore.results, { count: waterCount }),
    );
    // T-FIX53: fact-only matches swap their hook for a matching sentence
    // after the index loads; wait for that layout before reading the scroll.
    await expect(home.locator('[data-search-match]').first()).toBeVisible();
    await showAllCards(home);
    await expect(home.locator('[data-article-card]')).toHaveCount(waterCount);
    const searchScroll = await scrollToEnd();
    expect(searchScroll).toBeGreaterThan(0);
    await notebookTab.click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await exploreTab.click();
    await expect(home).toBeVisible();
    await expect(home.getByRole('searchbox')).toHaveValue('water');
    await expect(home.locator('[data-article-card]')).toHaveCount(waterCount);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(searchScroll);

    // A local reset forgets every remembered filter and opens on the home
    // part with no picked chip.
    await unlockParents(page);
    await page.locator('[data-parents-reset-button]').click();
    await page.locator('[data-parents-reset-confirm-button]').click();
    await expect(page.locator('[data-parent-setup]')).toBeVisible();
    await page.getByRole('button', { name: copy.setup.cta }).click();
    await expect(home).toBeVisible();
    await expect(shelfPage).toHaveCount(0);
    await expect(
      home.locator('.shelf__cats [aria-pressed], .shelf__cats [data-active]'),
    ).toHaveCount(0);
    await expect(home.getByRole('searchbox')).toHaveValue('');
    await expect(home.locator('[data-article-card]')).toHaveCount(
      Math.min(24, FULL_STORIES.length),
    );
    await expect(home.locator('[data-show-more]')).toBeVisible();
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
    const row = home.locator('.shelf__cats');
    const dino = row.locator('[data-category="dinosaurs"]');

    // Picked for you hides its scroll bar and shows the same edge fade as the
    // shelf row, only at edges that still have cards past them.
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
      window.scrollTo(0, 300);
      return window.scrollY;
    });
    expect(homePlace).toBe(300);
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

  test('shelf chip row and Picked for you keep lips and rings inside their box (T-FIX65)', async ({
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
          paddingTop: parseFloat(style.paddingTop),
          paddingRight: parseFloat(style.paddingRight),
          paddingBottom: parseFloat(style.paddingBottom),
          paddingLeft: parseFloat(style.paddingLeft),
          overflowX: style.overflowX,
        };
      };
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        cats: read('.shelf__cats'),
        chip: read('.shelf-cat'),
        trail: read('.shelf-trail__list'),
        trailCard: read('.shelf-trail-card'),
      };
    });

    expect(look.overflow).toBeLessThanOrEqual(1);
    if (testInfo.project.name === 'phone') {
      for (const row of [look.cats, look.trail]) {
        expect(row.paddingTop).toBeGreaterThanOrEqual(7);
        expect(row.paddingRight).toBeGreaterThanOrEqual(7);
        expect(row.paddingBottom).toBeGreaterThanOrEqual(7);
        expect(row.paddingLeft).toBeGreaterThanOrEqual(7);
      }
      expect(look.chip.left - look.cats.left).toBeGreaterThanOrEqual(7);
      expect(look.chip.top - look.cats.top).toBeGreaterThanOrEqual(7);
      expect(look.cats.bottom - look.chip.bottom).toBeGreaterThanOrEqual(4);
      expect(look.trailCard.left - look.trail.left).toBeGreaterThanOrEqual(7);
      expect(look.trailCard.top - look.trail.top).toBeGreaterThanOrEqual(7);
      expect(look.trail.bottom - look.trailCard.bottom).toBeGreaterThanOrEqual(
        4,
      );
    } else {
      expect(look.cats.overflowX).toBe('visible');
      expect(look.trail.overflowX).toBe('visible');
      expect(look.cats.paddingLeft).toBe(0);
      expect(look.trail.paddingLeft).toBe(0);
    }
  });

  test('every shelf chip opens its own page at the top and a Space Expert jump opens Space at 390 and 360 (T-POLISH25)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone chip row only');
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.favorites.v1')) return;
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    const titleFor = (category: string) =>
      category === 'all'
        ? copy.explore.allStories
        : copy.explore.categories[category as keyof typeof copy.explore.categories];
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
    ]) {
      await page.setViewportSize(size);
      await page.goto('/');
      const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
      const row = home.locator('.shelf__cats');
      await expect(row).toBeVisible();

      // The chip row no longer snaps, while Picked for you keeps its snap.
      await expect
        .poll(() =>
          row.evaluate((node) => getComputedStyle(node).scrollSnapType),
        )
        .toBe('none');
      await expect
        .poll(() =>
          home
            .locator('.shelf-trail__list')
            .evaluate((node) => getComputedStyle(node).scrollSnapType),
        )
        .toBe('x mandatory');

      // Every chip opens its own page at the top, with its name at the top
      // and the title focused, then Back returns to the home row.
      for (const category of ['all', ...EXPLORE_CATEGORIES]) {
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
    test.skip(testInfo.project.name !== 'phone', 'phone chip row only');
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
    ]) {
      await page.setViewportSize(size);
      await page.goto('/');
      const home = page.locator('[data-explore-shelf]:not([data-shelf-page])');
      const favorites = home.locator('.shelf__cats .shelf__fav-filter');
      await expect(favorites).toBeVisible();
      // No home shelf chip looks picked any more.
      await expect(
        home.locator('.shelf__cats [aria-pressed], .shelf__cats [data-active]'),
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
        home.locator('.shelf__cats [aria-pressed], .shelf__cats [data-active]'),
      ).toHaveCount(0);
    }
  });

  test('reader photo opens a zoom lightbox with caption, credit and one-level Back', async ({
    page,
  }, testInfo) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const viewport = testInfo.project.name === 'phone' ? PHONE : TABLET;
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    // The reader hero is a chunky tappable photo button, not a flat picture.
    const photoButton = reader.locator('[data-reader-photo-open]');
    await expect(photoButton).toBeVisible();
    await expect(photoButton).toHaveAccessibleName(
      copy.explore.openPhoto.replace('{title}', whale.title),
    );
    const photoButtonBox = await photoButton.boundingBox();
    expect(photoButtonBox).not.toBeNull();
    expect(photoButtonBox!.height).toBeGreaterThanOrEqual(56);
    await photoButton.click();

    const lightbox = page.locator('.overlay__panel--lightbox');
    await expect(lightbox).toBeVisible();
    // Only the top lightbox is exposed as a modal: the covered reader is inert
    // and hidden from TalkBack while the zoom plate is open.
    await expect(page.getByRole('dialog')).toHaveCount(1);
    const stackedOverlays = page.locator('.overlay');
    await expect(stackedOverlays).toHaveCount(2);
    await expect(stackedOverlays.first()).toHaveAttribute('aria-hidden', 'true');
    await expect(stackedOverlays.first()).toHaveAttribute('inert');
    await expect(
      stackedOverlays.first().locator('[role="dialog"]'),
    ).not.toHaveAttribute('aria-modal', 'true');
    await expect(lightbox).toHaveAttribute('aria-modal', 'true');
    expect(await lightbox.innerText()).not.toContain('—');

    // Caption sits in dark primary ink on a solid parchment strip under the photo.
    const strip = lightbox.locator('[data-lightbox-caption-wrap]');
    const caption = lightbox.locator('[data-lightbox-caption]');
    await expect(caption).toHaveText(whale.photoAlt!);
    const inkPrimary = await computedToken(page, '--ink-primary');
    const cardSurface = await computedToken(page, '--surface-card');
    const stripStyle = await strip.evaluate((node) => {
      const figcaption = node.querySelector('figcaption');
      return {
        background: getComputedStyle(node).backgroundColor,
        color: figcaption ? getComputedStyle(figcaption).color : '',
      };
    });
    expect(stripStyle.background).toBe(cardSurface);
    expect(stripStyle.color).toBe(inkPrimary);
    expect(contrastRatio(stripStyle.color, stripStyle.background)).toBeGreaterThanOrEqual(4.5);

    // Small credit line names the author and license from the bundled credits.
    await expect(lightbox.locator('[data-lightbox-credit]')).toContainText(
      'NMFS Northeast Fisheries Science Center (NOAA)',
    );
    await expect(lightbox.locator('[data-lightbox-credit]')).toContainText(
      'Public domain',
    );
    await expect(lightbox.locator('[data-lightbox-hint]')).toHaveText(
      copy.explore.photoZoomHint,
    );

    // 56px close X in the top-right corner of the dark stage.
    const close = lightbox.locator('[data-overlay-close]');
    const closeBox = await close.boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.width).toBeGreaterThanOrEqual(56);
    expect(closeBox!.height).toBeGreaterThanOrEqual(56);
    expect(closeBox!.x).toBeGreaterThan(viewport.width / 2);
    expect(closeBox!.y).toBeLessThan(70);

    // Photo loads at 1x; tapping the dark area leaves the lightbox open.
    const stage = lightbox.locator('[data-lightbox-stage]');
    const photo = lightbox.locator('[data-lightbox-photo="blue-whale"]');
    expect(
      await photo.evaluate((node) => {
        const img = node as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }),
    ).toBe(true);
    await expect(stage).toHaveAttribute('data-lightbox-scale', '1.00');
    await stage.click({ position: { x: 6, y: 6 } });
    await expect(lightbox).toBeVisible();

    // Double-tap / double-click toggles 2.5x, then back to 1x.
    await stage.dblclick();
    await expect(stage).toHaveAttribute('data-lightbox-scale', '2.50');
    expect(
      await photo.evaluate(
        (node) => new DOMMatrixReadOnly(getComputedStyle(node).transform).a,
      ),
    ).toBeCloseTo(2.5, 1);
    await stage.dblclick();
    await expect(stage).toHaveAttribute('data-lightbox-scale', '1.00');

    // Pinch zooms past 2.5x and stops at 4x; panning stays inside the photo edges.
    const stageBox = await stage.boundingBox();
    expect(stageBox).not.toBeNull();
    const cx = stageBox!.x + stageBox!.width / 2;
    const cy = stageBox!.y + stageBox!.height / 2;
    const sendPointer = async (
      type: string,
      pointerId: number,
      x: number,
      y: number,
    ) => {
      await stage.evaluate((node, event) => {
        node.dispatchEvent(
          new PointerEvent(event.type, {
            bubbles: true,
            cancelable: true,
            pointerId: event.pointerId,
            pointerType: 'touch',
            isPrimary: event.pointerId === 11,
            button: 0,
            buttons: event.type === 'pointerup' ? 0 : 1,
            clientX: event.x,
            clientY: event.y,
          }),
        );
      }, { type, pointerId, x, y });
    };
    await sendPointer('pointerdown', 11, cx - 30, cy);
    await sendPointer('pointerdown', 12, cx + 30, cy);
    await sendPointer('pointermove', 11, cx - 220, cy);
    await sendPointer('pointermove', 12, cx + 220, cy);
    await expect(stage).toHaveAttribute('data-lightbox-scale', '4.00');
    await sendPointer('pointerup', 11, cx - 220, cy);
    await sendPointer('pointermove', 12, cx + 3000, cy + 3000);
    await sendPointer('pointerup', 12, cx + 3000, cy + 3000);
    const panCheck = await photo.evaluate((node) => {
      const img = node as HTMLImageElement;
      const stageEl = img.closest('[data-lightbox-stage]') as HTMLElement;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(img).transform);
      return {
        x: matrix.e,
        y: matrix.f,
        scale: matrix.a,
        maxX: Math.max(0, (img.offsetWidth * matrix.a - stageEl.clientWidth) / 2),
        maxY: Math.max(0, (img.offsetHeight * matrix.a - stageEl.clientHeight) / 2),
      };
    });
    expect(panCheck.scale).toBeCloseTo(4, 1);
    expect(Math.abs(panCheck.x)).toBeLessThanOrEqual(panCheck.maxX + 1);
    expect(Math.abs(panCheck.y)).toBeLessThanOrEqual(panCheck.maxY + 1);

    // Back closes only the lightbox, leaving the reader open underneath.
    await page.goBack();
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    // The reader page is interactive again once the lightbox is gone, and as
    // a page overlay it never announces aria-modal (T-FIX20).
    await expect(page.locator('.overlay').first()).not.toHaveAttribute(
      'aria-hidden',
    );
    await expect(page.locator('.overlay').first()).not.toHaveAttribute('inert');
    await expect(reader).not.toHaveAttribute('aria-modal');
    // Focus lands back on the reader panel underneath the closed lightbox.
    await expect(reader).toBeFocused();

    // Reopening resets to 1x, and Escape also closes only the lightbox.
    await photoButton.click();
    await expect(lightbox).toBeVisible();
    await expect(stage).toHaveAttribute('data-lightbox-scale', '1.00');
    await page.keyboard.press('Escape');
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();

    // The close X closes only the lightbox too, then a second Back leaves the story.
    await photoButton.click();
    await expect(lightbox).toBeVisible();
    await lightbox.locator('[data-overlay-close]').click();
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('a story with extra photos shows the More photos strip and lightbox arrows move through them', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
    const extras = whale.more_photos!;
    expect(extras).toHaveLength(2);
    // Every real story now has extra photos, so inject a story without any.
    const noExtras = {
      id: 'test-no-more-photos',
      category: 'animals',
      title: 'Test No More Photos',
      hook: 'What does a story with no extra photos look like?',
      photo: 'blue-whale.webp',
      photoAlt: 'A blue whale swimming in the ocean',
      body: 'The test story has no extra photos.\n\nIt still reads in three parts.\n\nThe last part is here.',
      scholarBody:
        'The test story has no extra photos for Scholar readers.\n\nIt still reads in three parts.\n\nThe last part is here.',
      chunk_headings: ['First part', 'Second part', 'Third part'],
      facts: ['No extra photos means no strip.'],
    };
    await injectStories(page, [noExtras]);
    await page.goto('/');

    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const strip = reader.locator('[data-reader-more-photos]');
    await expect(strip).toBeVisible();
    await expect(strip.locator('[data-reader-more-label]')).toHaveText(
      copy.explore.morePhotos,
    );
    expect(copy.explore.morePhotos).not.toContain('—');
    const thumbs = strip.locator('[data-more-photo]');
    await expect(thumbs).toHaveCount(2);
    for (let index = 0; index < extras.length; index += 1) {
      const thumb = thumbs.nth(index);
      await expect(thumb).toHaveAttribute('data-more-photo', extras[index].file);
      await expect(thumb.locator('img')).toHaveAttribute(
        'alt',
        extras[index].alt,
      );
      await expect(thumb.locator('img')).toHaveAttribute(
        'src',
        new RegExp(extras[index].file.replace(/\.webp$/, '-thumb\\.webp')),
      );
      expect(
        await thumb.locator('img').evaluate((node) => {
          const img = node as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ).toBe(true);
      await expect(
        strip.locator('[data-more-photo-caption]').nth(index),
      ).toHaveText(extras[index].caption);
      const box = await thumb.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // The strip sits after the second story part and before the third.
    const stripOrder = await reader.evaluate((node) => {
      const chunks = [...node.querySelectorAll('[data-reader-chunk]')];
      const more = node.querySelector('[data-reader-more-photos]');
      if (!more || chunks.length < 3) return false;
      const follows = (a: Element, b: Element) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return follows(chunks[1], more) && follows(more, chunks[2]);
    });
    expect(stripOrder).toBe(true);

    // Tapping the second extra opens the lightbox on that photo.
    await thumbs.nth(1).click();
    const lightbox = page.locator('.overlay__panel--lightbox');
    await expect(lightbox).toBeVisible();
    const count = lightbox.locator('[data-lightbox-count]');
    const credit = lightbox.locator('[data-lightbox-credit]');
    await expect(
      lightbox.locator('[data-lightbox-photo="blue-whale-3"]'),
    ).toBeVisible();
    await expect(lightbox.locator('[data-lightbox-caption]')).toHaveText(
      extras[1].alt,
    );
    await expect(count).toHaveText('3 of 3');
    await expect(credit).toContainText('AWeith');
    await expect(credit).toContainText('CC BY-SA 4.0');

    const prev = lightbox.locator('[data-lightbox-prev]');
    const next = lightbox.locator('[data-lightbox-next]');
    for (const arrow of [prev, next]) {
      const box = await arrow.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    await expect(prev).toHaveAccessibleName(copy.explore.photoPrevious);
    await expect(next).toHaveAccessibleName(copy.explore.photoNext);

    // The arrows stay under the finger however many lines the words need.
    const arrowTop = async () => Math.round((await next.boundingBox())!.y);
    const steady = await arrowTop();
    await credit.evaluate((node) => {
      node.style.display = 'none';
    });
    expect(await arrowTop()).toBe(steady);
    await credit.evaluate((node) => {
      node.style.display = '';
      node.style.minHeight = '80px';
    });
    expect(await arrowTop()).toBe(steady);
    await credit.evaluate((node) => {
      node.style.minHeight = '';
    });

    // Previous moves to the middle photo with its own caption and credit.
    await prev.click();
    await expect(
      lightbox.locator('[data-lightbox-photo="blue-whale-2"]'),
    ).toBeVisible();
    await expect(count).toHaveText('2 of 3');
    await expect(lightbox.locator('[data-lightbox-caption]')).toHaveText(
      extras[0].alt,
    );
    await expect(credit).toContainText('Shulman');

    // Swiping left at 1x moves to the next photo.
    const stage = lightbox.locator('[data-lightbox-stage]');
    const stageBox = await stage.boundingBox();
    expect(stageBox).not.toBeNull();
    const cy = stageBox!.y + stageBox!.height / 2;
    const sendPointer = async (type: string, x: number, y: number) => {
      await stage.evaluate(
        (node, event) => {
          node.dispatchEvent(
            new PointerEvent(event.type, {
              bubbles: true,
              cancelable: true,
              pointerId: 21,
              pointerType: 'touch',
              isPrimary: true,
              button: 0,
              buttons: event.type === 'pointerup' ? 0 : 1,
              clientX: event.x,
              clientY: event.y,
            }),
          );
        },
        { type, x, y },
      );
    };
    const startX = stageBox!.x + stageBox!.width * 0.75;
    const endX = stageBox!.x + stageBox!.width * 0.25;
    await sendPointer('pointerdown', startX, cy);
    await sendPointer('pointermove', (startX + endX) / 2, cy);
    await sendPointer('pointermove', endX, cy);
    await sendPointer('pointerup', endX, cy);
    await expect(
      lightbox.locator('[data-lightbox-photo="blue-whale-3"]'),
    ).toBeVisible();
    await expect(count).toHaveText('3 of 3');

    // Next arrow wraps to the main photo and its own credit.
    await next.click();
    await expect(
      lightbox.locator('[data-lightbox-photo="blue-whale"]'),
    ).toBeVisible();
    await expect(count).toHaveText('1 of 3');
    await expect(credit).toContainText(
      'NMFS Northeast Fisheries Science Center (NOAA)',
    );

    // While zoomed, a swipe pans and never changes the photo.
    await stage.dblclick();
    await expect(stage).toHaveAttribute('data-lightbox-scale', '2.50');
    await sendPointer('pointerdown', startX, cy);
    await sendPointer('pointermove', endX, cy);
    await sendPointer('pointerup', endX, cy);
    await expect(count).toHaveText('1 of 3');

    // Back closes only the lightbox and stays in the story.
    await page.goBack();
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);

    // A story without extra photos shows no strip.
    await page.goBack();
    await expect(reader).toBeHidden();
    await page.locator('[data-article-open="test-no-more-photos"]').click();
    const otherReader = page.getByRole('dialog', { name: noExtras.title });
    await expect(otherReader).toBeVisible();
    await expect(otherReader.locator('[data-reader-more-photos]')).toHaveCount(
      0,
    );
  });

  test('More photos keeps equal 18px gaps and shares the row with one or two photos (T-POLISH21)', async ({
    page,
  }) => {
    const baseStory = {
      category: 'animals',
      hook: 'What do extra photos look like in a story?',
      photo: 'blue-whale.webp',
      photoAlt: 'A blue whale swimming in the ocean',
      body: 'The test story has extra photos.\n\nThey sit between two text parts.\n\nThe last part comes after them.',
      scholarBody:
        'The test story has extra photos for Scholar readers.\n\nThey sit between two text parts.\n\nThe last part comes after them.',
      chunk_headings: ['First part', 'Second part', 'Third part'],
      facts: ['Extra photos sit between story parts.'],
    };
    const twoPhotoStory = {
      ...baseStory,
      id: 'test-two-more-photos',
      title: 'Test Two More Photos',
      more_photos: [
        {
          file: 'blue-whale-2.webp',
          alt: 'A blue whale lifts its tail out of the ocean',
          caption: 'A blue whale shows its tail',
        },
        {
          file: 'blue-whale-3.webp',
          alt: 'A blue whale blows a spray of water',
          caption: 'A blue whale blows air and water',
        },
      ],
    };
    const onePhotoStory = {
      ...baseStory,
      id: 'test-one-more-photo',
      title: 'Test One More Photo',
      more_photos: [twoPhotoStory.more_photos[0]],
    };
    const cases = [
      { id: twoPhotoStory.id, title: twoPhotoStory.title, count: 2 },
      { id: onePhotoStory.id, title: onePhotoStory.title, count: 1 },
    ];
    await injectStories(page, [twoPhotoStory, onePhotoStory]);
    for (const entry of cases) {
      await page.goto('/');
      await page.locator(`[data-article-open="${entry.id}"]`).click();
      const reader = page.getByRole('dialog', { name: entry.title });
      await expect(reader).toBeVisible();
      const strip = reader.locator('[data-reader-more-photos]');
      await expect(strip).toBeVisible();
      await expect(strip.locator('[data-more-photo]')).toHaveCount(
        entry.count,
      );

      const gaps = await reader.evaluate((node) => {
        const more = node.querySelector('[data-reader-more-photos]')!;
        const previous = more.previousElementSibling;
        const next = more.nextElementSibling;
        const moreBox = more.getBoundingClientRect();
        return {
          chunks: node.querySelectorAll('[data-reader-chunk]').length,
          previousIsChunk:
            previous?.matches('[data-reader-chunk]') ?? false,
          nextIsChunk: next?.matches('[data-reader-chunk]') ?? false,
          before: previous
            ? moreBox.top - previous.getBoundingClientRect().bottom
            : null,
          after: next
            ? next.getBoundingClientRect().top - moreBox.bottom
            : null,
        };
      });
      expect(gaps.chunks).toBeGreaterThanOrEqual(3);
      expect(gaps.previousIsChunk).toBe(true);
      expect(gaps.nextIsChunk).toBe(true);
      expect(Math.abs(gaps.before! - 18)).toBeLessThanOrEqual(1);
      expect(Math.abs(gaps.after! - 18)).toBeLessThanOrEqual(1);

      const layout = await strip.evaluate((node) => {
        const list = node.querySelector('.reader__more-list')!;
        const listBox = list.getBoundingClientRect();
        return {
          listLeft: listBox.left,
          listRight: listBox.right,
          listWidth: listBox.width,
          items: [...node.querySelectorAll('.reader__more-item')].map(
            (item) => {
              const box = item.getBoundingClientRect();
              return { left: box.left, right: box.right, width: box.width };
            },
          ),
        };
      });
      expect(layout.items).toHaveLength(entry.count);
      if (entry.count === 2) {
        // Two photos split the whole row evenly.
        expect(
          Math.abs(layout.items[0].width - layout.items[1].width),
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(layout.items[0].left - layout.listLeft),
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(layout.items[1].right - layout.listRight),
        ).toBeLessThanOrEqual(1);
      } else {
        // One photo fills the row up to 420px.
        expect(layout.items[0].width).toBeLessThanOrEqual(420.5);
        if (layout.listWidth > 420) {
          expect(Math.abs(layout.items[0].width - 420)).toBeLessThanOrEqual(
            1,
          );
        } else {
          expect(
            Math.abs(layout.items[0].width - layout.listWidth),
          ).toBeLessThanOrEqual(1);
        }
      }

      await page.goBack();
      await expect(reader).toBeHidden();
    }
  });

  test('a story with one bad extra photo still opens and shows the good photo', async ({
    page,
  }) => {
    const goodExtra = {
      file: 'blue-whale-2.webp',
      alt: 'A blue whale swimming seen from above',
      caption: 'A good extra photo.',
    };
    const story = {
      id: 'test-bad-extra-photo',
      category: 'animals',
      title: 'Test Bad Extra Photo',
      hook: 'What happens to one bad extra photo?',
      photo: 'blue-whale.webp',
      photoAlt: 'A blue whale swimming in the ocean',
      body: 'This test story has one good extra photo and one bad extra photo. Kids can still read it.',
      scholarBody:
        'This longer test story has one good extra photo and one bad extra photo, and kids can still read every part of it.',
      facts: ['A bad extra photo is skipped.'],
      more_photos: [
        goodExtra,
        { file: 'broken.webp', alt: 'Broken photo' },
      ],
    };
    await injectStories(page, [story]);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const card = shelf.locator('[data-article-card="test-bad-extra-photo"]');
    await expect(card).toBeVisible();
    await card.locator('[data-article-open]').click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-body]')).toContainText(
      'one good extra photo',
    );

    const strip = reader.locator('[data-reader-more-photos]');
    await expect(strip).toBeVisible();
    await expect(strip.locator('[data-more-photo]')).toHaveCount(1);
    await expect(strip.locator('[data-more-photo]')).toHaveAttribute(
      'data-more-photo',
      goodExtra.file,
    );
    // T-POLISH21: the gap stays when the photos sit outside the chunked body.
    const outsideGap = await reader.evaluate((node) => {
      const body = node.querySelector('[data-reader-body]')!;
      const more = node.querySelector('[data-reader-more-photos]')!;
      return more.getBoundingClientRect().top - body.getBoundingClientRect().bottom;
    });
    expect(Math.abs(outsideGap - 18)).toBeLessThanOrEqual(1);

    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('a story makes a fact card filled in from the story and stays Back-aware', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const story = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();

    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();

    // T9c-3a: the end of every story offers a 56px Make a fact card button.
    const makeCard = reader.locator('[data-make-fact-card]');
    await expect(makeCard).toBeVisible();
    await expect(makeCard).toContainText(copy.explore.factCardButton);
    const makeCardBox = await makeCard.boundingBox();
    expect(makeCardBox!.height).toBeGreaterThanOrEqual(56);

    // The card form opens over the story, filled in from the story.
    await makeCard.click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();

    // T9c-3b: the story photo is previewed with a 56px switch on by default.
    const photoPreview = cardDialog.locator('[data-story-fact-card-preview]');
    await expect(photoPreview).toBeVisible();
    await expect(photoPreview).toHaveAttribute('data-enabled', 'true');
    expect(await photoPreview.getAttribute('src')).toMatch(
      /\/media\/articles\/blue-whale\.webp$/,
    );
    await expect(photoPreview).toHaveAttribute('alt', story.photoAlt!);
    await expect
      .poll(() =>
        photoPreview.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    const photoToggle = cardDialog.locator('[data-story-fact-card-use-photo]');
    await expect(photoToggle).toBeVisible();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'true');
    await expect(photoToggle).toContainText(copy.explore.factCardUsePhoto);
    const photoToggleBox = await photoToggle.boundingBox();
    expect(photoToggleBox).not.toBeNull();
    expect(photoToggleBox!.width).toBeGreaterThanOrEqual(56);
    expect(photoToggleBox!.height).toBeGreaterThanOrEqual(56);
    await photoToggle.click();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'false');
    await expect(photoPreview).toHaveAttribute('data-enabled', 'false');
    await photoToggle.click();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'true');
    await expect(photoPreview).toHaveAttribute('data-enabled', 'true');

    await expect(
      cardDialog.locator('[data-story-fact-card-name]'),
    ).toHaveValue(story.title);
    await expect(
      cardDialog.locator('[data-story-fact-card-habitat]'),
    ).toHaveValue(story.habitat!);

    // The first story fact is ready, and tapping another swaps it in.
    const choices = cardDialog.locator('[data-story-fact-choice]');
    await expect(choices).toHaveCount(story.facts.length);
    await expect(choices.first()).toHaveAttribute('aria-pressed', 'true');
    await choices.nth(1).click();
    await expect(choices.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(choices.first()).toHaveAttribute('aria-pressed', 'false');
    await expect(
      cardDialog.locator('[data-story-fact-card-fact]'),
    ).toHaveValue(story.facts[1]);

    // Speed and Size reuse the notebook's 56px bars.
    // T-POLISH14: an Animals card keeps Speed and Size.
    await expect(
      cardDialog.locator('[data-story-fact-card-speed-field]'),
    ).toBeVisible();
    const speed = cardDialog.locator('[data-story-fact-card-speed="2"]');
    await speed.click();
    await expect(speed).toHaveAttribute('aria-pressed', 'true');
    const size = cardDialog.locator('[data-story-fact-card-size="4"]');
    await size.click();
    await expect(size).toHaveAttribute('aria-pressed', 'true');

    await cardDialog.locator('[data-story-fact-card-save]').click();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();
    const savedStatus = reader.locator('[data-story-fact-card-saved]');
    await expect(savedStatus).toBeVisible();
    await expect(savedStatus).toHaveText(copy.explore.factCardSaved);

    // T-FIX54a: the First Card badge shows over the story after the form closes.
    const firstCardBadge = page.locator(
      '[data-badge-celebration="first-card"]',
    );
    await expect(firstCardBadge).toBeVisible();
    await expect(reader).toBeVisible();
    await firstCardBadge.locator('[data-badge-dismiss]').click();
    await expect(firstCardBadge).toHaveCount(0);

    // The card lands in the same local store the Field Notebook reads.
    const cards = await page.evaluate(() => {
      const raw = window.localStorage.getItem('wonderbook.cards.v1');
      return raw ? JSON.parse(raw).cards : [];
    });
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      title: story.title,
      habitat: story.habitat,
      speed: 2,
      size: 4,
      funFact: story.facts[1],
      photo: 'blue-whale.webp',
    });

    // Back closes the card one level and returns to the story.
    await makeCard.click();
    await expect(cardDialog).toBeVisible();
    await page.goBack();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();

    // Saving with the photo switch off stores no story photo.
    await makeCard.click();
    await expect(cardDialog).toBeVisible();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'true');
    await photoToggle.click();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'false');
    await cardDialog.locator('[data-story-fact-card-save]').click();
    await expect(cardDialog).toBeHidden();
    const cardsOff = await page.evaluate(() => {
      const raw = window.localStorage.getItem('wonderbook.cards.v1');
      return raw ? JSON.parse(raw).cards : [];
    });
    expect(cardsOff).toHaveLength(2);
    expect(cardsOff[1].photo).toBeUndefined();

    // A second Back leaves the story for the shelf.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('the fact card close X never covers the story photo row while scrolling', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const story = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();

    await reader.locator('[data-make-fact-card]').click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();

    const close = cardDialog.locator('[data-overlay-close]');
    await expect(close).toBeVisible();
    const body = cardDialog.locator('[data-story-fact-card-body]');
    expect(
      await body.evaluate((node) => node.scrollHeight > node.clientHeight),
    ).toBe(true);

    // T-FIX46: the X's bottom margin keeps its 3D edge clear of the sheet
    // body, even when a scroll brings the story photo to the top edge.
    const bodyBox = await body.boundingBox();
    const closeBox = await close.boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(closeBox).not.toBeNull();
    expect(bodyBox!.y - (closeBox!.y + closeBox!.height)).toBeGreaterThanOrEqual(
      8 - 0.5,
    );
    await body.evaluate((node) => {
      const photo = node.querySelector('[data-story-fact-card-preview]')!;
      const row = node.getBoundingClientRect();
      const photoBox = photo.getBoundingClientRect();
      node.scrollTop += photoBox.top - row.top;
    });
    const photoClear = await cardDialog.evaluate((dialog) => {
      const closeRect = dialog
        .querySelector('[data-overlay-close]')!
        .getBoundingClientRect();
      const photoRect = dialog
        .querySelector('[data-story-fact-card-preview]')!
        .getBoundingClientRect();
      return photoRect.top - (closeRect.bottom + 4);
    });
    expect(photoClear).toBeGreaterThanOrEqual(4 - 0.5);

    // T-FIX36b: at the top, middle and bottom the X has its own top row and
    // never lands on the `Use the story photo` switch.
    for (const ratio of [0, 0.5, 1]) {
      await body.evaluate((node, value) => {
        node.scrollTop = Math.round(
          (node.scrollHeight - node.clientHeight) * value,
        );
      }, ratio);
      const overlaps = await cardDialog.evaluate((dialog) => {
        const closeBox = dialog
          .querySelector('[data-overlay-close]')!
          .getBoundingClientRect();
        const rowBox = dialog
          .querySelector('[data-story-fact-card-use-photo]')!
          .getBoundingClientRect();
        return !(
          closeBox.right <= rowBox.left ||
          closeBox.left >= rowBox.right ||
          closeBox.bottom <= rowBox.top ||
          closeBox.top >= rowBox.bottom
        );
      });
      expect(overlaps).toBe(false);
    }

    // Back closes the sheet one level and returns to the story.
    await page.goBack();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();
  });

  test('a History fact card hides Speed and warns when the fact box is nearly full', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const story = FULL_STORIES.find(
      (article) => article.id === 'pyramids-of-giza',
    )!;
    await shelf.locator(`[data-article-open="${story.id}"]`).click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();

    await reader.locator('[data-make-fact-card]').click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();

    // T-POLISH14: Speed is only for Animals and Dinosaurs; Size stays.
    await expect(cardDialog).not.toContainText(copy.notebook.cardSpeed);
    await expect(cardDialog.locator('[data-story-fact-card-speed]')).toHaveCount(0);
    await expect(cardDialog.locator('[data-story-fact-card-size]')).toHaveCount(
      5,
    );
    await expect(cardDialog).toContainText(copy.notebook.cardSize);

    // T-POLISH14: `N left` appears only with 30 or fewer letters left.
    const factBox = cardDialog.locator('[data-story-fact-card-fact]');
    const left = cardDialog.locator('[data-story-fact-card-left]');
    await expect(left).toHaveCount(0);
    await factBox.fill('a'.repeat(149));
    await expect(left).toHaveCount(0);
    await factBox.fill('a'.repeat(150));
    await expect(left).toHaveText('30 left');
    await factBox.fill('a'.repeat(160));
    await expect(left).toHaveText('20 left');
    await factBox.fill('a'.repeat(145));
    await expect(left).toHaveCount(0);

    // Back closes only the card, then the story.
    await page.goBack();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('a Space fact card uses Space placeholders and never saves Speed', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const story = FULL_STORIES.find(
      (article) => article.id === 'saturn-rings',
    )!;
    const hints = copy.explore.factCardPlaceholders.space;
    await shelf.locator(`[data-article-open="${story.id}"]`).click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();

    await reader.locator('[data-make-fact-card]').click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();

    // T-FIX36: a Space card has no Speed picker and Space placeholder hints.
    await expect(
      cardDialog.locator('[data-story-fact-card-speed-field]'),
    ).toHaveCount(0);
    const nameInput = cardDialog.locator('[data-story-fact-card-name]');
    const habitatInput = cardDialog.locator('[data-story-fact-card-habitat]');
    const factBox = cardDialog.locator('[data-story-fact-card-fact]');
    await expect(nameInput).toHaveAttribute('placeholder', hints.name);
    await expect(habitatInput).toHaveAttribute('placeholder', hints.habitat);
    await expect(factBox).toHaveAttribute('placeholder', hints.fact);

    // Save stays off until the name and the fun fact both have text.
    const save = cardDialog.locator('[data-story-fact-card-save]');
    await expect(save).toBeEnabled();
    await factBox.fill('   ');
    await expect(save).toBeDisabled();
    await factBox.fill('');
    await expect(save).toBeDisabled();
    await factBox.fill(story.facts[0]);
    await expect(save).toBeEnabled();
    await nameInput.fill('   ');
    await expect(save).toBeDisabled();
    await nameInput.fill(story.title);
    await expect(save).toBeEnabled();

    // Back closes only the card sheet and returns to the story.
    await page.goBack();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();

    // Saving stores the card with no made-up speed value.
    await reader.locator('[data-make-fact-card]').click();
    await expect(cardDialog).toBeVisible();
    await cardDialog.locator('[data-story-fact-card-save]').click();
    await expect(cardDialog).toBeHidden();
    const cards = await page.evaluate(() => {
      const raw = window.localStorage.getItem('wonderbook.cards.v1');
      return raw ? JSON.parse(raw).cards : [];
    });
    expect(cards).toHaveLength(1);
    expect(cards[0].speed).toBeUndefined();
    expect(cards[0].photo).toBe('saturn-rings.webp');

    const firstCardBadge = page.locator(
      '[data-badge-celebration="first-card"]',
    );
    await expect(firstCardBadge).toBeVisible();
    await firstCardBadge.locator('[data-badge-dismiss]').click();
    await expect(firstCardBadge).toHaveCount(0);

    const openNotebookSaves = async () => {
      await page
        .getByRole('navigation', { name: copy.tabs.label })
        .getByRole('button', { name: copy.tabs.notebook.label })
        .click();
      await page.locator('[data-notebook-entries]').click();
      await expect(
        page.locator('[data-notebook-entries-panel]'),
      ).toBeVisible();
    };

    await page.goBack();
    await expect(reader).toBeHidden();
    await openNotebookSaves();
    const savedCard = page
      .locator('[data-entry-card]')
      .filter({ hasText: story.title });
    await expect(savedCard).toBeVisible();
    await expect(savedCard.locator('.entries__stat')).toHaveCount(1);
    await expect(savedCard).not.toContainText(copy.notebook.cardSpeed);
    await expect(savedCard).toContainText(copy.notebook.cardSize);

    // T-FIX36: an old Space card saved with speed 3 also hides Speed.
    await page.evaluate(() => {
      const key = 'wonderbook.cards.v1';
      const raw = window.localStorage.getItem(key);
      const store = raw ? JSON.parse(raw) : { version: 1, cards: [] };
      store.cards.push({
        id: 'card-legacy-space',
        title: 'Old Saturn card',
        speed: 3,
        size: 2,
        habitat: 'Far out in space',
        funFact: 'Its rings are made of ice.',
        createdAt: Date.now() + 1,
        photo: 'saturn-rings.webp',
      });
      window.localStorage.setItem(key, JSON.stringify(store));
    });
    await reloadSettled(page);
    await openNotebookSaves();
    const reloadedCard = page
      .locator('[data-entry-card]')
      .filter({ hasText: story.title });
    const legacyCard = page.locator('[data-entry-card="card-legacy-space"]');
    await expect(reloadedCard).toBeVisible();
    await expect(legacyCard).toBeVisible();
    await expect(reloadedCard.locator('.entries__stat')).toHaveCount(1);
    await expect(reloadedCard).not.toContainText(copy.notebook.cardSpeed);
    await expect(legacyCard.locator('.entries__stat')).toHaveCount(1);
    await expect(legacyCard).not.toContainText(copy.notebook.cardSpeed);
  });
});
}

// ---- Progress, stars and badges (merged from e2e/progress.spec.ts) ----
{
const EMPTY: ProgressSnapshot = {
  readIds: [],
  starIds: [],
  factCards: 0,
  drawings: 0,
  readingDays: [],
};

const animals = FULL_STORIES.filter(
  (article) => article.category === 'animals',
);
const space = FULL_STORIES.filter(
  (article) => article.category === 'space',
);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const seededPages = [
  {
    id: 'page-progress-1',
    createdAt: 1_700_000_000_000,
    paper: '#fffdf7',
    thumbnail: '',
    strokes: [
      {
        color: '#2b2118',
        width: 11,
        erase: false,
        points: [
          { x: 0.2, y: 0.2 },
          { x: 0.6, y: 0.5 },
        ],
      },
    ],
  },
  {
    id: 'page-progress-2',
    createdAt: 1_700_000_100_000,
    paper: '#fffdf7',
    thumbnail: '',
    strokes: [
      {
        color: '#2b2118',
        width: 11,
        erase: false,
        points: [{ x: 0.3, y: 0.3 }],
      },
    ],
  },
];

test.describe('WonderBook progress model', () => {
  test('counts stories per shelf, stars, cards, drawings and days', () => {
    const readIds = [
      animals[0].id,
      animals[1].id,
      space[0].id,
      'story-from-a-pack-not-loaded',
      animals[0].id,
    ];
    const stats = calculateProgress({
      readIds,
      starIds: [
        'blue-whale',
        'moon-footprints',
        'moon-footprints',
        '',
        'story-from-a-pack-not-loaded',
      ],
      factCards: 2,
      drawings: 3,
      readingDays: ['2026-12-15', '2026-12-16', '2026-12-16', ''],
    });

    expect(stats.stories.total).toBe(3);
    expect(stats.stories.byShelf.animals).toBe(2);
    expect(stats.stories.byShelf.space).toBe(1);
    expect(stats.stories.byShelf.history).toBe(0);
    expect(stats.stories.shelfTotals.animals).toBe(animals.length);
    expect(stats.quizStars).toBe(2);
    expect(stats.factCards).toBe(2);
    expect(stats.drawings).toBe(3);
    expect(stats.daysExplored).toBe(2);
  });

  test('a new shelf adds one expert badge and one progress row with no code change', () => {
    const testShelf: ShelfDefinition = {
      id: 'test-shelf',
      labelKey: 'test-shelf',
      colorToken: 'jewel-test',
      icon: 'PawPrint',
      speed: false,
      searchAliases: ['test-shelf'],
    };
    const shelves = [...SHELVES, testShelf];

    const stats = calculateProgress(EMPTY, shelves);
    expect(stats.stories.byShelf['test-shelf']).toBe(0);
    expect(stats.stories.shelfTotals['test-shelf']).toBe(0);

    const badges = evaluateBadges(stats, {}, shelves);
    expect(badges).toHaveLength(BADGE_RULES.length + 1);
    expect(
      badges.filter((badge) => String(badge.id).endsWith('-expert')),
    ).toHaveLength(SHELVES.length + 1);
    const testBadge = badges.find(
      (badge) => String(badge.id) === 'test-shelf-expert',
    );
    expect(testBadge).toBeDefined();
    expect(testBadge?.goal).toBe(0);
    expect(testBadge?.earned).toBe(false);
  });

  test('a saved star for an unknown story id does not count (T-FIX41a)', () => {
    const stats = calculateProgress({
      ...EMPTY,
      starIds: ['story-from-a-pack-not-loaded', 'blue-whale'],
    });
    expect(stats.quizStars).toBe(1);

    const unknownOnly = calculateProgress({
      ...EMPTY,
      starIds: ['story-from-a-pack-not-loaded'],
    });
    expect(unknownOnly.quizStars).toBe(0);
  });

  test('next badge gives a short kid line and skips empty shelves', () => {
    const first = nextBadge(evaluateBadges(calculateProgress(EMPTY)));
    expect(first?.id).toBe('first-story');
    expect(first?.message).toBe('Next: First Story. 1 more story to go.');

    // Two Animals stories, one star, one card, one drawing and three days
    // leave the 5-story badge as the nearest next step.
    const near = calculateProgress({
      readIds: [animals[0].id, animals[1].id],
      starIds: ['blue-whale'],
      factCards: 1,
      drawings: 1,
      readingDays: ['2026-12-15', '2026-12-16', '2026-12-17'],
    });
    const next = nextBadge(evaluateBadges(near));
    expect(next?.id).toBe('stories-5');
    expect(next?.message).toBe('Next: Five Stories. 3 more stories to go.');

    const dino = evaluateBadges(near).find(
      (badge) => badge.id === 'dinosaurs-expert',
    );
    expect(dino?.goal).toBe(SHELF_BADGE_GOAL);
    expect(dino?.earned).toBe(false);
    expect(next?.id).not.toBe('dinosaurs-expert');

    const allDone = nextBadge(
      evaluateBadges(
        calculateProgress(EMPTY),
        Object.fromEntries(BADGE_RULES.map((rule) => [rule.id, '2026-01-02'])),
      ),
    );
    expect(allDone).toBeNull();
  });

  test('saved badge dates keep a badge earned even when content changes', () => {
    const badges = evaluateBadges(calculateProgress(EMPTY), {
      'stories-50': '2026-01-02',
    });
    const saved = badges.find((badge) => badge.id === 'stories-50');
    expect(saved?.earned).toBe(true);
    expect(saved?.earnedDate).toBe('2026-01-02');
    expect(saved?.remaining).toBe(0);

    const next = nextBadge(badges);
    expect(next?.id).not.toBe('stories-50');
    expect(badges.some((badge) => badge.earned)).toBe(true);
  });

  test('story-count badges wait until the app ships enough stories', () => {
    const report = evaluateBadges(calculateProgress(EMPTY));

    // Only story-count tiers at or below the bundled story total are reachable
    // (T-SCALE4a), so the visible list grows as the pack grows.
    const storyRules = BADGE_RULES.filter((rule) => rule.metric === 'stories');
    const bundledCount = FULL_STORIES.length;
    const hiddenStoryRules = storyRules.filter(
      (rule) => (rule.goal ?? 0) > bundledCount,
    );
    // T-CU1: shelves below 10 bundled stories also hide their Expert badge.
    const hiddenShelfRules = BADGE_RULES.filter((rule) => {
      if (rule.metric !== 'shelf' || !rule.shelf) return false;
      const count = FULL_STORIES.filter(
        (article) => article.category === rule.shelf,
      ).length;
      return count < MIN_SHELF_STORIES;
    });
    const bundled = visibleBadges(report);
    for (const rule of storyRules) {
      expect(
        bundled.badges.some((badge) => badge.id === rule.id),
        rule.id,
      ).toBe((rule.goal ?? 0) <= bundledCount);
    }
    expect(bundled.total).toBe(
      BADGE_RULES.length -
        hiddenStoryRules.length -
        hiddenShelfRules.length,
    );
    expect(nextBadge(report)?.id).not.toBe('stories-50');

    // A 45-story pack hides only the 50 story badge, with no code change.
    const fortyFive = visibleBadges(report, 45);
    expect(fortyFive.badges.some((badge) => badge.id === 'stories-25')).toBe(
      true,
    );
    expect(fortyFive.badges.some((badge) => badge.id === 'stories-50')).toBe(
      false,
    );

    // A smaller 20-story pack hides both story-count badges.
    const twenty = visibleBadges(report, 20);
    expect(twenty.badges.some((badge) => badge.id === 'stories-25')).toBe(
      false,
    );
    expect(twenty.badges.some((badge) => badge.id === 'stories-50')).toBe(
      false,
    );

    // A bigger future pack shows them again with no code change.
    const hundred = visibleBadges(report, 100);
    expect(hundred.badges.some((badge) => badge.id === 'stories-25')).toBe(
      true,
    );
    expect(hundred.badges.some((badge) => badge.id === 'stories-50')).toBe(
      true,
    );
    expect(hundred.badges.some((badge) => badge.id === 'stories-100')).toBe(
      true,
    );
    expect(hundred.badges.some((badge) => badge.id === 'stories-250')).toBe(
      false,
    );
    const twoFifty = visibleBadges(report, 250);
    expect(twoFifty.badges.some((badge) => badge.id === 'stories-100')).toBe(
      true,
    );
    expect(twoFifty.badges.some((badge) => badge.id === 'stories-250')).toBe(
      true,
    );

    // A badge already earned never hides, even if the app ships fewer stories.
    const earned = evaluateBadges(calculateProgress(EMPTY), {
      'stories-50': '2026-01-02',
    });
    expect(
      visibleBadges(earned).badges.some((badge) => badge.id === 'stories-50'),
    ).toBe(true);
  });

  test('shelf badges ask for 10 stories and stay hidden below 10 (T-SCALE4a, T-CU1)', () => {
    for (const shelf of SHELVES) {
      if (!EXPLORE_CATEGORIES.includes(shelf.id)) continue;
      const ids = FULL_STORIES.filter(
        (article) => article.category === shelf.id,
      ).map((article) => article.id);
      expect(ids.length).toBeGreaterThan(SHELF_BADGE_GOAL);

      const nine = evaluateBadges(
        calculateProgress({ ...EMPTY, readIds: ids.slice(0, 9) }),
      ).find((badge) => badge.id === `${shelf.id}-expert`);
      expect(nine?.goal).toBe(SHELF_BADGE_GOAL);
      expect(nine?.current).toBe(9);
      expect(nine?.remaining).toBe(1);
      expect(nine?.earned).toBe(false);

      const ten = evaluateBadges(
        calculateProgress({ ...EMPTY, readIds: ids.slice(0, 10) }),
      ).find((badge) => badge.id === `${shelf.id}-expert`);
      expect(ten?.goal).toBe(SHELF_BADGE_GOAL);
      expect(ten?.current).toBe(10);
      expect(ten?.remaining).toBe(0);
      expect(ten?.earned).toBe(true);
    }
    expect(shelfBadgeGoal(0)).toBe(0);
    expect(shelfBadgeGoal(6)).toBe(0);
    expect(shelfBadgeGoal(9)).toBe(0);
    expect(shelfBadgeGoal(10)).toBe(SHELF_BADGE_GOAL);
    expect(shelfBadgeGoal(15)).toBe(SHELF_BADGE_GOAL);

    // A shelf with 6 stories stays hidden and can never earn its badge.
    const smallShelf: ShelfDefinition = {
      id: 'small-shelf',
      labelKey: 'small-shelf',
      colorToken: 'jewel-test',
      icon: 'PawPrint',
      speed: false,
      searchAliases: ['small-shelf'],
    };
    const shelves = [...SHELVES, smallShelf];
    const base = calculateProgress(EMPTY, shelves);
    const statsWith = (readOnSmallShelf: number) => ({
      ...base,
      stories: {
        ...base.stories,
        byShelf: {
          ...base.stories.byShelf,
          'small-shelf': readOnSmallShelf,
        },
        shelfTotals: { ...base.stories.shelfTotals, 'small-shelf': 6 },
      },
    });
    const five = evaluateBadges(statsWith(5), {}, shelves).find(
      (badge) => String(badge.id) === 'small-shelf-expert',
    );
    expect(five?.goal).toBe(0);
    expect(five?.current).toBe(5);
    expect(five?.earned).toBe(false);
    const six = evaluateBadges(statsWith(6), {}, shelves).find(
      (badge) => String(badge.id) === 'small-shelf-expert',
    );
    expect(six?.goal).toBe(0);
    expect(six?.earned).toBe(false);
    expect(
      visibleBadges(evaluateBadges(statsWith(6), {}, shelves)).badges.some(
        (badge) => String(badge.id) === 'small-shelf-expert',
      ),
    ).toBe(false);
  });

  test('earned badges keep their dates after the shelf goal change (T-SCALE4a)', () => {
    const stats = calculateProgress(EMPTY);
    const badges = evaluateBadges(stats, {
      'animals-expert': '2026-01-03',
      'stories-100': '2026-01-04',
    });

    const animal = badges.find((badge) => badge.id === 'animals-expert');
    expect(animal?.earned).toBe(true);
    expect(animal?.earnedDate).toBe('2026-01-03');
    expect(animal?.remaining).toBe(0);
    expect(
      visibleBadges(badges).badges.some(
        (badge) => badge.id === 'animals-expert',
      ),
    ).toBe(true);

    const hundred = badges.find((badge) => badge.id === 'stories-100');
    expect(hundred?.earned).toBe(true);
    expect(hundred?.earnedDate).toBe('2026-01-04');
    expect(
      visibleBadges(badges).badges.some(
        (badge) => badge.id === 'stories-100',
      ),
    ).toBe(true);
  });

  test('every badge has a reachable next-step line with its own unit (T-SCALE4a)', () => {
    const badges = evaluateBadges(calculateProgress(EMPTY));
    for (const rule of BADGE_RULES) {
      const target = badges.find((badge) => badge.id === rule.id);
      expect(target, rule.id).toBeDefined();
      // Hidden shelves below 10 stories have goal 0 and stay out of next up.
      if (!target || target.goal <= 0) continue;
      const onlyTargetLeft = badges.map((badge) => ({
        ...badge,
        earned: badge.id === rule.id ? false : true,
        remaining: badge.id === rule.id ? target!.remaining : 0,
      }));
      const reachableTotal = Math.max(FULL_STORIES.length, target!.goal);
      const line = nextBadge(onlyTargetLeft, reachableTotal);
      expect(line?.id, rule.id).toBe(rule.id);
      const badgeCopy = copy.progress.badges[rule.id];
      const unit =
        target!.remaining === 1 ? badgeCopy.unitOne : badgeCopy.unitMany;
      expect(line?.message).toBe(
        format(copy.progress.nextUp, {
          title: target!.title,
          message: format(copy.progress.moreToGo, {
            count: target!.remaining,
            unit,
          }),
        }),
      );
    }
  });

  test('loads seeded local records and saves badge dates on phone and tablet', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const readIds = [
      animals[0].id,
      animals[1].id,
      animals[2].id,
      space[0].id,
      space[1].id,
    ];
    const stars = ['blue-whale', 'moon-footprints'];
    const unknownStar = 'story-from-a-pack-not-loaded';
    const cards = [
      {
        id: 'card-progress-1',
        title: 'Blue Whale',
        speed: 3,
        size: 5,
        habitat: 'Ocean',
        funFact: 'Its heart is as big as a small car.',
        createdAt: 1_700_000_000_000,
      },
      {
        id: 'card-progress-2',
        title: 'Moon',
        speed: 4,
        size: 5,
        habitat: 'Space',
        funFact: 'It has no light of its own.',
        createdAt: 1_700_000_100_000,
      },
    ];
    const profiles = {
      default: {
        '2026-12-14': 60,
        '2026-12-15': 120,
        '2026-12-16': 300,
        '2026-12-17': 0,
      },
    };

    await page.evaluate(
      (seed) => {
        localStorage.removeItem('wonderbook.badges.v1');
        localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(seed.readIds),
        );
        localStorage.setItem(
          'wonderbook.stars.v1',
          JSON.stringify({ version: 1, stars: [...seed.stars, seed.unknownStar] }),
        );
        localStorage.setItem(
          'wonderbook.cards.v1',
          JSON.stringify({ version: 1, cards: seed.cards }),
        );
        localStorage.setItem(
          'wonderbook.readinglog.v1',
          JSON.stringify({ version: 1, profiles: seed.profiles }),
        );
      },
      { readIds, stars, unknownStar, cards, profiles },
    );

    await page.evaluate(async (pages) => {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('wonderbook-notebook', 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('pages')) {
            const store = db.createObjectStore('pages', { keyPath: 'id' });
            store.createIndex('createdAt', 'createdAt');
          }
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('pages', 'readwrite');
          for (const page of pages) tx.objectStore('pages').put(page);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      });
    }, seededPages);

    const modulePath = '/src/content/progress.ts';
    const report = (await page.evaluate(
      async ({ path, nowIso }) => {
        const mod = (await import(/* @vite-ignore */ path)) as {
          loadProgress: (now: Date) => Promise<unknown>;
        };
        return mod.loadProgress(new Date(nowIso));
      },
      { path: modulePath, nowIso: '2026-12-17T12:00:00' },
    )) as ProgressReport;

    expect(report.stats.stories.total).toBe(readIds.length);
    expect(report.stats.stories.byShelf.animals).toBe(3);
    expect(report.stats.stories.byShelf.space).toBe(2);
    expect(report.stats.quizStars).toBe(stars.length);
    expect(report.stats.factCards).toBe(cards.length);
    expect(report.stats.drawings).toBe(seededPages.length);
    expect(report.stats.daysExplored).toBe(3);

    const earnedIds = report.badges
      .filter((badge) => badge.earned)
      .map((badge) => badge.id);
    expect(earnedIds).toEqual(
      expect.arrayContaining([
        'first-story',
        'stories-5',
        'first-star',
        'first-drawing',
        'first-card',
        'days-3',
      ]),
    );
    expect(report.newlyEarned).toEqual(
      expect.arrayContaining(['first-story', 'stories-5']),
    );
    expect(report.nextBadge?.message).toContain('to go');

    const stored = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, BADGES_KEY);
    expect(stored?.version).toBe(1);
    expect(stored?.earned?.['first-story']).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(stored?.earned?.['stories-5']).toBe(
      report.badges.find((badge) => badge.id === 'stories-5')?.earnedDate,
    );

    // Clearing the source records never takes an earned badge away.
    await page.evaluate(() => {
      localStorage.removeItem('wonderbook.read.v1');
      localStorage.removeItem('wonderbook.stars.v1');
      localStorage.removeItem('wonderbook.cards.v1');
    });
    const again = (await page.evaluate(
      async ({ path, nowIso }) => {
        const mod = (await import(/* @vite-ignore */ path)) as {
          loadProgress: (now: Date) => Promise<unknown>;
        };
        return mod.loadProgress(new Date(nowIso));
      },
      { path: modulePath, nowIso: '2026-12-18T12:00:00' },
    )) as ProgressReport;

    expect(again.stats.stories.total).toBe(0);
    expect(again.stats.quizStars).toBe(0);
    for (const id of earnedIds) {
      expect(
        again.badges.find((badge) => badge.id === id)?.earned,
        `${id} stays earned`,
      ).toBe(true);
    }
  });

  test('explored days never drop after the reading log trims (T-FIX27)', async ({
    page,
  }) => {
    await page.goto('/');
    const result = await page.evaluate(
      async ({ logPath, progressPath }) => {
        const log = (await import(/* @vite-ignore */ logPath)) as {
          localDateKey: (date?: Date) => string;
          loadExploreDays: () => string[];
          addReadingSeconds: (
            seconds: number,
            profileId?: string,
            now?: Date,
          ) => unknown;
          loadReadingLog: () => {
            profiles: Record<string, Record<string, number>>;
          };
        };
        const progress = (await import(/* @vite-ignore */ progressPath)) as {
          calculateProgress: (snapshot: {
            readIds: string[];
            starIds: string[];
            factCards: number;
            drawings: number;
            readingDays: string[];
          }) => { daysExplored: number };
        };

        const now = new Date('2026-12-19T12:00:00');
        const profiles: Record<string, Record<string, number>> = {
          default: {},
        };
        // 14 days from 25 to 38 days ago: all older than the 30 day log trim.
        for (let offset = 25; offset <= 38; offset += 1) {
          const day = new Date(now);
          day.setDate(day.getDate() - offset);
          profiles.default[log.localDateKey(day)] = 120;
        }
        localStorage.removeItem('wonderbook.days.v1');
        localStorage.setItem(
          'wonderbook.readinglog.v1',
          JSON.stringify({ version: 1, profiles }),
        );

        // First load copies the days the old reading log still holds.
        const seeded = log.loadExploreDays().length;
        // A read today trims the log, but the permanent day list keeps all.
        log.addReadingSeconds(60, undefined, now);
        const days = log.loadExploreDays();
        const logDays = Object.keys(
          log.loadReadingLog().profiles.default ?? {},
        ).length;

        return {
          seeded,
          days: days.length,
          logDays,
          hasToday: days.includes(log.localDateKey(now)),
          daysExplored: progress.calculateProgress({
            readIds: [],
            starIds: [],
            factCards: 0,
            drawings: 0,
            readingDays: days,
          }).daysExplored,
        };
      },
      {
        logPath: '/src/storage/readingLog.ts',
        progressPath: '/src/content/progress.ts',
      },
    );

    expect(result.seeded).toBe(14);
    // The log drops the 8 days older than 30 days, the day list does not.
    expect(result.logDays).toBe(7);
    expect(result.hasToday).toBe(true);
    expect(result.days).toBe(15);
    expect(result.daysExplored).toBe(15);
  });

  test('My Trophies keeps the Days explored number after the log trims (T-FIX27)', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    // 14 days from 25 to 38 days ago, so the 30 day log trim would hide them.
    await page.evaluate((nowIso) => {
      const now = new Date(nowIso);
      const pad = (value: number) => String(value).padStart(2, '0');
      const key = (date: Date) =>
        `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      const days: Record<string, number> = {};
      for (let offset = 25; offset <= 38; offset += 1) {
        const day = new Date(now);
        day.setDate(day.getDate() - offset);
        days[key(day)] = 120;
      }
      localStorage.removeItem('wonderbook.days.v1');
      localStorage.setItem(
        'wonderbook.readinglog.v1',
        JSON.stringify({ version: 1, profiles: { default: days } }),
      );
    }, '2026-12-19T12:00:00');
    await reloadSettled(page);

    const trigger = trophiesButton(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    const daysStat = dialog.locator('[data-trophy-stat="days"]');
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(daysStat).toContainText('14');
    // The 14 day badge counts from the same permanent list.
    await expect(
      dialog.locator('[data-trophy-badge="days-14"][data-earned="true"]'),
    ).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();

    // A later read trims the 30 day log, yet the number goes up, not down.
    await page.evaluate(async (nowIso) => {
      const logPath = '/src/storage/readingLog.ts';
      const log = (await import(/* @vite-ignore */ logPath)) as {
        addReadingSeconds: (
          seconds: number,
          profileId?: string,
          now?: Date,
        ) => unknown;
      };
      log.addReadingSeconds(60, undefined, new Date(nowIso));
    }, '2026-12-19T12:00:00');
    await reloadSettled(page);
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(daysStat).toContainText('15');
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('every story ends with an I read it! button on phone and tablet', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const article = animals[0];
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();

    // T-FIX13: no mid-story stamp and no automatic read mark.
    await expect(dialog.locator('[data-story-read-stamp]')).toHaveCount(0);
    const readIt = dialog.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();
    await expect(readIt).toBeVisible();
    await expect(readIt).toHaveAttribute('data-story-read', 'false');

    const button = readIt.locator('[data-read-it]');
    await expect(button).toBeVisible();
    await expect(button).toHaveText(copy.explore.readItButton);
    expect(copy.explore.readItButton).not.toContain('—');
    expect(copy.explore.readItDone).not.toContain('—');

    // The button is a full-width 56px gold primary control with a green check.
    const buttonBox = await button.boundingBox();
    const columnBox = await dialog.locator('.story-column').boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(columnBox).not.toBeNull();
    expect(buttonBox!.height).toBeGreaterThanOrEqual(56);
    expect(buttonBox!.width).toBeGreaterThanOrEqual(columnBox!.width - 2);
    const buttonStyle = await button.evaluate((node) => {
      const icon = node.querySelector('svg') as SVGElement;
      return {
        background: getComputedStyle(node).backgroundImage,
        iconColor: getComputedStyle(icon).color,
        iconWidth: icon.getBoundingClientRect().width,
      };
    });
    expect(buttonStyle.background).toContain('linear-gradient');
    expect(buttonStyle.iconWidth).toBeGreaterThanOrEqual(20);

    // The button sits after the Quick Quiz and just above Keep exploring.
    const quiz = dialog.locator('[data-reader-quiz]');
    const next = dialog.locator('[data-reader-next]');
    const readItBox = await readIt.boundingBox();
    expect(readItBox).not.toBeNull();
    if ((await quiz.count()) > 0) {
      const quizBox = await quiz.boundingBox();
      expect(quizBox).not.toBeNull();
      expect(readItBox!.y).toBeGreaterThanOrEqual(
        quizBox!.y + quizBox!.height - 1,
      );
    }
    if ((await next.count()) > 0) {
      const nextBox = await next.boundingBox();
      expect(nextBox).not.toBeNull();
      expect(readItBox!.y + readItBox!.height).toBeLessThanOrEqual(
        nextBox!.y + 1,
      );
    }

    // Opening a story does not count: the read list stays empty until tapped.
    expect(
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem('wonderbook.read.v1') ?? '[]'),
      ),
    ).toEqual([]);

    // Tapping the button marks the story read and swaps in the calm badge.
    await button.click();
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(readIt.locator('[data-read-it]')).toHaveCount(0);
    const done = readIt.locator('[data-read-it-done]');
    await expect(done).toBeVisible();
    await expect(done).toContainText(copy.explore.readItDone);
    const stamp = done.locator(`[data-read-it-stamp="${article.id}"]`);
    await expect(stamp).toBeVisible();
    await expect(stamp.locator('img')).toHaveAttribute(
      'src',
      /blue-whale-thumb\.webp$/,
    );
    await expect(done.locator('[data-read-it-stamp-name]')).toHaveText(
      format(copy.explore.readItStamp, { title: article.title }),
    );
    await expect.poll(() =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem('wonderbook.read.v1') ?? '[]'),
      ),
    ).toEqual([article.id]);

    // The badge text passes WCAG AA contrast on its parchment card.
    const colors = await done.evaluate((node) => ({
      color: getComputedStyle(node).color,
      background: getComputedStyle(node).backgroundColor,
    }));
    expect(
      contrastRatio(colors.color, colors.background),
    ).toBeGreaterThanOrEqual(4.5);

    // First Story shows over the open story; Got it leaves the reader open.
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await expect(dialog).toBeVisible();

    // Android Back still closes the story after scrolling to the button.
    await page.goBack();
    await expect(dialog).toBeHidden();

    // The badge stays done after a reload and there is no button to undo it.
    await reloadSettled(page);
    await showAllCards(page.locator('[data-explore-shelf]'));
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const again = page.getByRole('dialog', { name: article.title });
    await expect(again).toBeVisible();
    const againReadIt = again.locator('[data-reader-read-it]');
    await againReadIt.scrollIntoViewIfNeeded();
    await expect(againReadIt).toHaveAttribute('data-story-read', 'true');
    await expect(againReadIt.locator('[data-read-it]')).toHaveCount(0);
    await expect(againReadIt.locator('[data-read-it-done]')).toContainText(
      copy.explore.readItDone,
    );
    await expect(
      againReadIt.locator(`[data-read-it-stamp="${article.id}"]`),
    ).toHaveAttribute('data-stamp-animate', 'false');
    await page.goBack();
    await expect(again).toBeHidden();
  });

  test('first read lands the story stamp, keeps it clear of a badge card, and reopens it still', async ({
    page,
  }) => {
    const article = FULL_STORIES.find(
      (entry) => entry.id === 'blue-whale',
    )!;
    await page.addInitScript(() => {
      const played: string[] = [];
      (window as unknown as { __soundsPlayed: string[] }).__soundsPlayed =
        played;
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function play(
        this: HTMLMediaElement,
      ) {
        played.push(this.src);
        return originalPlay.call(this);
      };
    });
    await seedKidMode(page);
    await page.goto('/');

    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await page.evaluate(() => {
      (
        window as unknown as { __soundsPlayed: string[] }
      ).__soundsPlayed.length = 0;
    });

    const readIt = reader.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();
    await readIt.locator('[data-read-it]').click();
    const done = readIt.locator('[data-read-it-done]');
    await expect(done).toBeVisible();
    const stamp = done.locator(`[data-read-it-stamp="${article.id}"]`);
    await expect(stamp).toBeVisible();
    await expect(stamp).toHaveAttribute('data-stamp-animate', 'true');
    await expect(stamp).toHaveCSS('border-radius', '50%');
    await expect(done.locator('[data-read-it-stamp-name]')).toHaveText(
      `You got the ${article.title} stamp!`,
    );
    const photo = stamp.locator('img');
    await expect(photo).toHaveAttribute('src', /blue-whale-thumb\.webp$/);
    expect(
      await photo.evaluate(
        (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
      ),
    ).toBe(true);

    // With reduced motion it is a plain fade, and the stamp lands with one
    // soft existing app sound.
    const reduced = await stamp.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        name: style.animationName,
        duration: parseFloat(style.animationDuration),
      };
    });
    expect(reduced.name).toBe('reader-stamp-fade');
    expect(reduced.duration).toBeGreaterThan(0);
    expect(reduced.duration).toBeLessThanOrEqual(0.25);
    const played = await page.evaluate(
      () =>
        (window as unknown as { __soundsPlayed: string[] }).__soundsPlayed,
    );
    expect(played.filter((src) => src.includes('/tap.mp3'))).toHaveLength(1);
    expect(played.every((src) => src.includes('/media/sfx/'))).toBe(true);

    // The First Story badge card shows at the same time. The stamp stays in
    // the page, so scrolling the read-it line clear shows both without the
    // badge card covering the stamp.
    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await reader.locator('[data-modal-body]').evaluate((node) => {
      const target = node.querySelector('[data-read-it-stamp]');
      if (!target) return;
      const top =
        target.getBoundingClientRect().top -
        node.getBoundingClientRect().top +
        node.scrollTop;
      node.scrollTop = Math.max(0, top - 16);
    });
    const stampBox = await stamp.boundingBox();
    const badgeBox = await badge.boundingBox();
    expect(stampBox).not.toBeNull();
    expect(badgeBox).not.toBeNull();
    await expect(stamp).toBeInViewport();
    await expect(badge).toBeInViewport();
    expect(stampBox!.y + stampBox!.height).toBeLessThanOrEqual(
      badgeBox!.y + 1,
    );

    await badge.locator('[data-badge-dismiss]').click();
    await expect(badge).toHaveCount(0);
    await expect(stamp).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();

    // Reopening the read story shows the same stamp quietly: no move and no
    // stamp sound.
    await page.evaluate(() => {
      (
        window as unknown as { __soundsPlayed: string[] }
      ).__soundsPlayed.length = 0;
    });
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const again = page.getByRole('dialog', { name: article.title });
    await expect(again).toBeVisible();
    const againReadIt = again.locator('[data-reader-read-it]');
    await againReadIt.scrollIntoViewIfNeeded();
    const stillStamp = againReadIt.locator(
      `[data-read-it-stamp="${article.id}"]`,
    );
    await expect(stillStamp).toBeVisible();
    await expect(stillStamp).toHaveAttribute('data-stamp-animate', 'false');
    await expect(stillStamp).toHaveCSS('animation-name', 'none');
    await expect(
      againReadIt.locator('[data-read-it-stamp-name]'),
    ).toHaveText(`You got the ${article.title} stamp!`);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              window as unknown as { __soundsPlayed: string[] }
            ).__soundsPlayed.some((src) => src.includes('/tap.mp3')),
        ),
      )
      .toBe(false);
    await page.goBack();
    await expect(again).toBeHidden();
  });

  test('Explore shelf buttons show read progress on phone and tablet', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    const space = FULL_STORIES.filter(
      (article) => article.category === 'space',
    );
    const history = FULL_STORIES.filter(
      (article) => article.category === 'history',
    );
    const dinosaurs = FULL_STORIES.filter(
      (article) => article.category === 'dinosaurs',
    );
    const seeded = [animals[0].id, animals[1].id, space[0].id];

    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(ids),
      );
    }, seeded);
    await seedKidMode(page);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const progress = (category: string) =>
      shelf.locator(`[data-shelf-read-progress="${category}"]`);

    await expect(progress('all')).toHaveText(
      `3 of ${FULL_STORIES.length}`,
    );
    await expect(progress('animals')).toHaveText(`2 of ${animals.length}`);
    await expect(progress('space')).toHaveText(`1 of ${space.length}`);
    // T-POLISH16b: once anything is read, every chip uses the same read
    // count, so empty shelves show `0 of the shelf size` instead of a shelf
    // size.
    await expect(progress('history')).toHaveText(`0 of ${history.length}`);
    await expect(progress('dinosaurs')).toHaveText(
      `0 of ${dinosaurs.length}`,
    );

    // The stacked label and `2 of 6` pill fit inside every tile on a 390px
    // phone and a 1024px tablet, and the tile stays a compact 56px target.
    for (const category of ['all', ...EXPLORE_CATEGORIES]) {
      const tile = shelf.locator(`.shelf-cat[data-category="${category}"]`);
      const fit = await tile.evaluate((node) => {
        const label = node.querySelector('.shelf-cat__label') as HTMLElement;
        const pill = node.querySelector('.shelf-cat__count') as HTMLElement;
        const tileBox = node.getBoundingClientRect();
        const pillBox = pill.getBoundingClientRect();
        return {
          labelClipped: label.scrollWidth > label.clientWidth + 1,
          pillInside:
            pillBox.left >= tileBox.left - 0.5 &&
            pillBox.right <= tileBox.right + 0.5,
          tileHeight: tileBox.height,
          twoLines: Array.from(
            node.parentElement!.querySelectorAll('.shelf-cat__label'),
          ).some((other) => {
            const line = parseFloat(getComputedStyle(other).lineHeight);
            return other.getBoundingClientRect().height > line * 1.5;
          }),
        };
      });
      expect(fit.labelClipped, `${category} label fits`).toBe(false);
      expect(fit.pillInside, `${category} progress fits`).toBe(true);
      // A long shelf name on two lines makes the whole row taller.
      expect(fit.tileHeight, `${category} tile height`).toBeLessThanOrEqual(
        fit.twoLines ? 76 : 60,
      );
    }

    // Finishing a new Animals story raises its shelf count, and Android Back
    // returns to Explore one level at a time.
    const fresh = animals[2];
    await page.locator(`[data-article-open="${fresh.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: fresh.title });
    await expect(dialog).toBeVisible();
    await expect(progress('animals')).toHaveText(`2 of ${animals.length}`);
    await dialog.locator('[data-read-it]').click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem('wonderbook.read.v1') ?? '[]',
            ) as string[],
        ),
      )
      .toContain(fresh.id);
    // The fourth story is also a level up, so Back closes that card first.
    const levelCard = page.locator('[data-level-celebration]');
    await expect(levelCard).toBeVisible();
    await page.goBack();
    await expect(levelCard).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(progress('animals')).toHaveText(`3 of ${animals.length}`);
    await expect(progress('all')).toHaveText(
      `4 of ${FULL_STORIES.length}`,
    );

    expect(copy.explore.shelfReadProgress).toBe('{current} of {total}');
    expect(copy.explore.shelfReadProgress).not.toContain('—');
  });

  test('open, close or wait 20s is not read, while tapping I read it! is', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');

    const article = animals[0];
    const shelf = page.locator('[data-explore-shelf]');
    const progress = (category: string) =>
      shelf.locator(`[data-shelf-read-progress="${category}"]`);
    const storedRead = () =>
      page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem('wonderbook.read.v1') ?? '[]',
          ) as string[],
      );

    // Open and close at once: the story is not counted as read.
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();
    const readIt = dialog.locator('[data-reader-read-it]');
    await expect(readIt).toHaveAttribute('data-story-read', 'false');
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(progress('animals')).toHaveText(`${animals.length} stories`);
    expect(await storedRead()).toEqual([]);

    // Open again, wait 20 seconds and scroll to the button: still not read
    // until the kid taps it.
    await page.locator(`[data-article-open="${article.id}"]`).click();
    await expect(dialog).toBeVisible();
    await expect(readIt).toHaveAttribute('data-story-read', 'false');
    await page.clock.fastForward(20_000);
    await readIt.scrollIntoViewIfNeeded();
    await expect(readIt).toHaveAttribute('data-story-read', 'false');
    await expect(dialog.locator('[data-read-it]')).toBeVisible();
    expect(await storedRead()).toEqual([]);

    // One tap on I read it! marks the story read and shows the calm badge.
    await dialog.locator('[data-read-it]').click();
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(readIt.locator('[data-read-it-done]')).toBeVisible();
    await expect.poll(storedRead).toEqual([article.id]);

    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(progress('animals')).toHaveText(`1 of ${animals.length}`);

    // The badge stays done for that story after a reload.
    await reloadSettled(page);
    await showAllCards(shelf);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const again = page.getByRole('dialog', { name: article.title });
    await expect(again).toBeVisible();
    await expect(again.locator('[data-reader-read-it]')).toHaveAttribute(
      'data-story-read',
      'true',
    );
    await expect(again.locator('[data-read-it]')).toHaveCount(0);
    await expect(again.locator('[data-read-it-done]')).toBeVisible();
  });

  test('the read list only grows when every story is finished', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    // Pure check: finishing all stories keeps every id and never resets.
    const allIds = FULL_STORIES.map((article) => article.id);
    let running: string[] = [];
    for (const id of allIds) running = markStoryRead(running, id);
    expect(running).toEqual(allIds);
    expect(markStoryRead(running, allIds[0])).toEqual(allIds);

    // UI check: finish the last unread story with a quiz answer.
    const last = FULL_STORIES[FULL_STORIES.length - 1];
    const seeded = allIds.filter((id) => id !== last.id);
    // Finishing the last story can cross a level, which would put its own
    // Back-aware card over the reader. This test checks the read list, so
    // mark every level already seen whatever the current story total is.
    const allLevel = calculateLevel(xpFromRecords({ readIds: allIds })).level;
    await page.addInitScript(
      ({ ids, level }) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
        window.localStorage.setItem(
          'wonderbook.level.v1',
          JSON.stringify({ version: 2, highest: level, celebrated: level }),
        );
      },
      { ids: seeded, level: allLevel },
    );
    await seedKidMode(page);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(`${FULL_STORIES.length - 1} of ${FULL_STORIES.length}`);

    await page.locator(`[data-article-open="${last.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: last.title });
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-read-it]').click();
    await expect(dialog.locator('[data-reader-read-it]')).toHaveAttribute(
      'data-story-read',
      'true',
    );
    await expect(dialog.locator('[data-read-it-done]')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (JSON.parse(
              localStorage.getItem('wonderbook.read.v1') ?? '[]',
            ) as string[]).length,
        ),
      )
      .toBe(FULL_STORIES.length);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(
      `${FULL_STORIES.length} of ${FULL_STORIES.length}`,
    );

    // Reopening an already-read story shows the calm badge with no way back.
    const again = FULL_STORIES[0];
    await page.locator(`[data-article-open="${again.id}"]`).click();
    const againDialog = page.getByRole('dialog', { name: again.title });
    await expect(againDialog).toBeVisible();
    await expect(againDialog.locator('[data-read-it]')).toHaveCount(0);
    await expect(againDialog.locator('[data-read-it-done]')).toBeVisible();
    await page.goBack();
    await expect(againDialog).toBeHidden();
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(
      `${FULL_STORIES.length} of ${FULL_STORIES.length}`,
    );
    const stored = await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem('wonderbook.read.v1') ?? '[]',
        ) as string[],
    );
    expect(new Set(stored)).toEqual(new Set(allIds));
    expect(stored).toHaveLength(allIds.length);
  });

  test('a new badge shows one celebration card with praise and celebrating Rex', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const probe = window as unknown as { __badgePlays: string[] };
      probe.__badgePlays = [];
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__badgePlays.push(this.src);
        return originalPlay.call(this);
      };
    });
    const seededRead = [
      animals[0].id,
      animals[1].id,
      animals[2].id,
      space[0].id,
      space[1].id,
    ];
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, seededRead);
    await seedKidMode(page);
    await page.goto('/');

    const first = page.locator('[data-badge-celebration="first-story"]');
    await expect(first).toBeVisible();
    await expect(first.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['first-story'].praise,
    );
    await expect(
      first.getByRole('heading', { level: 2, name: copy.progress.badges['first-story'].title }),
    ).toBeVisible();
    const rex = first.locator('[data-rex-pose="celebrating"]');
    await expect(rex).toBeVisible();
    await expect(rex).toHaveAttribute('alt', '');
    await expect(rex).toHaveAttribute('aria-hidden', 'true');

    // It is a calm non-blocking card, never a modal dialog, with a 56px
    // one-tap button and no em dash.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const dismiss = first.locator('[data-badge-dismiss]');
    expect((await dismiss.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    expect(await first.innerText()).not.toContain('—');

    const celebrationPlays = () =>
      page.evaluate(
        () =>
          (
            window as unknown as { __badgePlays: string[] }
          ).__badgePlays.filter((src) => src.includes('/media/sfx/badge.mp3'))
            .length,
      );
    await expect.poll(celebrationPlays).toBeGreaterThanOrEqual(1);

    // T-FIX40: the card is not marked as seen just by appearing, so a restart
    // or a covering pop-up brings it back. One tap closes it, records it as
    // celebrated and shows the next queued badge with its own praise line.
    await expect
      .poll(() =>
        page.evaluate((key) => {
          const raw = localStorage.getItem(key);
          return raw ? (JSON.parse(raw).celebrated ?? []) : [];
        }, BADGES_KEY),
      )
      .not.toContain('first-story');
    await dismiss.click();
    await expect(first).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate((key) => {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw).celebrated : null;
        }, BADGES_KEY),
      )
      .toContain('first-story');
    const second = page.locator('[data-badge-celebration="stories-5"]');
    await expect(second).toBeVisible();
    await expect(second.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['stories-5'].praise,
    );
    await expect.poll(celebrationPlays).toBeGreaterThanOrEqual(2);

    await second.locator('[data-badge-dismiss]').click();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    // Each badge stays celebrated after a cold reload, and earned dates remain.
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    const stored = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, BADGES_KEY);
    expect(stored?.version).toBe(1);
    expect(stored?.celebrated).toEqual(
      expect.arrayContaining(['first-story', 'stories-5']),
    );
    expect(stored?.earned?.['first-story']).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('Back closes the badge card one level and it never blocks a story', async ({
    page,
  }) => {
    const seededRead = [animals[0].id];
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, seededRead);
    await seedKidMode(page);
    await page.goto('/');

    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();
    // Wait for the card's history entry to be in place before pressing Back.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const state = window.history.state as Record<string, unknown> | null;
          return Boolean(state && typeof state.wonderbookOverlay === 'string');
        }),
      )
      .toBe(true);

    // T-ARCH5: a real blocking dialog marks the card inert from Modal's open
    // stack, and closing it restores the card without using up its Back step.
    await parentsButton(page).click();
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();
    await expect(card).toHaveAttribute('inert', '');
    await expect(card).toHaveAttribute('aria-hidden', 'true');
    await page.goBack();
    await expect(gate).toBeHidden();
    await expect(card).not.toHaveAttribute('inert', '');
    await expect(card).not.toHaveAttribute('aria-hidden', 'true');
    await expect(card).toBeVisible();

    // A story still opens above the non-blocking card, and Back closes only
    // the story first.
    const fresh = animals[1];
    await page.locator(`[data-article-open="${fresh.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: fresh.title });
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(card).toBeVisible();

    // Back dismisses the card and keeps the kid on Explore with no exit request.
    await page.goBack();
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('Got it and a tab tap in the same step still removes the closed card', async ({
    page,
  }) => {
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [animals[0].id]);
    await seedKidMode(page);
    await page.goto('/');
    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();

    // Tap Got it and the Notebook tab in one step, so the tab's badge check
    // starts while the close is still checking for the next card.
    await page.evaluate(() => {
      document
        .querySelector<HTMLButtonElement>('[data-badge-dismiss]')
        ?.click();
      document
        .querySelector<HTMLButtonElement>('.tabbar [data-tab="notebook"]')
        ?.click();
    });
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.waitForTimeout(150);

    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    await expect(card).toHaveCount(0);
  });

  test('two level-up cards in one session each play the level-up sound once', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const probe = window as unknown as { __celebrationPlays: string[] };
      probe.__celebrationPlays = [];
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__celebrationPlays.push(this.src);
        return originalPlay.call(this);
      };
    });
    await seedKidMode(page);
    await page.addInitScript((badgesKey) => {
      if (window.localStorage.getItem(badgesKey)) return;
      window.localStorage.setItem(
        badgesKey,
        JSON.stringify({
          version: 1,
          earned: {},
          celebrated: ['first-story'],
        }),
      );
    }, BADGES_KEY);
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);

    const celebrationPlays = () =>
      page.evaluate(
        () =>
          (
            window as unknown as { __celebrationPlays: string[] }
          ).__celebrationPlays.filter((src) =>
            src.includes('/media/sfx/level-up.mp3'),
          ).length,
      );
    const setReads = async (ids: string[]) => {
      await page.evaluate((readIds) => {
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(readIds),
        );
      }, ids);
      // A tab tap runs the same badge and level check as a new story.
      await page.locator('.tabbar [data-tab="notebook"]').click();
      await expect(page.locator('[data-notebook]')).toBeVisible();
      await page.locator('.tabbar [data-tab="explore"]').click();
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    };

    // Two reads = 20 XP reaches Level 2.
    await setReads(FULL_STORIES.slice(0, 2).map((story) => story.id));
    const level2 = page.locator('[data-level-celebration="2"]');
    await expect(level2).toBeVisible();
    await expect.poll(celebrationPlays).toBe(1);
    await level2.locator('[data-badge-dismiss]').click();
    await expect(level2).toHaveCount(0);

    // Four reads = 40 XP reaches Level 3 in the same session.
    await setReads(FULL_STORIES.slice(0, 4).map((story) => story.id));
    const level3 = page.locator('[data-level-celebration="3"]');
    await expect(level3).toBeVisible();
    await expect.poll(celebrationPlays).toBe(2);
  });

  test('a badge card the kid never closed comes back after a restart', async ({
    page,
  }) => {
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [animals[0].id]);
    await seedKidMode(page);
    await page.goto('/');

    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();

    // T-FIX40: closing the app without tapping Got it does not use the card up.
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(card).toBeVisible();
    const stored = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, BADGES_KEY);
    expect(stored?.celebrated ?? []).not.toContain('first-story');

    // Once the kid closes it, the card stays gone on the next cold start.
    await card.locator('[data-badge-dismiss]').click();
    await expect(card).toHaveCount(0);
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(card).toHaveCount(0);
  });

  test('badge card over a story is tappable, queues the next badge and keeps Back for the story', async ({
    page,
  }) => {
    const seededRead = FULL_STORIES.slice(0, 4).map(
      (article) => article.id,
    );
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, seededRead);
    await seedKidMode(page);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    // First Story waits to be celebrated from the 4 stories already read.
    const first = page.locator('[data-badge-celebration="first-story"]');
    await expect(first).toBeVisible();

    const fifth = FULL_STORIES[4];
    await page.locator(`[data-article-open="${fifth.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: fifth.title });
    await expect(dialog).toBeVisible();

    // T-FIX35: the card is portaled outside inert main, so its Got it button
    // is the top element and the story page does not block the tap.
    await expect(first).toBeVisible();
    const topLayer = await first
      .locator('[data-badge-dismiss]')
      .evaluate((button) => {
        const card = document.querySelector('.badge-card');
        const rect = button.getBoundingClientRect();
        const hit = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
        return {
          inCard: Boolean(
            card && hit && (hit === button || card.contains(hit)),
          ),
          inert: card?.hasAttribute('inert') ?? true,
          insideMain: card?.closest('main') !== null,
        };
      });
    expect(topLayer).toEqual({
      inCard: true,
      inert: false,
      insideMain: false,
    });

    await dialog.locator('[data-read-it]').click();
    await expect(dialog.locator('[data-read-it-done]')).toBeVisible();
    await expect(first).toBeVisible();

    // Scroll so the Keep exploring cards sit under the floating Got it button.
    await dialog.locator('[data-modal-body]').evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });

    await first.locator('[data-badge-dismiss]').click();
    // Got it dismisses the badge card only: the same story stays open.
    await expect(first).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(
      page.getByRole('dialog', { name: fifth.title }),
    ).toBeVisible();

    // Five Stories was earned by tapping I read it, so it shows right away.
    const next = page.locator('[data-badge-celebration="stories-5"]');
    await expect(next).toBeVisible();
    await expect(next.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['stories-5'].praise,
    );
    await expect(dialog).toBeVisible();

    // The card stays below the story's history step, so Back still closes
    // the story first and the next badge waits calmly on Explore.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(next).toBeVisible();
    await expect(shelf).toBeVisible();

    await next.locator('[data-badge-dismiss]').click();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
  });

  test('badge card stays fixed in view and First Drawing and First Card show in the Notebook (T-FIX26b/T-FIX59)', async ({
    page,
  }, testInfo) => {
    const seededRead = FULL_STORIES.slice(0, 4).map(
      (article) => article.id,
    );
    const fifth = FULL_STORIES[4];
    await page.addInitScript(
      ({ ids, badgesKey }) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
        if (!window.localStorage.getItem(badgesKey)) {
          window.localStorage.setItem(
            badgesKey,
            JSON.stringify({
              version: 1,
              earned: {},
              celebrated: ['first-story'],
            }),
          );
        }
      },
      { ids: seededRead, badgesKey: BADGES_KEY },
    );
    await seedKidMode(page);
    await page.goto('/');
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    // Scroll Explore down before reading the 5th story, so the old in-flow card
    // would have been far above the screen when Back returns.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    const fifthCard = page.locator(`[data-article-card="${fifth.id}"]`);
    await fifthCard.scrollIntoViewIfNeeded();
    await fifthCard.locator('[data-article-open]').click();
    const dialog = page.getByRole('dialog', { name: fifth.title });
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-read-it]').click();
    await expect(dialog.locator('[data-read-it-done]')).toBeVisible();

    const viewport = page.viewportSize()!;
    const tabbar = page.getByRole('navigation', { name: copy.tabs.label });
    const card = page.locator('[data-badge-celebration="stories-5"]');
    await expect(card).toBeVisible();
    await expect(card.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['stories-5'].praise,
    );
    const box = await card.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 0.5);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 0.5);

    // Phone: clear of the bottom bar. Tablet: bottom center, clear of the rail.
    const tabBox = await tabbar.boundingBox();
    expect(tabBox).not.toBeNull();
    if (testInfo.project.name === 'tablet') {
      const center = box!.x + box!.width / 2;
      expect(Math.abs(center - (viewport.width / 2 + 74))).toBeLessThanOrEqual(
        2,
      );
      expect(box!.x).toBeGreaterThanOrEqual(tabBox!.x + tabBox!.width);
    } else {
      expect(box!.y + box!.height).toBeLessThanOrEqual(tabBox!.y);
    }

    // Got it closes only the card; Back then closes the story.
    await card.locator('[data-badge-dismiss]').click();
    await expect(card).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // T-FIX59: First Drawing shows right after New page in the Notebook tab.
    await tabbar
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    const canvas = page.locator('[data-notebook-canvas]');
    await canvas.scrollIntoViewIfNeeded();
    const canvasBox = await canvas.boundingBox();
    expect(canvasBox).not.toBeNull();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.3,
      canvasBox!.y + canvasBox!.height * 0.3,
    );
    await page.mouse.down();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.6,
      canvasBox!.y + canvasBox!.height * 0.55,
      { steps: 6 },
    );
    await page.mouse.up();
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '1',
    );
    await page.locator('[data-notebook-new]').click();
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '0',
    );

    const drawingCard = page.locator(
      '[data-badge-celebration="first-drawing"]',
    );
    await expect(drawingCard).toBeVisible();
    await expect(drawingCard.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['first-drawing'].praise,
    );
    const drawingBox = await drawingCard.boundingBox();
    expect(drawingBox).not.toBeNull();
    expect(drawingBox!.x).toBeGreaterThanOrEqual(0);
    expect(drawingBox!.y).toBeGreaterThanOrEqual(0);
    expect(drawingBox!.x + drawingBox!.width).toBeLessThanOrEqual(
      viewport.width + 0.5,
    );
    expect(drawingBox!.y + drawingBox!.height).toBeLessThanOrEqual(
      viewport.height + 0.5,
    );

    // Back closes only the card; the Notebook stays open with no exit request.
    await page.goBack();
    await expect(drawingCard).toHaveCount(0);
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );

    // Saving a first fact card also shows First Card right in the Notebook.
    await page.locator('[data-notebook-card-open]').click();
    const cardForm = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    await expect(cardForm).toBeVisible();
    await page.locator('[data-notebook-card-name]').fill('Snow Leopard');
    await page.locator('[data-notebook-card-fact]').fill('It leaps on rocks.');
    await page.locator('[data-notebook-card-save]').click();
    await expect(cardForm).toBeHidden();
    const factCardBadge = page.locator(
      '[data-badge-celebration="first-card"]',
    );
    await expect(factCardBadge).toBeVisible();
    await page.goBack();
    await expect(factCardBadge).toHaveCount(0);
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();

    // Explore has no extra card waiting once both were closed.
    await tabbar
      .getByRole('button', { name: copy.tabs.explore.label })
      .click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
  });

  test('First Star card shows over the story right after the quiz and Back keeps the story open', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await seedKidMode(page);
    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const quiz = reader.locator('[data-reader-quiz]');
    const badge = page.locator('[data-badge-celebration="first-star"]');
    const questions = whale.quiz!;

    for (let index = 0; index < questions.length; index += 1) {
      // No badge card shows while a question is still waiting for an answer.
      await expect(badge).toHaveCount(0);
      const question = questions[index];
      await quiz
        .getByRole('button', {
          name: question.choices[question.answer],
          exact: true,
        })
        .click();
      if (index < questions.length - 1) {
        await expect(badge).toHaveCount(0);
        await quiz.locator('[data-quiz-next]').click();
      }
    }

    await expect(quiz.locator('[data-quiz-done]')).toBeVisible();
    await expect(badge).toBeVisible();
    await expect(reader).toBeVisible();

    // Back closes only the First Star card and leaves the story open.
    await page.goBack();
    await expect(badge).toHaveCount(0);
    await expect(reader).toBeVisible();

    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('First Card badge waits for the story fact card form to close and Back keeps the story open', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await seedKidMode(page);
    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await reader.locator('[data-make-fact-card]').click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();
    const badge = page.locator('[data-badge-celebration="first-card"]');
    await expect(badge).toHaveCount(0);

    await cardDialog.locator('[data-story-fact-card-save]').click();
    await expect(cardDialog).toBeHidden();
    await expect(badge).toBeVisible();
    await expect(reader).toBeVisible();

    // Back closes only the badge card and leaves the story open.
    await page.goBack();
    await expect(badge).toHaveCount(0);
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('First Story card shows over the story right after I read it! and Back closes one layer at a time', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await seedKidMode(page);
    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const readIt = reader.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();
    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toHaveCount(0);

    await readIt.locator('[data-read-it]').click();
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(card).toBeVisible();
    await expect(card.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['first-story'].praise,
    );
    await expect(reader).toBeVisible();

    // Back closes only the card and keeps the story open.
    await page.goBack();
    await expect(card).toHaveCount(0);
    await expect(reader).toBeVisible();

    // The next Back closes the story and returns to Explore.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('Got it keeps the story open and an already read story shows no new card', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await seedKidMode(page);
    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const readIt = reader.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();
    await readIt.locator('[data-read-it]').click();
    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();

    // Got it closes only the card, leaving the open story in place.
    await card.locator('[data-badge-dismiss]').click();
    await expect(card).toHaveCount(0);
    await expect(reader).toBeVisible();
    await expect(readIt.locator('[data-read-it-done]')).toBeVisible();

    // Reopening the read story offers no button and shows no second card.
    await page.goBack();
    await expect(reader).toBeHidden();
    await page.locator('[data-article-open="blue-whale"]').click();
    const again = page.getByRole('dialog', { name: whale.title });
    await expect(again).toBeVisible();
    await expect(again.locator('[data-read-it]')).toHaveCount(0);
    await expect(again.locator('[data-read-it-done]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
  });

  test('the longer story I read it! shows its own badge over the open story and Back closes one layer', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const seededRead = FULL_STORIES.find(
      (article) => article.id !== whale.id,
    )!;
    const seededScholar = FULL_STORIES.filter(
      (article) =>
        article.id !== whale.id && article.id !== seededRead.id,
    )
      .slice(0, 2)
      .map((article) => article.id);
    await page.addInitScript(
      ({ readId, scholarIds }) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify([readId]),
        );
        window.localStorage.setItem(
          'wonderbook.scholar.v1',
          JSON.stringify(scholarIds),
        );
        window.localStorage.setItem(
          'wonderbook.badges.v1',
          JSON.stringify({
            version: 1,
            earned: { 'first-story': '2026-12-20' },
            celebrated: ['first-story'],
          }),
        );
        window.localStorage.setItem(
          'wonderbook.level.v1',
          JSON.stringify({ version: 2, highest: 2, celebrated: 2 }),
        );
      },
      { readId: seededRead.id, scholarIds: seededScholar },
    );
    await seedKidMode(page);
    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const readIt = reader.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();

    // The shorter read earns nothing new, so no card appears yet.
    await readIt.locator('[data-read-it]').click();
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    // The longer story earns Deep Diver only when its own button is tapped.
    await reader.locator('[data-try-scholar]').click();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(readIt).toHaveAttribute('data-scholar-read', 'false');
    await readIt.locator('[data-read-it]').click();
    await expect(readIt).toHaveAttribute('data-scholar-read', 'true');
    const card = page.locator('[data-badge-celebration="deep-diver"]');
    await expect(card).toBeVisible();
    await expect(reader).toBeVisible();

    // Back closes only the card; the next Back closes the story.
    await page.goBack();
    await expect(card).toHaveCount(0);
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('only uncelebrated earned badges wait for a card', () => {
    const report = evaluateBadges(
      calculateProgress({
        ...EMPTY,
        readIds: [animals[0].id],
        starIds: ['blue-whale'],
      }),
    );
    const pending = uncelebratedBadges(report, ['first-story']);
    expect(pending.map((badge) => badge.id)).toEqual(['first-star']);
    expect(uncelebratedBadges(report, ['first-story', 'first-star'])).toEqual(
      [],
    );
  });

  test('Scholar-version reads count toward the Deep Diver badge', () => {
    const ids = [animals[0].id, animals[1].id, animals[2].id];
    const three = calculateProgress({ ...EMPTY, scholarReadIds: ids });
    expect(three.scholarStories).toBe(3);
    const earned = evaluateBadges(three).find(
      (badge) => badge.id === 'deep-diver',
    );
    expect(earned?.goal).toBe(3);
    expect(earned?.earned).toBe(true);
    expect(earned?.remaining).toBe(0);

    const two = calculateProgress({
      ...EMPTY,
      readIds: [ids[0], ids[1]],
      scholarReadIds: ids.slice(0, 2),
    });
    const notYet = evaluateBadges(two).find(
      (badge) => badge.id === 'deep-diver',
    );
    expect(notYet?.earned).toBe(false);
    expect(notYet?.remaining).toBe(1);

    // Unknown story ids never count toward the badge.
    const ghost = calculateProgress({
      ...EMPTY,
      scholarReadIds: ['not-a-story', '', ids[0]],
    });
    expect(ghost.scholarStories).toBe(1);
  });

  test('badge copy is short, simple and free of em dashes', () => {
    for (const rule of BADGE_RULES) {
      const badge = copy.progress.badges[rule.id];
      expect(badge.title.length).toBeGreaterThan(0);
      expect(badge.hint.length).toBeGreaterThan(0);
      expect(badge.praise.length).toBeGreaterThan(0);
      expect(badge.title).not.toContain('—');
      expect(badge.hint).not.toContain('—');
      expect(badge.praise).not.toContain('—');
      expect(badge.title.length).toBeLessThanOrEqual(20);
      expect(badge.hint.length).toBeLessThanOrEqual(32);
      expect(badge.praise.length).toBeLessThanOrEqual(40);
    }
    expect(copy.progress.moreToGo).not.toContain('—');
    expect(copy.progress.celebration.eyebrow).not.toContain('—');
    expect(copy.progress.celebration.dismiss).not.toContain('—');
  });

  test('a returning kid sees Discovery and picks on the first screen (T-NEW6)', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    const readIds = EXPLORE_CATEGORIES.flatMap((category) =>
      FULL_STORIES.filter((story) => story.category === category)
        .slice(0, 2)
        .map((story) => story.id),
    );
    await page.addInitScript((ids) => {
      localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
      // Older versions saved this day and showed a greeting above the stories.
      localStorage.setItem(
        'wonderbook.welcome.v1',
        JSON.stringify({ version: 1, seenDay: '2026-01-01' }),
      );
    }, readIds);
    await page.goto('/');

    const isPhone = page.viewportSize()!.width < 900;
    const pick = page.locator('.shelf-trail img').first();
    const photo = page.locator('[data-article-card] img').first();
    await expect(pick).toBeVisible();
    await expect(photo).toBeVisible();
    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();
    const sizes = isPhone ? [[360, 740], [390, 844]] : [[1024, 768]];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const pickBox = (await pick.boundingBox())!;
      if (isPhone) {
        const floor = (await page
          .locator('[data-tab="explore"]')
          .last()
          .boundingBox())!.y;
        const ctaBox = (await page
          .locator('.discovery-hero__cta')
          .boundingBox())!;
        const searchBox = (await page
          .locator('.discovery-hero + .shelf .shelf__search')
          .boundingBox())!;
        const sheetBox = (await page
          .locator('[data-explore-shelf]')
          .boundingBox())!;
        // T-NEW6: Read story and the search row clear the bottom bar.
        expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(floor);
        expect(searchBox.y + searchBox.height).toBeLessThanOrEqual(floor);
        // Picked for you stays right below the hero sheet, never moved above it.
        expect(pickBox.y).toBeGreaterThanOrEqual(sheetBox.y);
      } else {
        expect(height - pickBox.y).toBeGreaterThanOrEqual(80);
      }
    }
  });

  test('typing a search tucks Today\'s Discovery away, then brings it back', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    const shelf = page.locator('[data-explore-shelf]');
    const searchBox = shelf.locator('.shelf__search');
    await expect(hero).toBeVisible();

    const heroBox = await hero.boundingBox();
    const beforeSearch = await searchBox.boundingBox();
    expect(heroBox).not.toBeNull();
    expect(beforeSearch).not.toBeNull();

    // Typing hides it, so results start right under the search box.
    await shelf.getByRole('searchbox').fill('whale');
    await expect(hero).toHaveCount(0);
    await expect(shelf.locator('[data-shelf-results]')).toBeVisible();
    const afterSearch = await searchBox.boundingBox();
    expect(afterSearch).not.toBeNull();
    // T-NEW6: the sheet overlapped the hero by 32px, so removing the photo
    // lifts the search box by the hero height minus that overlap.
    expect(beforeSearch!.y - afterSearch!.y).toBeCloseTo(
      heroBox!.height - 32,
      0,
    );

    // Clearing the search brings Today's Discovery right back.
    await shelf
      .getByRole('button', { name: copy.explore.clearSearch })
      .click();
    await expect(hero).toBeVisible();
    await expect(shelf.getByRole('searchbox')).toHaveValue('');
  });

  test('read stories keep full colour and show a Read stamp on every card', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const article = animals[0];
    const shelf = page.locator('[data-explore-shelf]');
    const card = shelf.locator(`[data-article-card="${article.id}"]`);
    const openButton = card.locator(`[data-article-open="${article.id}"]`);
    await expect(shelf.locator('[data-read-stamp]')).toHaveCount(0);

    // The kid taps I read it! in the story reader, then comes back.
    await openButton.click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-read-it]').click();
    await expect(dialog.locator('[data-reader-read-it]')).toHaveAttribute(
      'data-story-read',
      'true',
    );
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await page.goBack();
    await expect(dialog).toBeHidden();

    const stamp = card.locator(`[data-read-stamp="${article.id}"]`);
    await expect(stamp).toBeVisible();
    await expect(stamp).toHaveText(copy.explore.readStamp);
    expect(copy.explore.readStamp).toBe('Read');
    await expect(stamp).toHaveCSS('font-size', '14px');

    // T-NEW5: yellow stamp top-left with dark ink, and a check mark.
    const stampStyles = await stamp.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        color: style.color,
        background: style.backgroundColor,
        radius: parseFloat(style.borderTopLeftRadius),
      };
    });
    expect(
      normalizeCssColor(stampStyles.background),
    ).toBe(normalizeCssColor(await computedToken(page, '--accent-gold')));
    expect(
      normalizeCssColor(stampStyles.color),
    ).toBe(normalizeCssColor(await computedToken(page, '--ink-on-gold')));
    expect(stampStyles.radius).toBeGreaterThan(100);
    expect(
      contrastRatio(stampStyles.color, stampStyles.background),
    ).toBeGreaterThanOrEqual(4.5);
    await expect(stamp.locator('svg')).toBeVisible();

    // Stamp sits on the top-left of the photo; the heart is top-right.
    const stampBox = await stamp.boundingBox();
    const photo = card.locator(`[data-article-photo="${article.id}"]`);
    const photoBox = await photo.boundingBox();
    const heartBox = await card
      .locator(`[data-favorite-toggle="${article.id}"]`)
      .boundingBox();
    expect(stampBox).not.toBeNull();
    expect(photoBox).not.toBeNull();
    expect(heartBox).not.toBeNull();
    expect(stampBox!.x).toBeGreaterThanOrEqual(photoBox!.x);
    expect(stampBox!.y).toBeGreaterThanOrEqual(photoBox!.y);
    expect(stampBox!.x + stampBox!.width / 2).toBeLessThan(
      photoBox!.x + photoBox!.width / 2,
    );
    expect(heartBox!.x + heartBox!.width / 2).toBeGreaterThan(
      photoBox!.x + photoBox!.width / 2,
    );
    expect(stampBox!.y).toBeLessThan(photoBox!.y + 30);
    expect(heartBox!.y).toBeLessThan(photoBox!.y + 30);
    expect(stampBox!.x + stampBox!.width).toBeLessThanOrEqual(heartBox!.x);
    expect(stampBox!.y + stampBox!.height).toBeLessThanOrEqual(
      photoBox!.y + photoBox!.height + 1,
    );

    // Full colour: no grey filter, fade or reorder.
    await expect(photo).toHaveCSS('opacity', '1');
    await expect(photo).toHaveCSS('filter', 'none');
    await expect(card).toHaveCSS('opacity', '1');
    await expect(card).toHaveCSS('filter', 'none');

    // Visible text stays in the button name; screen readers hear ", read".
    expect(await openButton.getAttribute('aria-label')).toBeNull();
    await expect(openButton).toHaveAccessibleName(
      new RegExp(
        `${escapeRegExp(article.title)}.*${escapeRegExp(
          article.hook,
        )}\\s*,\\s*read$`,
      ),
    );

    // Search results keep the same stamp on the read story.
    await shelf.getByRole('searchbox').fill(article.title);
    await expect(card).toBeVisible();
    await expect(
      card.locator(`[data-read-stamp="${article.id}"]`),
    ).toBeVisible();
  });

  test('Picked for you cards show the Read stamp and keep their reason', async ({
    page,
  }) => {
    // A kid who has finished every story still gets picks, all stamped.
    const allIds = FULL_STORIES.map((article) => article.id);
    const celebrated = BADGE_RULES.map((rule) => rule.id);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, allIds);
    await page.addInitScript(
      ({ key, badgeIds }) => {
        if (window.localStorage.getItem(key)) return;
        window.localStorage.setItem(
          key,
          JSON.stringify({ earned: {}, celebrated: badgeIds }),
        );
      },
      { key: BADGES_KEY, badgeIds: celebrated },
    );
    await seedKidMode(page);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const picks = shelf.locator('[data-trail-card]');
    await expect(picks).toHaveCount(3);
    for (let index = 0; index < 3; index += 1) {
      const pick = picks.nth(index);
      const id = await pick.getAttribute('data-trail-card');
      expect(id).not.toBeNull();
      const stamp = pick.locator(`[data-read-stamp="${id}"]`);
      await expect(stamp).toBeVisible();
      await expect(stamp).toHaveText(copy.explore.readStamp);

      const button = pick.locator('[data-trail-open]');
      expect(await button.getAttribute('aria-label')).toBeNull();
      const reason = (
        await pick.locator('[data-trail-reason]').innerText()
      ).trim();
      expect(reason.length).toBeGreaterThan(0);
      await expect(button).toHaveAccessibleName(
        new RegExp(`${escapeRegExp(reason)}\\s*,\\s*read$`),
      );

      // Full colour photo and text, never greyed out.
      const photo = pick.locator(`[data-trail-photo="${id}"]`);
      await expect(photo).toHaveCSS('opacity', '1');
      await expect(photo).toHaveCSS('filter', 'none');
      await expect(pick).toHaveCSS('opacity', '1');
      await expect(pick).toHaveCSS('filter', 'none');
    }
  });
});
}

// ---- Quick Quiz (merged from e2e/quiz.spec.ts) ----
{
const STARS_KEY = 'wonderbook.stars.v1';

function quizProgress(current: number): string {
  return copy.explore.quizProgress
    .replace('{current}', String(current))
    .replace('{total}', '3');
}

test.describe('WonderBook Quick Quiz (T6a)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('every Starter story ships three grounded kid-safe quiz questions', () => {
    const checkQuestions = (
      articleId: string,
      questions: { prompt: string; choices: string[]; answer: number; because: string }[],
    ) => {
      expect(questions, articleId).toHaveLength(3);
      for (const question of questions) {
        expect(question.prompt.trim(), articleId).not.toBe('');
        expect(question.choices, articleId).toHaveLength(3);
        expect(new Set(question.choices).size, question.prompt).toBe(3);
        expect(question.answer, question.prompt).toBeGreaterThanOrEqual(0);
        expect(question.answer, question.prompt).toBeLessThan(3);
        expect(question.because.trim(), question.prompt).not.toBe('');
        for (const text of [
          question.prompt,
          ...question.choices,
          question.because,
        ]) {
          expect(text, articleId).not.toContain('—');
          expect(text.trim(), articleId).not.toBe('');
        }
      }
    };

    for (const article of FULL_STORIES) {
      // Starter pack stories ship one quiz, used for both reading levels.
      expect(article.scholarQuiz, article.id).toBeUndefined();
      checkQuestions(article.id, article.quiz ?? []);
    }
  });

  test('Dinosaur shelf stories say they were not dinosaurs at both levels', () => {
    for (const id of ['megalodon', 'woolly-mammoth', 'saber-toothed-cat']) {
      const article = FULL_STORIES.find((item) => item.id === id)!;
      expect(article.body, id).toContain('not a dinosaur');
      expect(article.scholarBody, id).toContain('not a dinosaur');
    }
  });

  test('teaches a wrong pick, saves the star on the third pick, and Back still closes the reader', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const quizData = whale.quiz!;

    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const quiz = reader.locator('[data-reader-quiz]');
    await expect(quiz).toBeVisible();
    await expect(quiz.locator('#reader-quiz-title')).toHaveText(
      copy.explore.quizTitle,
    );
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(1),
    );
    expect(await quiz.innerText()).not.toContain('—');

    // Every choice is a 56px target inside the quiz card.
    const choices = quiz.locator('[data-quiz-choice]');
    await expect(choices).toHaveCount(3);
    const quizBox = await quiz.boundingBox();
    expect(quizBox).not.toBeNull();
    for (const choice of await choices.all()) {
      const box = await choice.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
      expect(box!.x).toBeGreaterThanOrEqual(quizBox!.x - 1);
      expect(box!.x + box!.width).toBeLessThanOrEqual(
        quizBox!.x + quizBox!.width + 1,
      );
    }

    const choose = (text: string) =>
      quiz.getByRole('button', { name: text, exact: true });

    // Question 1: a wrong pick shows the right answer and the story sentence.
    const first = quizData[0];
    const wrongChoice = first.choices[(first.answer + 1) % 3];
    const correctText = first.choices[first.answer];
    // Sit the answer choices near the bottom edge, as when a kid scrolls down.
    await choose(wrongChoice).evaluate((node) => {
      const scroller = node.closest<HTMLElement>('[data-modal-body]');
      if (!scroller) return;
      const tabbar = document.querySelector<HTMLElement>('.tabbar');
      const fixedBar =
        tabbar && getComputedStyle(tabbar).position === 'fixed' ? tabbar : null;
      const limit = fixedBar
        ? fixedBar.getBoundingClientRect().top
        : window.innerHeight;
      const rect = node.getBoundingClientRect();
      scroller.scrollTop += rect.bottom - limit + 12;
    });
    await choose(wrongChoice).click();
    const feedback = quiz.locator('[data-quiz-feedback]');
    await expect(feedback).toBeVisible();
    await expect(quiz.locator('[data-quiz-result]')).toHaveText(
      copy.explore.quizWrong.replace('{answer}', correctText),
    );
    await expect(feedback).toContainText(first.because);
    // T-POLISH14: a wrong pick carries a `Your pick` tag, never colour alone.
    const wrongButton = quiz.locator('[data-choice-state="wrong"]');
    await expect(wrongButton).toHaveAttribute(
      'data-choice-state',
      'wrong',
    );
    const pickTag = wrongButton.locator('[data-quiz-pick]');
    await expect(pickTag).toBeVisible();
    await expect(pickTag).toHaveText(copy.explore.quizYourPick);
    await expect(pickTag.locator('svg')).toHaveCount(1);
    await expect(quiz.locator('[data-quiz-pick]')).toHaveCount(1);
    await expect(choose(correctText)).toHaveAttribute(
      'data-choice-state',
      'correct',
    );
    await expect(
      quiz.locator('[data-choice-state="correct"] [data-quiz-pick]'),
    ).toHaveCount(0);
    // T-POLISH16a: the untouched option fades a little but stays 4.5:1,
    // while the picked wrong option and the right answer stay full.
    const untouchedIndex = [0, 1, 2].find(
      (index) => index !== first.answer && first.choices[index] !== wrongChoice,
    )!;
    const untouched = choose(first.choices[untouchedIndex]);
    const fadedStyle = await untouched.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        color: style.color,
        borderColor: style.borderTopColor,
        background: style.backgroundColor,
      };
    });
    expect(
      await untouched.getAttribute('data-choice-faded'),
    ).toBe('true');
    expect(fadedStyle.color).not.toBe(
      await computedToken(page, '--ink-primary'),
    );
    expect(fadedStyle.borderColor).not.toBe(
      await computedToken(page, '--border-card'),
    );
    expect(
      contrastRatio(fadedStyle.color, fadedStyle.background),
    ).toBeGreaterThanOrEqual(4.5);
    await expect(wrongButton).not.toHaveAttribute('data-choice-faded', 'true');
    await expect(choose(correctText)).not.toHaveAttribute(
      'data-choice-faded',
      'true',
    );
    expect(
      normalizeCssColor(
        await wrongButton.evaluate((node) => getComputedStyle(node).color),
      ),
    ).toBe(normalizeCssColor(await computedToken(page, '--jewel-wonders-lip')));
    for (const button of await choices.all()) {
      await expect(button).toBeDisabled();
    }
    expect(
      await page.evaluate((key) => localStorage.getItem(key), STARS_KEY),
    ).toBeNull();

    // T-POLISH19: the answer note and Next button are in view above the phone
    // tab bar, so Next can be tapped right away without more scrolling.
    const nextButton = quiz.locator('[data-quiz-next]');
    await expect(nextButton).toBeVisible();
    await expect
      .poll(async () => {
        const nextBox = await nextButton.boundingBox();
        const noteBox = await feedback.boundingBox();
        if (!nextBox || !noteBox) return false;
        const viewport = page.viewportSize()!;
        const phone = viewport.width < 900;
        const tabbarBox = phone
          ? await page.locator('.tabbar').boundingBox()
          : null;
        const limit =
          phone && tabbarBox ? tabbarBox.y - 4 : viewport.height;
        // 1px tolerance for subpixel scroll rounding at the page edge.
        return (
          nextBox.y >= 0 &&
          nextBox.y + nextBox.height <= limit + 1 &&
          noteBox.y >= 0 &&
          noteBox.y + noteBox.height <= limit + 1
        );
      })
      .toBe(true);
    const nextBox = (await nextButton.boundingBox())!;
    await page.touchscreen.tap(
      nextBox.x + nextBox.width / 2,
      nextBox.y + nextBox.height / 2,
    );
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(2),
    );
    const second = quizData[1];
    await choose(second.choices[second.answer]).click();
    await expect(quiz.locator('[data-quiz-feedback]')).toContainText(
      copy.explore.quizCorrect,
    );
    await expect(quiz.locator('[data-quiz-feedback]')).toContainText(
      second.because,
    );
    // T-POLISH16a: the picked right choice stays full; the other two fade.
    await expect(
      choose(second.choices[second.answer]),
    ).not.toHaveAttribute('data-choice-faded', 'true');
    await expect(quiz.locator('[data-choice-faded="true"]')).toHaveCount(2);
    expect(
      await page.evaluate((key) => localStorage.getItem(key), STARS_KEY),
    ).toBeNull();

    // No celebrating Rex before the third answer unlocks the star.
    await expect(quiz.locator('[data-quiz-celebrate]')).toHaveCount(0);
    await expect(
      quiz.locator('[data-rex-pose="celebrating"]'),
    ).toHaveCount(0);

    // Question 3: the star is saved on the third pick and shown as earned.
    await quiz.locator('[data-quiz-next]').click();
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(3),
    );
    const third = quizData[2];
    await choose(third.choices[third.answer]).click();
    const stored = await page.evaluate(
      (key) => localStorage.getItem(key),
      STARS_KEY,
    );
    expect(stored).not.toBeNull();
    expect(JSON.parse(stored!)).toEqual({ version: 1, stars: ['blue-whale'] });
    const done = quiz.locator('[data-quiz-done]');
    await expect(done).toBeVisible();
    await expect(done.locator('[data-quiz-earned]')).toHaveText(
      copy.explore.quizEarned,
    );
    await expect(done).not.toContainText('on this device');

    // T-MASCOT1c: celebrating Rex pops in beside the earned star, decorative
    // only, and fits inside the quiz card on both viewports.
    const celebrateRex = done.locator('[data-rex-pose="celebrating"]');
    await expect(celebrateRex).toHaveCount(1);
    await expect(celebrateRex).toBeVisible();
    await expect(celebrateRex).toHaveAttribute('alt', '');
    await expect(celebrateRex).toHaveAttribute('aria-hidden', 'true');
    // Let the one-shot pop-in settle before measuring the mascot box.
    await celebrateRex.evaluate(async (node) => {
      await Promise.all(
        node.getAnimations().map((animation) =>
          animation.finished.catch(() => undefined),
        ),
      );
    });
    const celebrateBox = await celebrateRex.boundingBox();
    const quizFrame = await quiz.boundingBox();
    expect(celebrateBox).not.toBeNull();
    expect(quizFrame).not.toBeNull();
    expect(celebrateBox!.width).toBeGreaterThanOrEqual(60);
    expect(celebrateBox!.x).toBeGreaterThanOrEqual(quizFrame!.x);
    expect(celebrateBox!.x + celebrateBox!.width).toBeLessThanOrEqual(
      quizFrame!.x + quizFrame!.width + 1,
    );
    const retry = quiz.locator('[data-quiz-retry]');
    await expect(retry).toContainText(copy.explore.quizTryAgain);
    const retryBox = await retry.boundingBox();
    expect(retryBox).not.toBeNull();
    expect(retryBox!.height).toBeGreaterThanOrEqual(56);

    // T-FIX54a: First Star shows over the story; Back closes only the card.
    const starBadge = page.locator('[data-badge-celebration="first-star"]');
    await expect(starBadge).toBeVisible();
    await page.goBack();
    await expect(starBadge).toHaveCount(0);
    await expect(reader).toBeVisible();

    // One more Back closes the reader instead of leaving the app.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // Reopening the story remembers the saved star on the quiz header.
    await page.locator('[data-article-open="blue-whale"]').click();
    await expect(reader).toBeVisible();
    await expect(quiz.locator('[data-quiz-saved]')).toContainText(
      copy.explore.quizSaved,
    );
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(1),
    );
  });

  test('quiz end shows I read it! in view, stamps the story, and hides it when already read', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const quiz = reader.locator('[data-reader-quiz]');
    await expect(quiz).toBeVisible();
    const answerAll = async () => {
      const questions = whale.quiz!;
      for (let index = 0; index < questions.length; index += 1) {
        const question = questions[index];
        await quiz
          .getByRole('button', {
            name: question.choices[question.answer],
            exact: true,
          })
          .click();
        if (index < questions.length - 1) {
          await quiz.locator('[data-quiz-next]').click();
        }
      }
    };

    await answerAll();
    const done = quiz.locator('[data-quiz-done]');
    await expect(done).toBeVisible();

    // A finished quiz never marks the story read by itself.
    expect(
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem('wonderbook.read.v1') ?? '[]'),
      ),
    ).toEqual([]);

    // The First Star card may open on the last answer; dismiss it to tap.
    const firstStar = page.locator('[data-badge-celebration="first-star"]');
    await expect(firstStar).toBeVisible();
    await firstStar.locator('[data-badge-dismiss]').click();
    await expect(firstStar).toHaveCount(0);

    const quizRead = quiz.locator('[data-quiz-read-it]');
    await expect(quizRead).toBeVisible();
    await expect(quizRead).toHaveText(copy.explore.readItButton);
    const retry = quiz.locator('[data-quiz-retry]');
    const quizReadBox = await quizRead.boundingBox();
    const retryBox = await retry.boundingBox();
    expect(quizReadBox).not.toBeNull();
    expect(retryBox).not.toBeNull();
    expect(quizReadBox!.height).toBeGreaterThanOrEqual(56);
    expect(quizReadBox!.y + quizReadBox!.height).toBeLessThanOrEqual(
      retryBox!.y + 1,
    );

    // It sits fully in view without scrolling, clear of the phone bottom bar.
    const viewport = page.viewportSize()!;
    const phone = viewport.width < 900;
    const tabbarBox = phone
      ? await page.locator('.tabbar').boundingBox()
      : null;
    const limit = phone && tabbarBox ? tabbarBox.y : viewport.height;
    expect(quizReadBox!.y).toBeGreaterThanOrEqual(0);
    expect(quizReadBox!.y + quizReadBox!.height).toBeLessThanOrEqual(
      limit + 1,
    );

    // Tapping it stamps the story in both places and updates the saved read.
    await quizRead.click();
    await expect(quiz.locator('[data-quiz-read-it]')).toHaveCount(0);
    const readIt = reader.locator('[data-reader-read-it]');
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(readIt.locator('[data-read-it]')).toHaveCount(0);
    const stamp = readIt.locator('[data-read-it-done]');
    await expect(stamp).toBeVisible();
    await expect(
      stamp.locator(`[data-read-it-stamp="${whale.id}"]`),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() =>
          JSON.parse(localStorage.getItem('wonderbook.read.v1') ?? '[]'),
        ),
      )
      .toEqual([whale.id]);

    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    const levelCard = page.locator('[data-level-celebration="2"]');
    await expect(levelCard).toBeVisible();
    await page.goBack();
    await expect(levelCard).toHaveCount(0);
    await expect(reader).toBeVisible();

    // Once the story is already read, the quiz end has no read button.
    await page.goBack();
    await expect(reader).toBeHidden();
    await reloadSettled(page);
    await showAllCards(page.locator('[data-explore-shelf]'));
    await page.locator('[data-article-open="blue-whale"]').click();
    const again = page.getByRole('dialog', { name: whale.title });
    await expect(again).toBeVisible();
    const againQuiz = again.locator('[data-reader-quiz]');
    const questions = whale.quiz!;
    for (let index = 0; index < questions.length; index += 1) {
      const question = questions[index];
      await againQuiz
        .getByRole('button', {
          name: question.choices[question.answer],
          exact: true,
        })
        .click();
      if (index < questions.length - 1) {
        await againQuiz.locator('[data-quiz-next]').click();
      }
    }
    await expect(againQuiz.locator('[data-quiz-done]')).toBeVisible();
    await expect(againQuiz.locator('[data-quiz-read-it]')).toHaveCount(0);
    await expect(again.locator('[data-read-it]')).toHaveCount(0);
    await expect(again.locator('[data-read-it-done]')).toBeVisible();
  });

  test('header level updates while the story is open', async ({ page }) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['emperor-penguin']),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: { 'first-story': '2026-12-20' },
          celebrated: ['first-story'],
        }),
      );
    });
    await page.goto('/');
    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', '1');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 1');

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const quiz = reader.locator('[data-reader-quiz]');
    await expect(quiz).toBeVisible();
    const questions = whale.quiz!;
    for (let index = 0; index < questions.length; index += 1) {
      const question = questions[index];
      await quiz
        .getByRole('button', {
          name: question.choices[question.answer],
          exact: true,
        })
        .click();
      if (index < questions.length - 1) {
        await quiz.locator('[data-quiz-next]').click();
      }
    }
    await expect(quiz.locator('[data-quiz-done]')).toBeVisible();

    // One read + one star = 15 XP reaches Level 2 while the story stays open.
    await expect(trigger).toHaveAttribute('data-level', '2');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('2');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 2');
    await expect(trigger).toHaveAccessibleName('Level 2');

    const firstStar = page.locator('[data-badge-celebration="first-star"]');
    await expect(firstStar).toBeVisible();
    await firstStar.locator('[data-badge-dismiss]').click();
    await expect(firstStar).toHaveCount(0);
    const levelCard = page.locator('[data-level-celebration="2"]');
    await expect(levelCard).toBeVisible();
    await page.goBack();
    await expect(levelCard).toHaveCount(0);
    await expect(reader).toBeVisible();
  });

  test('Scholar kids and Try-the-Scholar use the same quiz and Deep Diver reads are saved', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const cheetah = FULL_STORIES.find(
      (article) => article.id === 'cheetah',
    )!;
    const scholarKey = 'wonderbook.scholar.v1';
    const storedScholar = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? '[]'),
        scholarKey,
      );

    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    const quiz = reader.locator('[data-reader-quiz]');
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      whale.quiz![0].prompt,
    );

    // Explorer kids finish the story then try the Scholar version. Opening the
    // longer story does not count it until the kid taps I read it! there.
    await reader.locator('[data-read-it]').click();
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await reader.locator('[data-try-scholar]').click();
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      whale.quiz![0].prompt,
    );
    expect(await storedScholar()).toEqual([]);
    await reader.locator('[data-read-it]').click();
    await expect.poll(storedScholar).toEqual(['blue-whale']);
    const levelCard = page.locator('[data-level-celebration="2"]');
    await expect(levelCard).toBeVisible();
    await levelCard.locator('[data-badge-dismiss]').click();
    await expect(levelCard).toHaveCount(0);

    // One Back closes the reader instead of leaving the app.
    await page.goBack();
    await expect(reader).toBeHidden();

    // Scholar-level kids open straight into the Scholar quiz, and finishing a
    // story in Scholar mode records another Deep Diver read.
    await page.evaluate(() =>
      localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await page.locator('[data-article-open="cheetah"]').click();
    const scholarReader = page.getByRole('dialog', { name: cheetah.title });
    const scholarQuiz = scholarReader.locator('[data-reader-quiz]');
    await expect(scholarQuiz.locator('[data-quiz-question]')).toHaveText(
      cheetah.quiz![0].prompt,
    );
    await scholarReader.locator('[data-read-it]').click();
    await expect.poll(storedScholar).toEqual(['blue-whale', 'cheetah']);
    await page.goBack();
    await expect(scholarReader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('Switching between the shorter and longer story keeps the quiz question and answer', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const quizData = whale.quiz!;

    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    const quiz = reader.locator('[data-reader-quiz]');
    const choose = (text: string) =>
      quiz.getByRole('button', { name: text, exact: true });

    // Move to question 2 and pick a wrong answer so feedback is showing.
    const first = quizData[0];
    await choose(first.choices[first.answer]).click();
    await quiz.locator('[data-quiz-next]').click();
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(2),
    );
    const second = quizData[1];
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      second.prompt,
    );
    const secondWrong = second.choices[(second.answer + 1) % 3];
    await choose(secondWrong).click();
    const wrongNote = copy.explore.quizWrong.replace(
      '{answer}',
      second.choices[second.answer],
    );
    await expect(quiz.locator('[data-quiz-result]')).toHaveText(wrongNote);

    // Mark the shorter story read so the longer-story offer appears, then swap.
    await reader.locator('[data-read-it]').click();
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    const offer = reader.locator('[data-try-scholar]');
    await expect(offer).toBeVisible();
    await offer.click();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(2),
    );
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      second.prompt,
    );
    await expect(quiz.locator('[data-quiz-result]')).toHaveText(wrongNote);
    await expect(quiz.locator('[data-choice-state="wrong"]')).toContainText(
      secondWrong,
    );
    await expect(quiz.locator('[data-quiz-next]')).toBeVisible();

    // Swap back to the shorter story: still on question 2, answer kept.
    await reader.locator('[data-read-shorter="top"]').click();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(2),
    );
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      second.prompt,
    );
    await expect(quiz.locator('[data-quiz-result]')).toHaveText(wrongNote);

    // Next moves on to question 3, not back to question 1.
    await quiz.locator('[data-quiz-next]').click();
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(3),
    );
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      quizData[2].prompt,
    );

    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('Play again shuffles answers, resets progress, keeps the star, and uses one row of 3 on tablet', async ({
    page,
  }, testInfo) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const quizData = whale.quiz!;

    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    const quiz = reader.locator('[data-reader-quiz]');
    await expect(quiz).toBeVisible();
    const choose = (text: string) =>
      quiz.getByRole('button', { name: text, exact: true });

    // Remember question 1's answer order before finishing and retrying.
    const readOrder = async () =>
      (await quiz.locator('[data-quiz-choice]').allInnerTexts()).map((text) =>
        text.trim(),
      );
    const before = await readOrder();
    expect(new Set(before)).toEqual(new Set(quizData[0].choices));

    // Finish the quiz correctly.
    for (let index = 0; index < quizData.length; index += 1) {
      const question = quizData[index];
      await choose(question.choices[question.answer]).click();
      if (index < quizData.length - 1) {
        await quiz.locator('[data-quiz-next]').click();
      }
    }
    await expect(quiz.locator('[data-quiz-done]')).toBeVisible();
    await expect(
      quiz.locator('[data-quiz-done] [data-rex-pose="celebrating"]'),
    ).toHaveCount(1);

    // T-FIX54a: dismiss the First Star card before retrying the quiz.
    const starBadge = page.locator('[data-badge-celebration="first-star"]');
    await expect(starBadge).toBeVisible();
    await starBadge.locator('[data-badge-dismiss]').click();
    await expect(starBadge).toHaveCount(0);

    await quiz.locator('[data-quiz-retry]').click();
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(1),
    );
    await expect(quiz.locator('[data-quiz-done]')).toHaveCount(0);
    await expect(
      quiz.locator('[data-rex-pose="celebrating"]'),
    ).toHaveCount(0);
    await expect(quiz.locator('[data-quiz-saved]')).toContainText(
      copy.explore.quizSaved,
    );
    const after = await readOrder();
    expect(after).not.toEqual(before);
    expect(new Set(after)).toEqual(new Set(before));
    expect(
      await page.evaluate((key) => localStorage.getItem(key), STARS_KEY),
    ).not.toBeNull();

    // Choice layout: single full-width column on phone, 3 across on tablet.
    const buttons = quiz.locator('[data-quiz-choice]');
    await expect(buttons).toHaveCount(3);
    const boxes = await Promise.all(
      (await buttons.all()).map((button) => button.boundingBox()),
    );
    for (const box of boxes) {
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    const container = await quiz
      .locator('.reader__quiz-choices')
      .boundingBox();
    expect(container).not.toBeNull();
    if (testInfo.project.name === 'phone') {
      for (const box of boxes) {
        expect(box!.width).toBeGreaterThanOrEqual(container!.width - 2);
      }
      expect(boxes[1]!.y).toBeGreaterThanOrEqual(
        boxes[0]!.y + boxes[0]!.height - 1,
      );
    } else {
      for (const box of boxes) {
        expect(Math.abs(box!.y - boxes[0]!.y)).toBeLessThan(2);
      }
      expect(boxes[1]!.x).toBeGreaterThanOrEqual(
        boxes[0]!.x + boxes[0]!.width - 1,
      );
      expect(boxes[2]!.x).toBeGreaterThanOrEqual(
        boxes[1]!.x + boxes[1]!.width - 1,
      );
    }
    const overflow = await quiz.evaluate(
      (node) => node.scrollWidth - node.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    expect(await quiz.innerText()).not.toContain('—');

    await page.goBack();
    await expect(reader).toBeHidden();
  });
});
}

// ---- Wonder Trail recommendations (merged from e2e/recommend.spec.ts) ----
{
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
        varies: true,
      },
      {
        signals: { readIds: readOnly, favoriteIds: [], starIds: [] },
        varies: true,
      },
      {
        signals: { readIds: [], favoriteIds: ['blue-whale'], starIds: [] },
        varies: true,
      },
      {
        signals: { readIds: [], favoriteIds: [], starIds: ['cheetah'] },
        varies: true,
      },
    ];
    const byTitle = new Map(
      FULL_STORIES.map((article) => [article.title, article]),
    );

    for (const { signals, varies } of scenarios) {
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

      if (varies) expect(topThree.size).toBeGreaterThan(1);
    }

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
}

// ---- My Trophies (merged from e2e/trophies.spec.ts) ----
{
const animals = FULL_STORIES.filter(
  (article) => article.category === 'animals',
);
const space = FULL_STORIES.filter(
  (article) => article.category === 'space',
);
const dinosaurArticles = FULL_STORIES.filter(
  (article) => article.category === 'dinosaurs',
);

const seededRead = [
  animals[0].id,
  animals[1].id,
  animals[2].id,
  space[0].id,
  space[1].id,
];
const seededStars = ['blue-whale', 'moon-footprints'];

async function seedTrophies(page: Page, stars: string[] = seededStars) {
  await page.addInitScript(
    (seed) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(seed.readIds),
      );
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: seed.stars }),
      );
      window.localStorage.setItem(
        'wonderbook.readinglog.v1',
        JSON.stringify({ version: 1, profiles: seed.profiles }),
      );
    },
    {
      readIds: seededRead,
      stars,
      profiles: {
        default: {
          '2026-12-14': 60,
          '2026-12-15': 120,
          '2026-12-16': 300,
        },
      },
    },
  );
}

test.describe('My Trophies (T-PROG2)', () => {
  test('header star button opens My Trophies with stats, shelves and badges', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('data-level', '3');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 3');

    // The gold star button is a chunky 56px target beside sound and lock.
    const triggerBox = (await trigger.boundingBox())!;
    expect(triggerBox.width).toBeGreaterThanOrEqual(56);
    expect(triggerBox.height).toBeGreaterThanOrEqual(56);
    const lockBox = (await parentsButton(page).boundingBox())!;
    expect(Math.abs(lockBox.y - triggerBox.y)).toBeLessThan(4);
    expect(triggerBox.x + triggerBox.width).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );

    await trigger.click();
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-trophy-stat="stories"]')).toContainText(
      '5',
    );
    await expect(dialog.locator('[data-trophy-stat="stars"]')).toContainText(
      '2',
    );
    await expect(dialog.locator('[data-trophy-stat="days"]')).toContainText(
      '3',
    );

    // Shelf progress bars show the shelf name beside `3 of 5`.
    const animalShelf = dialog.locator('[data-trophy-shelf="animals"]');
    await expect(animalShelf.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves.animals,
    );
    await expect(animalShelf.locator('.trophies__shelf-count')).toHaveText(
      `3 of ${animals.length}`,
    );
    const animalBar = animalShelf.getByRole('progressbar');
    await expect(animalBar).toHaveAttribute('aria-valuenow', '3');
    await expect(animalBar).toHaveAttribute(
      'aria-valuemax',
      String(animals.length),
    );
    const spaceShelf = dialog.locator('[data-trophy-shelf="space"]');
    await expect(spaceShelf.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves.space,
    );
    await expect(spaceShelf.locator('.trophies__shelf-count')).toHaveText(
      `2 of ${space.length}`,
    );

    // Earned badges are glossy medallions with a date; not-yet badges are
    // soft outlines with a short hint and never a padlock.
    const earned = dialog.locator(
      '[data-trophy-badge="first-story"][data-earned="true"]',
    );
    await expect(earned).toBeVisible();
    await expect(earned).toContainText('Earned');
    const notYet = dialog.locator(
      '[data-trophy-badge="first-drawing"][data-earned="false"]',
    );
    await expect(notYet).toBeVisible();
    await expect(
      notYet.locator('[data-trophy-left="first-drawing"]'),
    ).toHaveText('1 more drawing to go');

    // T-POLISH15: story badges the bundled pack can reach show in My Trophies.
    await expect(
      dialog.locator('[data-trophy-badge="stories-25"]'),
    ).toHaveCount(FULL_STORIES.length >= 25 ? 1 : 0);
    await expect(
      dialog.locator('[data-trophy-badge="stories-50"]'),
    ).toHaveCount(FULL_STORIES.length >= 50 ? 1 : 0);

    // The next badge line names the badge, not just the count.
    const nextText = (
      await dialog.locator('[data-trophy-next]').innerText()
    ).trim();
    expect(nextText).toMatch(/^Next: .+\. \d+ more .+ to go\.$/);
    const nextTitle = nextText.replace(/^Next: /, '').split('. ')[0];
    expect(
      Object.values(copy.progress.badges).map((badge) => badge.title),
    ).toContain(nextTitle);

    // Every visible badge has its own icon, so Star Collector and Two Weeks
    // no longer share one medal.
    const icons = await dialog
      .locator('[data-trophy-medallion]')
      .evaluateAll((nodes) => nodes.map((node) => node.innerHTML));
    expect(new Set(icons).size).toBe(icons.length);

    await expect(dialog).not.toContainText('Lock');
    await expect(dialog).not.toContainText('—');
    await expect(dialog.locator('[data-trophy-earned-count]')).toHaveText(
      /^\d+ of \d+$/,
    );

    // Phone stacks the numbers and shelves above a 2-across badge grid.
    // Tablet puts the numbers and shelf bars in one full-width row above a
    // 4-across badge grid, so no empty column sits beside the badges.
    const statsBox = (await dialog.locator('.trophies__stats').boundingBox())!;
    const gridBox = (await dialog.locator('.trophies__grid').boundingBox())!;
    const gridColumns = await dialog
      .locator('.trophies__grid')
      .evaluate(
        (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
      );
    expect(gridBox.y).toBeGreaterThanOrEqual(statsBox.y + statsBox.height - 1);
    if (testInfo.project.name === 'phone') {
      expect(gridColumns).toBe(2);
    } else {
      expect(gridColumns).toBe(4);
      const shelfListBox = (await dialog
        .locator('.trophies__shelf-list')
        .boundingBox())!;
      expect(Math.abs(statsBox.width - gridBox.width)).toBeLessThanOrEqual(2);
      expect(
        Math.abs(shelfListBox.width - gridBox.width),
      ).toBeLessThanOrEqual(2);
      expect(shelfListBox.y + shelfListBox.height).toBeLessThanOrEqual(
        gridBox.y + 1,
      );
    }

    // Opening saves earned badge dates locally, never removing any.
    const stored = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, BADGES_KEY);
    expect(stored?.earned?.['first-story']).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(stored?.earned?.['stories-5']).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Android/Browser Back closes one level instead of leaving the app.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeVisible();

    // The left Back button is the one full-screen exit.
    await trigger.click();
    await expect(dialog).toBeVisible();
    const back = dialog.locator('[data-trophies-back]');
    const backBox = (await back.boundingBox())!;
    expect(backBox.height).toBeGreaterThanOrEqual(56);
    await back.click();
    await expect(dialog).toBeHidden();
  });

  test('one-count labels, long story units and a filled last badge row (T-POLISH18)', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: ['blue-whale'] }),
      );
      window.localStorage.setItem(
        'wonderbook.days.v1',
        JSON.stringify({ version: 1, days: ['2026-12-20'] }),
      );
      window.localStorage.removeItem('wonderbook.badges.v1');
    });
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    const stories = dialog.locator('[data-trophy-stat="stories"]');
    const stars = dialog.locator('[data-trophy-stat="stars"]');
    const days = dialog.locator('[data-trophy-stat="days"]');
    await expect(stories.locator('.trophies__stat-value')).toHaveText('1');
    await expect(stories.locator('.trophies__stat-label')).toHaveText(
      copy.trophies.stats.storiesOne,
    );
    await expect(stars.locator('.trophies__stat-value')).toHaveText('1');
    await expect(stars.locator('.trophies__stat-label')).toHaveText(
      copy.trophies.stats.starsOne,
    );
    await expect(days.locator('.trophies__stat-value')).toHaveText('1');
    await expect(days.locator('.trophies__stat-label')).toHaveText(
      copy.trophies.stats.daysOne,
    );
    expect(copy.trophies.stats.storiesOne).toBe('Story read');
    expect(copy.trophies.stats.starsOne).toBe('Quiz star');
    expect(copy.trophies.stats.daysOne).toBe('Day explored');

    // Deep Diver reads as a plain count of long stories.
    await expect(dialog.locator('[data-trophy-left="deep-diver"]')).toHaveText(
      '3 more long stories to go',
    );
    expect(copy.progress.badges['deep-diver'].unitOne).toBe('long story');
    expect(copy.progress.badges['deep-diver'].unitMany).toBe('long stories');

    // T-KID2: a lone last badge keeps the normal width and centers in its row.
    await expectBalancedLastRow(
      dialog.locator('.trophies__grid'),
      testInfo.project.name === 'phone' ? 2 : 4,
    );

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('earned badges show first with jewel colors and equal widths (T-KID2)', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await page.addInitScript((ids) => {
      if (!window.localStorage.getItem('wonderbook.read.v1')) {
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(ids),
        );
      }
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: ['blue-whale'] }),
      );
      window.localStorage.setItem(
        'wonderbook.days.v1',
        JSON.stringify({
          version: 1,
          days: ['2026-12-18', '2026-12-19', '2026-12-20'],
        }),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: {
            'first-story': '2026-12-01',
            'stories-5': '2026-12-20',
            'first-star': '2026-12-10',
            'days-3': '2026-12-15',
          },
          celebrated: [
            'first-story',
            'stories-5',
            'first-star',
            'days-3',
          ],
        }),
      );
    }, seededRead);
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    const badges = await dialog.locator('[data-trophy-badge]').evaluateAll(
      (nodes) =>
        nodes.map((node) => {
          const cell = node as HTMLElement;
          const left = cell.querySelector('[data-trophy-left]');
          return {
            id: cell.getAttribute('data-trophy-badge'),
            earned: cell.getAttribute('data-earned') === 'true',
            group: cell.getAttribute('data-badge-group'),
            remaining: left
              ? Number((left.textContent ?? '').match(/^(\d+)/)?.[1] ?? 0)
              : 0,
            width: cell.getBoundingClientRect().width,
          };
        }),
    );
    const earnedIds = badges.filter((b) => b.earned).map((b) => b.id);
    expect(earnedIds).toEqual([
      'stories-5',
      'days-3',
      'first-star',
      'first-story',
    ]);
    const firstNotEarned = badges.findIndex((b) => !b.earned);
    expect(firstNotEarned).toBe(earnedIds.length);
    expect(badges.slice(firstNotEarned).every((b) => !b.earned)).toBe(true);
    for (let index = firstNotEarned + 1; index < badges.length; index += 1) {
      expect(badges[index].remaining).toBeGreaterThanOrEqual(
        badges[index - 1].remaining,
      );
    }

    const groups = Object.fromEntries(
      badges.map((badge) => [badge.id, badge.group]),
    );
    expect(groups['stories-5']).toBe('reading');
    expect(groups['first-star']).toBe('quiz');
    expect(groups['days-3']).toBe('day');
    const colorOf = (id: string) =>
      dialog
        .locator(`[data-trophy-badge="${id}"] .trophies__medallion`)
        .evaluate((node) => {
          const style = getComputedStyle(node);
          return `${style.backgroundImage}|${style.backgroundColor}`;
        });
    const reading = await colorOf('stories-5');
    const quiz = await colorOf('first-star');
    const day = await colorOf('days-3');
    const grey = await colorOf('first-drawing');
    expect(new Set([reading, quiz, day]).size).toBe(3);
    expect(grey).not.toBe(reading);
    expect(grey).not.toBe(quiz);
    expect(grey).not.toBe(day);

    // Every badge cell keeps the same width on arbitrary row counts.
    const widths = badges.map((badge) => badge.width);
    expect(widths.length).toBeGreaterThan(4);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
    const columns = await dialog
      .locator('.trophies__grid')
      .evaluate(
        (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
      );
    expect(columns).toBe(testInfo.project.name === 'phone' ? 2 : 4);

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('All about me card opens Days Old and Back returns to My Trophies', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    // All about me card sits at the top with a 56px Days Old button.
    const card = dialog.locator('[data-trophies-about]');
    await expect(card).toBeVisible();
    await expect(card).toContainText(copy.trophies.allAboutMe);
    const stats = dialog.locator('.trophies__stats');
    const cardBox = (await card.boundingBox())!;
    const statsBox = (await stats.boundingBox())!;
    expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(statsBox.y + 1);
    const daysButton = card.locator('[data-days-old-open]');
    await expect(daysButton).toHaveText(copy.daysOld.open);
    const daysBox = (await daysButton.boundingBox())!;
    expect(daysBox.height).toBeGreaterThanOrEqual(56);

    await daysButton.click();
    const days = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(days).toBeVisible();
    await expect(days.locator('[data-days-old-hold-hint]')).toHaveText(
      copy.daysOld.holdHint,
    );
    expect(copy.daysOld.holdHint).toBe('Hold a button to go faster.');

    // One Back closes Days Old only and leaves My Trophies open.
    await page.goBack();
    await expect(days).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(card).toBeVisible();

    // The in-view Back button also closes Days Old back to the trophies.
    await daysButton.click();
    await expect(days).toBeVisible();
    await days.locator('[data-days-old-back]').click();
    await expect(days).toBeHidden();
    await expect(dialog).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Back steps out of Days Old, My Trophies and a story one level at a time while a new badge waits (T-FIX38c)', async ({
    page,
  }) => {
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [animals[0].id]);
    await seedKidMode(page);
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();

    const story = animals[1];
    await page.locator(`[data-article-open="${story.id}"]`).click();
    // A covered page is aria-hidden, so keep the reader by its stable class.
    const reader = page.locator('.reader');
    await expect(reader).toBeVisible();

    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await trophies.locator('[data-days-old-open]').click();
    const days = page.locator('[data-days-old]');
    await expect(days).toBeVisible();

    // One Back closes only Days Old; My Trophies and the story stay.
    await page.goBack();
    await expect(days).toBeHidden();
    await expect(trophies).toBeVisible();
    await expect(reader).toBeVisible();

    // The next Back closes only My Trophies; the story and badge stay.
    await page.goBack();
    await expect(trophies).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(badge).toBeVisible();

    // The third Back closes the story and lands back on Explore.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(badge).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('header level refreshes when reading progress changes', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', '3');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 3');

    await page.evaluate((extraIds) => {
      const current = JSON.parse(
        localStorage.getItem('wonderbook.read.v1') ?? '[]',
      ) as string[];
      localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify([...current, ...extraIds]),
      );
    }, ['honeybee-dance', 'axolotl', 'olympus-mons']);

    await trigger.click();
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-level-number]')).toHaveText('4');
    await expect(trigger).toHaveAttribute('data-level', '4');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 4');

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trigger).toHaveAttribute('data-level', '4');
  });

  test('a brand new explorer sees zero stats and soft badge outlines', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', '1');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 1');
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-trophy-stat="stories"]')).toContainText(
      '0',
    );
    await expect(dialog.locator('[data-trophy-stat="stars"]')).toContainText(
      '0',
    );
    await expect(dialog.locator('[data-trophy-stat="days"]')).toContainText(
      '0',
    );
    await expect(
      dialog.locator('[data-trophy-badge][data-earned="true"]'),
    ).toHaveCount(0);
    await expect(
      dialog.locator('[data-trophy-left="first-story"]'),
    ).toHaveText('1 more story to go');
    const animalShelf = dialog.locator('[data-trophy-shelf="animals"]');
    await expect(animalShelf.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves.animals,
    );
    await expect(animalShelf.locator('.trophies__shelf-count')).toHaveText(
      `0 of ${animals.length}`,
    );
    const dinoShelf = dialog.locator('[data-trophy-shelf="dinosaurs"]');
    await expect(dinoShelf.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves.dinosaurs,
    );
    await expect(dinoShelf.locator('.trophies__shelf-count')).toHaveText(
      `0 of ${dinosaurArticles.length}`,
    );
    await expect(
      dialog.locator('[data-trophy-badge="dinosaurs-expert"]'),
    ).toHaveCount(1);
    await expect(
      dialog.locator('[data-trophy-left="dinosaurs-expert"]'),
    ).toHaveText(`${SHELF_BADGE_GOAL} more stories to go`);

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('short trophy copy fits at 360x740 without cut off words', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await seedKidMode(page);
    await seedTrophies(page);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    const panel = dialog.locator('[data-trophies-panel]');
    await expect(panel.locator('.overlay__eyebrow')).toHaveCount(0);
    await expect(panel.locator('h2')).toHaveText(copy.trophies.title);
    await expect(
      panel.getByRole('heading', { name: copy.trophies.shelvesTitle }),
    ).toBeVisible();
    await expect(
      panel.getByRole('heading', { name: copy.trophies.badgesTitle }),
    ).toBeVisible();
    await expect(panel.locator('.trophies__shelf-count').first()).toHaveText(
      /^\d+ of \d+$/,
    );
    await expect(panel.locator('[data-trophy-earned-count]')).toHaveText(
      /^\d+ of \d+$/,
    );
    await expect(panel.locator('[data-level-card]')).toBeVisible();
    await expect(panel.locator('[data-level-title]')).toHaveText(
      copy.levels.titles[0],
    );

    const cutOff = await panel.evaluate((root) => {
      const viewport = window.innerWidth;
      const bad: string[] = [];
      for (const el of root.querySelectorAll(
        '.trophies__shelf-line, .trophies__shelf-count, .trophies__section-title, .trophies__count, .level-card__eyebrow, .level-card__title, .level-card__next, .trophies__badge-title, .trophies__badge-left',
      )) {
        const box = el.getBoundingClientRect();
        if (box.width <= 0 || box.height <= 0) continue;
        if (
          box.left < -1 ||
          box.right > viewport + 1 ||
          el.scrollWidth > el.clientWidth + 1
        ) {
          bad.push(`${el.className}: ${(el.textContent ?? '').trim()}`);
        }
      }
      return bad;
    });
    expect(cutOff).toEqual([]);
    // T-KID2: at 360px a lone last badge keeps its normal width and centers.
    await expectBalancedLastRow(panel.locator('.trophies__grid'));
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('My stamps card sits under the level card and opens the full stamps page', async ({
    page,
  }, testInfo) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale', 'cheetah']),
      );
    });
    await page.goto('/');

    await goToTrophies(page);
    const trophies = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(trophies).toBeVisible();

    // The My stamps card sits right under the level card.
    const card = trophies.locator('[data-trophies-stamps]');
    await expect(card).toBeVisible();
    const levelBox = (await trophies.locator('[data-level-card]').boundingBox())!;
    const cardBox = (await card.boundingBox())!;
    expect(cardBox.y).toBeGreaterThanOrEqual(levelBox.y + levelBox.height - 1);
    await expect(card.locator('[data-trophies-stamps-count]')).toHaveText(
      `2 of ${STARTER_ARTICLES.length} stamps`,
    );
    // Up to 4 newest earned stamps, newest read first.
    const newest = card.locator('[data-trophies-stamp]');
    await expect(newest).toHaveCount(2);
    await expect(newest.nth(0)).toHaveAttribute('data-trophies-stamp', 'cheetah');
    await expect(newest.nth(1)).toHaveAttribute('data-trophies-stamp', 'blue-whale');
    for (const photo of await newest.locator('img').all()) {
      expect(await photo.getAttribute('src')).toMatch(/-thumb\.webp$/);
    }

    // The 56px See all button opens the full My stamps page.
    const seeAll = card.locator('[data-trophies-stamps-see-all]');
    await expect(seeAll).toHaveText(copy.trophies.stampsSeeAll);
    const seeAllBox = (await seeAll.boundingBox())!;
    expect(seeAllBox.height).toBeGreaterThanOrEqual(56);
    await seeAll.click();

    const dialog = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-story-stamps-count]')).toHaveText(
      `2 of ${STARTER_ARTICLES.length} stamps`,
    );

    // One stamp for every Starter story, newest read or not.
    const items = dialog.locator('.stamps__item');
    await expect(items).toHaveCount(STARTER_ARTICLES.length);
    await expect(dialog.locator('[data-stamp-earned="true"]')).toHaveCount(2);
    await expect(
      dialog.locator('[data-stamp-earned="false"]'),
    ).toHaveCount(STARTER_ARTICLES.length - 2);

    // Stamps are grouped by active shelf in order, each with its own read count.
    const openShelves = SHELVES.filter((shelf) =>
      EXPLORE_CATEGORIES.includes(shelf.id),
    );
    await expect(dialog.locator('.stamps__shelf-title')).toHaveText(
      openShelves.map((shelf) => copy.explore.categories[shelf.labelKey]),
    );
    for (const shelf of openShelves) {
      const group = dialog.locator(`[data-stamp-shelf="${shelf.id}"]`);
      const shelfArticles = STARTER_ARTICLES.filter(
        (article) => article.category === shelf.id,
      );
      const earnedHere = shelfArticles.filter((article) =>
        ['blue-whale', 'cheetah'].includes(article.id),
      ).length;
      await expect(
        group.getByRole('heading', {
          level: 3,
          name: copy.explore.categories[shelf.labelKey],
        }),
      ).toBeVisible();
      await expect(group.locator('[data-stamp-shelf-count]')).toHaveText(
        `${earnedHere} of ${shelfArticles.length}`,
      );
      await expect(group.locator('.stamps__item')).toHaveCount(
        shelfArticles.length,
      );
    }

    // Earned stamps show the round story photo, cut from the story plate.
    const whale = dialog.locator('[data-stamp-id="blue-whale"]');
    await expect(whale).toHaveAttribute('data-stamp-earned', 'true');
    const photo = whale.locator('img');
    await expect(photo).toHaveAttribute('src', /blue-whale-thumb\.webp$/);
    for (const stampPhoto of await dialog
      .locator('[data-stamp-earned="true"] img')
      .all()) {
      expect(await stampPhoto.getAttribute('src')).toMatch(/-thumb\.webp$/);
    }
    await expect(whale.locator('.stamps__ring')).toHaveCSS(
      'border-radius',
      '50%',
    );
    // Unearned stamps stay a soft outline with the plain hint, never a lock.
    const axolotl = dialog.locator('[data-stamp-id="axolotl"]');
    await expect(axolotl).toHaveAttribute('data-stamp-earned', 'false');
    await expect(axolotl.locator('img')).toHaveCount(0);
    await expect(axolotl).toContainText(copy.trophies.stampsLocked);
    await expect(dialog).toContainText(copy.trophies.stampsHint);

    // Each viewport keeps a tidy multi-column grid with zero sideways scroll.
    const columns = await dialog
      .locator('.stamps__list')
      .first()
      .evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(' ').length);
    expect(columns).toBeGreaterThanOrEqual(
      testInfo.project.name === 'phone' ? 3 : 4,
    );
    const noSidewaysScroll = await dialog.evaluate((node) => {
      const panel = node.querySelector('.overlay__panel') ?? node;
      return panel.scrollWidth <= panel.clientWidth + 1;
    });
    expect(noSidewaysScroll).toBe(true);

    // Back steps out one level at a time: stamps, then My Trophies.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trophies).toBeVisible();
    await page.goBack();
    await expect(trophies).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('My stamps card shows four newest stamps in one row with See all at the heading (T-POLISH25b)', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    const readIds = [
      'blue-whale',
      'cheetah',
      'axolotl',
      'tyrannosaurus-rex',
    ];
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, readIds);
    await page.goto('/');
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    const card = trophies.locator('[data-trophies-stamps]');
    const stamps = card.locator('[data-trophies-stamp]');
    await expect(stamps).toHaveCount(4);
    const seeAll = card.locator('[data-trophies-stamps-see-all]');
    const title = card.locator('#trophies-stamps-title');
    const count = card.locator('[data-trophies-stamps-count]');

    // Each stamp keeps its whole name for screen readers, never under it.
    await expect(card.locator('.trophies__stamp-name')).toHaveCount(0);
    for (const id of [...readIds].reverse()) {
      const article = STARTER_ARTICLES.find((entry) => entry.id === id)!;
      const button = card.locator(`[data-trophies-stamp="${id}"]`);
      await expect(button).toHaveAccessibleName(article.title);
      const nameBox = (await button.locator('.sr-only').boundingBox())!;
      expect(nameBox.width).toBeLessThanOrEqual(2);
      expect(nameBox.height).toBeLessThanOrEqual(2);
    }

    for (const viewport of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(trophies).toBeVisible();
      const boxes = await Promise.all(
        [0, 1, 2, 3].map(async (index) => (await stamps.nth(index).boundingBox())!),
      );
      for (const box of boxes) {
        expect(Math.abs(box.y - boxes[0].y)).toBeLessThanOrEqual(1);
        expect(Math.abs(box.height - boxes[0].height)).toBeLessThanOrEqual(1);
      }
      const cardBox = (await card.boundingBox())!;
      for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(cardBox.x);
        expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
      }
      const noSidewaysScroll = await card.evaluate(
        (node) => node.scrollWidth <= node.clientWidth + 1,
      );
      expect(noSidewaysScroll).toBe(true);

      // See all sits at the right of the heading, with the count under it.
      const titleBox = (await title.boundingBox())!;
      const countBox = (await count.boundingBox())!;
      const seeAllBox = (await seeAll.boundingBox())!;
      expect(countBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height - 1);
      expect(Math.abs(countBox.x - titleBox.x)).toBeLessThanOrEqual(1);
      expect(seeAllBox.height).toBeGreaterThanOrEqual(56);
      expect(seeAllBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width);
      expect(seeAllBox.x + seeAllBox.width).toBeLessThanOrEqual(
        cardBox.x + cardBox.width,
      );
      expect(seeAllBox.x + seeAllBox.width).toBeGreaterThan(
        cardBox.x + cardBox.width - 24,
      );
    }

    // The full My stamps page keeps its names under every stamp.
    await seeAll.click();
    const dialog = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.locator('[data-stamp-id="tyrannosaurus-rex"] .stamps__name'),
    ).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await page.goBack();
    await expect(trophies).toBeHidden();
  });

  test('every stamp opens its story, earned or not, and closes My Trophies', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');
    const whale = STARTER_ARTICLES.find((article) => article.id === 'blue-whale')!;
    const axolotl = STARTER_ARTICLES.find((article) => article.id === 'axolotl')!;

    // A newest-stamp button on the Trophies card opens its story.
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await page.locator('[data-trophies-stamp="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(trophies).toBeHidden();
    await page.goBack();
    await expect(reader).toBeHidden();

    // An earned and a not-yet stamp on the full stamps page both open theirs.
    for (const [id, title] of [
      ['blue-whale', whale.title],
      ['axolotl', axolotl.title],
    ] as const) {
      await goToTrophies(page);
      await expect(trophies).toBeVisible();
      await page.locator('[data-trophies-stamps-see-all]').click();
      const stamps = page.getByRole('dialog', {
        name: copy.trophies.stampsTitle,
      });
      await expect(stamps).toBeVisible();
      const stamp = page.locator(`[data-stamp-open="${id}"]`);
      await expect(stamp).toBeEnabled();
      await stamp.click();
      const story = page.getByRole('dialog', { name: title });
      await expect(story).toBeVisible();
      await expect(trophies).toBeHidden();
      await expect(stamps).toBeHidden();
      await page.goBack();
      await expect(story).toBeHidden();
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    }
  });

  test('My stamps closes on Back one level at a time while a new badge waits (T-FIX38c)', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, ['blue-whale']);
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await page.locator('[data-trophies-stamps-see-all]').click();
    const stamps = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(stamps).toBeVisible();

    await page.goBack();
    await expect(stamps).toBeHidden();
    await expect(trophies).toBeVisible();

    await page.goBack();
    await expect(trophies).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(badge).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('with no finished stories every stamp is a soft outline', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await expect(trophies.locator('[data-trophies-stamps-empty]')).toHaveText(
      copy.trophies.stampsEmpty,
    );
    await expect(trophies.locator('[data-trophies-stamp]')).toHaveCount(0);
    await page.locator('[data-trophies-stamps-see-all]').click();
    const dialog = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-story-stamps-count]')).toHaveText(
      `0 of ${STARTER_ARTICLES.length} stamps`,
    );
    await expect(dialog.locator('[data-stamp-earned="true"]')).toHaveCount(0);
    await expect(
      dialog.locator('[data-stamp-earned="false"]'),
    ).toHaveCount(STARTER_ARTICLES.length);
    await expect(dialog.locator('.stamps__item img')).toHaveCount(0);
    await expect(dialog).toContainText(copy.trophies.stampsHint);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trophies).toBeVisible();
    await page.goBack();
    await expect(trophies).toBeHidden();
  });

  test('My stamps loads first-shelf photos at once and later shelves as they scroll', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    const openShelves = SHELVES.filter((shelf) =>
      EXPLORE_CATEGORIES.includes(shelf.id),
    );
    const onePerShelf = openShelves.map((shelf) => {
      const article = STARTER_ARTICLES.find(
        (entry) => entry.category === shelf.id,
      );
      expect(article).toBeTruthy();
      return article!.id;
    });
    await seedKidMode(page);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, onePerShelf);
    await page.goto('/');
    await goToTrophies(page);
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await page.locator('[data-trophies-stamps-see-all]').click();
    const dialog = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(dialog).toBeVisible();

    // The first shelf loads at once, with no lazy photos in its group.
    const firstShelf = openShelves[0];
    const firstGroup = dialog.locator(`[data-stamp-shelf="${firstShelf.id}"]`);
    const firstGroupsLazy = await firstGroup.locator('img').evaluateAll(
      (nodes) =>
        nodes.filter((node) => node.getAttribute('loading') === 'lazy').length,
    );
    expect(firstGroupsLazy).toBe(0);
    const firstPhoto = firstGroup.locator(
      `[data-stamp-id="${onePerShelf[0]}"] img`,
    );
    await expect(firstPhoto).toBeVisible();
    await expect(firstPhoto).toHaveAttribute('decoding', 'async');
    await expect
      .poll(() =>
        firstPhoto.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);

    // Later shelves wait until the kid scrolls to them.
    for (let i = 1; i < openShelves.length; i += 1) {
      const laterPhoto = dialog.locator(
        `[data-stamp-id="${onePerShelf[i]}"] img`,
      );
      await expect(laterPhoto).toHaveAttribute('loading', 'lazy');
    }

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  });

});
}

// ---- Days Old activity (merged from e2e/days-old.spec.ts) ----
{
test.describe('WonderBook Days Old activity', () => {
  test('counts local calendar days without DST or leap-year drift', () => {
    // Spring forward and fall back days still count as one calendar day each.
    expect(
      daysBetween({ year: 2026, month: 3, day: 7 }, { year: 2026, month: 3, day: 9 }),
    ).toBe(2);
    expect(
      daysBetween({ year: 2026, month: 10, day: 31 }, { year: 2026, month: 11, day: 2 }),
    ).toBe(2);

    // Leap day 2024 to leap day 2028 is four years with one leap day inside.
    expect(
      daysBetween({ year: 2024, month: 2, day: 28 }, { year: 2024, month: 3, day: 1 }),
    ).toBe(2);
    expect(
      daysBetween({ year: 2024, month: 2, day: 29 }, { year: 2028, month: 2, day: 29 }),
    ).toBe(1461);
  });

  test('handles Feb 29 birthdays, born today, future days and every date fact', () => {
    const leapBirth = { year: 2016, month: 2, day: 29 };
    const feb28 = birthdayInfo(leapBirth, new Date(2027, 1, 28, 12));
    expect(feb28.status).toBe('ok');
    if (feb28.status === 'ok') {
      expect(feb28.isBirthdayToday).toBe(false);
      expect(feb28.nextBirthdayIn).toBe(1);
    }

    const mar1 = birthdayInfo(leapBirth, new Date(2027, 2, 1, 12));
    expect(mar1.status).toBe('ok');
    if (mar1.status === 'ok') expect(mar1.isBirthdayToday).toBe(true);

    const leapDay = birthdayInfo(leapBirth, new Date(2028, 1, 29, 12));
    expect(leapDay.status).toBe('ok');
    if (leapDay.status === 'ok') {
      expect(leapDay.isBirthdayToday).toBe(true);
      expect(leapDay.daysOld).toBe(
        daysBetween(leapBirth, { year: 2028, month: 2, day: 29 }),
      );
    }

    const bornToday = birthdayInfo(
      { year: 2026, month: 12, day: 16 },
      new Date(2026, 11, 16, 12),
    );
    expect(bornToday.status).toBe('ok');
    if (bornToday.status === 'ok') {
      expect(bornToday.daysOld).toBe(0);
      expect(bornToday.isBirthdayToday).toBe(true);
      expect(bornToday.nextBirthdayIn).toBe(365);
    }

    expect(
      birthdayInfo(
        { year: 2026, month: 12, day: 17 },
        new Date(2026, 11, 16, 12),
      ).status,
    ).toBe('future');

    for (let month = 1; month <= 12; month += 1) {
      for (let day = 1; day <= daysInMonth(2024, month); day += 1) {
        const fact = factForDate(month, day);
        expect(fact.length).toBeGreaterThan(10);
        expect(fact).not.toContain('—');
      }
    }
    expect(factForDate(1, 1)).not.toBe(factForDate(1, 2));
  });

  test('short Days Old copy fits at 360x740 without sideways scroll', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    const fixedToday = new Date(2026, 11, 16, 12, 0, 0);
    await seedKidMode(page);
    await page.clock.setFixedTime(fixedToday);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    expect(copy.daysOld.subtitle).toBe('Pick your birthday.');
    expect(copy.daysOld.holdHint).toBe('Hold a button to go faster.');
    expect(copy.daysOld.future).toBe('That day has not come yet.');
    expect(copy.daysOld.close).toBe('Back');

    await goToTrophies(page);
    await page.locator('[data-days-old-open]').click();
    const dialog = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(dialog).toBeVisible();

    await expect(dialog.locator('.days-old__eyebrow')).toHaveCount(0);
    await expect(dialog.locator('.days-old__subtitle')).toHaveText(
      copy.daysOld.subtitle,
    );
    await expect(dialog.locator('[data-days-old-hold-hint]')).toHaveText(
      copy.daysOld.holdHint,
    );
    await expect(dialog.locator('[data-days-old-result-line]')).toHaveText(
      /^You are .+ days old!$/,
    );

    const cutOff = await dialog.evaluate((root) => {
      const viewport = window.innerWidth;
      const bad: string[] = [];
      for (const el of root.querySelectorAll(
        '.days-old__title, .days-old__subtitle, .days-old__hold-hint, .days-old__days, .days-old__next, .days-old__fact-label, .days-old__fact-text, .days-old__unit-label, .days-old__value',
      )) {
        const box = el.getBoundingClientRect();
        if (box.width <= 0 || box.height <= 0) continue;
        if (
          box.left < -1 ||
          box.right > viewport + 1 ||
          el.scrollWidth > el.clientWidth + 1
        ) {
          bad.push(`${el.className}: ${(el.textContent ?? '').trim()}`);
        }
      }
      return bad;
    });
    expect(cutOff).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await dialog.locator('[data-days-old-back]').click();
    await expect(dialog).toBeHidden();
  });

  test('phone and tablet activity steps dates, resets on leave and closes with Back', async ({
    page,
  }) => {
    const fixedToday = new Date(2026, 11, 16, 12, 0, 0);
    const defaultBirth = { year: 2018, month: 1, day: 1 };
    const expectedDefault = birthdayInfo(defaultBirth, fixedToday);
    expect(expectedDefault.status).toBe('ok');

    await seedKidMode(page);
    await page.clock.setFixedTime(fixedToday);
    await page.goto('/');

    // Days Old now opens from the All about me card in My Trophies.
    await goToTrophies(page);
    const trophies = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(trophies).toBeVisible();
    await expect(trophies.locator('[data-level-card]')).toBeVisible();
    const keysBefore = await page.evaluate(() =>
      Object.keys(localStorage).sort(),
    );
    const opener = trophies.locator('[data-days-old-open]');
    await expect(opener).toBeVisible();
    const openerBox = await opener.boundingBox();
    expect(openerBox).not.toBeNull();
    expect(openerBox!.height).toBeGreaterThanOrEqual(56);

    await opener.click();

    const dialog = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(dialog).toBeVisible();
    expect(await dialog.innerText()).not.toContain('—');
    await expect(dialog).not.toContainText('Nothing is saved');
    await expect(dialog).not.toContainText('on this device');
    await expect(dialog.locator('.days-old__note')).toHaveCount(0);

    // Default birthday starts at Jan 1 eight years back.
    await expect(dialog.locator('[data-days-value="month"]')).toHaveText(
      copy.daysOld.months[0],
    );
    await expect(dialog.locator('[data-days-value="day"]')).toHaveText('1');
    await expect(dialog.locator('[data-days-value="year"]')).toHaveText('2018');

    const resultLine = dialog.locator('[data-days-old-result-line]');
    const expectedDays =
      expectedDefault.status === 'ok' ? expectedDefault.daysOld : 0;
    await expect(resultLine).toHaveAttribute(
      'data-days-old-count',
      String(expectedDays),
    );
    await expect(resultLine).toHaveText(
      copy.daysOld.result.replace(
        '{days}',
        expectedDays.toLocaleString('en-US'),
      ),
    );
    await expect(dialog).toContainText(copy.daysOld.subtitle);
    await expect(dialog.locator('[data-days-old-next]')).toHaveText(
      copy.daysOld.nextBirthday.replace(
        '{days}',
        String(
          expectedDefault.status === 'ok'
            ? expectedDefault.nextBirthdayIn
            : 0,
        ),
      ),
    );
    await expect(dialog.locator('[data-days-old-fact-text]')).toHaveText(
      factForDate(1, 1),
    );

    // All six steppers are 56px touch targets; day 1 cannot go lower.
    const steps = dialog.locator('[data-days-step]');
    await expect(steps).toHaveCount(6);
    for (let i = 0; i < 6; i += 1) {
      const box = await steps.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    // T-FIX28: in every column the plus button sits above the value and the
    // minus button below it, so up means more.
    for (const unit of ['month', 'day', 'year']) {
      const column = dialog.locator(`[data-days-unit="${unit}"]`);
      const plusBox = await column
        .locator(`[data-days-step="${unit}-after"]`)
        .boundingBox();
      const valueBox = await column
        .locator(`[data-days-value="${unit}"]`)
        .boundingBox();
      const minusBox = await column
        .locator(`[data-days-step="${unit}-before"]`)
        .boundingBox();
      expect(plusBox).not.toBeNull();
      expect(valueBox).not.toBeNull();
      expect(minusBox).not.toBeNull();
      expect(plusBox!.y + plusBox!.height).toBeLessThanOrEqual(valueBox!.y + 1);
      expect(valueBox!.y + valueBox!.height).toBeLessThanOrEqual(minusBox!.y + 1);
    }
    const titleWrap = await dialog
      .locator('.days-old__title')
      .evaluate((el) => getComputedStyle(el).textWrap);
    expect(titleWrap).toBe('balance');
    await expect(dialog.locator('[data-days-step="day-before"]')).toBeDisabled();

    // Day stepper changes the count immediately with no save.
    await dialog.locator('[data-days-step="day-after"]').click();
    await expect(dialog.locator('[data-days-value="day"]')).toHaveText('2');
    const afterDay = birthdayInfo({ ...defaultBirth, day: 2 }, fixedToday);
    await expect(resultLine).toHaveAttribute(
      'data-days-old-count',
      String(afterDay.status === 'ok' ? afterDay.daysOld : 0),
    );

    // Month and year steppers keep working after the first change.
    await dialog.locator('[data-days-step="month-after"]').click();
    await expect(dialog.locator('[data-days-value="month"]')).toHaveText(
      copy.daysOld.months[1],
    );
    await dialog.locator('[data-days-step="year-before"]').click();
    await expect(dialog.locator('[data-days-value="year"]')).toHaveText('2017');
    const afterYear = birthdayInfo(
      { year: 2017, month: 2, day: 2 },
      fixedToday,
    );
    await expect(resultLine).toHaveAttribute(
      'data-days-old-count',
      String(afterYear.status === 'ok' ? afterYear.daysOld : 0),
    );

    // Android / browser Back closes one level and leaves My Trophies open.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trophies).toBeVisible();

    // Nothing is saved: reopening starts fresh and storage keys are unchanged.
    await opener.click();
    const reopened = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(reopened).toBeVisible();
    await expect(reopened.locator('[data-days-value="month"]')).toHaveText(
      copy.daysOld.months[0],
    );
    await expect(reopened.locator('[data-days-value="day"]')).toHaveText('1');
    await expect(reopened.locator('[data-days-value="year"]')).toHaveText('2018');
    await reopened.locator('[data-days-old-back]').click();
    await expect(reopened).toBeHidden();
    await expect(trophies).toBeVisible();

    const keysAfter = await page.evaluate(() =>
      Object.keys(localStorage).sort(),
    );
    expect(keysAfter).toEqual(keysBefore);
  });

  test('holding a stepper repeats faster, stops on release, leaving and at the last day', async ({
    page,
  }) => {
    const fixedToday = new Date(2026, 11, 16, 12, 0, 0);
    await seedKidMode(page);
    await page.clock.setFixedTime(fixedToday);
    await page.goto('/');

    await goToTrophies(page);
    await page.locator('[data-days-old-open]').click();
    const dialog = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(dialog).toBeVisible();

    const yearValue = dialog.locator('[data-days-value="year"]');
    const dayValue = dialog.locator('[data-days-value="day"]');
    const yearAfter = dialog.locator('[data-days-step="year-after"]');
    const yearBefore = dialog.locator('[data-days-step="year-before"]');
    const dayAfter = dialog.locator('[data-days-step="day-after"]');

    // One real tap still moves exactly one step.
    await expect(yearValue).toHaveText('2018');
    await yearAfter.click();
    await expect(yearValue).toHaveText('2019');

    const pointer = {
      pointerId: 11,
      pointerType: 'touch',
      button: 0,
      isPrimary: true,
      clientX: 40,
      clientY: 40,
    };

    // Hold year minus for 1 second: more than 3 years, then stops on release.
    await yearBefore.dispatchEvent('pointerdown', pointer);
    await page.waitForTimeout(1000);
    await yearBefore.dispatchEvent('pointerup', pointer);
    const afterHold = Number(await yearValue.textContent());
    expect(2019 - afterHold).toBeGreaterThan(3);
    await page.waitForTimeout(450);
    await expect(yearValue).toHaveText(String(afterHold));

    // Sliding the finger off the button stops the hold too.
    await yearAfter.dispatchEvent('pointerdown', pointer);
    await expect(yearValue).toHaveText(String(afterHold + 1));
    await yearAfter.dispatchEvent('pointermove', {
      ...pointer,
      clientX: -20,
      clientY: -20,
    });
    await page.waitForTimeout(450);
    await expect(yearValue).toHaveText(String(afterHold + 1));

    // Hold day plus until the month ends: it stops at Jan 31 and never wraps.
    await dayAfter.dispatchEvent('pointerdown', pointer);
    await page.waitForTimeout(3400);
    await dayAfter.dispatchEvent('pointerup', pointer);
    await expect(dayValue).toHaveText('31');
    await expect(dayAfter).toBeDisabled();
    await page.waitForTimeout(300);
    await expect(dayValue).toHaveText('31');

    await dialog.locator('[data-days-old-back]').click();
    await expect(dialog).toBeHidden();
  });
});
}

// ---- Motion (T-MOTION1) ----
{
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
}

// ---- Story loader (T-SCALE2b-1) ----
{
test.describe('Story loader', () => {
  test('loads a story once, caches it, and peekStory reads the cached body', async () => {
    const id = 'loader-cache-test';
    const raw = {
      body: 'Short Explorer body.',
      scholarBody: 'Longer Scholar body.',
      facts: ['One fact.'],
      word_to_know: { word: 'Glow', meaning: 'A soft light.' },
    };
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls += 1;
      expect(String(input)).toContain(
        `packs/starter/stories/${id}.json`,
      );
      return new Response(JSON.stringify(raw), { status: 200 });
    }) as typeof fetch;
    try {
      expect(peekStory(id)).toBeUndefined();
      const first = loadStory(id);
      const second = loadStory(id);
      expect(second).toBe(first);
      const [a, b] = await Promise.all([first, second]);
      expect(calls).toBe(1);
      expect(b).toBe(a);
      expect(a.quiz).toEqual([]);
      expect(a.glossary).toEqual([{ word: 'Glow', meaning: 'A soft light.' }]);
      expect(peekStory(id)).toEqual(a);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('preloadStory starts the load and ignores failures', async () => {
    const id = 'loader-preload-test';
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          body: 'Preloaded body.',
          scholarBody: 'Preloaded Scholar body.',
          facts: [],
        }),
        { status: 200 },
      );
    }) as typeof fetch;
    try {
      preloadStory(id);
      const loaded = await loadStory(id);
      expect(calls).toBe(1);
      expect(loaded.body).toBe('Preloaded body.');
      expect(peekStory(id)).toEqual(loaded);
    } finally {
      globalThis.fetch = originalFetch;
    }

    const badId = 'loader-preload-bad-test';
    globalThis.fetch = (async () =>
      new Response('missing', { status: 404 })) as typeof fetch;
    try {
      preloadStory(badId);
      await expect(loadStory(badId)).rejects.toThrow(/was not found/);
      expect(peekStory(badId)).toBeUndefined();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('rejects a missing or bad story file and retries on the next call', async () => {
    const originalFetch = globalThis.fetch;
    const good = {
      body: 'Good body.',
      scholarBody: 'Good Scholar body.',
      facts: ['A good fact.'],
    };

    const checkBad = async (
      id: string,
      firstResponse: Response,
      pattern: RegExp,
    ) => {
      let calls = 0;
      globalThis.fetch = (async () => {
        calls += 1;
        return calls === 1
          ? firstResponse
          : new Response(JSON.stringify(good), { status: 200 });
      }) as typeof fetch;
      try {
        await expect(loadStory(id)).rejects.toThrow(pattern);
        expect(peekStory(id)).toBeUndefined();
        const loaded = await loadStory(id);
        expect(calls).toBe(2);
        expect(loaded.body).toBe('Good body.');
        expect(peekStory(id)).toEqual(loaded);
      } finally {
        globalThis.fetch = originalFetch;
      }
    };

    await checkBad(
      'loader-missing-test',
      new Response('missing', { status: 404 }),
      /was not found/,
    );
    await checkBad(
      'loader-bad-body-test',
      new Response(
        JSON.stringify({ body: '', scholarBody: 'ok', facts: [] }),
        { status: 200 },
      ),
      /Explorer text/,
    );
    await checkBad(
      'loader-bad-quiz-test',
      new Response(
        JSON.stringify({
          ...good,
          quiz: [{ prompt: 'Pick one', choices: [], answer: 0 }],
        }),
        { status: 200 },
      ),
      /choices and an answer/,
    );
  });

  test('mapped blue-whale body equals the bundled full story entry', async () => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    );
    expect(whale).toBeTruthy();
    const indexKeys = new Set([
      'id',
      'category',
      'tier',
      'title',
      'hook',
      'photo',
      'photoAlt',
      'photoFocus',
      'tags',
      'related',
      'search_words',
    ]);
    const expectedBody = Object.fromEntries(
      Object.entries(whale!).filter(([key]) => !indexKeys.has(key)),
    );

    const originalFetch = globalThis.fetch;
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify(blueWhaleStoryFile), {
        status: 200,
      });
    }) as typeof fetch;
    try {
      const body = await loadStory('blue-whale');
      expect(urls).toHaveLength(1);
      expect(urls[0]).toContain('packs/starter/stories/blue-whale.json');
      expect(body).toEqual(expectedBody);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
}

// ---- Reader loads its own text (T-SCALE2b-3b) ----
{
test.describe('Story reader loads its own text', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
  const whaleStart = whale.body.slice(0, 48);
  const whaleFact = factsWithoutSizeRepeats(whale)[0];
  const whaleFile = '**/packs/starter/stories/blue-whale.json';

  test('shows photo and title with a calm loading block, then the story, facts and quiz', async ({
    page,
  }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(whaleFile, async (route) => {
      await gate;
      await route.continue();
    });

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    // Photo, shelf name, title and hook show straight away.
    await expect(
      reader.locator('[data-reader-photo="blue-whale"]'),
    ).toBeVisible();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      whale.title,
    );
    await expect(reader.locator('[data-reader-eyebrow]')).toBeVisible();
    await expect(reader.locator('.reader__hook')).toHaveText(whale.hook);

    // One plain parchment block, no words, spinner or taps below it.
    const loading = reader.locator('[data-reader-loading]');
    await expect(loading).toBeVisible();
    await expect(loading).toHaveAttribute('aria-busy', 'true');
    expect((await loading.innerText()).trim()).toBe('');
    await expect(loading.locator('svg, img')).toHaveCount(0);
    const loadingBox = await loading.boundingBox();
    const viewport = page.viewportSize();
    expect(loadingBox).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(loadingBox!.height).toBeGreaterThanOrEqual(
      viewport!.height * 0.55,
    );
    for (const selector of [
      '[data-reader-text]',
      '[data-reader-facts]',
      '[data-reader-weird]',
      '[data-reader-glossary]',
      '[data-reader-mystery]',
      '[data-reader-quiz]',
      '[data-reader-read-it]',
      '[data-reader-fact-card]',
      '[data-reader-scholar-offer]',
      '[data-reader-next]',
      '[data-read-it]',
    ]) {
      await expect(reader.locator(selector)).toHaveCount(0);
    }

    release();
    await expect(loading).toHaveCount(0);
    await expect(reader.locator('[data-reader-text]')).toBeVisible();
    await expect(reader.locator('[data-reader-body]')).toContainText(
      whaleStart,
    );
    await expect(reader.locator('[data-reader-facts]')).toContainText(
      whaleFact,
    );
    await expect(reader.locator('[data-reader-quiz]')).toBeVisible();
    await expect(reader.locator('[data-read-it]')).toBeVisible();
  });

  test('Back while the story file is loading closes the reader with no console error', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(whaleFile, async (route) => {
      await gate;
      await route.continue();
    });

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader.locator('[data-reader-loading]')).toBeVisible();

    const response = page.waitForResponse((item) =>
      item.url().includes('packs/starter/stories/blue-whale.json'),
    );
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();

    // The late answer arrives after the reader closed and is ignored.
    release();
    await response;
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve());
          });
        }),
    );
    expect(errors).toEqual([]);
    await expect(reader).toBeHidden();
  });

  test('a 404 story file shows the story error screen with Back, then the same story opens once the file works', async ({
    page,
  }) => {
    let missing = true;
    await page.route(whaleFile, async (route) => {
      if (missing) {
        await route.fulfill({ status: 404, body: 'missing' });
        return;
      }
      await route.continue();
    });

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const openWhale = async () => {
      await shelf
        .locator('[data-article-card="blue-whale"] [data-article-open]')
        .click();
    };

    await openWhale();
    const errorScreen = page.locator('[data-error-screen="story"]');
    await expect(errorScreen).toBeVisible();
    await expect(errorScreen).toContainText(copy.error.storyMessage);
    await expect(page.locator('[data-reader-loading]')).toHaveCount(0);

    await page.goBack();
    await expect(errorScreen).toHaveCount(0);
    await expect(shelf).toBeVisible();

    // The loader forgets the failed load, so tapping the story retries.
    missing = false;
    await openWhale();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-loading]')).toHaveCount(0);
    await expect(reader.locator('[data-reader-body]')).toContainText(
      whaleStart,
    );
  });

  test('a Keep exploring hop shows the next story own text and Back steps back one story', async ({
    page,
  }) => {
    const next = relatedStories(whale)[0];
    const nextStory = FULL_STORIES.find(
      (article) => article.id === next.id,
    )!;
    const nextStart = nextStory.body.slice(0, 48);

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog');
    await expect(reader.locator('#article-reader-title')).toHaveText(
      whale.title,
    );
    await expect(reader.locator('[data-reader-body]')).toContainText(
      whaleStart,
    );

    await reader.locator(`[data-reader-next-story="${next.id}"]`).click();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      next.title,
    );
    await expect(reader.locator('[data-reader-loading]')).toHaveCount(0);
    await expect(
      reader.locator(`[data-reader-photo="${next.id}"]`),
    ).toBeVisible();
    await expect(reader.locator('[data-reader-body]')).toContainText(
      nextStart,
    );
    await expect(reader.locator('[data-reader-body]')).not.toContainText(
      whaleStart,
    );

    await page.goBack();
    await expect(reader).toBeVisible();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      whale.title,
    );
    await expect(
      reader.locator('[data-reader-photo="blue-whale"]'),
    ).toBeVisible();
    await expect(reader.locator('[data-reader-body]')).toContainText(
      whaleStart,
    );

    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });
});

// ---- Search loads its index on first use (T-SCALE2b-3c) ----
{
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
    const search = shelf.getByRole('searchbox');
    await expect(shelf.locator('[data-article-card]')).toHaveCount(
      Math.min(24, FULL_STORIES.length),
    );
    expect(requested).toEqual([]);

    const responsePromise = page.waitForResponse((response) =>
      response.url().includes('/packs/starter/search-explorer.json'),
    );
    await search.click();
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
    const search = shelf.getByRole('searchbox');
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
    const search = shelf.getByRole('searchbox');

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
}
}

// ---- Shelf colors come from the shelf list (T-SCALE3b) ----
{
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

    for (const category of ['all', ...EXPLORE_CATEGORIES]) {
      const tile = shelf.locator(
        `.shelf-cat[data-category="${category}"]`,
      );
      await expect(tile).toBeVisible();
      const colors = await tile.evaluate((node) => {
        const count = getComputedStyle(
          node.querySelector('.shelf-cat__count')!,
        );
        const mark = getComputedStyle(
          node.querySelector('.shelf-cat__mark')!,
        );
        return { count: count.color, medallion: mark.backgroundColor };
      });
      const expected = SHELF_COLORS[category];
      expect(normalizeCssColor(colors.count), `${category} chip count`).toBe(
        normalizeCssColor(expected.lip),
      );
      expect(colors.medallion, `${category} chip medallion`).toContain(
        expected.dark,
      );
    }

    for (const category of EXPLORE_CATEGORIES) {
      const card = shelf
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
    await shelf
      .locator(`[data-favorite-toggle="${heartStory.id}"]`)
      .click();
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

    // Reader eyebrow and Keep exploring badges keep their shelf colors.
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
    ).toBe(normalizeCssColor(SHELF_COLORS.animals.dark));
    const nextBadge = reader.locator('.reader__next-badge').first();
    await expect(nextBadge).toBeVisible();
    const nextCategory = (await nextBadge.getAttribute('data-category'))!;
    expect(
      normalizeCssColor(
        await nextBadge.evaluate((node) => getComputedStyle(node).color),
      ),
      'next story badge',
    ).toBe(normalizeCssColor(SHELF_COLORS[nextCategory].dark));

    await page.goBack();
    await expect(reader).toBeHidden();
  });
});
}

// ---- Search says why (T-FIX53) ----
{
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
      const search = shelf.getByRole('searchbox');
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

  test('dog shows a matching sentence with dogs in bold on Mummies, and whale keeps the Blue Whale hook', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const search = shelf.getByRole('searchbox');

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
    const mummiesStory = FULL_STORIES.find(
      (article) => article.id === 'ancient-egyptian-mummies',
    )!;
    await expect(line).toContainText('dogs');
    await expect(mummies.locator('.shelf-card__hook')).not.toHaveText(
      mummiesStory.hook,
    );

    await search.fill('whale');
    const blue = shelf.locator('[data-article-card="blue-whale"]');
    await expect(blue).toBeVisible();
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await expect(blue.locator('.shelf-card__hook')).toHaveText(whale.hook);
    await expect(blue.locator('[data-search-match]')).toHaveCount(0);
  });

  test('the card keeps its size while the matching line loads', async ({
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
    const mummiesStory = FULL_STORIES.find(
      (article) => article.id === 'ancient-egyptian-mummies',
    )!;

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await shelf.getByRole('searchbox').fill('dog');
    const mummies = shelf.locator(
      '[data-article-card="ancient-egyptian-mummies"]',
    );
    await expect(mummies).toBeVisible();
    await expect(mummies.locator('.shelf-card__hook')).toHaveText(
      mummiesStory.hook,
    );
    const loadingBox = await mummies.boundingBox();
    expect(loadingBox?.height ?? 0).toBeGreaterThan(0);

    release();
    await expect(mummies.locator('[data-search-match]')).toBeVisible();
    await expect(mummies.locator('.shelf-card__hook strong')).toHaveText(
      'dogs',
    );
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
    const search = shelf.getByRole('searchbox');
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
}
