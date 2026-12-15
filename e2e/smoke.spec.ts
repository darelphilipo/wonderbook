import { expect, test } from '@playwright/test';
import en from '../src/i18n/en.json' with { type: 'json' };
import type { Copy } from '../src/i18n';
import { TEXT_SIZES } from '../src/storage/preferences';
import { TAB_IDS } from '../src/tabs';

const copy: Copy = en;

const PHONE = { width: 390, height: 844 };
const TABLET = { width: 1024, height: 768 };
const SETUP_KEY = 'wonderbook.preferences.v1';

test.describe('WonderBook app shell', () => {
  test.beforeEach(async ({ page }) => {
    // Existing shell tests start in Kid Mode; the setup spec opts out with ?setup=1.
    await page.addInitScript((key) => {
      if (!window.location.search.includes('setup=1')) {
        window.localStorage.setItem(
          key,
          JSON.stringify({ readingLevel: 'explorer', setupComplete: true }),
        );
      }
    }, SETUP_KEY);
  });

  test('shows the four kid tabs and switches sections', async ({ page }) => {
    await page.goto('/');

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await expect(nav).toBeVisible();

    for (const tabId of TAB_IDS) {
      await expect(
        nav.getByRole('button', { name: copy.tabs[tabId].label }),
      ).toBeVisible();
    }

    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();

    await nav.getByRole('button', { name: copy.tabs.sounds.label }).click();

    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.sounds.title }),
    ).toBeVisible();
    await expect(
      nav.getByRole('button', { name: copy.tabs.sounds.label }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toHaveCount(0);
  });

  test('first launch lets a grown-up pick a reading level, then hands to kid', async ({
    page,
  }, testInfo) => {
    await page.goto('/?setup=1');

    const setup = page.locator('[data-parent-setup]');
    await expect(setup).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.setup.title }),
    ).toBeVisible();
    // No Kid Mode chrome leaks onto the grown-up setup screen.
    await expect(
      page.getByRole('navigation', { name: copy.tabs.label }),
    ).toHaveCount(0);
    await expect(page.getByText(copy.setup.trust)).toBeVisible();

    const cta = page.getByRole('button', { name: copy.setup.cta });
    const ctaBox = await cta.boundingBox();
    expect(ctaBox).not.toBeNull();
    expect(ctaBox!.height).toBeGreaterThanOrEqual(56);

    const explorer = page.locator('.setup__level[data-level="explorer"]');
    const scholar = page.locator('.setup__level[data-level="scholar"]');
    const explorerBox = await explorer.boundingBox();
    const scholarBox = await scholar.boundingBox();
    expect(explorerBox).not.toBeNull();
    expect(scholarBox).not.toBeNull();

    if (testInfo.project.name === 'tablet') {
      // Tablet lays the two reading levels side by side in the wide card.
      expect(Math.abs(scholarBox!.y - explorerBox!.y)).toBeLessThan(4);
      expect(scholarBox!.x).toBeGreaterThanOrEqual(
        explorerBox!.x + explorerBox!.width,
      );
    } else {
      // Phone stacks them in a single readable column.
      expect(scholarBox!.y).toBeGreaterThanOrEqual(
        explorerBox!.y + explorerBox!.height,
      );
    }

    await scholar.click();
    await expect(
      page.getByRole('radio', {
        name: new RegExp(copy.setup.levels.scholar.label),
      }),
    ).toBeChecked();

    await cta.click();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: copy.tabs.label }),
    ).toBeVisible();
    await expect(setup).toHaveCount(0);

    // The grown-up's choice is remembered for the next cold start.
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    await expect(setup).toHaveCount(0);

    const stored = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      SETUP_KEY,
    );
    expect(JSON.parse(stored ?? '{}')).toEqual({
      readingLevel: 'scholar',
      textSize: 'regular',
      setupComplete: true,
    });
  });

  test('grown-ups can pick a bigger text size that scales kid mode', async ({
    page,
  }) => {
    await page.goto('/?setup=1');

    await expect(page.locator('.setup__size')).toHaveCount(TEXT_SIZES.length);

    // Every size choice is a 56px+ touch target.
    for (const size of TEXT_SIZES) {
      const box = await page
        .locator(`.setup__size[data-size="${size}"]`)
        .boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // The three choices share one row on phone and tablet alike.
    const regularBox = await page
      .locator('.setup__size[data-size="regular"]')
      .boundingBox();
    const xlargeBox = await page
      .locator('.setup__size[data-size="xlarge"]')
      .boundingBox();
    expect(Math.abs(xlargeBox!.y - regularBox!.y)).toBeLessThan(4);
    expect(xlargeBox!.x).toBeGreaterThanOrEqual(
      regularBox!.x + regularBox!.width,
    );

    const titleFontSize = () =>
      page
        .locator('.setup__title')
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    const regularTitleSize = await titleFontSize();

    await page.locator('.setup__size[data-size="xlarge"]').click();
    await expect(
      page.getByRole('radio', { name: copy.setup.textSizes.xlarge }),
    ).toBeChecked();

    // Live preview scales the card before the hand-off.
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    expect(await titleFontSize()).toBeGreaterThan(regularTitleSize);

    await page.getByRole('button', { name: copy.setup.cta }).click();
    await expect(
      page.getByRole('navigation', { name: copy.tabs.label }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    // Kid Mode body copy is measurably larger than the 17px baseline.
    const bodyFontSize = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.body).fontSize),
    );
    expect(bodyFontSize).toBeGreaterThan(20);

    // The choice survives a cold start.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    const stored = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      SETUP_KEY,
    );
    expect(JSON.parse(stored ?? '{}')).toMatchObject({
      textSize: 'xlarge',
      setupComplete: true,
    });
  });

  test('leads Explore with a framed real-photo discovery and no parent marketing', async ({
    page,
  }) => {
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();

    const photo = hero.getByRole('img', { name: copy.discovery.photoAlt });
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
    await expect(nav.locator('.wb-medallion')).toHaveCount(TAB_IDS.length);
    await expect(
      page.locator('.wb-hero-frame'),
    ).toBeVisible();

    for (const phrase of [
      '100% offline',
      'Offline field guide',
      'No ads',
      'Shelf being stocked',
    ]) {
      await expect(page.getByText(phrase, { exact: false })).toHaveCount(0);
    }
  });

  test('reads the discovery story and closes it with Android Back', async ({
    page,
  }) => {
    await page.goto('/');

    const dialog = page.getByRole('dialog', {
      name: copy.discovery.storyTitle,
    });
    const trigger = page.getByRole('button', { name: copy.discovery.cta });

    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(copy.discovery.facts[0])).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: copy.discovery.close }).click();
    await expect(dialog).toBeHidden();
  });

  test('keeps kid controls at least 56px', async ({ page }) => {
    await page.goto('/');

    const controls = [
      ...TAB_IDS.map((tabId) =>
        page.getByRole('button', { name: copy.tabs[tabId].label }),
      ),
      page.getByRole('button', { name: copy.parents.open }),
    ];

    for (const control of controls) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
  });

  test('phone keeps navigation in a chunky bottom bar', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    await page.goto('/');

    const navBox = await page
      .getByRole('navigation', { name: copy.tabs.label })
      .boundingBox();
    expect(navBox).not.toBeNull();
    expect(navBox!.y).toBeGreaterThan(PHONE.height * 0.7);
    expect(navBox!.width).toBeGreaterThanOrEqual(PHONE.width - 10);
  });

  test('tablet moves navigation to a left rail beside content', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'tablet', 'tablet layout only');
    await page.goto('/');

    const navBox = await page
      .getByRole('navigation', { name: copy.tabs.label })
      .boundingBox();
    const titleBox = await page
      .getByRole('heading', { level: 1 })
      .boundingBox();

    expect(navBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(navBox!.x).toBeLessThan(8);
    expect(navBox!.width).toBeLessThan(200);
    expect(navBox!.height).toBeGreaterThanOrEqual(TABLET.height - 20);
    expect(titleBox!.x).toBeGreaterThan(navBox!.x + navBox!.width);
  });

  test('parents corner is gated and closes with Android Back', async ({
    page,
  }) => {
    await page.goto('/');

    const trigger = page.getByRole('button', { name: copy.parents.open });
    const dialog = page.getByRole('dialog', { name: copy.parents.title });

    await trigger.click();
    await expect(dialog).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();

    await trigger.click();
    await expect(dialog).toBeVisible();

    // A wrong answer stays locked.
    const input = dialog.getByRole('textbox');
    await input.fill('0');
    await dialog
      .getByRole('button', { name: copy.parents.submit })
      .click();
    await expect(dialog.getByRole('alert')).toBeVisible();

    // Solving the fresh sum unlocks the grown-ups area.
    const question = await dialog.locator('label').innerText();
    const numbers = question.match(/(\d+)\s*\+\s*(\d+)/);
    expect(numbers).not.toBeNull();
    await input.fill(String(Number(numbers![1]) + Number(numbers![2])));
    await dialog
      .getByRole('button', { name: copy.parents.submit })
      .click();

    await expect(dialog.getByText(copy.parents.welcomeTitle)).toBeVisible();

    await dialog
      .getByRole('button', { name: copy.parents.close })
      .click();
    await expect(dialog).toBeHidden();
  });

  test('loads with zero third-party network requests', async ({ page }) => {
    const externalRequests: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
        externalRequests.push(request.url());
      }
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    expect(externalRequests).toEqual([]);
  });
});
