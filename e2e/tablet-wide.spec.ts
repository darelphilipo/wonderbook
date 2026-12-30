import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { EXPLORE_CATEGORIES, STARTER_ARTICLES } from '../src/content/explore';
import {
  computedToken,
  copy,
  normalizeCssColor,
  openAllStories,
  pickShelf,
  seedKidMode,
} from './helpers';

/** 1280x800 landscape Android tablet, run only by the `tablet-wide` project. */
const WIDE = { width: 1280, height: 800 };

/** Pretend the screen has a status bar, gesture bar and side cutouts. */
const SIMULATED_INSETS = {
  top: '32px',
  right: '16px',
  bottom: '28px',
  left: '16px',
};

async function applyInsetSimulation(page: Page) {
  await page.addStyleTag({
    content: `
      :root {
        --safe-area-inset-top: ${SIMULATED_INSETS.top};
        --safe-area-inset-right: ${SIMULATED_INSETS.right};
        --safe-area-inset-bottom: ${SIMULATED_INSETS.bottom};
        --safe-area-inset-left: ${SIMULATED_INSETS.left};
      }
    `,
  });
}

test.describe('WonderBook wide tablet layout', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('keeps the full-height rail and content clear of safe areas and fills the width', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await applyInsetSimulation(page);

    // T-NEW21c: the tablet header is gone; the rail runs the full height.
    await expect(page.locator('.app-shell > header')).toHaveCount(0);
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const content = page.locator('.content');

    const navBox = (await nav.boundingBox())!;
    const contentBox = (await content.boundingBox())!;
    expect(navBox.y).toBeLessThanOrEqual(1);
    expect(navBox.height).toBeGreaterThanOrEqual(WIDE.height - 1);

    // Left rail: clear of the status bar, side cutout and gesture bar.
    const navPadding = await nav.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        top: parseFloat(style.paddingTop),
        bottom: parseFloat(style.paddingBottom),
        left: parseFloat(style.paddingLeft),
      };
    });
    expect(navPadding.top).toBeGreaterThanOrEqual(32);
    expect(navPadding.bottom).toBeGreaterThanOrEqual(28);
    expect(navPadding.left).toBeGreaterThanOrEqual(16);

    // The reader picture sits at the top of the rail, below the status bar.
    const trigger = (await page.locator('[data-trophies-trigger]').boundingBox())!;
    expect(trigger.y).toBeGreaterThanOrEqual(32);
    expect(trigger.y + trigger.height).toBeLessThanOrEqual(navBox.height);

    const firstTab = (await nav
      .locator('.tabbar__button')
      .first()
      .boundingBox())!;
    const lastTab = (await nav.locator('.tabbar__button').last().boundingBox())!;
    expect(firstTab.y).toBeGreaterThanOrEqual(navBox.y + 32);
    expect(lastTab.y + lastTab.height).toBeLessThanOrEqual(
      navBox.y + navBox.height - 28,
    );

    // No dead space: Explore uses at least 85% of the screen width and the page
    // never scrolls sideways.
    expect(contentBox.width / WIDE.width).toBeGreaterThanOrEqual(0.85);
    // The sheet itself is edge-to-edge, while the controls inside it keep
    // clear of the right safe area.
    const shelfBox = (await page.locator('[data-explore-shelf]').boundingBox())!;
    expect(shelfBox.x + shelfBox.width).toBeLessThanOrEqual(WIDE.width);
    const searchButton = (await page.locator('[data-search-open]').boundingBox())!;
    expect(searchButton.x + searchButton.width).toBeLessThanOrEqual(
      WIDE.width - 16,
    );
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);

    // Home shows one tile per open shelf plus the All stories row.
    await expect(page.locator('.shelf-tiles .shelf-cat')).toHaveCount(
      EXPLORE_CATEGORIES.length,
    );
    await expect(page.locator('.shelf-rows [data-category="all"]')).toHaveCount(
      1,
    );

    // A 1280px column on All stories fits three story cards side by side, not two.
    await openAllStories(page);
    const columns = await page
      .locator('.shelf__grid')
      .evaluate((node) => {
        const value = getComputedStyle(node).gridTemplateColumns;
        return value.split(' ').filter(Boolean).length;
      });
    expect(columns).toBeGreaterThanOrEqual(3);
  });

  test('Explore and a shelf page keep words, buttons and cards clear of the side cutouts', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('.shelf-tile').first()).toBeVisible();
    await applyInsetSimulation(page);
    const outside = (selector: string) =>
      page.evaluate(
        ({ root, right }) => {
          const rail = document
            .querySelector('.tabbar')!
            .getBoundingClientRect().right;
          const items = [
            ...document.querySelector(root)!.querySelectorAll(
              'h1, h2, h3, p, button',
            ),
          ]
            // A row that scrolls sideways may wait past the edge.
            .filter((node) => !node.closest('.shelf-scroll-wrap'))
            .map((node) => ({ node, box: node.getBoundingClientRect() }))
            .filter(({ box }) => box.width > 1 && box.height > 1);
          if (items.length < 6) return ['too few items found'];
          return items
            .filter(({ box }) => box.left < rail || box.right > right)
            .map(({ node, box }) => `${node.className} ${box.left} ${box.right}`);
        },
        { root: selector, right: WIDE.width - 16 },
      );
    expect(await outside('[data-explore-shelf]')).toEqual([]);
    await pickShelf(page, 'space');
    expect(await outside('[data-shelf-page]')).toEqual([]);
  });

  test('T-NEW16: opens a two-pane story on wide screens and Back closes it', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const whale = STARTER_ARTICLES.find(
      (article) => article.id === 'blue-whale',
    )!;

    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();

    const dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('data-modal-variant', 'page');

    // T-NEW21c: the story fills the content area beside the full-height rail
    // and starts at the very top (no centered 920px sheet).
    await expect(page.locator('.app-shell > header')).toHaveCount(0);
    const railBox = (await page.locator('.tabbar').boundingBox())!;
    const sheet = (await dialog.boundingBox())!;
    expect(sheet.x).toBeGreaterThanOrEqual(railBox.x + railBox.width - 1);
    expect(sheet.x).toBeLessThanOrEqual(railBox.x + railBox.width + 1);
    expect(sheet.width).toBeGreaterThanOrEqual(WIDE.width - 148 - 1);
    expect(sheet.y).toBeLessThanOrEqual(1);
    expect(sheet.y + sheet.height).toBeGreaterThanOrEqual(WIDE.height - 1);
    // T-NEW16: the left pane has Today's Discovery width, stays put, and holds
    // the cropped photo with Back and the heart on it, then the title/hook.
    const head = dialog.locator('.reader__head');
    const headBox = (await head.boundingBox())!;
    const contentWidth = WIDE.width - 148;
    const expectedLeftWidth = Math.min(392, Math.max(320, contentWidth * 0.36));
    expect(Math.abs(headBox.width - expectedLeftWidth)).toBeLessThanOrEqual(2);
    expect(headBox.x).toBeGreaterThanOrEqual(railBox.x + railBox.width - 1);
    expect(headBox.height).toBeGreaterThanOrEqual(WIDE.height - 1);
    const hero = dialog.locator('[data-reader-photo="blue-whale"]');
    const heroInfo = await hero.evaluate((node) => {
      const img = node as HTMLImageElement;
      const box = img.getBoundingClientRect();
      return {
        width: box.width,
        height: box.height,
        x: box.x,
        y: box.y,
        fitted: getComputedStyle(img).objectFit,
        position: getComputedStyle(img).objectPosition,
      };
    });
    expect(heroInfo.fitted).toBe('cover');
    expect(Math.abs(heroInfo.width - headBox.width)).toBeLessThanOrEqual(1);
    expect(heroInfo.height).toBeGreaterThan(120);
    // Hero photo keeps animal heads in frame instead of cropping at the eyes.
    expect(heroInfo.position.startsWith('65% 60%')).toBe(true);
    const backBox = (await dialog.locator('[data-reader-back]').boundingBox())!;
    const heartBox = (await dialog
      .locator('[data-reader-favorite]')
      .boundingBox())!;
    expect(backBox.width).toBeGreaterThanOrEqual(56);
    expect(heartBox.width).toBeGreaterThanOrEqual(56);
    expect(backBox.y).toBeGreaterThanOrEqual(headBox.y - 1);
    expect(backBox.y + backBox.height).toBeLessThanOrEqual(
      heroInfo.y + heroInfo.height + 1,
    );
    expect(heartBox.y).toBeGreaterThanOrEqual(headBox.y - 1);
    expect(heartBox.y + heartBox.height).toBeLessThanOrEqual(
      heroInfo.y + heroInfo.height + 1,
    );
    const titleColor = await dialog
      .locator('#article-reader-title')
      .evaluate((node) => getComputedStyle(node).color);
    expect(normalizeCssColor(titleColor)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
    );
    await expect(dialog.locator('[data-modal-bar]')).toBeHidden();
    // Only the right pane scrolls, and the story bar sits at its bottom.
    const sheetPane = dialog.locator('.reader__sheet');
    const paneBox = (await sheetPane.boundingBox())!;
    expect(paneBox.x).toBeGreaterThanOrEqual(headBox.x + headBox.width - 1);
    const bodyScroll = await sheetPane.evaluate((node) => {
      const before = node.scrollTop;
      node.scrollTop = 300;
      const after = node.scrollTop;
      const body = node.closest('[data-modal-body]') as HTMLElement;
      const bodyScroll = body.scrollTop;
      node.scrollTop = 0;
      return { before, after, bodyScroll };
    });
    expect(bodyScroll.after).toBeGreaterThan(bodyScroll.before);
    expect(bodyScroll.bodyScroll).toBe(0);
    const storyBarBox = (await dialog.locator('.story-bar').boundingBox())!;
    expect(storyBarBox.x).toBeGreaterThan(headBox.x + headBox.width);
    expect(storyBarBox.y + storyBarBox.height).toBeLessThanOrEqual(
      WIDE.height - 1,
    );

    await page.goBack();
    await expect(dialog).toHaveCount(0);
    await expect(shelf).toBeVisible();
  });

  test('passes WCAG 2.x AA checks at 1280x800', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    const { violations } = await new AxeBuilder({ page })
      .withTags([
        'wcag2a',
        'wcag2aa',
        'wcag21a',
        'wcag21aa',
        'wcag22a',
        'wcag22aa',
        'best-practice',
      ])
      .analyze();
    expect(
      violations,
      violations
        .map((violation) => `${violation.id} x${violation.nodes.length}`)
        .join(', '),
    ).toEqual([]);
  });
});

/** The owner's tablet, both ways up, with Android's clock and button strips. */
for (const size of [
  { label: 'sideways', width: 1500, height: 940 },
  { label: 'upright', width: 950, height: 1500 },
]) {
  test.describe(`a real tablet ${size.label}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await seedKidMode(page);
      await page.goto('/');
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
      await page.addStyleTag({
        content:
          ':root { --safe-area-inset-top: 32px; --safe-area-inset-bottom: 64px; }',
      });
    });

    test('a badge card stays above the Android buttons', async ({ page }) => {
      await page.evaluate(() => {
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(['blue-whale']),
        );
      });
      await page.reload();
      await page.addStyleTag({
        content: ':root { --safe-area-inset-bottom: 64px; }',
      });
      const card = page.locator('[data-badge-celebration]');
      await expect(card).toBeVisible();
      await expect
        .poll(async () => {
          const box = (await card.boundingBox())!;
          return Math.round(box.y + box.height);
        })
        .toBeLessThanOrEqual(size.height - 64 - 20);
    });

    test('a story keeps its words clear of the clock and the Android buttons', async ({
      page,
    }) => {
      await pickShelf(page, 'animals');
      await page.locator('[data-article-open="blue-whale"]').first().click();
      const reader = page.locator('.reader-page');
      const hook = reader.locator('.reader__head-copy .reader__hook');
      await expect(hook).toBeVisible();
      const hookBox = (await hook.boundingBox())!;
      expect(hookBox.y + hookBox.height).toBeLessThanOrEqual(size.height - 64);

      // Keep exploring: every name and shelf tag fits inside its card.
      const next = reader.locator('.reader__next-list > li');
      await next.last().scrollIntoViewIfNeeded();
      const cut = await next.evaluateAll((cards) =>
        cards.flatMap((card) => {
          const edge = card.getBoundingClientRect().right;
          return [...card.querySelectorAll('span, h3, p')]
            .filter((node) => {
              if (!node.textContent?.trim()) return false;
              const range = document.createRange();
              range.selectNodeContents(node);
              return range.getBoundingClientRect().right > edge - 4;
            })
            .map((node) => node.textContent);
        }),
      );
      expect(cut).toEqual([]);
      const tops = await next.evaluateAll((cards) =>
        cards.map((card) => Math.round(card.getBoundingClientRect().top)),
      );
      expect(new Set(tops).size).toBe(size.width >= 1100 ? 1 : 2);

      // Scrolled words stop under the clock strip: it covers them.
      const covered = await reader.locator('.reader__sheet').evaluate((sheet) => {
        const strip = getComputedStyle(sheet, '::before');
        return {
          height: strip.height,
          left: parseFloat(strip.left),
          edge: sheet.getBoundingClientRect().left,
          position: strip.position,
          color: strip.backgroundColor === getComputedStyle(sheet).backgroundColor,
        };
      });
      expect(covered.height).toBe('32px');
      expect(covered.position).toBe('fixed');
      expect(covered.color).toBe(true);
      expect(Math.abs(covered.left - covered.edge)).toBeLessThanOrEqual(2);
    });

    test('a story sheet stops above the floating bar so no words hide behind it', async ({
      page,
    }) => {
      await pickShelf(page, 'animals');
      await page.locator('[data-article-open="blue-whale"]').first().click();
      const reader = page.locator('.reader-page');
      const sheet = reader.locator('.reader__sheet');
      await expect(sheet).toBeVisible();
      await expect(reader.locator('[data-reader-body]')).toBeVisible();
      const sheetBox = (await sheet.boundingBox())!;
      const barBox = (await reader.locator('.story-bar').boundingBox())!;
      // T-PICTURES: the scrolling sheet ends above the fixed bar, so a
      // heading like "A huge dip" can never be cut off behind it.
      expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(barBox.y - 1);
      expect(barBox.y + barBox.height).toBeLessThanOrEqual(size.height - 64 + 1);
      await sheet.evaluate((node) => {
        node.scrollTop = node.scrollHeight;
      });
      expect(await sheet.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    });

    test('the big photo is never a thin slice on Explore, a story and Top 10', async ({
      page,
    }) => {
      const upright = size.height > size.width;
      const check = async (photo: string, below: string) => {
        const box = (await page.locator(photo).first().boundingBox())!;
        const rest = (await page.locator(below).first().boundingBox())!;
        if (upright) {
          expect(box.width, photo).toBeGreaterThan(box.height * 1.3);
          expect(box.width, photo).toBeGreaterThanOrEqual(size.width - 150);
          expect(box.y, photo).toBeGreaterThanOrEqual(32);
          expect(rest.y, below).toBeGreaterThanOrEqual(box.y + box.height - 1);
          expect(rest.x, below).toBeLessThanOrEqual(box.x + 1);
        } else {
          expect(rest.x, below).toBeGreaterThanOrEqual(box.x + box.width - 1);
        }
      };
      await check('[data-discovery-hero]', '[data-explore-shelf]');
      // A new reader's short page is still white down to the bottom.
      const shelf = (await page.locator('[data-explore-shelf]').boundingBox())!;
      expect(shelf.y + shelf.height).toBeGreaterThanOrEqual(size.height - 1);

      await pickShelf(page, 'animals');
      await page.locator('[data-article-open="blue-whale"]').first().click();
      await check('.reader__hero', '.reader__sheet');
      await page.goBack();
      await expect(page.locator('.reader-page')).toHaveCount(0);

      await page
        .locator('.tabbar')
        .getByRole('button', { name: copy.tabs.top10.label })
        .click();
      await expect(page.locator('.top10__side')).toBeVisible();
      await check('.top10-card--tablet-hero', '.top10__side');
    });

    test('Search fills the whole page and Notebook buttons hold their words', async ({
      page,
    }) => {
      await page.locator('[data-search-open]').first().click();
      const search = (await page.locator('.search-page').boundingBox())!;
      expect(search.y + search.height).toBeGreaterThanOrEqual(size.height - 1);
      await page
        .locator('.tabbar')
        .getByRole('button', { name: copy.tabs.notebook.label })
        .click();
      const actions = page.locator('.notebook__action');
      await expect(actions.first()).toBeVisible();
      const gaps = await actions.evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(node.querySelector('span') ?? node);
          const words = range.getBoundingClientRect();
          return Math.min(words.left - box.left, box.right - words.right);
        }),
      );
      for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(8);
    });
  });
}
