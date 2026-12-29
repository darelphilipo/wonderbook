/* Today's Discovery. */
import { expect, test, type Locator } from '@playwright/test';
import {
  DISCOVERY_ROTATION,
  spreadShelves,
  todaysDiscovery,
} from '../src/content/explore';
import { factsWithoutSizeRepeats } from '../src/content/articleText';
import { VISIBLE_TAB_IDS } from '../src/tabs';
import {
  FULL_STORIES,
  computedToken,
  copy,
  normalizeCssColor,
  seedKidMode,
  openAllStories,
} from './helpers';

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

test.describe('WonderBook explore feature: discovery', () => {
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
    await expect(nav.locator('.tabbar__button .wb-medallion')).toHaveCount(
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
    const searchButtonBox = (await page.locator('[data-search-open]').boundingBox())!;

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

    expect(sheetStyle.background).toBe(await computedToken(page, '--surface-card'));
    expect(sheetStyle.background).toBe(
      normalizeCssColor(await computedToken(page, '--surface-card')),
    );

    if (testInfo.project.name === 'phone') {
      // T-NEW21b: no header on phones; the photo starts at the very top.
      await expect(page.locator('.topbar')).toHaveCount(0);
    } else {
      // T-POLISH5: slim header, one-line app name and no tagline.
      const bar = (await page.locator('.topbar').boundingBox())!;
      expect(bar.height).toBeLessThanOrEqual(64);
      await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);
    }

    if (testInfo.project.name === 'phone') {
      // The white sheet slides 32px over the photo with round top corners.
      expect(sheetStyle.radiusLeft).toBe('32px');
      expect(sheetStyle.radiusRight).toBe('32px');
      expect(sheetStyle.marginTop).toBe('-32px');
      expect(Math.abs(sheetBox.y - (heroBox.y + heroBox.height - 32))).toBeLessThanOrEqual(1);
      expect(sheetBox.x).toBeCloseTo(heroBox.x, 0);
      expect(sheetBox.width).toBeCloseTo(heroBox.width, 0);
      expect(heroBox.y).toBeLessThanOrEqual(1);
      expect(heroBox.x).toBeLessThanOrEqual(1);
      expect(heroBox.width).toBeGreaterThanOrEqual(
        (page.viewportSize()?.width ?? 0) - 1,
      );
      expect(heroBox.height).toBeGreaterThanOrEqual(431);
      expect(heroBox.height).toBeLessThanOrEqual(433);
      // At 390x844 Read story and the round Search stories button both show
      // above the bar, with Search on the photo.
      const navBox = (await page.locator('.tabbar').boundingBox())!;
      expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(navBox.y);
      expect(searchButtonBox.y).toBeGreaterThanOrEqual(heroBox.y);
      expect(searchButtonBox.y + searchButtonBox.height).toBeLessThanOrEqual(navBox.y);
    } else {
      // T-NEW11: the tall photo sits beside the shelf column with no sheet.
      const bar = (await page.locator('.topbar').boundingBox())!;
      const railBox = (await page.locator('.tabbar').boundingBox())!;
      const viewport = page.viewportSize()!;
      const expectedWidth = Math.max(
        320,
        Math.min(392, (viewport.width - railBox.width) * 0.36),
      );
      expect(sheetStyle.radiusLeft).toBe('0px');
      expect(sheetStyle.radiusRight).toBe('0px');
      expect(sheetStyle.marginTop).toBe('0px');
      expect(heroBox.x).toBeCloseTo(railBox.x + railBox.width, 0);
      expect(heroBox.width).toBeCloseTo(expectedWidth, 0);
      expect(heroBox.y).toBeCloseTo(bar.height, 0);
      expect(heroBox.height).toBeCloseTo(viewport.height - bar.height, 0);
      const heroStyle = await hero.evaluate((node) => {
        const style = getComputedStyle(node);
        return { position: style.position, top: style.top };
      });
      expect(heroStyle.position).toBe('sticky');
      expect(heroStyle.top).toBe(`${bar.height}px`);
      expect(sheetBox.x).toBeCloseTo(heroBox.x + heroBox.width, 0);
      expect(sheetBox.y).toBeCloseTo(heroBox.y, 0);
      expect(sheetBox.width).toBeCloseTo(
        viewport.width - railBox.width - heroBox.width,
        0,
      );
    }
  });

  test('Discovery tablet shows the tall sticky photo beside the shelf column at 1200x640 (T-NEW11)', async ({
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
    const ctaBox = (await hero
      .getByRole('button', { name: copy.discovery.cta })
      .boundingBox())!;
    const searchButton = (await page.locator('[data-search-open]').boundingBox())!;
    const firstChipBox = (await sheet.locator('.shelf-tile').first().boundingBox())!;
    const bar = (await page.locator('.topbar').boundingBox())!;

    expect(heroBox.height).toBeCloseTo(640 - bar.height, 0);
    expect(sheetBox.y).toBeCloseTo(heroBox.y, 0);
    expect(sheetBox.x).toBeCloseTo(heroBox.x + heroBox.width, 0);
    // The photo's Read story button is seen without scrolling at 1200x640.
    expect(ctaBox.y).toBeGreaterThanOrEqual(0);
    expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(640);
    expect(searchButton.y).toBeGreaterThanOrEqual(0);
    expect(searchButton.y + searchButton.height).toBeLessThanOrEqual(640);
    // The shelf tiles start on screen; the yellow card and favorites row stay
    // on phones, while the three round actions sit beside Pick a shelf.
    expect(firstChipBox.y).toBeLessThan(640);
    await expect(sheet.locator('[data-article-card]')).toHaveCount(0);
    await expect(page.locator('[data-surprise-card]')).toHaveCount(0);
    await expect(page.locator('.shelf-rows .shelf__fav-filter')).toHaveCount(0);
    await expect(page.locator('.shelf-head [data-surprise-me]')).toBeVisible();
    await expect(page.locator('.shelf-head .shelf__fav-filter')).toBeVisible();
    await expect(page.locator('.shelf-head [data-search-open]')).toBeVisible();
    await expect(page.locator('[data-search-open]')).toHaveCount(1);
    await expect(page.locator('[data-surprise-me]')).toHaveCount(1);
    await expect(page.locator('.shelf__fav-filter')).toHaveCount(1);
  });

  test('no photo fade has its top edge in view, where some tablets paint a thin dark line', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-discovery-hero]')).toBeVisible();
    // How far the top of each fade sits above the top of its photo card.
    const heroGap = await page
      .locator('.discovery-hero__fade')
      .evaluate(
        (node) =>
          node.closest('[data-discovery-hero]')!.getBoundingClientRect().top -
          node.getBoundingClientRect().top,
      );
    expect(heroGap).toBeGreaterThan(20);
    await openAllStories(page);
    const cardGaps = await page.locator('.shelf-card__text').evaluateAll((nodes) =>
      nodes.map(
        (node) =>
          node.closest('.shelf-card')!.getBoundingClientRect().top -
          (node.getBoundingClientRect().top +
            parseFloat(getComputedStyle(node, '::before').top)),
      ),
    );
    expect(cardGaps.length).toBeGreaterThan(0);
    expect(Math.min(...cardGaps)).toBeGreaterThan(20);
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

      // The My favorites row shows its count even before a story is hearted.
      await expect(page.locator('.shelf__fav-count')).toHaveText('0');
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
        .querySelector<HTMLElement>('[data-search-open]')!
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

    // The same story's own card on My favorites shows the shared heart.
    const openFavorites = async () => {
      await page.locator('.shelf__fav-filter').click();
      await expect(page.locator('[data-shelf-page]')).toBeVisible();
    };
    const shelf = page.locator('[data-explore-shelf]');
    await openFavorites();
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
    await openFavorites();
    await expect(
      shelf.locator(`[data-article-card="${discovery.id}"] [data-favorite-toggle]`),
    ).toHaveAttribute('aria-pressed', 'true');

    // Back from My favorites brings the hero back; tap its heart again.
    await page.locator('[data-shelf-back]').click();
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
    await openFavorites();
    await expect(shelf.locator('[data-article-card]')).toHaveCount(0);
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
      // A long title can cover the middle of the photo, so tap its clear corner.
      await hero
        .locator(selector)
        .click(
          selector === '[data-discovery-photo]'
            ? { position: { x: 24, y: 24 } }
            : undefined,
        );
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
});
