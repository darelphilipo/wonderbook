import { expect, test, type Locator } from '@playwright/test';
import en from '../src/i18n/en.json' with { type: 'json' };
import type { Copy } from '../src/i18n';
import { EXPLORE_CATEGORIES, STARTER_ARTICLES } from '../src/content/explore';
import { TEXT_SIZES } from '../src/storage/preferences';
import { TAB_IDS } from '../src/tabs';
import attribution from '../public/media/articles/attribution.json' with { type: 'json' };

const copy: Copy = en;

const PHONE = { width: 390, height: 844 };
const TABLET = { width: 1024, height: 768 };
const SETUP_KEY = 'wonderbook.preferences.v1';

test.describe('WonderBook app shell', () => {
  test.beforeEach(async ({ page }) => {
    // Existing shell tests start in Kid Mode; the setup spec opts out with ?setup=1.
    // Seed only when absent so a grown-up's edit survives page.reload().
    await page.addInitScript((key) => {
      if (window.location.search.includes('setup=1')) return;
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(
        key,
        JSON.stringify({ readingLevel: 'explorer', setupComplete: true }),
      );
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

  test('every dialog opens at the top with its panel focused', async ({
    page,
  }) => {
    await page.goto('/');

    // Real-device bug: focusing the bottom close button scrolled the dialog
    // down so its title was clipped. Every overlay must open at scrollTop 0
    // with the panel itself focused, on both phone and tablet.
    const expectOpensAtTop = async (dialog: Locator) => {
      await expect(dialog).toBeVisible();
      await expect(dialog).toBeFocused();
      expect(await dialog.evaluate((panel) => panel.scrollTop)).toBe(0);

      const panelBox = await dialog.boundingBox();
      const titleBox = await dialog
        .getByRole('heading', { level: 2 })
        .first()
        .boundingBox();
      expect(panelBox).not.toBeNull();
      expect(titleBox).not.toBeNull();
      expect(panelBox!.y).toBeGreaterThanOrEqual(0);
      expect(titleBox!.y).toBeGreaterThanOrEqual(panelBox!.y);
    };

    // Today's Discovery story.
    const storyTrigger = page.getByRole('button', { name: copy.discovery.cta });
    await storyTrigger.click();
    const story = page.getByRole('dialog', { name: copy.discovery.storyTitle });
    await expectOpensAtTop(story);
    await story.getByRole('button', { name: copy.discovery.close }).click();
    await expect(story).toBeHidden();

    // Explore story reader.
    const article = STARTER_ARTICLES[0];
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expectOpensAtTop(reader);
    await page.goBack();
    await expect(reader).toBeHidden();

    // Parents' Corner gate.
    await page.getByRole('button', { name: copy.parents.open }).click();
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expectOpensAtTop(gate);
    await gate.getByRole('button', { name: copy.parents.close }).click();
    await expect(gate).toBeHidden();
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

    // Solving the fresh product unlocks the grown-ups area.
    const question = await dialog.locator('label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
    expect(numbers).not.toBeNull();
    // Two-digit x single-digit multiplication, harder than simple addition.
    expect(Number(numbers![1])).toBeGreaterThanOrEqual(12);
    expect(Number(numbers![1])).toBeLessThanOrEqual(19);
    expect(Number(numbers![2])).toBeGreaterThanOrEqual(3);
    expect(Number(numbers![2])).toBeLessThanOrEqual(8);
    await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
    await dialog
      .getByRole('button', { name: copy.parents.submit })
      .click();

    await expect(dialog.getByText(copy.parents.welcomeTitle)).toBeVisible();

    await dialog
      .getByRole('button', { name: copy.parents.close })
      .click();
    await expect(dialog).toBeHidden();
  });

  test('nested overlays step back one level at a time', async ({ page }) => {
    await page.goto('/');

    // Open the Discovery story, then stack Parents' Corner on top of it.
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    const story = page.getByRole('dialog', { name: copy.discovery.storyTitle });
    await expect(story).toBeVisible();

    await page.locator('[data-parents-trigger]').evaluate((node) => {
      (node as HTMLButtonElement).click();
    });
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();

    // First Back closes only the top overlay, leaving the story open.
    await page.goBack();
    await expect(gate).toBeHidden();
    await expect(story).toBeVisible();

    // The next Back closes the story itself instead of leaving the app.
    await page.goBack();
    await expect(story).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
  });

  test('parents corner lists bundled photo credits as plain text', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    // Credits stay out of Kid Mode until the parental gate is solved.
    await expect(page.locator('[data-parents-credits]')).toHaveCount(0);

    await page.getByRole('button', { name: copy.parents.open }).click();
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-parents-credits]')).toHaveCount(0);

    const input = dialog.getByRole('textbox');
    const question = await dialog.locator('label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
    expect(numbers).not.toBeNull();
    await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
    await dialog
      .getByRole('button', { name: copy.parents.submit })
      .click();

    const credits = page.locator('[data-parents-credits]');
    await expect(credits).toBeVisible();
    await expect(
      credits.getByRole('heading', { name: copy.parents.creditsTitle }),
    ).toBeVisible();

    // Every bundled photo plate is credited with author and license.
    const items = credits.locator('[data-photo-credit]');
    await expect(items).toHaveCount(attribution.length);
    for (const credit of attribution) {
      const item = credits.locator(
        `[data-photo-credit="${credit.article}"]`,
      );
      await expect(item).toContainText(credit.title);
      await expect(item).toContainText(credit.author);
      await expect(item).toContainText(credit.license);
    }

    // Attribution is plain, non-clickable text so Kid Mode stays link-free.
    await expect(
      credits.locator('a, button, [role="link"], [tabindex]'),
    ).toHaveCount(0);
    await expect(credits).not.toContainText('—');
    const fit = await credits.evaluate((node) => ({
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));
    expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth + 1);

    // Phone stacks the credit cards; tablet pairs them in two columns.
    const firstBox = await items.nth(0).boundingBox();
    const secondBox = await items.nth(1).boundingBox();
    expect(firstBox).not.toBeNull();
    expect(secondBox).not.toBeNull();
    if (testInfo.project.name === 'tablet') {
      expect(Math.abs(secondBox!.y - firstBox!.y)).toBeLessThan(4);
      expect(secondBox!.x).toBeGreaterThanOrEqual(firstBox!.x + firstBox!.width);
    } else {
      expect(secondBox!.y).toBeGreaterThanOrEqual(firstBox!.y + firstBox!.height);
    }

    // Android / browser Back still closes the unlocked Parents' Corner.
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('grown-ups re-edit reading level and text size behind the gate', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    // Kid Mode never shows a purchase, upgrade or padlock prompt.
    for (const phrase of [
      'Expansion Pack',
      'Lifetime Pass',
      'Buy now',
      'Upgrade',
    ]) {
      await expect(page.getByText(phrase, { exact: false })).toHaveCount(0);
    }

    const trigger = page.getByRole('button', { name: copy.parents.open });
    const dialog = page.getByRole('dialog', { name: copy.parents.title });

    await trigger.click();
    await expect(dialog).toBeVisible();

    // The settings are gated: no editable controls until the sum is solved.
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await expect(page.locator('[data-parents-prefs]')).toHaveCount(0);

    const input = dialog.getByRole('textbox');
    const question = await dialog.locator('label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
    expect(numbers).not.toBeNull();
    await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
    await dialog
      .getByRole('button', { name: copy.parents.submit })
      .click();

    const prefs = page.locator('[data-parents-prefs]');
    await expect(prefs).toBeVisible();

    // Current values are pre-selected, and every control is a 56px+ target.
    await expect(
      prefs.getByRole('radio', {
        name: new RegExp(copy.setup.levels.explorer.label),
      }),
    ).toBeChecked();
    await expect(
      prefs.getByRole('radio', { name: copy.setup.textSizes.regular }),
    ).toBeChecked();

    for (const size of TEXT_SIZES) {
      const box = await prefs
        .locator(`.setup__size[data-size="${size}"]`)
        .boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    const explorerBox = await prefs
      .locator('.setup__level[data-level="explorer"]')
      .boundingBox();
    const scholarBox = await prefs
      .locator('.setup__level[data-level="scholar"]')
      .boundingBox();
    expect(explorerBox).not.toBeNull();
    expect(scholarBox).not.toBeNull();

    if (testInfo.project.name === 'tablet') {
      expect(Math.abs(scholarBox!.y - explorerBox!.y)).toBeLessThan(4);
      expect(scholarBox!.x).toBeGreaterThanOrEqual(
        explorerBox!.x + explorerBox!.width,
      );
    } else {
      expect(scholarBox!.y).toBeGreaterThanOrEqual(
        explorerBox!.y + explorerBox!.height,
      );
    }

    // Edits apply instantly to Kid Mode and persist locally.
    await prefs.locator('.setup__size[data-size="xlarge"]').click();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await prefs.locator('.setup__level[data-level="scholar"]').click();
    await expect(
      prefs.getByRole('radio', {
        name: new RegExp(copy.setup.levels.scholar.label),
      }),
    ).toBeChecked();

    // Android / browser Back closes the overlay instead of leaving the app.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();

    // The new level flows straight into the reader: no per-story switch, and
    // the taller Explorer / Scholar row no longer pushes the title down.
    const whale = STARTER_ARTICLES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(reader.locator('[data-reader-body]')).toHaveText(
      whale.scholarBody,
    );
    await expect(reader.locator('[data-reader-level]')).toHaveCount(0);
    await page.goBack();
    await expect(reader).toBeHidden();

    const stored = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      SETUP_KEY,
    );
    expect(JSON.parse(stored ?? '{}')).toMatchObject({
      readingLevel: 'scholar',
      textSize: 'xlarge',
      setupComplete: true,
    });

    // The edits survive a cold start and the panel reopens on the new values.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await trigger.click();
    const freshQuestion = await dialog.locator('label').innerText();
    const freshNumbers = freshQuestion.match(/(\d+)\s*×\s*(\d+)/);
    expect(freshNumbers).not.toBeNull();
    await dialog
      .getByRole('textbox')
      .fill(String(Number(freshNumbers![1]) * Number(freshNumbers![2])));
    await dialog
      .getByRole('button', { name: copy.parents.submit })
      .click();
    await expect(
      page
        .locator('[data-parents-prefs]')
        .getByRole('radio', {
          name: new RegExp(copy.setup.levels.scholar.label),
        }),
    ).toBeChecked();
    await expect(
      page
        .locator('[data-parents-prefs]')
        .getByRole('radio', { name: copy.setup.textSizes.xlarge }),
    ).toBeChecked();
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

    // Tablet lays the subject tiles in one row; phone wraps them 2x2.
    const firstTile = await shelf
      .locator('.shelf-cat[data-category="all"]')
      .boundingBox();
    const lastTile = await shelf
      .locator('.shelf-cat[data-category="history"]')
      .boundingBox();
    expect(firstTile).not.toBeNull();
    expect(lastTile).not.toBeNull();

    if (testInfo.project.name === 'tablet') {
      expect(Math.abs(lastTile!.y - firstTile!.y)).toBeLessThan(4);
      expect(lastTile!.x).toBeGreaterThanOrEqual(
        firstTile!.x + firstTile!.width,
      );
    } else {
      expect(lastTile!.y).toBeGreaterThan(firstTile!.y + firstTile!.height);
    }

    // Search narrows the shelf and can come up empty without breaking.
    const search = shelf.getByRole('searchbox');
    await expect(search).toHaveAttribute('placeholder', copy.explore.searchPlaceholder);

    await search.fill('whale');
    await expect(cards).toHaveCount(1);
    await expect(shelf.locator('[data-article-card="blue-whale"]')).toBeVisible();

    await search.fill('zzzz');
    await expect(cards).toHaveCount(0);
    await expect(shelf.locator('[data-shelf-empty]')).toBeVisible();

    await shelf.getByRole('button', { name: copy.explore.clearSearch }).click();
    await expect(cards).toHaveCount(STARTER_ARTICLES.length);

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
    await expect(
      dialog.getByRole('button', { name: copy.explore.readerClose }),
    ).toBeVisible();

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
      reloadedShelf.locator('[data-article-card="saturn-rings"] [data-favorite-toggle]'),
    ).toHaveAttribute('aria-pressed', 'true');

    await reloadedShelf
      .getByRole('button', { name: new RegExp(copy.explore.favorites) })
      .click();
    await expect(reloadedShelf.locator('[data-article-card]')).toHaveCount(1);
    await expect(
      reloadedShelf.locator('[data-article-card="saturn-rings"]'),
    ).toBeVisible();
  });

  test('reader uses the grown-up level, grows type, then Back closes', async ({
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

    let dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();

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
    expect(heroInfo.width).toBeLessThanOrEqual(480);
    expect(heroInfo.height).toBeLessThanOrEqual(220);

    const heroBox = await hero.boundingBox();
    const titleBox = await dialog
      .locator('#article-reader-title')
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(heroBox!.y).toBeLessThan(titleBox!.y);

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

    // Both A−/A+ buttons are 56px+ kid targets.
    for (const size of ['smaller', 'larger'] as const) {
      const box = await dialog
        .locator(`[data-reader-font="${size}"]`)
        .boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // A+ scales the story text; A− steps it back down below the baseline.
    const fontSize = () =>
      body.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    const baseSize = await fontSize();

    await dialog.locator('[data-reader-font="larger"]').click();
    expect(await fontSize()).toBeGreaterThan(baseSize);

    await dialog.locator('[data-reader-font="smaller"]').click();
    await dialog.locator('[data-reader-font="smaller"]').click();
    expect(await fontSize()).toBeLessThan(baseSize);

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
  });

  test('mute switch flips with one tap and Back asks once before leaving', async ({
    page,
  }) => {
    await page.goto('/');

    const mute = page.locator('[data-sound-toggle]');
    const parentsLock = page.getByRole('button', { name: copy.parents.open });
    await expect(mute).toBeVisible();
    await expect(mute).toHaveAttribute('aria-label', copy.sound.turnOff);
    await expect(mute).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');

    // Both topbar controls stay chunky 56px targets and share one row.
    const muteBox = await mute.boundingBox();
    const lockBox = await parentsLock.boundingBox();
    expect(muteBox).not.toBeNull();
    expect(lockBox).not.toBeNull();
    expect(muteBox!.width).toBeGreaterThanOrEqual(56);
    expect(muteBox!.height).toBeGreaterThanOrEqual(56);
    expect(Math.abs(lockBox!.y - muteBox!.y)).toBeLessThan(4);
    expect(muteBox!.x + muteBox!.width).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );

    // One tap mutes the whole app and the label describes the next action.
    await mute.click();
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await expect(mute).toHaveAttribute('aria-label', copy.sound.turnOn);
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'off');

    // Mute is saved locally so the next cold start keeps it.
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.sound.v1'),
      ),
    ).toBe('off');

    // Root Back asks once instead of dropping a kid out of the app.
    const hint = page.locator('[data-back-hint]');
    const shell = page.locator('.app-shell');
    const heading = page.getByRole('heading', {
      level: 1,
      name: copy.tabs.explore.title,
    });

    // Closing a story with its own button must not disarm the guard: only a
    // kid pressing Back may trigger the hint.
    const article = STARTER_ARTICLES[0];
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await reader.getByRole('button', { name: copy.explore.readerClose }).click();
    await expect(reader).toBeHidden();
    await expect(hint).toHaveCount(0);

    await page.goBack();
    await expect(hint).toHaveText(copy.app.backHint);
    await expect(shell).toBeVisible();

    // A quick second Back lets the press through without nagging twice.
    await page.goBack();
    await expect(hint).toHaveCount(0);
    await expect(shell).toBeVisible();
    await expect(heading).toBeVisible();
  });

  test('loads with zero third-party network requests', async ({ page }) => {
    const externalRequests: string[] = [];
    const sqliteRequests: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
        externalRequests.push(request.url());
      }
      // The SQLite plugin and its SQLCipher / jeep-sqlite payload must never be
      // fetched in the browser (our own sqliteBridge.ts module is expected).
      if (
        /jeep-sqlite|sqlcipher|capacitor-community.sqlite/i.test(
          request.url(),
        )
      ) {
        sqliteRequests.push(request.url());
      }
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    expect(externalRequests).toEqual([]);

    // Web has no native SQLite bridge, so the app stays on the fallback store
    // and never loads the web database shim.
    await expect(page.locator('.app-shell')).toHaveAttribute(
      'data-storage-mode',
      'web',
    );
    await expect(page.locator('jeep-sqlite')).toHaveCount(0);
    expect(sqliteRequests).toEqual([]);
  });
});
