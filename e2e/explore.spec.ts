import { expect, test } from '@playwright/test';
import {
  DISCOVERY_ROTATION,
  EXPLORE_CATEGORIES,
  READER_RELATED_COUNT,
  STARTER_ARTICLES,
  markStoryRead,
  pickSurpriseStory,
  pickUnreadArticle,
  relatedStories,
  todaysDiscovery,
} from '../src/content/explore';
import { recommendStories } from '../src/content/recommend';
import { VISIBLE_TAB_IDS } from '../src/tabs';
import {
  PHONE,
  TABLET,
  computedToken,
  contrastRatio,
  copy,
  seedKidMode,
} from './helpers';

/** Escapes visible copy so it can be matched inside an accessible-name RegExp. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

test.describe('WonderBook explore feature', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('leads Explore with a framed real-photo discovery and no parent marketing', async ({
    page,
  }) => {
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
        radius: style.borderRadius,
      };
    });
    expect(photoInfo.loaded).toBe(true);
    expect(photoInfo.radius).toBe('50%');

    await expect(
      hero.getByRole('button', { name: copy.discovery.cta }),
    ).toBeVisible();

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await expect(nav.locator('.wb-medallion')).toHaveCount(
      VISIBLE_TAB_IDS.length,
    );
    await expect(page.locator('.wb-hero-frame')).toBeVisible();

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

    // Search sits directly under the discovery banner, above the cards.
    const heroBox = await page.locator('[data-discovery-hero]').boundingBox();
    const searchBox = await page
      .locator('[data-explore-shelf] form')
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(searchBox).not.toBeNull();
    expect(searchBox!.y).toBeGreaterThanOrEqual(heroBox!.y + heroBox!.height - 1);
  });

  test('discovery banner stays compact so stories show above the fold', async ({
    page,
  }, testInfo) => {
    const discovery = todaysDiscovery();
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();
    const heroBox = await hero.boundingBox();
    const photoBox = await hero
      .getByRole('img', { name: discovery.photoAlt })
      .boundingBox();
    const titleBox = await hero.locator('.hero-card__title').boundingBox();
    const ctaBox = await hero
      .getByRole('button', { name: copy.discovery.cta })
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(photoBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(ctaBox).not.toBeNull();

    // The banner stays a card with a 56px Read story target.
    expect(ctaBox!.height).toBeGreaterThanOrEqual(56);

    if (testInfo.project.name === 'phone') {
      // T-POLISH4a: phones stack text above a full-width button beside the 80px photo.
      expect(photoBox!.width).toBeLessThanOrEqual(84);
      expect(photoBox!.x + photoBox!.width).toBeLessThanOrEqual(titleBox!.x + 1);
      expect(titleBox!.y + titleBox!.height).toBeLessThanOrEqual(ctaBox!.y + 1);
      expect(ctaBox!.width).toBeGreaterThanOrEqual(heroBox!.width - 50);
      expect(heroBox!.height).toBeLessThanOrEqual(220);
      // T-POLISH5: slim header, one-line app name and no tagline on phones.
      const bar = await page.locator('.topbar').boundingBox();
      expect(bar!.height).toBeLessThanOrEqual(64);
      await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);

      // The first story card peeks above the bottom bar on a 390x844 phone.
      const navBox = await page.locator('.tabbar').boundingBox();
      const firstCardBox = await page
        .locator('[data-article-card]')
        .first()
        .boundingBox();
      expect(navBox).not.toBeNull();
      expect(firstCardBox).not.toBeNull();
      expect(firstCardBox!.y).toBeLessThan(navBox!.y);
      expect(navBox!.y - firstCardBox!.y).toBeGreaterThanOrEqual(56);
    } else {
      // Tablet keeps the roomy Discovery card with its large framed photo.
      expect(heroBox!.height).toBeGreaterThanOrEqual(200);
      expect(photoBox!.width).toBeGreaterThanOrEqual(150);
      expect(photoBox!.x + photoBox!.width).toBeLessThanOrEqual(titleBox!.x + 1);
      expect(titleBox!.y + titleBox!.height).toBeLessThanOrEqual(ctaBox!.y + 1);
      // T-POLISH5: the same slim 64px header on tablets, tagline removed.
      const bar = await page.locator('.topbar').boundingBox();
      expect(bar!.height).toBeLessThanOrEqual(64);
      await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);
    }
  });

  test('Discovery text never overlaps the Read story button on small phones', async ({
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

      const box = async (selector: string) => {
        const value = await hero.locator(selector).boundingBox();
        expect(value, selector).not.toBeNull();
        return value!;
      };
      const card = (await hero.boundingBox())!;
      const photo = (await hero
        .getByRole('img', { name: discovery.photoAlt })
        .boundingBox())!;
      const eyebrow = await box('.hero-card__eyebrow');
      const title = await box('.hero-card__title');
      const hook = await box('.hero-card__hook');
      const cta = (await hero
        .getByRole('button', { name: copy.discovery.cta })
        .boundingBox())!;

      // Eyebrow, title and hook all finish above the button at both widths.
      for (const textBox of [eyebrow, title, hook]) {
        expect(textBox.y + textBox.height).toBeLessThanOrEqual(cta.y + 0.5);
        expect(textBox.x).toBeGreaterThanOrEqual(card.x);
        expect(textBox.x + textBox.width).toBeLessThanOrEqual(
          card.x + card.width + 0.5,
        );
      }
      expect(title.y).toBeGreaterThanOrEqual(eyebrow.y + eyebrow.height - 0.5);
      expect(hook.y).toBeGreaterThanOrEqual(title.y + title.height - 0.5);
      expect(photo.x + photo.width).toBeLessThanOrEqual(eyebrow.x + 0.5);
      expect(photo.y + photo.height).toBeLessThanOrEqual(cta.y + 0.5);

      // Photo is 80px and Read story spans the full inner card width.
      expect(photo.width).toBeGreaterThanOrEqual(79);
      expect(photo.width).toBeLessThanOrEqual(81);
      const inset = await hero.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          left: parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth),
          right:
            parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth),
        };
      });
      expect(cta.x).toBeLessThanOrEqual(card.x + inset.left + 1);
      expect(cta.x + cta.width).toBeGreaterThanOrEqual(
        card.x + card.width - inset.right - 1,
      );
      expect(cta.height).toBeGreaterThanOrEqual(56);

      // No sideways overflow and no truncated tagline on narrow phones.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);

      // An empty favorites count stays hidden until a story is hearted.
      await expect(page.locator('.shelf__fav-count')).toHaveCount(0);
    }
  });

  test('a new kid sees shelf sizes with no zeros and a star with no number', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(`${STARTER_ARTICLES.length} stories`);
    for (const category of EXPLORE_CATEGORIES) {
      const total = STARTER_ARTICLES.filter(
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

    // The header star hides its number until the first quiz star is earned.
    const trigger = page.locator('[data-trophies-trigger]');
    await expect(trigger).toHaveAttribute('data-star-count', '0');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveCount(0);
    await expect(trigger).toHaveAttribute('aria-label', copy.trophies.openEmpty);
    await expect(trigger).toHaveAccessibleName(copy.trophies.openEmpty);

    // At 390px and 1024px the WonderBook name stays beside the medallion;
    // under 380px only the brass book medallion remains.
    await expect(page.locator('.wordmark__name')).toBeVisible();
    await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
      await expect(page.locator('.wordmark__text')).toBeHidden();
      await expect(page.locator('.wordmark__mark')).toBeVisible();
      const mark = (await page.locator('.wordmark__mark').boundingBox())!;
      expect(Math.round(mark.width)).toBe(44);
      expect(Math.round(mark.height)).toBe(44);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    }

    // Once a quiz star is saved the number appears beside the star.
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.stars.v1')) return;
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.reload();
    await expect(trigger).toHaveAttribute('data-star-count', '1');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('1');
    await expect(trigger).toHaveAttribute(
      'aria-label',
      copy.trophies.open.replace('{count}', '1'),
    );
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
      STARTER_ARTICLES.length,
    );

    // Heart one story from the same shelf as Today's Discovery.
    const discoveryArticle = STARTER_ARTICLES.find(
      (article) => article.id === discovery.id,
    )!;
    const heartStory = STARTER_ARTICLES.find(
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

  test('phone keeps shelf chips and actions in single rows so stories show sooner', async ({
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

      // My favorites and Surprise Me share one row with a 10px gap.
      const fav = (await shelf.locator('.shelf__fav-filter').boundingBox())!;
      const surprise = (await shelf
        .locator('[data-surprise-me]')
        .boundingBox())!;
      expect(Math.abs(surprise.y - fav.y)).toBeLessThan(1);
      expect(surprise.x - (fav.x + fav.width)).toBeGreaterThanOrEqual(9);
      expect(surprise.x - (fav.x + fav.width)).toBeLessThanOrEqual(11);
      expect(fav.height).toBeGreaterThanOrEqual(56);
      expect(surprise.height).toBeGreaterThanOrEqual(56);

      const tabbar = (await page.locator('.tabbar').boundingBox())!;
      const trail = (await shelf
        .locator('[data-picked-for-you]')
        .boundingBox())!;
      const firstCard = (await shelf
        .locator('[data-article-card]')
        .first()
        .boundingBox())!;
      if (width === 360) {
        // 360x740: the whole Picked for you row clears the bottom bar.
        expect(trail.y + trail.height).toBeLessThanOrEqual(tabbar.y + 1);
      } else {
        // 390x844: the first story card peeks above the bottom bar.
        expect(firstCard.y).toBeLessThan(tabbar.y);
        expect(tabbar.y - firstCard.y).toBeGreaterThanOrEqual(56);
      }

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
      STARTER_ARTICLES.map((article) => article.id),
    );
    expect(DISCOVERY_ROTATION).toHaveLength(bundledIds.size);
    const seen = new Set<string>();
    for (let day = 0; day < DISCOVERY_ROTATION.length; day++) {
      const pick = todaysDiscovery(new Date(2026, 0, 1 + day, 12));
      expect(bundledIds.has(pick.id)).toBe(true);
      expect(pick.facts.length).toBeGreaterThanOrEqual(3);
      expect(JSON.stringify(pick)).not.toContain('—');
      seen.add(pick.id);
    }
    expect(seen.size).toBe(DISCOVERY_ROTATION.length);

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
    await expect(dialog).toContainText(discovery.explorerBody);
    await expect(dialog).toContainText(discovery.facts[0]);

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
    const article = STARTER_ARTICLES.find(
      (item) => item.id === discovery.id,
    )!;
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const allProgress = shelf.locator('[data-shelf-read-progress="all"]');
    const shelfProgress = shelf.locator(
      `[data-shelf-read-progress="${article.category}"]`,
    );
    const shelfTotal = STARTER_ARTICLES.filter(
      (item) => item.category === article.category,
    ).length;
    await expect(allProgress).toHaveText(`${STARTER_ARTICLES.length} stories`);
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
      `1 of ${STARTER_ARTICLES.length}`,
    );
    await expect(shelfProgress).toHaveText(`1 of ${shelfTotal}`);

    // Reopen from Today's Discovery and close it with Android/browser Back.
    await trigger.click();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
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

  test('explore shelf searches, filters, reads a story and keeps favorites', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();

    const cards = shelf.locator('[data-article-card]');
    await expect(cards).toHaveCount(STARTER_ARTICLES.length);

    // Every card leads with its own bundled real photo, never a remote URL.
    const plates = await cards.evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.getAttribute('data-article-card') ?? '',
        src:
          node.querySelector('[data-article-photo]')?.getAttribute('src') ?? '',
      })),
    );
    for (const plate of plates) {
      expect(plate.src).toContain(`media/articles/${plate.id}.webp`);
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

    // The card plate is a calm 3:2 field-guide crop, not a squashed image.
    const firstPlate = shelf.locator(
      '[data-article-card="blue-whale"] [data-article-photo]',
    );
    await expect(firstPlate).toBeVisible();
    const plateBox = await firstPlate.boundingBox();
    expect(plateBox).not.toBeNull();
    expect(plateBox!.width / plateBox!.height).toBeGreaterThan(1.42);
    expect(plateBox!.width / plateBox!.height).toBeLessThan(1.58);

    // Every subject tile plus "All" is a 56px+ kid target.
    const tiles = shelf.locator('.shelf-cat');
    await expect(tiles).toHaveCount(EXPLORE_CATEGORIES.length + 1);
    for (const tile of await tiles.all()) {
      const box = await tile.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // T-POLISH8a: both layouts keep the 4 tiles in one row with All first;
    // tablets fit them 4-up, phones scroll sideways.
    const firstTile = await shelf
      .locator('.shelf-cat[data-category="all"]')
      .boundingBox();
    const lastTile = await shelf
      .locator('.shelf-cat[data-category="history"]')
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

    await search.fill('whale');
    await expect(cards).toHaveCount(1);
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();
    await expect(shelf.locator('[data-shelf-results]')).toHaveText(
      copy.explore.resultOne,
    );
    expect(copy.explore.resultOne).toBe('1 story');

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
    await expect(cards).toHaveCount(STARTER_ARTICLES.length);
    await expect(shelf.locator('[data-shelf-results]')).toBeVisible();

    // Subject tiles filter the shelves.
    await shelf.locator('.shelf-cat[data-category="space"]').click();
    await expect(
      shelf.locator('.shelf-cat[data-category="space"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(cards).toHaveCount(
      STARTER_ARTICLES.filter((article) => article.category === 'space').length,
    );
    // The honeybee story is an animal story, not a space story.
    await expect(
      shelf.locator('[data-article-card="honeybee-dance"]'),
    ).toHaveCount(0);
    await shelf.locator('.shelf-cat[data-category="animals"]').click();
    await expect(
      shelf.locator('[data-article-card="honeybee-dance"]'),
    ).toBeVisible();
    await shelf.locator('.shelf-cat[data-category="space"]').click();

    // Reading a story opens a Back-aware overlay.
    const saturn = STARTER_ARTICLES.find(
      (article) => article.id === 'saturn-rings',
    )!;
    const saturnCard = shelf.locator('[data-article-card="saturn-rings"]');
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

    await page.reload();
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
    await expect(reloadedShelf.locator('[data-article-card]')).toHaveCount(1);
    await expect(
      reloadedShelf.locator('[data-article-card="saturn-rings"]'),
    ).toBeVisible();
  });

  test('search matches word starts and only reads the active reading level', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = shelf.getByRole('searchbox');
    const cards = shelf.locator('[data-article-card]');

    // "ant" starts "Antarctic" in the penguin story, but must never land
    // mid-word on "elephants" in the whale story.
    await search.fill('ant');
    await expect(cards).toHaveCount(1);
    await expect(
      shelf.locator('[data-article-card="emperor-penguin"]'),
    ).toBeVisible();
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toHaveCount(0);

    // Whole words still find their story.
    await search.fill('whale');
    await expect(cards).toHaveCount(1);
    await expect(
      shelf.locator('[data-article-card="blue-whale"]'),
    ).toBeVisible();

    // A Scholar-tier-only word stays out of an Explorer shelf.
    await search.fill('darkness');
    await expect(cards).toHaveCount(0);
    await expect(shelf.locator('[data-shelf-empty]')).toBeVisible();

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
    await page.reload();
    await shelf.getByRole('searchbox').fill('darkness');
    await expect(
      shelf.locator('[data-article-card="honeybee-dance"]'),
    ).toBeVisible();
    await expect(shelf.locator('[data-article-card]')).toHaveCount(1);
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

    const spaceTotal = STARTER_ARTICLES.filter(
      (article) => article.category === 'space',
    ).length;
    await search.fill('space');
    await expect(cards).toHaveCount(spaceTotal);
    await expect(
      shelf.locator('[data-article-card][data-category="space"]'),
    ).toHaveCount(spaceTotal);

    const animalTotal = STARTER_ARTICLES.filter(
      (article) => article.category === 'animals',
    ).length;
    for (const word of ['animal', 'animals']) {
      await search.fill(word);
      await expect(cards).toHaveCount(animalTotal);
    }

    const historyTotal = STARTER_ARTICLES.filter(
      (article) => article.category === 'history',
    ).length;
    await search.fill('history');
    await expect(cards).toHaveCount(historyTotal);

    // A word with no story falls into the non-dead-end suggestions.
    await search.fill('dinosaur');
    await expect(cards).toHaveCount(0);
    const empty = shelf.locator('[data-shelf-empty]');
    await expect(empty).toBeVisible();
    await expect(empty.locator('[data-shelf-try-card]')).toHaveCount(3);
    await expect(empty.locator('[data-shelf-empty-surprise]')).toBeVisible();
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
  }) => {
    // Pure helpers: only unread stories are picked, the read list only grows,
    // and Surprise Me keeps its own cycle list separate from read.v1.
    const onlyUnread = STARTER_ARTICLES[3];
    const allButOne = STARTER_ARTICLES.filter(
      (article) => article.id !== onlyUnread.id,
    ).map((article) => article.id);
    expect(pickUnreadArticle(allButOne, () => 0.5).id).toBe(onlyUnread.id);
    const allIds = STARTER_ARTICLES.map((article) => article.id);
    expect(allIds).toContain(pickUnreadArticle(allIds, () => 0.99).id);
    expect(markStoryRead(allButOne, onlyUnread.id)).toEqual([
      ...allButOne,
      onlyUnread.id,
    ]);
    expect(markStoryRead([], onlyUnread.id)).toEqual([onlyUnread.id]);
    expect(markStoryRead([onlyUnread.id], onlyUnread.id)).toEqual([
      onlyUnread.id,
    ]);
    const firstPick = pickSurpriseStory([], [], () => 0);
    expect(firstPick.nextSurpriseIds).toEqual([firstPick.article.id]);
    const secondPick = pickSurpriseStory(
      [],
      firstPick.nextSurpriseIds,
      () => 0,
    );
    expect(secondPick.article.id).not.toBe(firstPick.article.id);
    const fullCycle = pickSurpriseStory(allIds, allIds, () => 0);
    expect(fullCycle.nextSurpriseIds).toEqual([fullCycle.article.id]);

    // Seed 11 read stories so the only unread one is guaranteed to open.
    const target = STARTER_ARTICLES[5];
    const seededRead = STARTER_ARTICLES.filter(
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

    // Both chunky shelf buttons sit next to each other as 56px+ kid targets.
    const favBox = await favorites.boundingBox();
    const surpriseBox = await surprise.boundingBox();
    const barBox = await shelf.locator('.shelf__bar').boundingBox();
    expect(favBox).not.toBeNull();
    expect(surpriseBox).not.toBeNull();
    expect(barBox).not.toBeNull();
    for (const box of [favBox!, surpriseBox!]) {
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.x).toBeGreaterThanOrEqual(barBox!.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(
        barBox!.x + barBox!.width + 1,
      );
    }
    expect(favBox!.x + favBox!.width).toBeLessThanOrEqual(surpriseBox!.x + 1);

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
      .toEqual([target.id]);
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
    await page.reload();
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
    const whale = STARTER_ARTICLES.find(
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
    expect(barChrome.background).toBe('rgb(255, 253, 247)');
    expect(barChrome.borderBottomWidth).toBe('1px');
    expect(barChrome.borderBottomStyle).toBe('solid');
    const modalBarBox = await modalBar.boundingBox();
    const modalBodyBox = await modalBody.boundingBox();
    expect(modalBarBox).not.toBeNull();
    expect(modalBodyBox).not.toBeNull();
    expect(modalBarBox!.y + modalBarBox!.height).toBeLessThanOrEqual(
      modalBodyBox!.y + 1,
    );

    // The reader opens on the story's real photo, with the title below it.
    const hero = dialog.locator('[data-reader-photo="blue-whale"]');
    await expect(hero).toBeVisible();
    const heroInfo = await hero.evaluate((node) => {
      const img = node as HTMLImageElement;
      const box = img.getBoundingClientRect();
      return {
        loaded: img.complete && img.naturalWidth > 0,
        src: img.currentSrc,
        width: box.width,
        height: box.height,
        fitted: getComputedStyle(img).objectFit,
      };
    });
    expect(heroInfo.loaded).toBe(true);
    expect(heroInfo.src).toContain('media/articles/blue-whale.webp');
    expect(heroInfo.fitted).toBe('cover');
    expect(heroInfo.width).toBeLessThanOrEqual(sheetBox!.width - 2);
    expect(heroInfo.height).toBeLessThanOrEqual(220);
    if (testInfo.project.name === 'tablet') {
      // The hero photo stretches wider than the centered 640px text column.
      expect(heroInfo.width).toBeGreaterThan(640);
    }

    // The reader hero describes what the photo shows for screen readers, and
    // every Starter story ships a real description instead of an empty alt.
    await expect(hero).toHaveAttribute('alt', whale.photoAlt!);
    for (const article of STARTER_ARTICLES) {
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

    // On a 390x844 phone the story body sits inside the first half of the page.
    if (testInfo.project.name === 'phone') {
      const panelBox = await dialog.boundingBox();
      expect(panelBox).not.toBeNull();
      expect(bodyBox!.y - panelBox!.y).toBeLessThan(panelBox!.height * 0.5);
    }

    // No per-story Explorer / Scholar row: the grown-up's level decides, so
    // the title and hook sit higher on a phone screen.
    await expect(dialog.locator('[data-reader-level]')).toHaveCount(0);
    await expect(dialog.locator('.reader__levels')).toHaveCount(0);

    // Explorer text is the default because that is the grown-up's level.
    const body = dialog.locator('[data-reader-body]');
    await expect(body).toHaveText(whale.body);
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
    expect(await fontSize()).toBeGreaterThan(baseSize);

    await dialog.locator('[data-reader-font="smaller"]').click();
    await dialog.locator('[data-reader-font="smaller"]').click();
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
    await expect(dialog.locator('[data-reader-body]')).toHaveText(whale.body);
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

  test('Explorer kids can try the Scholar version after finishing a story without changing their level', async ({
    page,
  }) => {
    const whale = STARTER_ARTICLES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const cheetah = STARTER_ARTICLES.find(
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
    await expect(dialog.locator('[data-reader-body]')).toHaveText(whale.body);
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(0);

    // Finishing the story reveals the Scholar offer under I read it!.
    await dialog.locator('[data-read-it]').click();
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
    await expect(dialog.locator('[data-reader-body]')).toHaveText(
      whale.scholarBody,
    );
    await expect(dialog.locator('[data-reader-scholar]')).toHaveAttribute(
      'data-reader-scholar',
      'true',
    );
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(0);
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
    await expect(dialog.locator('[data-reader-body]')).toHaveText(cheetah.body);
    await page.goBack();
    await expect(dialog).toBeHidden();

    // Scholar-level kids follow the grown-up's level and get no extra button.
    await page.evaluate(() =>
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await page.reload();
    await expect(shelf).toBeVisible();
    dialog = await openStory(whale.id, whale.title);
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(dialog.locator('[data-reader-body]')).toHaveText(
      whale.scholarBody,
    );
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(0);
    await page.goBack();
    await expect(dialog).toBeHidden();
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

    const whale = STARTER_ARTICLES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const opener = page.locator(
      '[data-article-card="blue-whale"] [data-article-open]',
    );
    await opener.click();
    const dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();

    // The portal sits outside the shell, so marking the shell inert never
    // locks out the open dialog while background controls stay unreachable.
    const placement = await dialog.evaluate((panel) => ({
      insideShell: panel.closest('.app-shell') !== null,
      portalParentIsBody: panel.parentElement?.parentElement === document.body,
      shellInert:
        document.querySelector('.app-shell')?.hasAttribute('inert') ?? false,
      dialogInert: panel.closest('[inert]') !== null,
    }));
    expect(placement.insideShell).toBe(false);
    expect(placement.portalParentIsBody).toBe(true);
    expect(placement.shellInert).toBe(true);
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
    const whale = STARTER_ARTICLES.find(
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

    // Android / browser Back still closes the reader one level.
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('reader caps line length, matches facts weight, focuses Blue Whale and keeps meanings readable', async ({
    page,
  }, testInfo) => {
    const whale = STARTER_ARTICLES.find(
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

  test('tablet story blocks share one centered 640px left edge', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'tablet', 'tablet layout only');
    await page.goto('/');

    const whale = STARTER_ARTICLES.find(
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

    await search.fill('dinosaur');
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

  test('Rex pops in once on Word to know and guide an empty search', async ({
    page,
  }, testInfo) => {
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
    const whale = STARTER_ARTICLES.find(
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
    const whale = STARTER_ARTICLES.find(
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
    walk({ copy, articles: STARTER_ARTICLES }, 'bundled');

    // US spelling stays consistent across Kid Mode copy and stories.
    expect(JSON.stringify(copy)).not.toContain('Colour');
    expect(copy.tabs.notebook.card.note).toContain('Colors');
    const articleText = JSON.stringify(STARTER_ARTICLES).toLowerCase();
    for (const ukSpelling of [
      'metres',
      'kilometres',
      'tonnes',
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

    const gold = 'rgb(135, 101, 37)';
    for (const selector of ['.hero-card__eyebrow', '.shelf-card__more']) {
      const result = await measure(selector);
      expect(result.color, selector).toBe(gold);
      expect(result.ratio, selector).toBeGreaterThanOrEqual(4.5);
    }

    const surfaceCard = await computedToken(page, '--surface-card');
    const placeholder = await page
      .locator('#explore-search')
      .evaluate((node) => ({
        color: getComputedStyle(node, '::placeholder').color,
        background: getComputedStyle(node).backgroundColor,
      }));
    expect(placeholder.background).toBe(surfaceCard);
    expect(placeholder.color).toBe('rgb(118, 109, 96)');
    const faintInfo = contrastRatio(placeholder.color, placeholder.background);
    expect(faintInfo).toBeGreaterThanOrEqual(4.8);

    const whale = STARTER_ARTICLES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const factsLabel = await reader.locator('.story__facts-label').evaluate(
      (node) => getComputedStyle(node).color,
    );
    expect(factsLabel).toBe(gold);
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
      '.hero-card__eyebrow',
      '.hero-card__hook',
      '.shelf-cat__label',
      '.shelf-cat__count',
      '.shelf__results',
      '.shelf-card__badge',
      '.shelf-card__more',
      '.tabbar__label',
    ]) {
      await expectScaleSize(selector);
    }
    expect(await sizeOf('.hero-card__eyebrow')).toBeGreaterThanOrEqual(14);
    expect(await sizeOf('.shelf-cat__label')).toBeGreaterThanOrEqual(14);
    expect(await sizeOf('.shelf-cat__count')).toBeGreaterThanOrEqual(14);

    // Reader text, Word to know and "Question 1 of 3".
    const whale = STARTER_ARTICLES.find(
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
    await page.locator('[data-trophies-trigger]').click();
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

  test('subject chips keep quiet edges with read progress pills', async ({
    page,
  }) => {
    await page.goto('/');

    const activeChip = page.locator('.shelf-cat[data-category="all"]');
    const quietChip = page.locator('.shelf-cat[data-category="space"]');
    await expect(activeChip).toHaveAttribute('aria-pressed', 'true');
    await expect(quietChip).toHaveAttribute('aria-pressed', 'false');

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

    // Unselected tiles carry a lighter 1.5px edge; the chosen one is 2px + jewel color.
    // Chromium floors fractional border widths, so a 1.5px quiet edge computes to 1px.
    expect(parseFloat(quiet.borderWidth)).toBeGreaterThanOrEqual(1);
    expect(parseFloat(quiet.borderWidth)).toBeLessThan(2);
    expect(active.borderWidth).toBe('2px');
    expect(active.borderColor).not.toBe(quiet.borderColor);

    // Fresh local data shows each shelf's size with no zeros.
    expect(active.badgeText).toBe(`${STARTER_ARTICLES.length} stories`);
    expect(quiet.badgeText).toBe(
      `${
        STARTER_ARTICLES.filter((article) => article.category === 'space')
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
      expect(chip.badgeWidth).toBeLessThanOrEqual(80);
      expect(chip.gapFromLabel).toBeGreaterThanOrEqual(-1);
      expect(chip.gapFromLabel).toBeLessThanOrEqual(4);
      expect(chip.leftAlign).toBeLessThanOrEqual(1);
      expect(chip.insideChip).toBe(true);
      expect(chip.clearOfMark).toBe(true);
    }

    // Picking another subject moves the raised edge to that tile.
    await quietChip.click();
    await expect(quietChip).toHaveAttribute('aria-pressed', 'true');
    await expect(activeChip).toHaveAttribute('aria-pressed', 'false');
    expect(await readChip('.shelf-cat[data-category="space"]')).toMatchObject({
      borderWidth: '2px',
    });
    expect(
      parseFloat(
        (await readChip('.shelf-cat[data-category="all"]')).borderWidth,
      ),
    ).toBeLessThan(2);

    // A chip still opens a Back-aware story reader.
    await page.locator('[data-article-open="saturn-rings"]').click();
    const dialog = page.getByRole('dialog', {
      name: STARTER_ARTICLES.find((article) => article.id === 'saturn-rings')!
        .title,
    });
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(quietChip).toBeVisible();
  });

  test('shelf chips snap between subjects so only one is tinted at the next frame', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const chips = shelf.locator('.shelf-cat');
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
      // Only the press animates; selected tint and edge snap instantly.
      expect(chip.transition).toBe('transform');
    }
    expect(before.filter((chip) => chip.active === 'true')).toHaveLength(1);
    expect(before[0].category).toBe('all');
    expect(before[0].background).not.toBe(idle.background);
    expect(before[0].border).not.toBe(idle.border);

    // Tap Space, then read computed styles on the very next animation frame.
    const after = await page.evaluate((): Promise<ChipStyle[]> => {
      const target = document.querySelector(
        '.shelf-cat[data-category="space"]',
      ) as HTMLElement | null;
      if (!target) throw new Error('Space shelf chip missing');
      target.click();
      return new Promise((resolve) => {
        requestAnimationFrame(() => {
          resolve(
            [...document.querySelectorAll('.shelf-cat')].map((node) => {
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
        });
      });
    });

    const activeAfter = after.filter((chip) => chip.active === 'true');
    expect(activeAfter).toHaveLength(1);
    expect(activeAfter[0].category).toBe('space');
    for (const chip of after) {
      expect(chip.transition).toBe('transform');
      if (chip.category === 'space') {
        expect(chip.background).not.toBe(idle.background);
        expect(chip.border).not.toBe(idle.border);
      } else {
        // The old active chip is fully idle already, with no lingering tint.
        expect(chip.background).toBe(idle.background);
        expect(chip.border).toBe(idle.border);
      }
    }
  });

  test('category tiles stay compact, count sits above grid, favorites read as buttons', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');

    // Compact category tiles: the 56px floor is covered above; verify the
    // new upper bounds and compact medallion footprint here.
    for (const tile of await shelf.locator('.shelf-cat').all()) {
      const box = await tile.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeLessThanOrEqual(60);
      const mark = await tile.locator('.shelf-cat__mark').boundingBox();
      expect(mark).not.toBeNull();
      expect(mark!.width).toBeLessThanOrEqual(38);
      expect(mark!.height).toBeLessThanOrEqual(38);
    }

    // Count label sits directly above the story grid, not beside favorites.
    const results = shelf.locator('[data-shelf-results]');
    await expect(results).toHaveText(`${STARTER_ARTICLES.length} stories`);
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
    const order = await readResults();
    expect(order.directlyBeforeGrid).toBe(true);
    expect(order.gap).toBeGreaterThanOrEqual(0);
    expect(order.gap).toBeLessThanOrEqual(20);

    // Filtering updates the count and keeps it above the shorter grid.
    const spaceCount = STARTER_ARTICLES.filter(
      (article) => article.category === 'space',
    ).length;
    await shelf.locator('.shelf-cat[data-category="space"]').click();
    await expect(results).toHaveText(`${spaceCount} stories`);
    expect(await readResults()).toMatchObject({ directlyBeforeGrid: true });

    // Favorite star is an opaque 56px bordered button with a clear edge.
    const card = shelf.locator('[data-article-card]').first();
    const fav = card.locator('[data-favorite-toggle]');
    const favBox = await fav.boundingBox();
    expect(favBox).not.toBeNull();
    expect(favBox!.width).toBeGreaterThanOrEqual(56);
    expect(favBox!.height).toBeGreaterThanOrEqual(56);
    const surfaceCard = await computedToken(page, '--surface-card');
    const inkSecondary = await computedToken(page, '--ink-secondary');
    const goldInk = await computedToken(page, '--accent-gold-ink');
    const readFav = () =>
      fav.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          borderWidth: style.borderTopWidth,
          borderColor: style.borderTopColor,
          background: style.backgroundColor,
        };
      });
    const idle = await readFav();
    expect(parseFloat(idle.borderWidth)).toBeGreaterThanOrEqual(2);
    expect(idle.background).toBe(surfaceCard);
    expect(idle.borderColor).toBe(inkSecondary);
    expect(contrastRatio(idle.borderColor, surfaceCard)).toBeGreaterThanOrEqual(
      3,
    );
    await fav.click();
    await expect(fav).toHaveAttribute('aria-pressed', 'true');
    // The border eases to the saved gold edge; wait out the 160ms transition.
    await expect
      .poll(async () => (await readFav()).borderColor)
      .toBe(goldInk);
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

    // Every other Explore action shares the cream .wb-btn--ghost style.
    for (const selector of [
      '.shelf__fav-filter',
      '[data-surprise-me]',
      '.shelf-card__fav',
    ]) {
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
    const secondaryStyles = await Promise.all([
      readButtonStyle('.shelf__fav-filter'),
      readButtonStyle('[data-surprise-me]'),
    ]);
    for (const style of secondaryStyles) {
      expect(style).toEqual(secondaryStyles[0]);
    }

    // My favorites + Surprise Me are left aligned in one row with a 10px gap.
    const bar = shelf.locator('.shelf__bar');
    const barBox = (await bar.boundingBox())!;
    const favBox = (await shelf.locator('.shelf__fav-filter').boundingBox())!;
    const surpriseBox = (await shelf
      .locator('[data-surprise-me]')
      .boundingBox())!;
    expect(Math.abs(favBox.x - barBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(surpriseBox.y - favBox.y)).toBeLessThanOrEqual(1);
    const gap = surpriseBox.x - (favBox.x + favBox.width);
    expect(gap).toBeGreaterThanOrEqual(9);
    expect(gap).toBeLessThanOrEqual(11);

    // Days Old moved to My Trophies, so Explore has no Try this card.
    await expect(shelf.locator('[data-shelf-try-card]')).toHaveCount(0);
    await expect(shelf.locator('[data-days-old-open]')).toHaveCount(0);

    // The Read story link sits at the bottom of every card.
    const firstCard = shelf.locator('[data-article-card]').first();
    const cardBox = (await firstCard.boundingBox())!;
    const moreBox = (await firstCard.locator('.shelf-card__more').boundingBox())!;
    const bottomGap = cardBox.y + cardBox.height - (moreBox.y + moreBox.height);
    expect(bottomGap).toBeGreaterThanOrEqual(10);
    expect(bottomGap).toBeLessThanOrEqual(20);

    // On tablet cards share a row, so the pinned links line up too.
    if (testInfo.project.name === 'tablet') {
      const rowLinks = await Promise.all(
        [0, 1].map(async (index) => {
          const card = shelf.locator('[data-article-card]').nth(index);
          const cardBox = (await card.boundingBox())!;
          const linkBox = (await card.locator('.shelf-card__more').boundingBox())!;
          return {
            cardY: cardBox.y,
            linkBottom: linkBox.y + linkBox.height,
          };
        }),
      );
      expect(
        Math.abs(rowLinks[0].cardY - rowLinks[1].cardY),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(rowLinks[0].linkBottom - rowLinks[1].linkBottom),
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
    expect(titleBox!.x).toBeGreaterThan(navBox!.x + navBox!.width);
  });

  test('read-only preview pills stay flat while tappable controls keep 3D bevels', async ({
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

    // Tappable controls keep their tactile 3D bottom lip.
    for (const selector of [
      '.shelf-cat[data-category="all"]',
      '.shelf__fav-filter',
      '.shelf-card',
    ]) {
      const shadow = await page
        .locator(selector)
        .first()
        .evaluate((node) => getComputedStyle(node).boxShadow);
      expect(shadow, selector).not.toBe('none');
      expect(shadow, selector).toMatch(/0px [234]px 0px/);
    }

    // Empty-search story picks are 56px tappable buttons with a real bevel.
    await shelf.getByRole('searchbox').fill('zzzz');
    const tryCard = shelf.locator('[data-shelf-try-card]').first();
    await expect(tryCard).toBeVisible();
    const tryCardStyle = await tryCard.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return {
        shadow: getComputedStyle(node).boxShadow,
        height: box.height,
      };
    });
    expect(tryCardStyle.shadow).toMatch(/0px [234]px 0px/);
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
    // Every Starter story ships at least one word, so no reader ends empty.
    for (const article of STARTER_ARTICLES) {
      expect(article.glossary?.length, article.id).toBeGreaterThan(0);
      for (const entry of article.glossary ?? []) {
        expect(entry.word.trim(), article.id).not.toBe('');
        expect(entry.meaning.trim(), article.id).not.toBe('');
        expect(entry.meaning, article.id).not.toContain('—');
      }
    }

    const petra = STARTER_ARTICLES.find((article) => article.id === 'petra')!;
    const glossary = petra.glossary ?? [];

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const search = shelf.getByRole('searchbox');

    // "packed" appears only in Petra's glossary meaning, so a hit proves the
    // mini-glossary is part of search and not just reader decoration.
    await search.fill('packed');
    await expect(shelf.locator('[data-article-card]')).toHaveCount(1);
    await expect(
      shelf.locator('[data-article-card="petra"]'),
    ).toBeVisible();
    await search.fill('');
    await expect(shelf.locator('[data-article-card]')).toHaveCount(
      STARTER_ARTICLES.length,
    );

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

  test('reader ends with two Keep exploring cards that open the next story at the top', async ({
    page,
  }, testInfo) => {
    // Every Starter story suggests two other real stories, never itself.
    for (const article of STARTER_ARTICLES) {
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
    const whale = STARTER_ARTICLES.find(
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
    expect(STARTER_ARTICLES.map((article) => article.id)).toContain(
      custom[1].id,
    );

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
      await expect(card).toContainText(pick.hook);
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
    await expect(dialog.locator('[data-reader-body]')).toHaveText(pick.body);
    await expect(
      dialog.locator(`[data-reader-photo="${pick.id}"]`),
    ).toBeVisible();
    expect(await page.getByRole('dialog').count()).toBe(1);
    await expect
      .poll(() => modalBody.evaluate((node) => node.scrollTop))
      .toBe(0);
    expect(await modalBody.innerText()).not.toContain('—');

    // One Back closes the reader instead of stacking a history entry per swap.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('reader photo opens a zoom lightbox with caption, credit and one-level Back', async ({
    page,
  }, testInfo) => {
    const whale = STARTER_ARTICLES.find(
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
    // The reader is exposed as a modal again once the lightbox is gone.
    await expect(page.locator('.overlay').first()).not.toHaveAttribute(
      'aria-hidden',
    );
    await expect(page.locator('.overlay').first()).not.toHaveAttribute('inert');
    await expect(reader).toHaveAttribute('aria-modal', 'true');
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

  test('a story makes a fact card filled in from the story and stays Back-aware', async ({
    page,
  }) => {
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const story = STARTER_ARTICLES.find(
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
});
