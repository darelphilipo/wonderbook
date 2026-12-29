import { expect, test, type Page } from '@playwright/test';
import {
  SETUP_KEY,
  barsAreQuiet,
  computedToken,
  contrastRatio,
  copy,
  normalizeCssColor,
  seedKidMode,
} from './helpers';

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
  }, testInfo) => {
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

    const phone = testInfo.project.name === 'phone';
    const topBar = '.phone-top-strip';
    // The Sound Lab list arrives late and makes the page longer.
    await page.locator('.tabbar [data-tab="sounds"]').click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await redrawsDuring(page, topBar, async () => release());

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
      // T-NEW21c/T-NEW23a: Explore and phone Top 10 have no top strip
      // (the photo owns the top); tablet Top 10 still has its pale strip.
      if (tab !== 'explore' && !(phone && tab === 'top10')) {
        await redrawsDuring(page, topBar, scrollPage);
      }
      await redrawsDuring(page, '.tabbar', scrollPage);
    }

    // A story scrolls in its own box; both the Back bar and the bottom story
    // bar redraw too.
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    await expect(page.locator('[data-modal-body]')).toBeVisible();
    const storyPane = phone ? '[data-modal-body]' : '.reader__sheet';
    const scrollStory = () =>
      page.locator(storyPane).evaluate((pane) => {
        pane.scrollTop = pane.scrollTop > 0 ? 0 : 200;
      });
    if (phone) {
      await redrawsDuring(page, '[data-modal-bar]', scrollStory);
    }
    await redrawsDuring(page, '.story-bar', scrollStory);
    await expect(page.locator('.story-bar')).toHaveAttribute('data-repaint');
  });

  test('picked tab sits on a yellow pill in the flat card bar on both sizes', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    const phone = testInfo.project.name === 'phone';
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await barsAreQuiet(page);
    await expect(nav).toHaveAttribute('data-repaint', 'a');
    const surfaceCard = await computedToken(page, '--surface-card');
    const gold = await computedToken(page, '--accent-gold');
    const ink = await computedToken(page, '--ink-primary');
    const onGold = await computedToken(page, '--ink-on-gold');

    const bar = await nav.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        background: style.backgroundColor,
        shadow: style.boxShadow,
        borderTop: style.borderTopWidth,
        borderRight: style.borderRightWidth,
        position: style.position,
      };
    });
    expect(normalizeCssColor(bar.background)).toBe(
      normalizeCssColor(surfaceCard),
    );
    expect(bar.shadow).toBe('none');
    if (phone) {
      expect(bar.borderTop).toBe('1px');
      expect(bar.position).toBe('fixed');
      expect((await nav.boundingBox())!.height).toBeLessThanOrEqual(72);
    } else {
      expect(bar.borderRight).toBe('1px');
      expect(bar.position).toBe('sticky');
      const navBox = await nav.boundingBox();
      expect(navBox!.width).toBeGreaterThanOrEqual(147);
      expect(navBox!.width).toBeLessThanOrEqual(149);
    }

    const pillSize = phone
      ? { width: 64, height: 34 }
      : { width: 68, height: 44 };
    for (const button of await nav.locator('.tabbar__button').all()) {
      const buttonBox = await button.boundingBox();
      expect(buttonBox!.width).toBeGreaterThanOrEqual(56);
      expect(buttonBox!.height).toBeGreaterThanOrEqual(56);
      const isActive = await button.evaluate((node) =>
        node.classList.contains('is-active'),
      );
      const pill = button.locator('.tabbar__pill');
      const pillBox = await pill.boundingBox();
      expect(Math.round(pillBox!.width)).toBe(pillSize.width);
      expect(Math.round(pillBox!.height)).toBe(pillSize.height);
      expect(pillBox!.x).toBeGreaterThanOrEqual(buttonBox!.x - 1);
      expect(pillBox!.x + pillBox!.width).toBeLessThanOrEqual(
        buttonBox!.x + buttonBox!.width + 1,
      );
      const pillStyle = await pill.evaluate((node) => {
        const style = getComputedStyle(node);
        const svg = node.querySelector('svg');
        return {
          background: style.backgroundColor,
          color: style.color,
          shadow: style.boxShadow,
          weight: node.getAttribute('data-weight'),
          svgFilter: svg ? getComputedStyle(svg).filter : '',
        };
      });
      expect(pillStyle.shadow).toBe('none');
      expect(pillStyle.svgFilter).toBe('none');
      const label = button.locator('.tabbar__label');
      const labelStyle = await label.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          color: style.color,
          weight: Number.parseInt(style.fontWeight, 10),
        };
      });
      expect(normalizeCssColor(labelStyle.color)).toBe(
        normalizeCssColor(ink),
      );
      if (isActive) {
        expect(pillStyle.weight).toBe('fill');
        expect(normalizeCssColor(pillStyle.background)).toBe(
          normalizeCssColor(gold),
        );
        expect(normalizeCssColor(pillStyle.color)).toBe(
          normalizeCssColor(onGold),
        );
        expect(labelStyle.weight).toBeGreaterThanOrEqual(700);
      } else {
        expect(pillStyle.weight).toBe('bold');
        expect(pillStyle.background).toBe('rgba(0, 0, 0, 0)');
        expect(normalizeCssColor(pillStyle.color)).toBe(
          normalizeCssColor(ink),
        );
      }
    }

    await nav.getByRole('button', { name: copy.tabs.sounds.label }).click();
    const active = nav.locator('.tabbar__button.is-active');
    await expect(active).toHaveCount(1);
    await expect(active).toHaveAttribute('data-tab', 'sounds');
    await expect(active.locator('.tabbar__pill')).toHaveAttribute(
      'data-weight',
      'fill',
    );
  });

  test('tab pills grow in 200ms with motion on and never move the bar', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    const readAnimation = (selector: string) =>
      page.locator(selector).evaluate((node) => {
        const style = getComputedStyle(node);
        const bar = document.querySelector('.tabbar')!;
        return {
          name: style.animationName,
          duration: parseFloat(style.animationDuration),
          barName: getComputedStyle(bar).animationName,
          barTransform: getComputedStyle(bar).transform,
        };
      });
    const first = await readAnimation(
      '.tabbar__button.is-active .tabbar__pill',
    );
    expect(first.name).toBe('tabbar-pill-grow');
    expect(first.duration).toBeCloseTo(0.2, 5);
    expect(first.barName).toBe('none');
    expect(first.barTransform).toBe('none');

    await page.locator('.tabbar [data-tab="sounds"]').click();
    await expect(page.locator('.tabbar__button.is-active')).toHaveAttribute(
      'data-tab',
      'sounds',
    );
    const second = await readAnimation(
      '.tabbar__button.is-active .tabbar__pill',
    );
    expect(second.name).toBe('tabbar-pill-grow');
    expect(second.duration).toBeCloseTo(0.2, 5);
    expect(second.barName).toBe('none');
    expect(second.barTransform).toBe('none');
  });

  test('picked tab pill stays still under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const readStill = () =>
      page
        .locator('.tabbar__button.is-active .tabbar__pill')
        .evaluate((node) => {
          const style = getComputedStyle(node);
          return {
            name: style.animationName,
            transform: style.transform,
            running: node.getAnimations().length,
            barRunning: document.querySelector('.tabbar')!.getAnimations()
              .length,
          };
        });
    const first = await readStill();
    expect(first.name).toBe('none');
    expect(first.transform).toBe('none');
    expect(first.running).toBe(0);
    expect(first.barRunning).toBe(0);

    await page.locator('.tabbar [data-tab="notebook"]').click();
    await expect(page.locator('.tabbar__button.is-active')).toHaveAttribute(
      'data-tab',
      'notebook',
    );
    const second = await readStill();
    expect(second.name).toBe('none');
    expect(second.transform).toBe('none');
    expect(second.running).toBe(0);
    expect(second.barRunning).toBe(0);
  });

  test('tab bar labels and icons clear contrast in both looks', async ({
    page,
  }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await barsAreQuiet(page);
    await expect(nav).toHaveAttribute('data-repaint', 'a');
    for (const theme of ['day', 'space'] as const) {
      if (theme === 'space') {
        await page.evaluate(() =>
          document.documentElement.setAttribute('data-theme', 'space'),
        );
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          'space',
        );
      } else {
        await expect(page.locator('html')).not.toHaveAttribute(
          'data-theme',
          /.*/,
        );
      }
      const surfaceCard = await computedToken(page, '--surface-card');
      const gold = await computedToken(page, '--accent-gold');
      const ink = await computedToken(page, '--ink-primary');
      const onGold = await computedToken(page, '--ink-on-gold');
      const colors = await page.evaluate(() => {
        const nav = document.querySelector('.tabbar')!;
        const active = nav.querySelector('.tabbar__button.is-active')!;
        const incoming = nav.querySelector(
          '.tabbar__button:not(.is-active)',
        )!;
        return {
          bar: getComputedStyle(nav).backgroundColor,
          activePill: getComputedStyle(
            active.querySelector('.tabbar__pill')!,
          ).backgroundColor,
          activeIcon: getComputedStyle(
            active.querySelector('.tabbar__pill')!,
          ).color,
          activeLabel: getComputedStyle(
            active.querySelector('.tabbar__label')!,
          ).color,
          inactivePill: getComputedStyle(
            incoming.querySelector('.tabbar__pill')!,
          ).backgroundColor,
          inactiveIcon: getComputedStyle(
            incoming.querySelector('.tabbar__pill')!,
          ).color,
          inactiveLabel: getComputedStyle(
            incoming.querySelector('.tabbar__label')!,
          ).color,
        };
      });
      expect(normalizeCssColor(colors.bar)).toBe(
        normalizeCssColor(surfaceCard),
      );
      expect(normalizeCssColor(colors.activePill)).toBe(
        normalizeCssColor(gold),
      );
      expect(normalizeCssColor(colors.activeIcon)).toBe(
        normalizeCssColor(onGold),
      );
      expect(normalizeCssColor(colors.inactivePill)).toBe('rgb(0, 0, 0)');
      expect(normalizeCssColor(colors.inactiveIcon)).toBe(
        normalizeCssColor(ink),
      );
      expect(normalizeCssColor(colors.activeLabel)).toBe(
        normalizeCssColor(ink),
      );
      expect(normalizeCssColor(colors.inactiveLabel)).toBe(
        normalizeCssColor(ink),
      );
      expect(
        contrastRatio(colors.activeLabel, colors.bar),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(colors.inactiveLabel, colors.bar),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(colors.activeIcon, colors.activePill),
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrastRatio(colors.inactiveIcon, colors.bar),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('tab pills and labels fit at 360x740 with Extra large text', async ({
    page,
  }) => {
    test.skip(test.info().project.name !== 'phone', 'sets its own size');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript((key) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
    }, SETUP_KEY);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    for (const button of await nav.locator('.tabbar__button').all()) {
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(360.5);
      const pill = button.locator('.tabbar__pill');
      const pillBox = await pill.boundingBox();
      expect(pillBox).not.toBeNull();
      expect(pillBox!.width).toBeCloseTo(64, 0);
      expect(pillBox!.height).toBeCloseTo(34, 0);
      expect(pillBox!.x).toBeGreaterThanOrEqual(box!.x - 1);
      expect(pillBox!.x + pillBox!.width).toBeLessThanOrEqual(
        box!.x + box!.width + 1,
      );
      const label = button.locator('.tabbar__label');
      const metrics = await label.evaluate((node) => {
        const style = getComputedStyle(node);
        const range = document.createRange();
        range.selectNodeContents(node);
        return {
          fontSize: parseFloat(style.fontSize),
          lines: range.getClientRects().length,
          left: node.getBoundingClientRect().left,
          right: node.getBoundingClientRect().right,
        };
      });
      expect(metrics.fontSize).toBeGreaterThanOrEqual(14);
      expect(metrics.lines).toBe(1);
      expect(metrics.left).toBeGreaterThanOrEqual(box!.x - 1);
      expect(metrics.right).toBeLessThanOrEqual(box!.x + box!.width + 1);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });
});
