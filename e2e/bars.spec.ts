import { expect, test, type Page } from '@playwright/test';
import { barsAreQuiet, copy, seedKidMode } from './helpers';

/** Counts redraws of one bar while something happens on the page. */
async function redrawsDuring(
  page: Page,
  bar: string,
  act: () => Promise<unknown>,
): Promise<void> {
  await barsAreQuiet(page);
  await page.locator(bar).evaluate((node) => {
    const seen = window as unknown as { __flips: number };
    seen.__flips = 0;
    new MutationObserver((list) => {
      seen.__flips += list.length;
    }).observe(node, {
      attributes: true,
      attributeFilter: ['data-repaint'],
    });
  });
  await act();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __flips: number }).__flips),
    )
    .toBeGreaterThanOrEqual(2);
  await barsAreQuiet(page);
  await expect(page.locator(bar)).toHaveAttribute('data-repaint', 'a');
}

test.describe('Fixed bars stay painted', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('bars redraw after scrolling on every tab, after a late list and inside a story', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/media/sounds/sounds.json*', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/');
    const scrollPage = () =>
      page.evaluate(() => window.scrollBy(0, window.scrollY > 0 ? -60 : 60));

    // The Sound Lab list arrives late and makes the page longer.
    await page.locator('.tabbar [data-tab="sounds"]').click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await redrawsDuring(page, '.topbar', async () => release());

    for (const tab of ['sounds', 'top10', 'notebook', 'explore']) {
      await page.locator(`.tabbar [data-tab="${tab}"]`).click();
      await expect(page.locator(`.tabbar [data-tab="${tab}"]`)).toHaveAttribute(
        'aria-current',
        'page',
      );
      await barsAreQuiet(page);
      const canScroll = await page.evaluate(
        () => document.documentElement.scrollHeight > window.innerHeight + 60,
      );
      if (!canScroll) continue;
      await redrawsDuring(page, '.topbar', scrollPage);
      await redrawsDuring(page, '.tabbar', scrollPage);
    }

    // A story scrolls in its own box, and its Back bar redraws too.
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    await expect(page.locator('[data-modal-body]')).toBeVisible();
    await redrawsDuring(page, '[data-modal-bar]', () =>
      page.locator('[data-modal-body]').evaluate((body) => {
        body.scrollTop = 200;
      }),
    );
  });
});
