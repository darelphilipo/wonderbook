import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { EXPLORE_CATEGORIES, STARTER_ARTICLES } from '../src/content/explore';
import { copy, openAllStories, pickShelf, seedKidMode } from './helpers';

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

  test('keeps header, rail and content clear of safe areas and fills the width', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await applyInsetSimulation(page);

    const topbar = page.locator('.topbar');
    const wordmark = page.locator('.wordmark');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const content = page.locator('.content');

    const barBox = (await topbar.boundingBox())!;
    const markBox = (await wordmark.boundingBox())!;
    const navBox = (await nav.boundingBox())!;
    const contentBox = (await content.boundingBox())!;

    // Header spans the full tablet width and sits above the left rail.
    expect(barBox.x).toBeLessThanOrEqual(1);
    expect(barBox.width).toBeGreaterThanOrEqual(WIDE.width - 1);
    expect(navBox.y).toBeGreaterThanOrEqual(barBox.y + barBox.height - 1);

    // Status bar: the header pads its own height and its wordmark sits below it.
    const barPadding = await topbar.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        top: parseFloat(style.paddingTop),
        left: parseFloat(style.paddingLeft),
      };
    });
    expect(barPadding.top).toBeGreaterThanOrEqual(32);
    expect(barPadding.left).toBeGreaterThanOrEqual(16);
    expect(markBox.y).toBeGreaterThanOrEqual(barBox.y + 32);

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
    const shelfRow = (await page
      .locator('[data-explore-shelf] .shelf__search-row')
      .boundingBox())!;
    expect(shelfRow.x + shelfRow.width).toBeLessThanOrEqual(WIDE.width - 16);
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

  test('opens a wide full-page story with uncropped heads and Back closes it', async ({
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

    // T-READER1a: the story fills the content area beside the rail below the
    // header (no centered 920px sheet).
    const topbarBox = (await page.locator('.topbar').boundingBox())!;
    const railBox = (await page.locator('.tabbar').boundingBox())!;
    const sheet = (await dialog.boundingBox())!;
    expect(sheet.x).toBeGreaterThanOrEqual(railBox.x + railBox.width - 1);
    expect(sheet.x).toBeLessThanOrEqual(railBox.x + railBox.width + 1);
    expect(sheet.width).toBeGreaterThanOrEqual(WIDE.width - 148 - 1);
    expect(sheet.y).toBeGreaterThanOrEqual(
      topbarBox.y + topbarBox.height - 1,
    );
    expect(sheet.y).toBeLessThanOrEqual(topbarBox.y + topbarBox.height + 1);
    expect(sheet.y + sheet.height).toBeGreaterThanOrEqual(WIDE.height - 1);
    // T-POLISH12: the hero hugs a 3:2 shape capped at 45% of the screen
    // height and shows the whole photo (no crop) instead of stretching wide.
    const heroInfo = await page
      .locator('[data-reader-photo="blue-whale"]')
      .evaluate((node) => {
        const img = node as HTMLImageElement;
        const box = img.getBoundingClientRect();
        const frame = img.closest('.reader__hero')!.getBoundingClientRect();
        return {
          width: box.width,
          height: box.height,
          center: box.x + box.width / 2,
          frameCenter: frame.x + frame.width / 2,
          naturalRatio: img.naturalWidth / img.naturalHeight,
          shownRatio: box.width / box.height,
          fitted: getComputedStyle(img).objectFit,
          viewportHeight: window.innerHeight,
        };
      });
    expect(heroInfo.fitted).toBe('contain');
    expect(
      Math.abs(heroInfo.shownRatio - heroInfo.naturalRatio) /
        heroInfo.naturalRatio,
    ).toBeLessThanOrEqual(0.02);
    expect(heroInfo.height).toBeLessThanOrEqual(
      heroInfo.viewportHeight * 0.45 + 1,
    );
    expect(heroInfo.width).toBeLessThanOrEqual(
      heroInfo.viewportHeight * 0.45 * 1.5 + 2,
    );
    expect(Math.abs(heroInfo.center - heroInfo.frameCenter)).toBeLessThanOrEqual(
      1,
    );

    // Hero photo keeps animal heads in frame instead of cropping at the eyes.
    const position = await page
      .locator('[data-reader-photo="blue-whale"]')
      .evaluate((node) => getComputedStyle(node).objectPosition);
    expect(position.startsWith('65% 60%')).toBe(true);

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
