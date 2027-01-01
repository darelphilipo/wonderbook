import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { calculateLevel, xpFromRecords } from '../src/content/levels';
import {
  ACTIVE_PROGRESS_SHELVES,
  BADGE_RULES,
  calculateProgress,
  evaluateBadges,
  visibleBadges,
} from '../src/content/progress';
import { format } from '../src/i18n';
import { TEXT_SIZES } from '../src/storage/preferences';
import { PLAY_PAGE } from '../src/platform/rateApp';
import attribution from '../public/media/articles/attribution.json' with { type: 'json' };
import soundAttribution from '../public/media/sounds/attribution.json' with { type: 'json' };
import soundsData from '../public/media/sounds/sounds.json' with { type: 'json' };
import manifest from '../content/manifest.json' with { type: 'json' };
import savedData from './fixtures/saved-data.json' with { type: 'json' };
import {
  ALL_BADGE_IDS,
  FULL_STORIES,
  PHONE,
  SETUP_KEY,
  TABLET,
  copy,
  reloadSettled,
  seedKidMode,
  showAllCards,
  openAllStories,
  openQuiz,
  unlockParents,
  openParentsRow,
  computedToken,
  seedSeenBadges,
  trophiesButton,
  goToTrophies,
  soundButton,
  parentsButton,
  openParentsGate,
  closeTrophies,
  expectSound,
  finishSetup,
  tapSoundSwitch,
} from './helpers';

/** Story tiers above the bundled 60 wait until enough stories ship, and hidden shelves wait for 10 stories (T-SCALE4a, T-CU1). */
const visibleBadgeTotal = BADGE_RULES.filter((rule) => {
  if (rule.metric === 'shelf') {
    return Boolean(
      rule.shelf && ACTIVE_PROGRESS_SHELVES.includes(rule.shelf),
    );
  }
  return (
    rule.metric !== 'stories' || (rule.goal ?? 0) <= FULL_STORIES.length
  );
}).length;

function soundDisplayName(sound: {
  id: string;
  animal?: string;
  name?: string;
}): string {
  return sound.name ?? sound.animal ?? sound.id;
}

/** Builds the same salted SHA-256 PIN record the app stores (T-PIN1a). */
async function pinRecord(pin: string): Promise<string> {
  const salt = '00112233445566778899aabbccddeeff';
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${salt}:${pin}`),
  );
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return JSON.stringify({ salt, hash });
}

type SupportResult = 'bought' | 'cancelled' | 'waiting' | 'failed';

/** Seeds finished stories for the first reader and marks badges as seen. */
async function seedStoriesRead(
  page: Page,
  count: number,
  kid?: string,
): Promise<void> {
  await seedSeenBadges(page);
  await page.addInitScript(
    ({ ids, kidId }) => {
      const key = kidId
        ? `wonderbook.${kidId}.read.v1`
        : 'wonderbook.read.v1';
      if (window.localStorage.getItem(key) !== null) return;
      window.localStorage.setItem(key, JSON.stringify(ids));
    },
    { ids: FULL_STORIES.slice(0, count).map((story) => story.id), kidId: kid },
  );
}

/** Makes the app think it runs inside the Android app. */
async function pretendAndroid(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (
      window as unknown as { androidBridge: { postMessage: () => void } }
    ).androidBridge = { postMessage() {} };
  });
}

/** Seeds saved Field Notebook drawings in IndexedDB after the app opens. */
async function seedDrawings(page: Page, count: number): Promise<void> {
  await page.evaluate(async (amount) => {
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
        const store = tx.objectStore('pages');
        for (let index = 0; index < amount; index += 1) {
          store.put({
            id: `seed-page-${index + 1}`,
            createdAt: 1000 + index,
            paper: '#fffdf7',
            strokes: [],
            thumbnail: '',
          });
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
  }, count);
}

/** Puts a pretend store in the page before the app loads (dev build only). */
async function seedSupportStore(
  page: Page,
  options: {
    prices: Record<string, string>;
    results?: SupportResult[];
    delayMs?: number;
  },
): Promise<void> {
  await page.addInitScript((opts) => {
    const calls: string[] = [];
    let resultIndex = 0;
    const win = window as unknown as {
      __wonderbookStore?: unknown;
      __supportStoreCalls?: string[];
    };
    win.__supportStoreCalls = calls;
    win.__wonderbookStore = {
      prices: opts.prices,
      buy: async (id: string) => {
        calls.push(id);
        const result = opts.results?.[resultIndex] ?? 'bought';
        resultIndex += 1;
        if (opts.delayMs) {
          await new Promise((resolve) => setTimeout(resolve, opts.delayMs));
        }
        return result;
      },
      restore: async () => [],
    };
  }, options);
}

/** Checks the rendered heading text clears the pinned round close X by 12px. */
async function expectTitleClearsClose(
  dialog: Locator,
  label: string,
): Promise<void> {
  const geometry = await dialog.evaluate((node) => {
    const close = node.querySelector('[data-overlay-close]');
    const title = node.querySelector('.overlay__title');
    const eyebrow = node.querySelector('.overlay__eyebrow');
    if (!close || !title) return null;
    const textRect = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rect = range.getBoundingClientRect();
      return { right: rect.right, left: rect.left };
    };
    const closeBox = close.getBoundingClientRect();
    return {
      closeLeft: closeBox.left,
      title: textRect(title),
      eyebrow: eyebrow ? textRect(eyebrow) : null,
    };
  });
  expect(geometry, label).not.toBeNull();
  expect(geometry!.title.right, `${label} title right`).toBeLessThanOrEqual(
    geometry!.closeLeft - 12 + 0.5,
  );
  if (geometry!.eyebrow) {
    expect(
      geometry!.eyebrow.right,
      `${label} eyebrow right`,
    ).toBeLessThanOrEqual(geometry!.closeLeft - 12 + 0.5);
  }
}

test.describe('WonderBook grown-up setup and Parents Corner', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('first launch lets a grown-up pick a reading level, then hands to kid', async ({
    page,
  }) => {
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
    await expect(
      page.getByText(
        copy.setup.stories.replace('{count}', String(FULL_STORIES.length)),
      ),
    ).toBeVisible();
    await expect(page.getByText(copy.setup.safe)).toBeVisible();
    await expect(page.locator('[data-rex-pose="waving"]')).toBeVisible();
    await expect(
      page.getByText(copy.setup.levelsLabel, { exact: true }),
    ).toBeVisible();
    await expect(page.locator('.setup__level-age').first()).toHaveText(
      copy.setup.levels.explorer.age,
    );

    const cta = page.getByRole('button', { name: copy.setup.cta });
    const ctaBox = await cta.boundingBox();
    expect(ctaBox).not.toBeNull();
    expect(ctaBox!.height).toBeGreaterThanOrEqual(56);

    // Nothing is picked at first and the hand-off waits for an age.
    await expect(cta).toBeDisabled();
    await expect(page.getByText(copy.setup.pickAge)).toBeVisible();
    await expect(
      setup.locator('.setup__level[data-selected="true"]'),
    ).toHaveCount(0);

    const choicesToggle = page.locator('[data-setup-choices-toggle]');
    await expect(choicesToggle).toHaveText(copy.setup.choicesOpen);
    await expect(choicesToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(setup.locator('.setup__size')).toHaveCount(0);
    await expect(setup.locator('.setup__sound')).toHaveCount(0);

    const explorer = page.locator('.setup__level[data-level="explorer"]');
    const scholar = page.locator('.setup__level[data-level="scholar"]');
    const explorerBox = await explorer.boundingBox();
    const scholarBox = await scholar.boundingBox();
    expect(explorerBox).not.toBeNull();
    expect(scholarBox).not.toBeNull();

    // The two reading levels share one round switch besides each other.
    expect(Math.abs(scholarBox!.y - explorerBox!.y)).toBeLessThan(4);
    expect(scholarBox!.x).toBeGreaterThanOrEqual(
      explorerBox!.x + explorerBox!.width,
    );

    await scholar.click();
    await expect(
      page.getByRole('radio', {
        name: new RegExp(copy.setup.levels.scholar.label),
      }),
    ).toBeChecked();
    await expect(cta).toBeEnabled();
    await expect(page.getByText(copy.setup.pickAge)).toHaveCount(0);

    await cta.click();
    await page
      .getByRole('button', { name: copy.setup.handoff.start })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: copy.tabs.label }),
    ).toBeVisible();
    await expect(setup).toHaveCount(0);

    // The grown-up's choice is remembered for the next cold start.
    await reloadSettled(page);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    await expect(setup).toHaveCount(0);

    const stored = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      SETUP_KEY,
    );
    const saved = JSON.parse(stored ?? '{}');
    expect(saved).toMatchObject({
      readingLevel: 'scholar',
      textSize: 'regular',
      setupComplete: true,
      theme: 'storybook',
    });
    expect(saved).not.toHaveProperty('age');
  });

  test('Hand to Kid shows the hand-over card once, Back keeps choices and Start opens Explore at the top (T-SETUP3)', async ({
    page,
  }) => {
    await page.goto('/?setup=1');
    const setup = page.locator('[data-parent-setup]');
    await expect(setup).toBeVisible();
    await page.locator('.setup__level[data-level="scholar"]').click();
    await page.locator('#setup-nickname').fill('Mia');
    await page.locator('[data-setup-choices-toggle]').click();
    await page.locator('.setup__size[data-size="xlarge"]').click();
    await page.locator('.setup__sound[data-sound-option="off"]').click();

    const cta = page.getByRole('button', { name: copy.setup.cta });
    await cta.click();
    const dialog = page.getByRole('dialog', {
      name: copy.setup.handoff.title,
    });
    const handoff = dialog.locator('[data-setup-handoff]');
    await expect(dialog).toBeVisible();
    await expect(handoff).toContainText(copy.setup.handoff.intro);
    await expect(handoff).toContainText(copy.setup.handoff.stepPaw);
    await expect(handoff).toContainText(copy.setup.handoff.stepLock);
    // The two steps show the real round paw picture and the lock icon.
    await expect(
      handoff.locator('.wb-medallion.reader-picture--paw svg'),
    ).toHaveCount(1);
    await expect(
      handoff.locator('.setup-handoff__icon--lock svg'),
    ).toHaveCount(1);
    const start = handoff.getByRole('button', {
      name: copy.setup.handoff.start,
    });
    await expect(start).toHaveClass(/wb-btn--gold/);
    await expect(start).toBeVisible();

    // Back goes back to setup with every choice kept and nothing saved yet.
    await page.goBack();
    await expect(dialog).toHaveCount(0);
    await expect(setup).toBeVisible();
    await expect(
      page.getByRole('radio', {
        name: new RegExp(copy.setup.levels.scholar.label),
      }),
    ).toBeChecked();
    await expect(page.locator('#setup-nickname')).toHaveValue('Mia');
    await expect(
      page.locator('.setup__size[data-size="xlarge"]'),
    ).toHaveAttribute('data-selected', 'true');
    await expect(
      page.locator('.setup__sound[data-sound-option="off"]'),
    ).toHaveAttribute('data-selected', 'true');
    const beforeStart = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      SETUP_KEY,
    );
    expect(
      beforeStart === null ||
        JSON.parse(beforeStart).setupComplete !== true,
    ).toBe(true);

    // The close button also returns to setup, then Start exploring saves it.
    await cta.click();
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-overlay-close]').click();
    await expect(dialog).toHaveCount(0);
    await expect(setup).toBeVisible();
    await cta.click();
    await expect(dialog).toBeVisible();
    await handoff
      .getByRole('button', { name: copy.setup.handoff.start })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    await expect(page.locator('[data-setup-handoff]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    // A reload never shows the card or setup again.
    await reloadSettled(page);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    await expect(page.locator('[data-parent-setup]')).toHaveCount(0);
    await expect(page.locator('[data-setup-handoff]')).toHaveCount(0);
    expect(
      JSON.parse(
        (await page.evaluate(
          (key) => window.localStorage.getItem(key),
          SETUP_KEY,
        )) ?? '{}',
      ),
    ).toMatchObject({
      readingLevel: 'scholar',
      textSize: 'xlarge',
      setupComplete: true,
    });
  });

  test('hand-over card fits a 360x740 phone with Extra large text (T-SETUP3)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'sets its own size');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/?setup=1');
    await page.locator('.setup__level[data-level="explorer"]').click();
    await page.locator('[data-setup-choices-toggle]').click();
    await page.locator('.setup__size[data-size="xlarge"]').click();
    await page.getByRole('button', { name: copy.setup.cta }).click();
    const panel = page.locator('.setup-handoff-panel');
    await expect(panel).toBeVisible();
    const overflow = await panel.evaluate((node) => ({
      panel: node.scrollWidth - node.clientWidth,
      page:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    }));
    expect(overflow).toEqual({ panel: 0, page: 0 });

    const start = page.getByRole('button', {
      name: copy.setup.handoff.start,
    });
    await start.scrollIntoViewIfNeeded();
    const startBox = (await start.boundingBox())!;
    expect(startBox.y).toBeGreaterThanOrEqual(0);
    expect(startBox.y + startBox.height).toBeLessThanOrEqual(740.5);
    for (const selector of [
      '.setup-handoff__title',
      '.setup-handoff__intro',
      '.setup-handoff__step',
      '.setup-handoff__start',
    ]) {
      const box = (await panel.locator(selector).first().boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360.5);
    }

    await start.click();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
  });

  for (const height of [380, 420]) {
    test(`hand-over card shows its whole button in a window ${height}px high`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'sets its own size');
      await page.setViewportSize({ width: 360, height });
      await page.goto('/?setup=1');
      await page.locator('.setup__level[data-level="explorer"]').click();
      await page.locator('[data-setup-choices-toggle]').click();
      await page
        .locator(`.setup__size[data-size="${height > 400 ? 'xlarge' : 'regular'}"]`)
        .click();
      await page.getByRole('button', { name: copy.setup.cta }).click();
      const panel = (await page.locator('.setup-handoff-panel').boundingBox())!;
      const start = (await page
        .locator('[data-setup-handoff-start]')
        .boundingBox())!;
      expect(start.height).toBeGreaterThanOrEqual(56);
      expect(start.y + start.height).toBeLessThanOrEqual(
        panel.y + panel.height,
      );
    });
  }

  test('Hand to Kid and a local data reset both land at the top of the page (T-POLISH25)', async ({
    page,
  }, testInfo) => {
    const sizes =
      testInfo.project.name === 'phone'
        ? [
            { width: 390, height: 844 },
            { width: 360, height: 740 },
          ]
        : [{ width: 1024, height: 768 }];
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.goto('/');
      await page.evaluate(() => window.localStorage.clear());
      await page.goto('/?setup=1');
      await expect(page.locator('[data-parent-setup]')).toBeVisible();

      // Hand to Kid stays pinned at the bottom of the page at every size.
      const cta = page.getByRole('button', { name: copy.setup.cta });
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await expect(cta).toBeInViewport({ ratio: 1 });
      const ctaBox = (await cta.boundingBox())!;
      expect(ctaBox.y).toBeGreaterThanOrEqual(0);
      expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(size.height + 0.5);
      if (size.width === 390) {
        const fits = await page
          .locator('.setup__card')
          .evaluate((node) => node.scrollHeight <= node.clientHeight + 1);
        expect(fits).toBe(true);
        await expect(page.getByText(copy.setup.pickAge)).toBeInViewport();
      }
      await finishSetup(page);
      await expect(
        page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
      ).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      expect(
        JSON.parse(
          (await page.evaluate(
            (key) => window.localStorage.getItem(key),
            SETUP_KEY,
          )) ?? '{}',
        ),
      ).toMatchObject({ readingLevel: 'explorer' });

      // Reset from a scrolled Explore page returns to Setup at scroll 0.
      await expect
        .poll(() =>
          page.evaluate(() => {
            window.scrollTo(
              0,
              Math.min(
                320,
                document.documentElement.scrollHeight - window.innerHeight,
              ),
            );
            return window.scrollY;
          }),
        )
        .toBeGreaterThan(0);
      await unlockParents(page);
      const resetRow = await openParentsRow(page, 'reset');
      await resetRow.locator('[data-parents-reset-button]').click();
      await resetRow.locator('[data-parents-reset-confirm-button]').click();
      await expect(page.locator('[data-parent-setup]')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    }
  });

  test('grown-ups can pick a bigger text size that scales kid mode', async ({
    page,
  }) => {
    await page.goto('/?setup=1');
    await page.locator('[data-setup-choices-toggle]').click();
    await expect(page.locator('[data-setup-choices-toggle]')).toHaveText(
      copy.setup.choicesClose,
    );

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

    // Closing More choices keeps the text size that was picked.
    await page.locator('[data-setup-choices-toggle]').click();
    await expect(page.locator('.setup__size')).toHaveCount(0);
    await page.locator('[data-setup-choices-toggle]').click();
    await expect(
      page.getByRole('radio', { name: copy.setup.textSizes.xlarge }),
    ).toBeChecked();

    await finishSetup(page);
    await expect(
      page.getByRole('navigation', { name: copy.tabs.label }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    // Kid Mode body copy is measurably larger than the 16px baseline.
    const bodyFontSize = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.body).fontSize),
    );
    expect(bodyFontSize).toBeGreaterThanOrEqual(20);

    // The choice survives a cold start.
    await reloadSettled(page);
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

  test('setup nickname shows in My Trophies and Readers and survives a reload', async ({
    page,
  }) => {
    await page.goto('/?setup=1');
    const setup = page.locator('[data-parent-setup]');
    await expect(setup).toContainText(copy.readers.title);
    const input = setup.locator('[data-setup-nickname]');
    await expect(input).toBeVisible();
    await expect(input).not.toBeFocused();
    await expect(input).toHaveAttribute('maxlength', '12');
    await expect(setup.locator('label[for="setup-nickname"]')).toHaveText(
      copy.setup.nicknameLabel,
    );
    await expect(setup.locator('#setup-nickname-hint')).toHaveText(
      copy.readers.nameHint,
    );

    await input.fill('Mia');
    await finishSetup(page);
    await expect(setup).toHaveCount(0);

    await goToTrophies(page);
    await expect(page.locator('#trophies-title')).toHaveText(
      copy.trophies.title,
    );
    await expect(page.locator('[data-level-reader]')).toHaveText(
      format(copy.trophies.namedTitle, { name: 'Mia' }),
    );

    await closeTrophies(page);
    await reloadSettled(page);
    await goToTrophies(page);
    await expect(page.locator('[data-level-reader]')).toHaveText(
      format(copy.trophies.namedTitle, { name: 'Mia' }),
    );
    await closeTrophies(page);

    const parents = await unlockParents(page);
    const readers = await openParentsRow(page, 'readers');
    await expect(readers.locator('[data-reader-row]')).toHaveCount(1);
    await expect(
      readers.locator('[data-reader-row] .reader-row__name').first(),
    ).toHaveText('Mia');
    await page.goBack();
    await expect(readers).toBeHidden();
    await page.goBack();
    await expect(parents).toBeHidden();
  });

  test('a tap leaves no blue box and no ring, a keyboard shows the ring', async ({ page }) => {
    await page.goto('/?setup=1');
    const levels = page.locator('.setup__level');
    await expect(levels.first()).toBeVisible();
    for (const selector of ['.setup__level', '[data-setup-nickname]', 'button']) {
      expect(
        await page
          .locator(selector)
          .first()
          .evaluate((node) => getComputedStyle(node).getPropertyValue('-webkit-tap-highlight-color')),
        selector,
      ).toBe('rgba(0, 0, 0, 0)');
    }
    const ring = () => levels.last().evaluate((node) => getComputedStyle(node).outlineStyle);
    await levels.last().click();
    await expect(levels.last().locator('input')).toBeChecked();
    expect(await ring()).toBe('none');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowDown');
    await expect(levels.last().locator('input')).toBeChecked();
    expect(await ring()).toBe('solid');
  });

  test('setup without a nickname shows no name line in My Trophies', async ({
    page,
  }) => {
    await page.goto('/?setup=1');
    const input = page.locator('[data-setup-nickname]');
    await expect(input).toHaveValue('');
    await expect(input).not.toBeFocused();
    await finishSetup(page);
    await expect(page.locator('[data-parent-setup]')).toHaveCount(0);

    await goToTrophies(page);
    await expect(page.locator('[data-level-title]')).toBeVisible();
    await expect(page.locator('[data-level-reader]')).toHaveCount(0);
  });

  test('only spaces counts as empty and keeps an existing nickname', async ({
    page,
  }) => {
    await page.goto('/?setup=1');
    await page.locator('[data-setup-nickname]').fill('   ');
    await finishSetup(page);
    await expect(page.locator('[data-parent-setup]')).toHaveCount(0);
    await goToTrophies(page);
    await expect(page.locator('[data-level-title]')).toBeVisible();
    await expect(page.locator('[data-level-reader]')).toHaveCount(0);

    await page.evaluate(() => {
      window.localStorage.clear();
      window.localStorage.setItem(
        'wonderbook.profiles.v1',
        JSON.stringify({
          version: 1,
          active: 'p1',
          nextId: 2,
          profiles: [{ id: 'p1', name: 'Mia', avatar: 'fish' }],
        }),
      );
    });
    await page.goto('/?setup=1');
    const input = page.locator('[data-setup-nickname]');
    await expect(input).toHaveValue('Mia');
    await input.fill('   ');
    await finishSetup(page);
    await goToTrophies(page);
    await expect(page.locator('[data-level-reader]')).toHaveText(
      format(copy.trophies.namedTitle, { name: 'Mia' }),
    );
  });

  test('setup nickname box is empty again after a full reset', async ({
    page,
  }) => {
    await page.goto('/?setup=1');
    await page.locator('[data-setup-nickname]').fill('Mia');
    await finishSetup(page);
    await expect(page.locator('[data-parent-setup]')).toHaveCount(0);

    await unlockParents(page);
    const resetRow = await openParentsRow(page, 'reset');
    await resetRow.locator('[data-parents-reset-button]').click();
    await resetRow.locator('[data-parents-reset-confirm-button]').click();
    await expect(page.locator('[data-parent-setup]')).toBeVisible();
    await expect(page.locator('[data-setup-nickname]')).toHaveValue('');
  });

  test('longest nickname fits My Trophies and setup scrolls at 360x740 with Extra large text', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/?setup=1');
    await page.locator('[data-setup-choices-toggle]').click();
    await page.locator('.setup__size[data-size="xlarge"]').click();
    await page.locator('[data-setup-choices-toggle]').click();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const input = page.locator('[data-setup-nickname]');
    await input.fill('WWWWWWWWWWWW');
    await expect(input).toHaveValue('WWWWWWWWWWWW');
    expect(
      await page.evaluate(() => ({
        page:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
        card:
          document.querySelector('.setup__card')!.scrollWidth -
          document.querySelector('.setup__card')!.clientWidth,
      })),
    ).toEqual({ page: 0, card: 0 });
    // The ring around the box fits inside the scrolling card on both sides.
    const room = await input.evaluate((node) => {
      const style = getComputedStyle(node);
      const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
      const box = node.getBoundingClientRect();
      const card = node.closest('.setup__card')!.getBoundingClientRect();
      return { ring, left: box.left - card.left, right: card.right - box.right };
    });
    expect(room.ring).toBeGreaterThan(0);
    expect(room.left).toBeGreaterThanOrEqual(room.ring);
    expect(room.right).toBeGreaterThanOrEqual(room.ring);

    const card = page.locator('.setup__card');
    await card.evaluate((node) => node.scrollTo(0, node.scrollHeight));
    await expect(page.locator('[data-setup-choices-toggle]')).toBeInViewport();
    const cta = page.getByRole('button', { name: copy.setup.cta });
    const ctaBox = (await cta.boundingBox())!;
    expect(ctaBox.y).toBeGreaterThanOrEqual(0);
    expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(740.5);
    await finishSetup(page);

    await goToTrophies(page);
    const nameLine = page.locator('[data-level-reader]');
    await expect(nameLine).toHaveText(
      format(copy.trophies.namedTitle, { name: 'WWWWWWWWWWWW' }),
    );
    const nameBox = (await nameLine.boundingBox())!;
    expect(nameBox.x).toBeGreaterThanOrEqual(0);
    expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(360.5);
    expect(
      await nameLine.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
    ).toBe(true);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
  });

  test('grown-ups can turn sound effects off before handing to the kid', async ({
    page,
  }) => {
    await page.goto('/?setup=1');
    await expect(page.getByText(copy.setup.safe)).toBeVisible();
    await page.locator('[data-setup-choices-toggle]').click();

    const soundOptions = page.locator('.setup__sound');
    await expect(soundOptions).toHaveCount(2);

    // Both choices are chunky 56px targets that sit side by side.
    const onBox = await page
      .locator('.setup__sound[data-sound-option="on"]')
      .boundingBox();
    const offBox = await page
      .locator('.setup__sound[data-sound-option="off"]')
      .boundingBox();
    expect(onBox).not.toBeNull();
    expect(offBox).not.toBeNull();
    expect(onBox!.height).toBeGreaterThanOrEqual(56);
    expect(offBox!.height).toBeGreaterThanOrEqual(56);
    expect(Math.abs(offBox!.y - onBox!.y)).toBeLessThan(4);
    expect(offBox!.x).toBeGreaterThanOrEqual(onBox!.x + onBox!.width);

    // Sound starts on, matching the header switch Kid Mode will show.
    await expect(
      page.getByRole('radio', { name: copy.setup.sounds.on, exact: true }),
    ).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');

    // Picking Off previews instantly, before the hand-off.
    await page.locator('.setup__sound[data-sound-option="off"]').click();
    await expect(
      page.getByRole('radio', { name: copy.setup.sounds.off, exact: true }),
    ).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'off');

    // Closing and reopening More choices keeps the sound choice.
    await page.locator('[data-setup-choices-toggle]').click();
    await expect(page.locator('.setup__sound')).toHaveCount(0);
    await page.locator('[data-setup-choices-toggle]').click();
    await expect(
      page.getByRole('radio', { name: copy.setup.sounds.off, exact: true }),
    ).toBeChecked();

    await finishSetup(page);
    await expect(
      page.getByRole('navigation', { name: copy.tabs.label }),
    ).toBeVisible();

    // Kid Mode opens with the same muted state, saved under the sound key.
    await expectSound(page, 'muted');
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.sound.v1'),
      ),
    ).toBe('off');

    // The choice survives a cold start.
    await reloadSettled(page);
    await expectSound(page, 'muted');
    await expect(page.locator('[data-parent-setup]')).toHaveCount(0);
  });

  test('sound can be changed in Parents Corner and matches the switch in My Trophies (T-LEVEL2)', async ({
    page,
  }) => {
    await page.goto('/');
    await expectSound(page, 'on');

    const parents = await unlockParents(page);
    const textRow = await openParentsRow(page, 'text');
    const soundGroup = textRow.locator('[data-parents-sounds]');
    await expect(soundGroup).toBeVisible();
    await expect(
      soundGroup.getByRole('radio', { name: copy.setup.sounds.on, exact: true }),
    ).toBeChecked();
    const on = soundGroup.locator('.setup__sound[data-sound-option="on"]');
    const off = soundGroup.locator('.setup__sound[data-sound-option="off"]');
    const onBox = await on.boundingBox();
    const offBox = await off.boundingBox();
    expect(onBox).not.toBeNull();
    expect(offBox).not.toBeNull();
    expect(onBox!.height).toBeGreaterThanOrEqual(56);
    expect(offBox!.height).toBeGreaterThanOrEqual(56);
    expect(Math.abs(offBox!.y - onBox!.y)).toBeLessThan(4);
    expect(offBox!.x).toBeGreaterThanOrEqual(onBox!.x + onBox!.width);

    // Turning sound Off in Parents' Corner saves right away.
    await off.click();
    await expect(
      soundGroup.getByRole('radio', { name: copy.setup.sounds.off, exact: true }),
    ).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'off');
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.sound.v1'),
      ),
    ).toBe('off');

    // Back closes the row page first, then Parents' Corner cleanly, then My
    // Trophies shows the same choice and turns sound On.
    await page.goBack();
    await expect(textRow).toBeHidden();
    await page.goBack();
    await expect(parents).toBeHidden();
    await expectSound(page, 'muted');
    await tapSoundSwitch(page, 'on');
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.sound.v1'),
      ),
    ).toBe('on');

    // Reopening Parents' Corner shows the same On choice.
    const reopened = await unlockParents(page);
    const reopenedRow = await openParentsRow(page, 'text');
    await expect(
      reopenedRow
        .locator('[data-parents-sounds]')
        .getByRole('radio', { name: copy.setup.sounds.on, exact: true }),
    ).toBeChecked();
    await page.goBack();
    await expect(reopenedRow).toBeHidden();
    await page.goBack();
    await expect(reopened).toBeHidden();
  });

  test('vibration can be turned off in Parents Corner and stays off', async ({
    page,
  }) => {
    // A phone that can vibrate: every buzz the app asks for is written down.
    await page.addInitScript(() => {
      const buzzes: string[] = [];
      const method = (name: string) => ({ name, rtype: 'promise' });
      Object.assign(window, {
        androidBridge: { postMessage() {} },
        __buzzes: buzzes,
        Capacitor: {
          PluginHeaders: [
            {
              name: 'Haptics',
              methods: [method('impact'), method('notification')],
            },
          ],
          nativePromise: (plugin: string, name: string) => {
            if (plugin === 'Haptics') buzzes.push(name);
            return Promise.resolve({});
          },
        },
      });
    });
    const buzzes = () =>
      page.evaluate(
        () => (window as unknown as { __buzzes: string[] }).__buzzes.length,
      );

    await page.goto('/');
    await unlockParents(page);
    await expect.poll(buzzes).toBeGreaterThan(0);
    const row = await openParentsRow(page, 'text');
    const group = row.locator('[data-parents-vibration]');
    const on = group.locator('[data-vibration-option="on"]');
    const off = group.locator('[data-vibration-option="off"]');
    await expect(on).toHaveAttribute('data-selected', 'true');
    for (const choice of [on, off]) {
      expect((await choice.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    }

    await off.click();
    await expect(off).toHaveAttribute('data-selected', 'true');
    // Sound is a choice of its own and stays on.
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');

    // Off after a new start too: opening the gate and a row stays still.
    await reloadSettled(page);
    await unlockParents(page);
    await openParentsRow(page, 'text');
    await expect(off).toHaveAttribute('data-selected', 'true');
    await page.waitForTimeout(300);
    expect(await buzzes()).toBe(0);

    // Turning it on gives one buzz to feel.
    await on.click();
    await expect.poll(buzzes).toBe(1);
  });

  test('vibration switch is not shown where the app cannot vibrate', async ({
    page,
  }) => {
    await page.goto('/');
    await unlockParents(page);
    const row = await openParentsRow(page, 'text');
    await expect(row.locator('[data-parents-sounds]')).toBeVisible();
    await expect(row.locator('[data-parents-vibration]')).toHaveCount(0);
  });

  test('setup with a parent PIN asks for it at the gate (T-PIN1b)', async ({
    page,
  }) => {
    await page.goto('/?setup=1');

    const setup = page.locator('[data-parent-setup]');
    await page.locator('.setup__level[data-level="explorer"]').click();
    await page.locator('[data-setup-choices-toggle]').click();
    const pinSection = setup.locator('[data-setup-pin]');
    await expect(pinSection).toBeVisible();
    const pinToggle = pinSection.locator('[data-setup-pin-toggle]');
    await expect(pinToggle).toHaveText('Add a parent PIN (you can skip this)');
    await expect(pinToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(setup.locator('#setup-pin-new')).toHaveCount(0);
    const toggleBox = await pinToggle.boundingBox();
    expect(toggleBox).not.toBeNull();
    expect(toggleBox!.height).toBeGreaterThanOrEqual(56);

    // Opening the button shows the same fields and hint above the button.
    await pinToggle.click();
    await expect(pinToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(pinSection.locator('legend')).toHaveText(
      copy.setup.pinLabel,
    );
    await expect(pinSection).toContainText(copy.setup.pinHint);
    await expect(pinSection).not.toContainText('—');

    const newPin = page.locator('#setup-pin-new');
    const confirmPin = page.locator('#setup-pin-confirm');
    const cta = page.getByRole('button', { name: copy.setup.cta });
    await expect(newPin).toHaveAttribute('type', 'password');
    await expect(confirmPin).toHaveAttribute('type', 'password');
    expect((await newPin.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    expect((await confirmPin.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    await expect(newPin).not.toBeFocused();
    await expect
      .poll(async () => {
        const ctaBox = (await cta.boundingBox())!;
        const first = (await newPin.boundingBox())!;
        const second = (await confirmPin.boundingBox())!;
        return (
          first.y >= 0 &&
          first.y + first.height <= ctaBox.y &&
          second.y + second.height <= ctaBox.y
        );
      })
      .toBe(true);

    // PIN is optional: empty keeps Hand to Kid working.
    await expect(cta).toBeEnabled();

    // One filled box says what is missing and blocks hand-off.
    await newPin.fill('4826');
    await expect(pinSection).toContainText(copy.setup.pinIncomplete);
    await expect(cta).toBeDisabled();

    // Different digits show the mismatch and still block.
    await confirmPin.fill('4827');
    await expect(pinSection).toContainText(copy.parents.pinMismatch);
    await expect(cta).toBeDisabled();

    // Clearing both boxes returns to the no-PIN path.
    await newPin.fill('');
    await confirmPin.fill('');
    await expect(pinSection).not.toContainText(copy.setup.pinIncomplete);
    await expect(pinSection).not.toContainText(copy.parents.pinMismatch);
    await expect(cta).toBeEnabled();

    // Matching digits save a salted hash and hand over.
    await newPin.fill('4826');
    await confirmPin.fill('4826');
    await expect(cta).toBeEnabled();
    await cta.click();
    await page
      .getByRole('button', { name: copy.setup.handoff.start })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    await expect(setup).toHaveCount(0);

    const raw = await page.evaluate(() =>
      window.localStorage.getItem('wonderbook.pin.v1'),
    );
    expect(raw).not.toBeNull();
    expect(raw!).not.toContain('4826');
    const record = JSON.parse(raw!);
    expect(Object.keys(record).sort()).toEqual(['hash', 'salt']);
    expect(record.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(record.hash).toMatch(/^[0-9a-f]{64}$/);

    // The gate now asks for the PIN, not the sum.
    await openParentsGate(page);
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    await expect(dialog).toBeVisible();
    const input = dialog.locator('#parents-answer');
    await expect(input).toHaveAttribute('type', 'password');
    await expect(dialog.locator('.gate__label')).toHaveText(
      copy.parents.pinPrompt,
    );
    await input.fill('4826');
    await dialog.getByRole('button', { name: copy.parents.submit }).click();
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
  });

  test('setup PIN starts as one button, closes without saving and clears digits (T-POLISH26)', async ({
    page,
  }, testInfo) => {
    await page.goto('/?setup=1');

    const setup = page.locator('[data-parent-setup]');
    await page.locator('.setup__level[data-level="explorer"]').click();
    await page.locator('[data-setup-choices-toggle]').click();
    const pinSection = setup.locator('[data-setup-pin]');
    const toggle = pinSection.locator('[data-setup-pin-toggle]');
    const cta = page.getByRole('button', { name: copy.setup.cta });

    expect(copy.setup.pinAdd).toBe(
      'Add a parent PIN (you can skip this)',
    );
    await expect(toggle).toHaveText(copy.setup.pinAdd);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(setup.locator('#setup-pin-new')).toHaveCount(0);
    await expect(setup.locator('#setup-pin-confirm')).toHaveCount(0);
    const toggleBox = (await toggle.boundingBox())!;
    expect(toggleBox.height).toBeGreaterThanOrEqual(56);
    expect(toggleBox.height).toBeLessThan(60);

    // With the fields closed, Hand to Kid shows at 1024x768 without scrolling.
    if (testInfo.project.name === 'tablet') {
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      const ctaBox = (await cta.boundingBox())!;
      expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(768.5);
    }

    // A partial PIN opens with the shared messages, then closing clears it.
    await toggle.click();
    await expect(toggle).toContainText(copy.setup.pinClose);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await setup.locator('#setup-pin-new').fill('4826');
    await expect(pinSection).toContainText(copy.setup.pinIncomplete);
    await expect(cta).toBeDisabled();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(setup.locator('#setup-pin-new')).toHaveCount(0);
    await expect(pinSection).not.toContainText(copy.setup.pinIncomplete);
    await expect(cta).toBeEnabled();

    // Matching digits typed before closing still save nothing.
    await toggle.click();
    await setup.locator('#setup-pin-new').fill('4826');
    await setup.locator('#setup-pin-confirm').fill('4826');
    await expect(cta).toBeEnabled();
    await toggle.click();
    await expect(setup.locator('#setup-pin-confirm')).toHaveCount(0);
    await expect(cta).toBeEnabled();
    await cta.click();
    await page
      .getByRole('button', { name: copy.setup.handoff.start })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.pin.v1'),
      ),
    ).toBeNull();
  });

  test('setup keeps a finished PIN when More choices closes and clears a half typed one', async ({
    page,
  }) => {
    await page.goto('/?setup=1');
    const toggle = page.locator('[data-setup-choices-toggle]');
    const first = page.locator('#setup-pin-new');
    const second = page.locator('#setup-pin-confirm');
    await page.locator('.setup__level[data-level="explorer"]').click();
    await toggle.click();
    await page.locator('[data-setup-pin-toggle]').click();

    // The second box and a line of text under it are above the bottom button.
    await expect
      .poll(async () => {
        const box = (await second.boundingBox())!;
        const footer = (await page.locator('.setup__footer').boundingBox())!;
        return footer.y - (box.y + box.height);
      })
      .toBeGreaterThanOrEqual(40);

    await first.fill('48');
    await toggle.click();
    await toggle.click();
    await expect(first).toHaveCount(0);

    await page.locator('[data-setup-pin-toggle]').click();
    await first.fill('4826');
    await second.fill('4826');
    await toggle.click();
    await expect(first).toHaveCount(0);
    await toggle.click();
    await expect(first).toHaveValue('4826');
    await expect(second).toHaveValue('4826');
    await toggle.click();
    await finishSetup(page);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.pin.v1'),
      ),
    ).not.toBeNull();
  });

  test('setup ages look alike and size names stay inside their shape at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'sets its own screen size');
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/?setup=1');
    const tops = await page
      .locator('.setup__level-age')
      .evaluateAll((nodes) =>
        nodes.map((node) => Math.round(node.getBoundingClientRect().top)),
      );
    expect(tops[0]).toBe(tops[1]);

    await page.setViewportSize({ width: 360, height: 740 });
    await page.locator('[data-setup-choices-toggle]').click();
    await page.locator('.setup__size[data-size="xlarge"]').click();
    const room = await page
      .locator('.setup__size[data-size="xlarge"]')
      .evaluate((node) => {
        const range = document.createRange();
        range.selectNodeContents(node.querySelector('.setup__size-name')!);
        const words = range.getBoundingClientRect();
        const pill = node.getBoundingClientRect();
        return Math.min(words.left - pill.left, pill.right - words.right);
      });
    expect(room).toBeGreaterThanOrEqual(8);
  });

  test('setup without a PIN keeps the math gate (T-PIN1b)', async ({
    page,
  }) => {
    await page.goto('/?setup=1');

    const setup = page.locator('[data-parent-setup]');
    await page.locator('[data-setup-choices-toggle]').click();
    await expect(setup.locator('[data-setup-pin]')).toBeVisible();
    await expect(setup).not.toContainText(copy.setup.pinIncomplete);
    const cta = page.getByRole('button', { name: copy.setup.cta });
    await expect(cta).toBeDisabled();
    await setup.locator('.setup__level[data-level="explorer"]').click();
    await expect(cta).toBeEnabled();
    await cta.click();
    await page
      .getByRole('button', { name: copy.setup.handoff.start })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.pin.v1'),
      ),
    ).toBeNull();

    await openParentsGate(page);
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    await expect(dialog).toBeVisible();
    const input = dialog.getByRole('textbox');
    await expect(input).not.toHaveAttribute('type', 'password');
    const question = await dialog.locator('.gate__label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
    expect(numbers).not.toBeNull();
    await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
    await dialog.getByRole('button', { name: copy.parents.submit }).click();
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
  });

  test('setup PIN labels and messages fit and scroll at 360x740 with Extra large text (T-PIN1b)', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/?setup=1');
    await page.locator('.setup__level[data-level="explorer"]').click();
    await page.locator('[data-setup-choices-toggle]').click();
    await page.locator('.setup__size[data-size="xlarge"]').click();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const overflow = () =>
      page.evaluate(() => ({
        page:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
        card:
          document.querySelector('.setup__card')!.scrollWidth -
          document.querySelector('.setup__card')!.clientWidth,
      }));
    expect(await overflow()).toEqual({ page: 0, card: 0 });

    // The closed PIN button's new label stays 56px tall and fits at XL text.
    const toggle = page.locator('[data-setup-pin-toggle]');
    await expect(toggle).toHaveText(copy.setup.pinAdd);
    const toggleBox = (await toggle.boundingBox())!;
    expect(toggleBox.height).toBeGreaterThanOrEqual(56);
    expect(toggleBox.x + toggleBox.width).toBeLessThanOrEqual(360);
    expect(
      await toggle.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);

    await toggle.click();
    await expect(toggle).toContainText(copy.setup.pinClose);
    const openToggleBox = (await toggle.boundingBox())!;
    expect(openToggleBox.height).toBeGreaterThanOrEqual(56);
    expect(openToggleBox.x + openToggleBox.width).toBeLessThanOrEqual(360);
    expect(await overflow()).toEqual({ page: 0, card: 0 });

    const newPin = page.locator('#setup-pin-new');
    const confirmPin = page.locator('#setup-pin-confirm');
    const cta = page.getByRole('button', { name: copy.setup.cta });

    // Both new messages stay inside the card at the smallest phone + XL text.
    await newPin.fill('4826');
    await expect(page.locator('[data-setup-pin]')).toContainText(
      copy.setup.pinIncomplete,
    );
    expect(await overflow()).toEqual({ page: 0, card: 0 });
    await confirmPin.fill('4827');
    await expect(page.locator('[data-setup-pin]')).toContainText(
      copy.parents.pinMismatch,
    );
    expect(await overflow()).toEqual({ page: 0, card: 0 });
    for (const locator of [
      page.locator('#setup-pin-hint'),
      page.locator('[data-setup-pin] .setup__pin-message'),
    ]) {
      const box = await locator.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    }

    // Clear the PIN, focus a field, then shrink the height like an open keyboard.
    await newPin.fill('');
    await confirmPin.fill('');
    await expect(cta).toBeEnabled();
    await confirmPin.focus();
    await page.setViewportSize({ width: 360, height: 400 });
    await confirmPin.scrollIntoViewIfNeeded();
    const inputBox = await confirmPin.boundingBox();
    expect(inputBox).not.toBeNull();
    expect(inputBox!.y).toBeGreaterThanOrEqual(0);
    expect(inputBox!.y + inputBox!.height).toBeLessThanOrEqual(400);
    expect(await overflow()).toEqual({ page: 0, card: 0 });

    await cta.scrollIntoViewIfNeeded();
    const ctaBox = await cta.boundingBox();
    expect(ctaBox).not.toBeNull();
    expect(ctaBox!.y).toBeGreaterThanOrEqual(0);
    expect(ctaBox!.y + ctaBox!.height).toBeLessThanOrEqual(400);
    await cta.click();
    await page
      .getByRole('button', { name: copy.setup.handoff.start })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
  });

  test('nested overlays step back one level at a time', async ({ page }) => {
    await page.goto('/');

    // My Trophies opens first, then Parents' Corner on top of it.
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await parentsButton(page).click();
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();

    // First Back closes only the top overlay, leaving My Trophies open.
    await page.goBack();
    await expect(gate).toBeHidden();
    await expect(trophies).toBeVisible();

    // The next Back closes My Trophies instead of leaving the app.
    await page.goBack();
    await expect(trophies).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
  });

  test('Back closes the Lock gate over Explore while a new badge waits (T-FIX38c)', async ({
    page,
  }) => {
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [FULL_STORIES[0].id]);
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await openParentsGate(page);
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();

    await page.goBack();
    await expect(gate).toBeHidden();
    await closeTrophies(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(badge).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('Back closes the Lock gate when it opens before a waiting badge mounts (T-FIX38c)', async ({
    page,
  }) => {
    await page.addInitScript((ids) => {
      if (!window.localStorage.getItem('wonderbook.read.v1')) {
        window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
      }
      const probe = window as unknown as { __wbNotebookReads?: number };
      probe.__wbNotebookReads = 0;
      const originalGetAll = IDBObjectStore.prototype.getAll;
      IDBObjectStore.prototype.getAll = function (
        this: IDBObjectStore,
        ...args: []
      ) {
        const request = originalGetAll.apply(this, args);
        // Hold the answer until the gate is open, then let it through.
        let held = false;
        request.addEventListener('success', (event) => {
          if (held) return;
          held = true;
          event.stopImmediatePropagation();
          const wait = () => {
            if (!document.querySelector('form.gate')) {
              window.setTimeout(wait, 20);
              return;
            }
            request.dispatchEvent(new Event('success'));
            probe.__wbNotebookReads = (probe.__wbNotebookReads ?? 0) + 1;
          };
          wait();
        });
        return request;
      };
      const openLock = () => {
        // My Trophies first, then the lock inside it, as soon as each shows.
        const lock = document.querySelector<HTMLElement>(
          '[data-parents-trigger]',
        );
        if (lock) {
          lock.click();
          return true;
        }
        if (!document.querySelector('[data-trophies-panel]')) {
          document
            .querySelector<HTMLElement>('[data-trophies-trigger]')
            ?.click();
        }
        return false;
      };
      const watchForLock = () => {
        if (openLock()) return;
        const observer = new MutationObserver(() => {
          if (openLock()) observer.disconnect();
        });
        observer.observe(document.documentElement, {
          childList: true,
          subtree: true,
        });
      };
      if (document.documentElement) watchForLock();
      else document.addEventListener('DOMContentLoaded', watchForLock);
    }, [FULL_STORIES[0].id]);

    await page.goto('/');
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();

    // Let the async badge check finish while the gate is already open. The
    // earned badge card must wait instead of mounting on top of the gate.
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { __wbNotebookReads?: number })
              .__wbNotebookReads ?? 0,
        ),
      )
      .toBeGreaterThanOrEqual(1);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }),
    );
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    await page.goBack();
    await expect(gate).toBeHidden();
    await closeTrophies(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(
      page.locator('[data-badge-celebration="first-story"]'),
    ).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('parents corner lists bundled photo credits as plain text', async ({
    page,
  }, testInfo) => {
    const creditRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('attribution.json')) {
        creditRequests.push(request.url());
      }
    });

    await page.goto('/');

    // Credits stay out of Kid Mode until the parental gate is solved.
    await expect(page.locator('[data-parents-credits]')).toHaveCount(0);
    expect(creditRequests).toEqual([]);

    await openParentsGate(page);
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-parents-credits]')).toHaveCount(0);
    expect(creditRequests).toEqual([]);

    const input = dialog.getByRole('textbox');
    await expect(input).toHaveAttribute(
      'placeholder',
      copy.parents.answerPlaceholder,
    );
    expect(copy.parents.answerPlaceholder).toBe('Type the answer');
    expect(copy.parents.wrong).toBe(
      "That answer isn't right. Here's a new one.",
    );
    await unlockParents(page, { gateOpen: true });

    // Unlocking swaps the compact gate for the full-screen Parents' Corner.
    await expect(dialog).toHaveAttribute('data-modal-variant', 'fullscreen');
    const dialogBox = await dialog.boundingBox();
    expect(dialogBox).not.toBeNull();
    if (testInfo.project.name === 'phone') {
      expect(dialogBox!.x).toBeLessThanOrEqual(1);
      expect(dialogBox!.width).toBeGreaterThanOrEqual(PHONE.width - 1);
      expect(dialogBox!.height).toBeGreaterThanOrEqual(PHONE.height - 1);
    } else {
      // A real full page: no dimmed sides, so a stray touch there never
      // closes it and sends the grown-up back to the sum.
      expect(dialogBox!.width).toBeGreaterThanOrEqual(TABLET.width - 1);
      expect(dialogBox!.height).toBeGreaterThanOrEqual(TABLET.height - 1);
      await page.mouse.click(12, TABLET.height / 2);
      await expect(dialog).toBeVisible();
      expect(
        await dialog.evaluate((node) => getComputedStyle(node).outlineStyle),
      ).toBe('none');
      const column = await dialog
        .locator('[data-parents-rows]')
        .boundingBox();
      expect(column!.width).toBeLessThanOrEqual(700);
    }

    const privacyRow = await openParentsRow(page, 'privacy');
    const credits = privacyRow.locator('[data-parents-credits]');
    await expect(credits).toBeVisible();
    const summary = credits.locator('[data-parents-credits-summary]');
    await expect(summary).toContainText(copy.parents.creditsTitle);
    expect(copy.parents.creditsTitle).toBe('Photo & Media Credits');
    await expect
      .poll(() => creditRequests.length)
      .toBe(2);
    expect(
      creditRequests.some((url) => url.includes('/media/articles/attribution.json')),
    ).toBe(true);
    expect(
      creditRequests.some((url) => url.includes('/media/sounds/attribution.json')),
    ).toBe(true);

    // Credits stay collapsed in one quiet accordion until a grown-up opens it.
    const items = credits.locator('[data-photo-credit]');
    await expect(items).toHaveCount(attribution.length);
    const isOpen = () =>
      credits.evaluate((node) => (node as HTMLDetailsElement).open);
    expect(await isOpen()).toBe(false);
    await expect(items.first()).toBeHidden();

    await summary.click();
    expect(await isOpen()).toBe(true);
    await expect(items.first()).toBeVisible();
    // The thank you sits first, above the long photo list, not below it.
    const thanks = credits.locator('.parents-credits__panel > :first-child');
    await expect(thanks).toContainText(copy.parents.thanksBody);
    await expect(thanks).toBeVisible();
    await expect(summary).toContainText(
      copy.parents.creditsCount.replace('{count}', String(attribution.length)),
    );

    // Every bundled photo plate is credited with a clean story title (no raw
    // Wikimedia file names) plus author and license. Extra story photos have
    // their own row and file-based id, so each one is checked too.
    const photoId = (file: string) =>
      file.split('/').pop()?.replace(/\.[^.]+$/, '') ?? file;
    // All rows are read in one go: one check per row took longer with every new
    // photo, until the test ran out of time (run #614).
    const plain = (text: string) => text.replace(/\s+/g, ' ').trim();
    const rows = await items.evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.getAttribute('data-photo-credit') ?? '',
        text: node.textContent ?? '',
      })),
    );
    const rowText = new Map(rows.map((row) => [row.id, plain(row.text)]));
    const wrongRows = attribution.flatMap((credit) => {
      const id = photoId(credit.file);
      const text = rowText.get(id) ?? '';
      const storyTitle =
        FULL_STORIES.find((article) => article.id === credit.article)
          ?.title ?? credit.article;
      return [storyTitle, credit.author, credit.license]
        .filter((part) => !text.includes(plain(part)))
        .map((part) => `${id} does not say "${part}"`);
    });
    expect(wrongRows).toEqual([]);
    expect(rows).toHaveLength(attribution.length);
    expect(new Set(rows.map((row) => row.id))).toEqual(
      new Set(attribution.map((credit) => photoId(credit.file))),
    );

    for (const rawName of [
      'Bluewhale877',
      'Axolotl ganz',
      'Bee October 2007-1',
      'Al Khazneh Petra edit 2',
      'Pont du Gard BLS',
    ]) {
      await expect(credits).not.toContainText(rawName);
    }

    // Sound Lab calls and photos have their own plain group with animal names
    // and licenses, never raw audio filenames or links.
    const soundGroup = credits.locator('[data-parents-sound-credits]');
    await expect(soundGroup).toHaveCount(1);
    await expect(soundGroup).toContainText(copy.parents.soundCreditsTitle);
    await expect(soundGroup).toContainText(copy.parents.soundCreditsBody);
    const soundRows = soundGroup.locator('[data-sound-credit]');
    await expect(soundRows).toHaveCount(soundAttribution.length);
    const soundNames = new Map<string, string>(
      soundsData.sounds.map((sound): [string, string] => [
        sound.id,
        soundDisplayName(sound),
      ]),
    );
    for (const credit of soundAttribution) {
      const row = soundGroup.locator(
        `[data-sound-credit="${credit.id}-${credit.kind}"]`,
      );
      await expect(row).toContainText(soundNames.get(credit.id) ?? credit.id);
      await expect(row).toContainText(
        credit.kind === 'audio'
          ? copy.parents.soundCreditsAudio.split('{')[0].trim()
          : copy.parents.soundCreditsPhoto.split('{')[0].trim(),
      );
      await expect(row).toContainText(credit.author);
      await expect(row).toContainText(credit.license);
    }
    for (const rawName of [
      'Blue whale atlantic1.ogg',
      'LaughingKookaburra.ogg',
      'Spotted owlet.ogg',
      '439280 schots angry-tiger.wav',
      'Chorus cicada.jpg',
      'Human heart beating at 61 bpm',
      'Snore man 50 years 160 kg.ogg',
      'Thunder 01.ogg',
      'Rain and thunder (1).ogg',
      'Strong winds before the Rain.ogg',
      'Yellowstone sound library - Big Anemone Geyser',
      'Eruption of Mount St. Helens',
    ]) {
      await expect(soundGroup).not.toContainText(rawName);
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

    // The compact list stacks in one column on both phone and tablet.
    const firstBox = await items.nth(0).boundingBox();
    const secondBox = await items.nth(1).boundingBox();
    expect(firstBox).not.toBeNull();
    expect(secondBox).not.toBeNull();
    expect(secondBox!.y).toBeGreaterThanOrEqual(firstBox!.y + firstBox!.height);

    // Scrolling the credits body keeps the pinned top bar and its single Back
    // exit clear of the credit list, even at the very bottom of the long list.
    await expect(privacyRow.locator('[data-overlay-close]')).toHaveCount(0);
    const dialogBody = privacyRow.locator('[data-modal-body]');
    const dialogBar = privacyRow.locator('[data-modal-bar]');
    await dialogBody.evaluate((body) => {
      body.scrollTop = body.scrollHeight;
    });
    expect(await dialogBody.evaluate((body) => body.scrollTop)).toBeGreaterThan(
      0,
    );
    const barBox = await dialogBar.boundingBox();
    const bodyBox = await dialogBody.boundingBox();
    const backBox = await privacyRow
      .locator('[data-parents-row-back]')
      .boundingBox();
    const lastCreditBox = await items.last().boundingBox();
    expect(barBox).not.toBeNull();
    expect(bodyBox).not.toBeNull();
    expect(backBox).not.toBeNull();
    expect(lastCreditBox).not.toBeNull();
    expect(barBox!.y + barBox!.height).toBeLessThanOrEqual(bodyBox!.y + 1);
    expect(backBox!.y + backBox!.height).toBeLessThanOrEqual(bodyBox!.y + 1);
    const overlaps = (a: NonNullable<typeof backBox>, b: NonNullable<typeof backBox>) =>
      !(
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y
      );
    expect(overlaps(backBox!, lastCreditBox!)).toBe(false);
    await expect(items.last()).toBeVisible();

    // Android / browser Back closes one layer at a time.
    await page.goBack();
    await expect(privacyRow).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('credits list story text sources for every manifest story behind the gate', async ({
    page,
  }) => {
    await page.goto('/');

    // Story text credits never leak into Kid Mode.
    await expect(page.locator('[data-parents-story-credits]')).toHaveCount(0);

    const dialog = await unlockParents(page);
    const privacyRow = await openParentsRow(page, 'privacy');

    const credits = privacyRow.locator('[data-parents-credits]');
    await expect(credits).toBeVisible();
    const storyGroup = credits.locator('[data-parents-story-credits]');
    await expect(storyGroup).toHaveCount(1);

    // The group sits inside the closed-by-default credits accordion.
    const isOpen = () =>
      credits.evaluate((node) => (node as HTMLDetailsElement).open);
    expect(await isOpen()).toBe(false);
    await expect(storyGroup).toBeHidden();

    await credits.locator('[data-parents-credits-summary]').click();
    expect(await isOpen()).toBe(true);
    await expect(storyGroup).toBeVisible();
    await expect(storyGroup).toContainText(copy.parents.storyCreditsTitle);
    await expect(storyGroup).toContainText(copy.parents.storyCreditsBody);
    expect(copy.parents.storyCreditsBody).toBe(
      'Text adapted from Simple English Wikipedia articles by Wikipedia contributors, CC BY-SA 4.0. Shortened and rewritten for kids.',
    );
    await expect(storyGroup).toContainText('CC BY-SA 4.0');

    // Every manifest story is listed with its story title and wiki article.
    const rows = storyGroup.locator('[data-story-credit]');
    await expect(rows).toHaveCount(manifest.starter_articles.length);
    for (const article of manifest.starter_articles) {
      const row = storyGroup.locator(`[data-story-credit="${article.id}"]`);
      await expect(row).toContainText(article.title);
      await expect(row).toContainText(
        article.simple_wiki ?? article.en_wiki ?? article.title,
      );
    }

    // Plain text only: no links, buttons or external URLs in the credit list.
    await expect(
      storyGroup.locator('a, button, [role="link"], [tabindex]'),
    ).toHaveCount(0);
    await expect(storyGroup).not.toContainText('—');
    await expect(storyGroup).not.toContainText('http');

    // The list stacks in one column and never scrolls sideways on either size.
    expect(
      await storyGroup.evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThanOrEqual(1);
    const firstBox = await rows.nth(0).boundingBox();
    const secondBox = await rows.nth(1).boundingBox();
    expect(firstBox).not.toBeNull();
    expect(secondBox).not.toBeNull();
    expect(secondBox!.y).toBeGreaterThanOrEqual(firstBox!.y + firstBox!.height);

    // Android / browser Back closes one layer at a time.
    await page.goBack();
    await expect(privacyRow).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('one malformed photo credit is skipped instead of hiding valid credits', async ({
    page,
  }) => {
    await page.route('**/media/articles/attribution.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          ...attribution,
          { article: 'broken-plate', title: 'Broken plate' },
        ]),
      });
    });

    await page.goto('/');
    const dialog = await unlockParents(page);
    const privacyRow = await openParentsRow(page, 'privacy');

    const credits = privacyRow.locator('[data-parents-credits]');
    await expect(credits).toBeVisible();
    await credits.locator('[data-parents-credits-summary]').click();
    const items = credits.locator('[data-photo-credit]');
    await expect(items).toHaveCount(attribution.length);
    await expect(
      credits.locator('[data-photo-credit="broken-plate"]'),
    ).toHaveCount(0);
    await expect(
      credits.locator('[data-photo-credit="blue-whale"]'),
    ).toContainText(attribution[0].author);
    await expect(credits).not.toContainText(copy.parents.creditsError);
    const fit = await credits.evaluate((node) => ({
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));
    expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth + 1);

    await page.goBack();
    await expect(privacyRow).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('the parent gate fits a 390x500 screen with the keyboard open', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await page.setViewportSize({ width: 390, height: 500 });
    await page.goto('/');
    await openParentsGate(page);
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    await expect(dialog).toBeVisible();
    const panelBox = (await dialog.boundingBox())!;
    expect(panelBox.y).toBeGreaterThanOrEqual(0);
    expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(500.5);

    const input = dialog.getByRole('textbox');
    const submit = dialog.getByRole('button', { name: copy.parents.submit });
    await input.scrollIntoViewIfNeeded();
    const inputBox = (await input.boundingBox())!;
    expect(inputBox.y).toBeGreaterThanOrEqual(panelBox.y);
    expect(inputBox.y + inputBox.height).toBeLessThanOrEqual(
      Math.min(500, panelBox.y + panelBox.height) + 0.5,
    );

    const question = await dialog.locator('.gate__label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/)!;
    await input.fill(String(Number(numbers[1]) * Number(numbers[2])));
    await submit.scrollIntoViewIfNeeded();
    const submitBox = (await submit.boundingBox())!;
    expect(submitBox.y).toBeGreaterThanOrEqual(0);
    expect(submitBox.y + submitBox.height).toBeLessThanOrEqual(500.5);
    await submit.click();
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
  });

  test('gate closes from the shared X or a backdrop tap before unlock', async ({
    page,
  }) => {
    await page.goto('/');

    const dialog = page.getByRole('dialog', { name: copy.parents.title });

    await openParentsGate(page);
    await expect(dialog).toBeVisible();

    // The compact locked gate has one exit only: the X, never a bottom button.
    await expect(
      dialog.getByRole('button', { name: copy.parents.submit }),
    ).toHaveClass(/wb-btn/);
    await expect(
      dialog.getByRole('button', { name: copy.parents.close }),
    ).toHaveCount(0);

    // The X is the same 56px kid target the story dialogs use.
    const close = dialog.locator('[data-overlay-close]');
    await expect(close).toHaveAttribute('aria-label', copy.app.closeOverlay);
    const box = await close.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(56);
    expect(box!.height).toBeGreaterThanOrEqual(56);

    // The X sits fully inside the gate panel with an even top and right gap.
    const gateBox = await dialog.boundingBox();
    expect(gateBox).not.toBeNull();
    const topGap = box!.y - gateBox!.y;
    const rightGap = gateBox!.x + gateBox!.width - (box!.x + box!.width);
    expect(topGap).toBeGreaterThanOrEqual(12);
    expect(rightGap).toBeGreaterThanOrEqual(12);
    expect(Math.abs(topGap - rightGap)).toBeLessThanOrEqual(1);
    expect(box!.x).toBeGreaterThanOrEqual(gateBox!.x);
    expect(box!.x + box!.width).toBeLessThanOrEqual(gateBox!.x + gateBox!.width);
    expect(box!.y).toBeGreaterThanOrEqual(gateBox!.y);
    expect(box!.y + box!.height).toBeLessThanOrEqual(
      gateBox!.y + gateBox!.height,
    );

    await close.click();
    await expect(dialog).toBeHidden();
    // My Trophies is right below, so it gets the keyboard focus back.
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    expect(
      await page.evaluate(() =>
        Boolean(document.activeElement?.closest('[role="dialog"]')),
      ),
    ).toBe(true);

    // A backdrop tap closes the locked gate too, never unlocking it.
    await openParentsGate(page);
    await expect(dialog).toBeVisible();
    await page.locator('.overlay').last().click({ position: { x: 4, y: 4 } });
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-parents-prefs]')).toHaveCount(0);
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();

    // A drag from inside the panel onto the backdrop never closes the dialog.
    await openParentsGate(page);
    await expect(dialog).toBeVisible();
    const panelBox = await dialog.boundingBox();
    const overlayBox = await page.locator('.overlay').last().boundingBox();
    expect(panelBox).not.toBeNull();
    expect(overlayBox).not.toBeNull();
    const panelCenter = {
      x: panelBox!.x + panelBox!.width / 2,
      y: panelBox!.y + panelBox!.height - 12,
    };
    const backdropCorner = {
      x: overlayBox!.x + 4,
      y: overlayBox!.y + 4,
    };

    await page.mouse.move(panelCenter.x, panelCenter.y);
    await page.mouse.down();
    await page.mouse.move(backdropCorner.x, backdropCorner.y, { steps: 6 });
    await page.mouse.up();
    await expect(dialog).toBeVisible();

    // A press that starts on the backdrop and releases over the panel stays open.
    await page.mouse.move(backdropCorner.x, backdropCorner.y);
    await page.mouse.down();
    await page.mouse.move(panelCenter.x, panelCenter.y, { steps: 6 });
    await page.mouse.up();
    await expect(dialog).toBeVisible();

    // A clean backdrop click still closes it.
    await page.locator('.overlay').last().click({ position: { x: 4, y: 4 } });
    await expect(dialog).toBeHidden();
  });

  test('gate rests for 30 seconds after three wrong answers', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');

    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    await openParentsGate(page);
    await expect(dialog).toBeVisible();

    const form = dialog.locator('form.gate');
    const input = dialog.getByRole('textbox');
    const submit = dialog.getByRole('button', { name: copy.parents.submit });
    const readQuestion = async () => {
      const question = await dialog.locator('.gate__label').innerText();
      const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
      expect(numbers).not.toBeNull();
      return { a: Number(numbers![1]), b: Number(numbers![2]) };
    };
    const storedGate = () =>
      page.evaluate(() => window.localStorage.getItem('wonderbook.gate.v1'));

    // The sum is two-digit x one-digit: a grown-up can do it in their head.
    const first = await readQuestion();
    expect(first.a).toBeGreaterThanOrEqual(13);
    expect(first.a).toBeLessThanOrEqual(19);
    expect(first.b).toBeGreaterThanOrEqual(6);
    expect(first.b).toBeLessThanOrEqual(9);

    // Two wrong tries, then a close and reopen: the tries are remembered.
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const { a, b } = await readQuestion();
      await input.fill(String(a * b + 1));
      await submit.click();
      await expect(form).toHaveAttribute('data-gate-locked', 'false');
    }
    expect(JSON.parse((await storedGate()) ?? '{}')).toEqual({
      wrongAttempts: 2,
      lockedUntil: 0,
    });

    await page.goBack();
    await expect(dialog).toBeHidden();
    await openParentsGate(page);
    await expect(dialog).toBeVisible();

    // The third wrong answer still puts the gate to rest after reopening.
    const last = await readQuestion();
    await input.fill(String(last.a * last.b + 1));
    await submit.click();

    await expect(form).toHaveAttribute('data-gate-locked', 'true');
    await expect(input).toBeDisabled();
    await expect(submit).toBeDisabled();
    await expect(dialog.locator('[data-gate-lock-message]')).toContainText(
      '30 seconds',
    );
    await expect(page.locator('[data-parents-prefs]')).toHaveCount(0);

    const storedLock = JSON.parse((await storedGate()) ?? '{}');
    expect(storedLock.wrongAttempts).toBe(0);
    expect(storedLock.lockedUntil).toBeGreaterThan(0);

    // Closing with Back and reopening does not skip the rest.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await openParentsGate(page);
    await expect(dialog).toBeVisible();
    await expect(form).toHaveAttribute('data-gate-locked', 'true');
    await expect(input).toBeDisabled();

    // A full cold start cannot skip the rest either.
    await reloadSettled(page);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
    await openParentsGate(page);
    await expect(dialog).toBeVisible();
    await expect(form).toHaveAttribute('data-gate-locked', 'true');
    await expect(input).toBeDisabled();

    // Once the 30 seconds pass a fresh sum works again and the rest is cleared.
    await page.clock.fastForward(31_000);
    await expect(form).toHaveAttribute('data-gate-locked', 'false');
    await expect(input).toBeEnabled();
    // Submit stays off until something is typed (T-FIX50).
    await expect(submit).toBeDisabled();
    expect(await storedGate()).toBeNull();

    await unlockParents(page, { gateOpen: true });
  });

  test('empty gate submits never count as wrong tries or lock the gate', async ({
    page,
  }) => {
    await page.goto('/');
    await openParentsGate(page);
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    const form = dialog.locator('form.gate');
    const input = dialog.getByRole('textbox');
    const submit = dialog.getByRole('button', { name: copy.parents.submit });
    const storedGate = () =>
      page.evaluate(() => window.localStorage.getItem('wonderbook.gate.v1'));

    // Nothing typed yet: Submit is off, so the gold is gone and it is flat grey.
    await expect(submit).toBeDisabled();
    const style = await submit.evaluate((node) => {
      const computed = getComputedStyle(node);
      return {
        background: computed.backgroundColor,
        image: computed.backgroundImage,
        boxShadow: computed.boxShadow,
      };
    });
    expect(style).toEqual({
      background: await computedToken(page, '--surface-sunk'),
      image: 'none',
      boxShadow: 'none',
    });

    // Keyboard submits with an empty box never count as wrong tries.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await input.press('Enter');
      await form.evaluate((node) => {
        node.dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        );
      });
    }
    await expect(form).toHaveAttribute('data-gate-locked', 'false');
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    expect(await storedGate()).toBeNull();

    // Spaces are ignored too, so the box stays empty and Submit stays off.
    await input.fill('   ');
    await expect(input).toHaveValue('');
    await expect(submit).toBeDisabled();

    // Typing a number turns Submit on and still counts a real wrong try.
    await input.fill('1');
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    expect(JSON.parse((await storedGate()) ?? '{}')).toEqual({
      wrongAttempts: 1,
      lockedUntil: 0,
    });
  });

  test('the wrong answer message is gone once the 30 second rest ends', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');
    await openParentsGate(page);
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    const form = dialog.locator('form.gate');
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await dialog.getByRole('textbox').fill('1');
      await dialog.getByRole('button', { name: copy.parents.submit }).click();
    }
    await expect(form).toHaveAttribute('data-gate-locked', 'true');
    await page.clock.fastForward(31_000);
    await expect(form).toHaveAttribute('data-gate-locked', 'false');
    await expect(dialog.locator('#parents-error')).toHaveCount(0);
  });

  test('a rest saved before the clock moved back never lasts past 30 seconds', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    // A rest that ends a full day from now, as if the clock was set back a day.
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.gate.v1',
        JSON.stringify({
          wrongAttempts: 0,
          lockedUntil: Date.now() + 24 * 60 * 60 * 1000,
        }),
      );
    });
    await page.goto('/');

    await openParentsGate(page);
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    const form = dialog.locator('form.gate');
    await expect(form).toHaveAttribute('data-gate-locked', 'true');
    await expect(dialog.locator('[data-gate-lock-message]')).toContainText(
      '30 seconds',
    );

    await page.clock.fastForward(31_000);
    await expect(form).toHaveAttribute('data-gate-locked', 'false');
    await expect(dialog.getByRole('textbox')).toBeEnabled();

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('parent PIN can be set, stored as a hash, and unlocks Parents Corner', async ({
    page,
  }) => {
    await page.goto('/');
    const dialog = await unlockParents(page);
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    await expect(page.locator('[data-parents-row="pin"]')).toContainText(
      copy.parents.rowPinNotSet,
    );

    const pinRow = await openParentsRow(page, 'pin');
    const panel = pinRow.locator('[data-parents-pin]');
    await expect(panel).toBeVisible();
    const setButton = panel.locator('[data-parents-pin-set]');
    expect((await setButton.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    await setButton.click();

    const newPin = panel.locator('#parents-pin-new');
    const confirmPin = panel.locator('#parents-pin-confirm');
    const save = panel.locator('[data-parents-pin-save]');
    await expect(newPin).toHaveAttribute('type', 'password');
    await expect(confirmPin).toHaveAttribute('type', 'password');
    expect((await newPin.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    await expect(save).toBeDisabled();

    // Save stays off until both fields have the same 4 digits.
    await newPin.fill('4826');
    await expect(save).toBeDisabled();
    await confirmPin.fill('4');
    await expect(save).toBeDisabled();
    await expect(panel).toContainText(copy.setup.pinIncomplete);
    await expect(panel).not.toContainText(copy.parents.pinMismatch);
    await confirmPin.fill('4827');
    await expect(save).toBeDisabled();
    await expect(panel).toContainText(copy.parents.pinMismatch);
    await confirmPin.fill('4826');
    await expect(save).toBeEnabled();
    await save.click();
    await expect(panel.locator('[data-parents-pin-status="saved"]')).toHaveText(
      copy.parents.pinSaved,
    );
    await expect(panel.locator('[data-parents-pin-change]')).toBeVisible();
    await expect(panel.locator('[data-parents-pin-remove]')).toBeVisible();

    // Saved value is a salted hash, never the plain digits.
    const raw = await page.evaluate(() =>
      window.localStorage.getItem('wonderbook.pin.v1'),
    );
    expect(raw).not.toBeNull();
    expect(raw!).not.toContain('4826');
    const record = JSON.parse(raw!);
    expect(Object.keys(record).sort()).toEqual(['hash', 'salt']);
    expect(record.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(record.hash).toMatch(/^[0-9a-f]{64}$/);

    // Back closes the PIN row first, shows the new line, then closes Parents'
    // Corner; reopening asks for the PIN.
    await page.goBack();
    await expect(pinRow).toBeHidden();
    await expect(page.locator('[data-parents-row="pin"]')).toContainText(
      copy.parents.rowPinSet,
    );
    await page.goBack();
    await expect(dialog).toBeHidden();
    await openParentsGate(page);
    await expect(dialog).toBeVisible();
    const input = dialog.locator('#parents-answer');
    await expect(input).toHaveAttribute('type', 'password');
    await expect(dialog.locator('.gate__label')).toHaveText(
      copy.parents.pinPrompt,
    );
    await expect(dialog.locator('[data-parents-prefs]')).toHaveCount(0);

    // Back closes the locked gate without unlocking it.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await openParentsGate(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-parents-prefs]')).toHaveCount(0);

    // Short or empty PIN never submits or counts as a wrong try.
    const form = dialog.locator('form.gate');
    const submit = dialog.getByRole('button', { name: copy.parents.submit });
    await input.fill('12');
    await expect(submit).toBeDisabled();
    await form.evaluate((node) => {
      node.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
    });
    await expect(form).toHaveAttribute('data-gate-locked', 'false');
    await expect(dialog.getByRole('alert')).toHaveCount(0);

    // The right PIN opens Parents' Corner.
    await input.fill('4826');
    await submit.click();
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    const openedPin = await openParentsRow(page, 'pin');
    await expect(openedPin.locator('[data-parents-pin]')).toBeVisible();
  });

  test('the PIN button keeps a gap from the words above it', async ({ page }) => {
    await seedKidMode(page);
    await page.goto('/');
    await unlockParents(page);
    await openParentsRow(page, 'pin');
    const words = (await page.locator('.parents-pin__body').boundingBox())!;
    const button = (await page.locator('.parents-pin__button').first().boundingBox())!;
    expect(button.y - (words.y + words.height)).toBeGreaterThanOrEqual(11);
  });

  test('PIN and sum share three tries, the 30 second rest and Forgot PIN', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    const record = await pinRecord('4826');
    await page.addInitScript((value) => {
      window.localStorage.setItem('wonderbook.pin.v1', value);
    }, record);
    await page.goto('/');

    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    await openParentsGate(page);
    await expect(dialog).toBeVisible();

    const form = dialog.locator('form.gate');
    const input = dialog.locator('#parents-answer');
    const submit = dialog.getByRole('button', { name: copy.parents.submit });
    const storedGate = () =>
      page.evaluate(() => window.localStorage.getItem('wonderbook.gate.v1'));
    await expect(input).toHaveAttribute('type', 'password');

    // Two wrong PINs keep the shared count.
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      await input.fill(attempt === 1 ? '1111' : '2222');
      await submit.click();
      await expect(dialog.getByRole('alert')).toHaveText(copy.parents.wrongPin);
      await expect(form).toHaveAttribute('data-gate-locked', 'false');
    }
    expect(JSON.parse((await storedGate()) ?? '{}')).toEqual({
      wrongAttempts: 2,
      lockedUntil: 0,
    });

    // Forgot PIN shows the sum without giving extra tries.
    const forgot = dialog.locator('[data-gate-forgot-pin]');
    expect((await forgot.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    await forgot.click();
    await expect(dialog.locator('.gate__label')).toContainText('×');
    await expect(input).toHaveAttribute('type', 'text');
    expect(JSON.parse((await storedGate()) ?? '{}')).toEqual({
      wrongAttempts: 2,
      lockedUntil: 0,
    });

    // The third wrong answer, now on the sum, locks both ways for 30s.
    const question = await dialog.locator('.gate__label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/)!;
    await input.fill(String(Number(numbers[1]) * Number(numbers[2]) + 1));
    await submit.click();
    await expect(form).toHaveAttribute('data-gate-locked', 'true');
    await expect(input).toBeDisabled();
    await expect(submit).toBeDisabled();
    await expect(dialog.locator('[data-gate-lock-message]')).toContainText(
      '30 seconds',
    );
    await expect(dialog.locator('[data-parents-prefs]')).toHaveCount(0);

    // Back and reopen still shows the rest, then it clears after 30 seconds.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await openParentsGate(page);
    await expect(dialog).toBeVisible();
    await expect(form).toHaveAttribute('data-gate-locked', 'true');
    await page.clock.fastForward(31_000);
    await expect(form).toHaveAttribute('data-gate-locked', 'false');
    await expect(input).toBeEnabled();
    expect(await storedGate()).toBeNull();
  });

  test('PIN can be changed, removed, and cleared by local reset', async ({
    page,
  }) => {
    const record = await pinRecord('4826');
    await page.addInitScript((value) => {
      window.localStorage.setItem('wonderbook.pin.v1', value);
    }, record);
    await page.goto('/');

    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    await openParentsGate(page);
    await dialog.locator('#parents-answer').fill('4826');
    await dialog.getByRole('button', { name: copy.parents.submit }).click();
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    const pinRow = await openParentsRow(page, 'pin');

    // Change PIN asks twice and saves the new one.
    const panel = pinRow.locator('[data-parents-pin]');
    await panel.locator('[data-parents-pin-change]').click();
    const newPin = panel.locator('#parents-pin-new');
    const confirmPin = panel.locator('#parents-pin-confirm');
    const save = panel.locator('[data-parents-pin-save]');
    await expect(newPin).toHaveValue('');
    await newPin.fill('7351');
    await confirmPin.fill('7351');
    await save.click();
    await expect(panel.locator('[data-parents-pin-status="saved"]')).toBeVisible();

    await page.goBack();
    await expect(pinRow).toBeHidden();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await openParentsGate(page);
    await expect(dialog.locator('#parents-answer')).toHaveAttribute(
      'type',
      'password',
    );
    await dialog.locator('#parents-answer').fill('7351');
    await dialog.getByRole('button', { name: copy.parents.submit }).click();
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    await openParentsRow(page, 'pin');

    // Remove PIN needs two taps; Cancel backs out and one tap keeps it.
    const remove = panel.locator('[data-parents-pin-remove]');
    const readPin = () =>
      page.evaluate(() => window.localStorage.getItem('wonderbook.pin.v1'));
    await remove.click();
    await expect(remove).toHaveText(copy.parents.pinRemoveConfirm);
    await expect(
      panel.locator('[data-parents-pin-remove-cancel]'),
    ).toHaveText(copy.parents.pinCancelButton);
    expect(await readPin()).not.toBeNull();
    await panel.locator('[data-parents-pin-remove-cancel]').click();
    await expect(remove).toHaveText(copy.parents.pinRemoveButton);
    expect(await readPin()).not.toBeNull();
    await remove.click();
    await expect(remove).toHaveText(copy.parents.pinRemoveConfirm);
    expect(await readPin()).not.toBeNull();
    await remove.click();
    await expect(panel.locator('[data-parents-pin-status="removed"]')).toHaveText(
      copy.parents.pinRemoved,
    );
    await expect(panel.locator('[data-parents-pin-set]')).toBeVisible();
    expect(await readPin()).toBeNull();

    await page.goBack();
    await expect(pinRow).toBeHidden();
    await expect(page.locator('[data-parents-row="pin"]')).toContainText(
      copy.parents.rowPinNotSet,
    );
    await page.goBack();
    await expect(dialog).toBeHidden();
    await openParentsGate(page);
    await expect(dialog.locator('.gate__label')).toContainText('×');
    await expect(dialog.locator('#parents-answer')).toHaveAttribute(
      'type',
      'text',
    );

    // Set one again, then Local Data Reset removes it with every saved key.
    const question = await dialog.locator('.gate__label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/)!;
    await dialog
      .locator('#parents-answer')
      .fill(String(Number(numbers[1]) * Number(numbers[2])));
    await dialog.getByRole('button', { name: copy.parents.submit }).click();
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    await openParentsRow(page, 'pin');
    await panel.locator('[data-parents-pin-set]').click();
    await panel.locator('#parents-pin-new').fill('2468');
    await panel.locator('#parents-pin-confirm').fill('2468');
    await panel.locator('[data-parents-pin-save]').click();
    await expect(panel.locator('[data-parents-pin-status="saved"]')).toBeVisible();
    await page.goBack();
    await expect(pinRow).toBeHidden();
    await expect(page.locator('[data-parents-row="pin"]')).toContainText(
      copy.parents.rowPinSet,
    );

    const resetRow = await openParentsRow(page, 'reset');
    await resetRow.locator('[data-parents-reset-button]').click();
    await expect(
      resetRow.locator('[data-parents-reset-confirm-button]'),
    ).toBeInViewport({ ratio: 1 });
    await resetRow.locator('[data-parents-reset-confirm-button]').click();
    await expect(page.locator('[data-parent-setup]')).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.pin.v1'),
      ),
    ).toBeNull();
  });

  test('Forgot PIN during a slow PIN check opens a clean sum (T-FIX62)', async ({
    page,
  }) => {
    const record = await pinRecord('4826');
    await page.addInitScript((value) => {
      window.localStorage.setItem('wonderbook.pin.v1', value);
    }, record);
    await page.goto('/');
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    await openParentsGate(page);
    await expect(dialog).toBeVisible();

    await page.evaluate(() => {
      const testWindow = window as unknown as { __wbDigestPending?: boolean };
      const original = crypto.subtle.digest.bind(crypto.subtle);
      Object.defineProperty(crypto.subtle, 'digest', {
        configurable: true,
        value: (algorithm: AlgorithmIdentifier, data: BufferSource) => {
          testWindow.__wbDigestPending = true;
          return new Promise<ArrayBuffer>((resolve, reject) => {
            window.setTimeout(() => {
              original(algorithm, data).then(
                (result) => {
                  testWindow.__wbDigestPending = false;
                  resolve(result);
                },
                (error) => {
                  testWindow.__wbDigestPending = false;
                  reject(error);
                },
              );
            }, 400);
          });
        },
      });
    });

    const input = dialog.locator('#parents-answer');
    await input.fill('1111');
    await dialog.getByRole('button', { name: copy.parents.submit }).click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            Boolean(
              (window as unknown as { __wbDigestPending?: boolean })
                .__wbDigestPending,
            ),
        ),
      )
      .toBe(true);

    await dialog.locator('[data-gate-forgot-pin]').click();
    await expect(dialog.locator('.gate__label')).toContainText('×');
    await expect(input).toHaveAttribute('type', 'text');
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            Boolean(
              (window as unknown as { __wbDigestPending?: boolean })
                .__wbDigestPending,
            ),
        ),
      )
      .toBe(false);
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(dialog.locator('.gate__label')).toContainText('×');
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.gate.v1'),
      ),
    ).toBeNull();

    // The new sum still opens Parents' Corner right away.
    const question = await dialog.locator('.gate__label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/)!;
    await input.fill(String(Number(numbers[1]) * Number(numbers[2])));
    await dialog.getByRole('button', { name: copy.parents.submit }).click();
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
  });

  test('a Credits file that cannot load keeps Parents Corner and Back working (T-FIX62)', async ({
    page,
  }) => {
    await page.route('**/src/components/CreditsPanel.tsx*', (route) =>
      route.abort(),
    );
    await page.goto('/');
    const dialog = await unlockParents(page);
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    const privacyRow = await openParentsRow(page, 'privacy');
    await expect(privacyRow.locator('[data-error-part]')).toHaveText(
      copy.error.partMessage,
    );
    await page.goBack();
    await expect(privacyRow).toBeHidden();

    // The rest of Parents' Corner still works.
    const textRow = await openParentsRow(page, 'text');
    await textRow.locator('.setup__size[data-size="large"]').click();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'large',
    );
    await page.goBack();
    await expect(textRow).toBeHidden();
    await expect(page.locator('[data-parents-row="reset"]')).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(parentsButton(page)).toBeVisible();
  });

  test('broken saved PIN data shows the math gate instead of locking out', async ({
    page,
  }) => {
    await page.goto('/');
    const dialog = page.getByRole('dialog', { name: copy.parents.title });

    for (const bad of [
      '4826',
      '{"salt":"not-hex","hash":"1234"}',
      '{"salt":"00112233445566778899aabbccddeeff"}',
    ]) {
      await page.evaluate((value) => {
        window.localStorage.setItem('wonderbook.pin.v1', value);
      }, bad);
      await openParentsGate(page);
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.gate__label')).toContainText('×');
      await expect(dialog.locator('#parents-answer')).toHaveAttribute(
        'type',
        'text',
      );
      await page.goBack();
      await expect(dialog).toBeHidden();
    }
  });

  test('grown-ups re-edit reading level and text size behind the gate', async ({
    page,
  }) => {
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

    const dialog = page.getByRole('dialog', { name: copy.parents.title });

    await openParentsGate(page);
    await expect(dialog).toBeVisible();

    // The settings are gated: no editable controls until the sum is solved.
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await expect(page.locator('[data-parents-prefs]')).toHaveCount(0);

    await unlockParents(page, { gateOpen: true });

    const levels = page.locator('[data-parents-levels]');
    await expect(levels).toBeVisible();

    // Current values are pre-selected, and every control is a 56px+ target.
    await expect(
      levels.getByRole('radio', {
        name: new RegExp(copy.setup.levels.explorer.label),
      }),
    ).toBeChecked();

    const explorerBox = await levels
      .locator('.setup__level[data-level="explorer"]')
      .boundingBox();
    const scholarBox = await levels
      .locator('.setup__level[data-level="scholar"]')
      .boundingBox();
    expect(explorerBox).not.toBeNull();
    expect(scholarBox).not.toBeNull();
    expect(explorerBox!.height).toBeGreaterThanOrEqual(56);
    expect(scholarBox!.height).toBeGreaterThanOrEqual(56);
    expect(Math.abs(scholarBox!.y - explorerBox!.y)).toBeLessThan(4);
    expect(scholarBox!.x).toBeGreaterThanOrEqual(
      explorerBox!.x + explorerBox!.width,
    );

    const textRow = await openParentsRow(page, 'text');
    const prefs = textRow.locator('[data-parents-prefs]');
    await expect(prefs).toBeVisible();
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

    // Edits apply instantly to Kid Mode and persist locally.
    await prefs.locator('.setup__size[data-size="xlarge"]').click();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await page.goBack();
    await expect(textRow).toBeHidden();
    await levels.locator('.setup__level[data-level="scholar"]').click();
    await expect(
      levels.getByRole('radio', {
        name: new RegExp(copy.setup.levels.scholar.label),
      }),
    ).toBeChecked();

    // Android / browser Back closes the overlay instead of leaving the app.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await closeTrophies(page);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();

    // The new level flows straight into the reader: no per-story switch, and
    // the taller Explorer / Scholar row no longer pushes the title down.
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    const scholarParagraphs = whale.scholarBody
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);
    await expect(
      reader.locator('[data-reader-body] .reader__chunk-text'),
    ).toHaveText(scholarParagraphs);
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
    await reloadSettled(page);
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await openParentsGate(page);
    await unlockParents(page, { gateOpen: true });
    await expect(
      page
        .locator('[data-parents-levels]')
        .getByRole('radio', {
          name: new RegExp(copy.setup.levels.scholar.label),
        }),
    ).toBeChecked();
    const textAgain = await openParentsRow(page, 'text');
    await expect(
      textAgain
        .locator('[data-parents-prefs]')
        .getByRole('radio', { name: copy.setup.textSizes.xlarge }),
    ).toBeChecked();
  });

  test('daily reading log counts minutes with a story open and shows seven bars', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await page.clock.runFor(120_000);
    await page.goBack();
    await expect(reader).toBeHidden();

    await openParentsGate(page);
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    // Log and timer stay hidden until the parental gate is solved.
    await expect(page.locator('[data-parents-log]')).toHaveCount(0);
    await expect(page.locator('[data-parents-timer]')).toHaveCount(0);
    await unlockParents(page, { gateOpen: true });

    const logRow = await openParentsRow(page, 'log');
    const log = logRow.locator('[data-parents-log]');
    await expect(log).toBeVisible();
    await expect(log).toContainText(copy.parents.readingLogTitle);
    await expect(page.locator('[data-parents-log-today]')).toHaveText(
      copy.parents.readingLogToday.replace('{minutes}', '2'),
    );
    const bars = log.locator('[data-log-bar]');
    await expect(bars).toHaveCount(7);
    await expect(bars.last()).toHaveAttribute('data-minutes', '2');

    // Seven bars fit in one quiet row with no sideways overflow.
    const boxes = await bars.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return { x: rect.x, y: rect.y };
      }),
    );
    for (let i = 1; i < boxes.length; i += 1) {
      expect(boxes[i].x).toBeGreaterThan(boxes[i - 1].x);
    }
    expect(Math.abs(boxes[0].y - boxes[6].y)).toBeLessThan(4);
    const fit = await log.evaluate((node) => ({
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));
    expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth + 1);

    // Timer choices are chunky 56px targets; off by default.
    const timer = page.locator('[data-parents-timer]');
    await expect(timer).toBeVisible();
    const options = timer.locator('[data-parents-limit]');
    await expect(options).toHaveCount(4);
    for (let i = 0; i < 4; i += 1) {
      const box = await options.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    await expect(timer.locator('[data-parents-limit="0"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(timer.locator('[data-parents-timer-status]')).toHaveText(
      copy.parents.screenTimeOffNote,
    );
    await expect(log).not.toContainText('—');
    await expect(timer).not.toContainText('—');

    await page.goBack();
    await expect(logRow).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test("Parents' Corner starts with week minutes and round level and timer switches", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.addInitScript(() => {
      const now = new Date();
      const pad = (value: number) => String(value).padStart(2, '0');
      const dayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
        now.getDate(),
      )}`;
      window.localStorage.setItem(
        'wonderbook.readinglog.v1',
        JSON.stringify({
          version: 1,
          profiles: { default: { [dayKey]: 180 * 60 } },
        }),
      );
    });
    await page.goto('/');

    const dialog = await unlockParents(page);
    const week = page.locator('[data-parents-week]');
    const levels = page.locator('[data-parents-levels]');
    const timer = page.locator('[data-parents-timer]');

    // The week chart opens the page, then reading level, then the timer.
    await expect(week).toBeVisible();
    await expect(
      week.getByRole('heading', { name: copy.parents.weekMinutesTitle }),
    ).toBeVisible();
    await expect(week.locator('[data-parents-week-total]')).toHaveText('180 in all');
    const weekBars = week.locator('[data-log-bar]');
    await expect(weekBars).toHaveCount(7);
    await expect(weekBars.last()).toHaveAttribute('data-minutes', '180');
    const logRow = await openParentsRow(page, 'log');
    await expect(
      logRow.locator('[data-parents-log] [data-log-bar]'),
    ).toHaveCount(7);
    await page.goBack();
    await expect(logRow).toBeHidden();
    expect(
      await page.evaluate(() => {
        const weekChart = document.querySelector('[data-parents-week]');
        const levelGroup = document.querySelector('[data-parents-levels]');
        const timerGroup = document.querySelector('[data-parents-timer]');
        if (!weekChart || !levelGroup || !timerGroup) return false;
        return Boolean(
          weekChart.compareDocumentPosition(levelGroup) &
            Node.DOCUMENT_POSITION_FOLLOWING &&
            levelGroup.compareDocumentPosition(timerGroup) &
              Node.DOCUMENT_POSITION_FOLLOWING,
        );
      }),
    ).toBe(true);
    await expect(page.locator('[data-parents-settings-for]')).toHaveCount(0);

    // Both switches are wide round rows of 56px+ choices.
    const levelOptions = levels.locator('.setup__level');
    await expect(levelOptions).toHaveCount(2);
    const levelBoxes = await levelOptions.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      }),
    );
    for (const box of levelBoxes) expect(box.height).toBeGreaterThanOrEqual(56);
    expect(Math.abs(levelBoxes[1].y - levelBoxes[0].y)).toBeLessThan(4);
    expect(levelBoxes[1].x).toBeGreaterThan(levelBoxes[0].x);

    const timerOptions = timer.locator('[data-parents-limit]');
    await expect(timerOptions).toHaveCount(4);
    const timerBoxes = await timerOptions.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      }),
    );
    for (const box of timerBoxes) expect(box.height).toBeGreaterThanOrEqual(56);
    for (let index = 1; index < timerBoxes.length; index += 1) {
      expect(Math.abs(timerBoxes[index].y - timerBoxes[0].y)).toBeLessThan(4);
      expect(timerBoxes[index].x).toBeGreaterThan(timerBoxes[index - 1].x);
    }

    // Both switches save and stay after a reload.
    await levels.locator('.setup__level[data-level="scholar"]').click();
    await expect(
      levels.getByRole('radio', {
        name: new RegExp(copy.setup.levels.scholar.label),
      }),
    ).toBeChecked();
    await timer.locator('[data-parents-limit="15"]').click();
    await expect(timer.locator('[data-parents-limit="15"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(timer.locator('[data-parents-timer-status]')).toContainText(
      copy.parents.screenTimeRemaining.replace('{minutes}', '15'),
    );

    await reloadSettled(page);
    const reopened = await unlockParents(page);
    await expect(
      reopened
        .locator('[data-parents-levels]')
        .getByRole('radio', {
          name: new RegExp(copy.setup.levels.scholar.label),
        }),
    ).toBeChecked();
    await expect(
      reopened.locator('[data-parents-limit="15"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      reopened.locator('[data-parents-timer-status]'),
    ).toContainText(copy.parents.screenTimeRemaining.replace('{minutes}', '15'));
    await expect(
      reopened.locator('[data-parents-week-total]'),
    ).toHaveText('180 in all');
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Parents Corner rows open, save, update their lines and close one level at a time', async ({
    page,
  }) => {
    await page.goto('/');
    const dialog = await unlockParents(page);
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    await expect(page.locator('[data-parents-row="readers"]')).toContainText(
      copy.parents.rowReaders,
    );
    await expect(page.locator('[data-parents-row="text"]')).toContainText(
      copy.parents.rowText,
    );
    await expect(page.locator('[data-parents-row="pin"]')).toContainText(
      copy.parents.rowPin,
    );
    await expect(page.locator('[data-parents-row="text"]')).toContainText(
      format(copy.parents.rowTextLine, {
        size: copy.setup.textSizes.regular,
        sound: copy.setup.sounds.on.toLowerCase(),
        readAloud: copy.parents.readAloudOn,
      }),
    );

    // Text, sound and voice save in the text row, then Back returns to the rows.
    const textRow = await openParentsRow(page, 'text');
    await textRow.locator('.setup__size[data-size="xlarge"]').click();
    await textRow.locator('.setup__sound[data-sound-option="off"]').click();
    await textRow.locator('[data-read-aloud-option="myself"]').click();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'off');
    await page.goBack();
    await expect(textRow).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-parents-row="text"]')).toContainText(
      format(copy.parents.rowTextLine, {
        size: copy.setup.textSizes.xlarge,
        sound: copy.setup.sounds.off.toLowerCase(),
        readAloud: copy.parents.readMyselfOnly,
      }),
    );

    // Readers row opens and its line follows a new reader.
    const readersRow = await openParentsRow(page, 'readers');
    await readersRow.locator('[data-readers-add]').click();
    await readersRow.locator('[data-reader-name-input]').fill('Mia');
    await readersRow.locator('[data-reader-form-save]').click();
    await expect(readersRow.locator('[data-reader-row]')).toHaveCount(2);
    await page.goBack();
    await expect(readersRow).toBeHidden();
    await expect(page.locator('[data-parents-row="readers"]')).toContainText(
      format(copy.parents.rowReadersLine, { count: 2, max: 4 }),
    );

    // PIN row saves and updates its line.
    const pinRow = await openParentsRow(page, 'pin');
    await pinRow.locator('[data-parents-pin-set]').click();
    await pinRow.locator('#parents-pin-new').fill('2468');
    await pinRow.locator('#parents-pin-confirm').fill('2468');
    await pinRow.locator('[data-parents-pin-save]').click();
    await expect(
      pinRow.locator('[data-parents-pin-status="saved"]'),
    ).toBeVisible();
    await page.goBack();
    await expect(pinRow).toBeHidden();
    await expect(page.locator('[data-parents-row="pin"]')).toContainText(
      copy.parents.rowPinSet,
    );

    // Back closes the main Parents' Corner next.
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test("Parents' Corner top fits a zero-minute week at 360x740 with Extra large text and four readers", async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.profiles.v1',
        JSON.stringify({
          version: 1,
          active: 'p1',
          nextId: 5,
          profiles: [
            { id: 'p1', name: 'Alexandria', avatar: 'paw' },
            { id: 'p2', name: 'Mia', avatar: 'fish' },
            { id: 'p3', name: 'Leo', avatar: 'rocket' },
            { id: 'p4', name: 'Zoe', avatar: 'bird' },
          ],
        }),
      );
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

    const dialog = await unlockParents(page);
    const week = page.locator('[data-parents-week]');
    await expect(week).toBeVisible();
    await expect(week.locator('[data-parents-week-total]')).toHaveText('0 in all');
    const weekBars = week.locator('[data-log-bar]');
    await expect(weekBars).toHaveCount(7);
    await expect(weekBars.first()).toHaveAttribute('data-minutes', '0');
    await expect(weekBars.last()).toHaveAttribute('data-minutes', '0');
    await expect(week.locator('.parents-week__bar').first()).toBeVisible();

    await expect(page.locator('[data-parents-settings-for]')).toHaveText(
      copy.readers.settingsFor.replace('{name}', 'Alexandria'),
    );

    const body = dialog.locator('.modal__body');
    const fit = await body.evaluate((node) => ({
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));
    expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth + 1);

    const dialogBox = (await dialog.boundingBox())!;
    const boxes = await dialog
      .locator(
        '[data-parents-week], [data-parents-levels] .setup__level, [data-parents-timer] [data-parents-limit]',
      )
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
            height: rect.height,
            passes: node.scrollWidth <= node.clientWidth + 1,
          };
        }),
      );
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(dialogBox.x - 1);
      expect(box.right).toBeLessThanOrEqual(dialogBox.x + dialogBox.width + 1);
      expect(box.passes).toBe(true);
    }
    for (const box of boxes.slice(1)) {
      expect(box.height).toBeGreaterThanOrEqual(56);
    }
  });

  test('daily reading log shows a badges and stats summary behind the gate', async ({
    page,
  }, testInfo) => {
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale', 'emperor-penguin']),
      );
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: ['blue-whale'] }),
      );
    });
    await page.goto('/');

    await openParentsGate(page);
    await expect(page.locator('[data-parents-summary]')).toHaveCount(0);
    await unlockParents(page, { gateOpen: true });
    const logRow = await openParentsRow(page, 'log');

    const summary = logRow.locator('[data-parents-summary]');
    await expect(summary).toBeVisible();
    await expect(summary).toContainText(copy.parents.summaryTitle);
    // T-FIX23: the count uses the same visible badge list as My Trophies,
    // including the Dinosaurs shelf and 50 story badge once they ship, while
    // the 100 and 250 story tiers wait for enough stories (T-SCALE4a).
    const expectedBadges = visibleBadges(
      evaluateBadges(
        calculateProgress({
          readIds: ['blue-whale', 'emperor-penguin'],
          starIds: ['blue-whale'],
          factCards: 0,
          drawings: 0,
          readingDays: [],
        }),
      ),
    );
    expect(expectedBadges.earned).toBe(2);
    expect(expectedBadges.total).toBe(visibleBadgeTotal);
    await expect(
      summary.locator('[data-parents-summary-badges]'),
    ).toHaveText(
      copy.parents.summaryBadges
        .replace('{earned}', String(expectedBadges.earned))
        .replace('{total}', String(expectedBadges.total)),
    );

    const expected: Record<string, [string, string]> = {
      stories: [copy.parents.statStories, '2'],
      stars: [copy.parents.statStarsOne, '1'],
      cards: [copy.parents.statCards, '0'],
      drawings: [copy.parents.statDrawings, '0'],
      days: [copy.parents.statDays, '0'],
    };
    for (const [key, [label, value]] of Object.entries(expected)) {
      const stat = summary.locator(`[data-parents-stat="${key}"]`);
      await expect(stat.locator('dt')).toHaveText(label);
      await expect(stat.locator('dd')).toHaveText(value);
    }

    // Phone wraps stats into two columns and centers the lone last card at its
    // normal width; tablet keeps one calm row of five.
    const stats = summary.locator('.parents-log__stat');
    await expect(stats).toHaveCount(5);
    const boxes = await stats.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          center: rect.x + rect.width / 2,
        };
      }),
    );
    if (testInfo.project.name === 'phone') {
      expect(Math.abs(boxes[1].y - boxes[0].y)).toBeLessThan(4);
      expect(boxes[1].x).toBeGreaterThan(boxes[0].x + 10);
      expect(boxes[2].y).toBeGreaterThan(boxes[0].y + 10);
      expect(boxes[4].y).toBeGreaterThan(boxes[2].y + 10);
      expect(Math.abs(boxes[4].width - boxes[0].width)).toBeLessThan(1);
      const statsBox = (await summary.locator('.parents-log__stats').boundingBox())!;
      const statsCenter = statsBox.x + statsBox.width / 2;
      expect(Math.abs(boxes[4].center - statsCenter)).toBeLessThan(1);
    } else {
      for (let i = 1; i < boxes.length; i += 1) {
        expect(Math.abs(boxes[i].y - boxes[0].y)).toBeLessThan(4);
        expect(boxes[i].x).toBeGreaterThan(boxes[i - 1].x);
        expect(Math.abs(boxes[i].width - boxes[0].width)).toBeLessThan(1);
      }
    }
    const fit = await summary.evaluate((node) => ({
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));
    expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth + 1);
    await expect(summary).not.toContainText('—');

    await page.goBack();
    await expect(logRow).toBeHidden();
    await page.goBack();
    await expect(
      page.getByRole('dialog', { name: copy.parents.title }),
    ).toBeHidden();
    await closeTrophies(page);
  });

  test('reading log uses one-count labels at 1 (T-POLISH18)', async ({
    page,
  }) => {
    await seedSeenBadges(page);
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
    });
    await page.goto('/');
    await openParentsGate(page);
    await unlockParents(page, { gateOpen: true });
    const logRow = await openParentsRow(page, 'log');

    const summary = logRow.locator('[data-parents-summary]');
    await expect(summary).toBeVisible();
    const expected: Record<string, [string, string]> = {
      stories: [copy.parents.statStoriesOne, '1'],
      stars: [copy.parents.statStarsOne, '1'],
      cards: [copy.parents.statCards, '0'],
      drawings: [copy.parents.statDrawings, '0'],
      days: [copy.parents.statDaysOne, '1'],
    };
    for (const [key, [label, value]] of Object.entries(expected)) {
      const stat = summary.locator(`[data-parents-stat="${key}"]`);
      await expect(stat.locator('dt')).toHaveText(label);
      await expect(stat.locator('dd')).toHaveText(value);
    }
    expect(copy.parents.statStoriesOne).toBe('Story read');
    expect(copy.parents.statStarsOne).toBe('Quiz star');
    expect(copy.parents.statDaysOne).toBe('Day read');

    await page.goBack();
    await expect(logRow).toBeHidden();
    await page.goBack();
    await expect(
      page.getByRole('dialog', { name: copy.parents.title }),
    ).toBeHidden();
    await closeTrophies(page);
  });

  test('My Trophies and Parents Corner show the same badge count', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: { 'first-story': '2026-12-17' },
          celebrated: ['first-story'],
        }),
      );
    });
    await page.goto('/');

    // Earned badge on the kid's My Trophies screen.
    await goToTrophies(page);
    const trophies = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(trophies).toBeVisible();
    const trophyCount = trophies.locator('[data-trophy-earned-count]');
    await expect(trophyCount).toHaveText(/^\d+ of \d+$/);
    const trophyText = (await trophyCount.innerText()).trim();
    const [earnedText, totalText] = trophyText.split(' of ');
    expect(earnedText).toBe('1');
    expect(Number(totalText)).toBe(visibleBadgeTotal);

    await page.goBack();
    await expect(trophies).toBeHidden();

    // Grown-ups see the same `X of Y` for the same visible badge list.
    await unlockParents(page);
    const logRow = await openParentsRow(page, 'log');
    await expect(
      logRow.locator('[data-parents-summary-badges]'),
    ).toHaveText(
      copy.parents.summaryBadges
        .replace('{earned}', earnedText)
        .replace('{total}', totalText),
    );

    await page.goBack();
    await expect(logRow).toBeHidden();
    await page.goBack();
    await expect(
      page.getByRole('dialog', { name: copy.parents.title }),
    ).toBeHidden();
    await closeTrophies(page);
  });

  test('Time Up card shows today stories and stars', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    // Quiet the two badge cards this first read would otherwise queue behind
    // the Time's Up dialog, so Back can be checked on the dialog itself.
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.badges.v1')) return;
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: { 'first-story': '2026-12-16', 'first-star': '2026-12-16' },
          celebrated: ['first-story', 'first-star'],
        }),
      );
    });
    await page.goto('/');

    await unlockParents(page);
    await page.locator('[data-parents-limit="15"]').click();
    await page.goBack();
    await expect(
      page.getByRole('dialog', { name: copy.parents.title }),
    ).toBeHidden();
    await closeTrophies(page);

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const quiz = await openQuiz(page);
    for (let index = 0; index < whale.quiz!.length; index += 1) {
      const question = whale.quiz![index];
      await quiz
        .getByRole('button', {
          name: question.choices[question.answer],
          exact: true,
        })
        .click();
      if (index < whale.quiz!.length - 1) {
        await quiz.locator('[data-quiz-next]').click();
      }
    }
    await quiz.locator('[data-quiz-read-it]').click();
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    const levelUp = page.locator('[data-level-celebration]');
    await expect(levelUp).toBeVisible();
    await levelUp.locator('[data-badge-dismiss]').click();
    await expect(levelUp).toBeHidden();
    await expect(reader).toBeVisible();
    const readIt = reader.locator('[data-reader-read-it]');
    await expect(readIt).toHaveAttribute('data-story-read', 'true');

    expect(
      await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('wonderbook.today.v1') ?? 'null'),
      ),
    ).toEqual({
      version: 1,
      day: '2026-12-17',
      storyIds: ['blue-whale'],
      starIds: ['blue-whale'],
    });

    await page.clock.runFor(960_000);
    const timeUp = page.getByRole('dialog', { name: copy.timeUp.title });
    await expect(timeUp).toBeVisible();
    await expect(timeUp.locator('[data-rex-pose="sleepy"]')).toBeVisible();
    await expect(timeUp).toHaveCSS(
      'background-color',
      await computedToken(page, '--jewel-notebook-dark'),
    );
    await expect(timeUp.locator('[data-time-up-wins]')).toHaveText(
      copy.timeUp.winsBothOne,
    );
    await expect(timeUp).not.toContainText('—');
    await page.goBack();
    await expect(timeUp).toBeHidden();
  });

  test('Time Up wins use simple plural words and ignore a previous day', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-18T09:00:00') });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.screentime.v1')) return;
      window.localStorage.setItem(
        'wonderbook.screentime.v1',
        JSON.stringify({
          version: 1,
          limitMinutes: 15,
          dateKey: '2026-12-18',
          usedSeconds: 16 * 60,
        }),
      );
      window.localStorage.setItem(
        'wonderbook.today.v1',
        JSON.stringify({
          version: 1,
          day: '2026-12-18',
          storyIds: ['blue-whale', 'emperor-penguin'],
          starIds: ['blue-whale'],
        }),
      );
    });
    await page.goto('/');

    const timeUp = page.getByRole('dialog', { name: copy.timeUp.title });
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    await expect(timeUp).toBeVisible();
    await expect(timeUp.locator('[data-time-up-wins]')).toHaveText(
      copy.timeUp.winsBothManyStories.replace('{stories}', '2'),
    );
    await page.goBack();
    await expect(timeUp).toBeHidden();

    // Yesterday's wins never carry over as a streak.
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.today.v1',
        JSON.stringify({
          version: 1,
          day: '2026-12-17',
          storyIds: ['blue-whale', 'emperor-penguin'],
          starIds: ['blue-whale'],
        }),
      );
    });
    await reloadSettled(page);
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    await expect(timeUp).toBeVisible();
    await expect(timeUp.locator('[data-time-up-wins]')).toHaveCount(0);
    await page.goBack();
    await expect(timeUp).toBeHidden();
  });

  test('screen-time timer pauses stories after the limit and extra time works right away', async ({
    page,
  }) => {
    // Pin the time so the 16-minute fast-forward can never cross local midnight
    // and reset the daily total mid-test.
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');

    await unlockParents(page);
    await page.locator('[data-parents-limit="15"]').click();
    await expect(page.locator('[data-parents-limit="15"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('[data-parents-timer-status]')).toContainText(
      copy.parents.screenTimeRemaining.replace('{minutes}', '15'),
    );
    await page.goBack();
    await expect(
      page.getByRole('dialog', { name: copy.parents.title }),
    ).toBeHidden();
    await closeTrophies(page);

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const reader = page.getByRole('dialog', { name: whale.title });
    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    await expect(reader).toBeVisible();

    // 15 minutes plus the 1-minute finish-the-sentence grace ends the session.
    await page.clock.runFor(960_000);
    const timeUp = page.getByRole('dialog', { name: copy.timeUp.title });
    await expect(timeUp).toBeVisible();
    await expect(timeUp).toContainText(copy.timeUp.body.split('{')[0]);
    await expect(reader).toBeHidden();
    const timeUpClose = timeUp.locator('[data-time-up-close]');
    const timeUpBox = await timeUpClose.boundingBox();
    expect(timeUpBox).not.toBeNull();
    expect(timeUpBox!.height).toBeGreaterThanOrEqual(56);
    await expect(timeUp).not.toContainText('—');

    // Back dismisses the friendly card and leaves the kid on Explore.
    await page.goBack();
    await expect(timeUp).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();

    // Trying to read again shows Time's Up instead of a story.
    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    await expect(timeUp).toBeVisible();
    await expect(reader).toBeHidden();
    await page.goBack();
    await expect(timeUp).toBeHidden();

    // A cold start cannot reset the daily limit.
    await reloadSettled(page);
    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    await expect(timeUp).toBeVisible();
    await page.goBack();
    await expect(timeUp).toBeHidden();

    // Extra time added in Parents' Corner works right away.
    await unlockParents(page);
    await page.locator('[data-parents-limit="30"]').click();
    await expect(page.locator('[data-parents-limit="30"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('[data-parents-timer-status]')).toContainText(
      copy.parents.screenTimeRemaining.replace('{minutes}', '').trim(),
    );
    await page.goBack();
    await expect(
      page.getByRole('dialog', { name: copy.parents.title }),
    ).toBeHidden();
    await closeTrophies(page);

    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    await expect(reader).toBeVisible();
    await expect(page.locator('[data-time-up]')).toHaveCount(0);
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('screen-time recovers when a stored day is in the future', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    // Seed a day three days ahead, as if the clock was set forward and then
    // fixed. The old code kept that key and locked the kid out every day.
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.screentime.v1')) return;
      window.localStorage.setItem(
        'wonderbook.screentime.v1',
        JSON.stringify({
          version: 1,
          limitMinutes: 15,
          dateKey: '2026-12-20',
          usedSeconds: 16 * 60,
        }),
      );
    });
    await page.goto('/');

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const reader = page.getByRole('dialog', { name: whale.title });
    const timeUp = page.getByRole('dialog', { name: copy.timeUp.title });

    // Today starts fresh instead of inheriting the future day's used time.
    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    await expect(reader).toBeVisible();
    await expect(timeUp).toBeHidden();
    await page.goBack();
    await expect(reader).toBeHidden();

    // The next real day is also a clean start, so no lockout piles up.
    await page.clock.setSystemTime(new Date('2026-12-18T09:00:00'));
    await reloadSettled(page);
    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    await expect(reader).toBeVisible();
    await expect(timeUp).toBeHidden();
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('screen-time starts fresh when the stored day is in the past', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.screentime.v1')) return;
      window.localStorage.setItem(
        'wonderbook.screentime.v1',
        JSON.stringify({
          version: 1,
          limitMinutes: 15,
          dateKey: '2026-12-01',
          usedSeconds: 16 * 60,
        }),
      );
    });
    await page.goto('/');

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const reader = page.getByRole('dialog', { name: whale.title });
    const timeUp = page.getByRole('dialog', { name: copy.timeUp.title });

    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    await expect(reader).toBeVisible();
    await expect(timeUp).toBeHidden();
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('a screen-time limit used up yesterday does not block reading today', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.screentime.v1')) return;
      window.localStorage.setItem(
        'wonderbook.screentime.v1',
        JSON.stringify({
          version: 1,
          limitMinutes: 15,
          dateKey: '2026-12-17',
          usedSeconds: 16 * 60,
        }),
      );
      // Quiet the badge cards this read would otherwise queue.
      if (window.localStorage.getItem('wonderbook.badges.v1')) return;
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: { 'first-story': '2026-12-16', 'first-star': '2026-12-16' },
          celebrated: ['first-story', 'first-star'],
        }),
      );
    });
    await page.goto('/');

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const reader = page.getByRole('dialog', { name: whale.title });
    const timeUp = page.getByRole('dialog', { name: copy.timeUp.title });
    const openWhale = async () => {
      await openAllStories(page);
      await page
        .locator('[data-article-card="blue-whale"] [data-article-open]')
        .click();
    };

    // On the same day the used-up limit still pauses reading.
    await openWhale();
    await expect(timeUp).toBeVisible();
    await expect(reader).toBeHidden();
    await page.goBack();
    await expect(timeUp).toBeHidden();

    // A tablet left open all night comes back on a brand new day. No restart
    // and no focus event is needed: the first story tap opens the story
    // (T-FIX50).
    await page.clock.setSystemTime(new Date('2026-12-18T09:00:00'));
    await openWhale();
    await expect(reader).toBeVisible();
    await expect(timeUp).toBeHidden();
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test("after midnight the first Today's Discovery tap opens the story", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.screentime.v1')) return;
      window.localStorage.setItem(
        'wonderbook.screentime.v1',
        JSON.stringify({
          version: 1,
          limitMinutes: 15,
          dateKey: '2026-12-17',
          usedSeconds: 16 * 60,
        }),
      );
    });
    await page.goto('/');

    const timeUp = page.getByRole('dialog', { name: copy.timeUp.title });
    const readerText = page.locator('[data-reader-text]');
    const discoveryCta = page.locator('[data-discovery-trigger]');
    const discoveryTitle = await page.locator('#discovery-title').innerText();

    // Same day: trying the Discovery story shows the friendly limit card.
    await discoveryCta.click();
    await expect(timeUp).toBeVisible();
    await expect(readerText).toBeHidden();
    await page.goBack();
    await expect(timeUp).toBeHidden();

    await page.clock.setSystemTime(new Date('2026-12-18T09:00:00'));
    await discoveryCta.click();
    await expect(
      page.getByRole('dialog', { name: discoveryTitle }),
    ).toBeVisible();
    await expect(readerText).toBeVisible();
    await expect(timeUp).toBeHidden();
    await page.goBack();
    await expect(readerText).toBeHidden();
  });

  test('after midnight the first Surprise Me tap opens a story', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.screentime.v1')) return;
      window.localStorage.setItem(
        'wonderbook.screentime.v1',
        JSON.stringify({
          version: 1,
          limitMinutes: 15,
          dateKey: '2026-12-17',
          usedSeconds: 16 * 60,
        }),
      );
    });
    await page.goto('/');

    const timeUp = page.getByRole('dialog', { name: copy.timeUp.title });
    const readerText = page.locator('[data-reader-text]');
    const surprise = page.locator('[data-surprise-me]');

    await surprise.click();
    await expect(timeUp).toBeVisible();
    await expect(readerText).toBeHidden();
    await page.goBack();
    await expect(timeUp).toBeHidden();

    await page.clock.setSystemTime(new Date('2026-12-18T09:00:00'));
    await surprise.click();
    await expect(readerText).toBeVisible();
    await expect(timeUp).toBeHidden();
    await page.goBack();
    await expect(readerText).toBeHidden();
  });

  test('every dialog title clears the pinned close X at 390 and 360 with all text sizes (T-POLISH26)', async ({
    page,
  }, testInfo) => {
    const sizes =
      testInfo.project.name === 'phone'
        ? [
            { width: 390, height: 844 },
            { width: 360, height: 740 },
          ]
        : [{ width: 1024, height: 768 }];
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.screentime.v1')) return;
      const now = new Date();
      const pad = (value: number) => String(value).padStart(2, '0');
      const dateKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      window.localStorage.setItem(
        'wonderbook.screentime.v1',
        JSON.stringify({
          version: 1,
          limitMinutes: 15,
          dateKey,
          usedSeconds: 16 * 60,
        }),
      );
    });
    await page.goto('/');
    for (const size of sizes) {
      await page.setViewportSize(size);
      for (const textSize of TEXT_SIZES) {
        await page.evaluate((next) => {
          document.documentElement.dataset.textSize = next;
        }, textSize);

        await openParentsGate(page);
        const gate = page.getByRole('dialog', { name: copy.parents.title });
        await expect(gate).toBeVisible();
        await expectTitleClearsClose(gate, `${size.width} ${textSize} gate`);

        await unlockParents(page, { gateOpen: true });
        const privacyRow = await openParentsRow(page, 'privacy');
        await privacyRow.locator('[data-parents-attribution-button]').click();
        const attribution = page.getByRole('dialog', {
          name: copy.parents.attributionTitle,
        });
        await expect(attribution).toBeVisible();
        await expectTitleClearsClose(
          attribution,
          `${size.width} ${textSize} attribution`,
        );
        await page.goBack();
        await expect(attribution).toHaveCount(0);

        await privacyRow.locator('[data-parents-privacy-button]').click();
        const privacy = page.getByRole('dialog', {
          name: copy.parents.privacyTitle,
        });
        await expect(privacy).toBeVisible();
        await expectTitleClearsClose(
          privacy,
          `${size.width} ${textSize} privacy`,
        );
        await page.goBack();
        await expect(privacy).toHaveCount(0);

        await page.goBack();
        await expect(privacyRow).toBeHidden();
        await page.goBack();
        await expect(gate).toBeHidden();
        await closeTrophies(page);

        // The Time's Up dialog uses the same pinned X and centered heading.
        await openAllStories(page);
        await page.locator('[data-article-open="blue-whale"]').first().click();
        const timeUp = page.getByRole('dialog', { name: copy.timeUp.title });
        await expect(timeUp).toBeVisible();
        await expectTitleClearsClose(
          timeUp,
          `${size.width} ${textSize} time up`,
        );
        await page.goBack();
        await expect(timeUp).toBeHidden();
      }
    }
  });

  test('full license texts open in place with every tool the app ships', async ({
    page,
  }) => {
    let broken = true;
    await page.route('**/licenses.txt', (route) =>
      broken ? route.fulfill({ status: 500 }) : route.continue(),
    );
    await page.goto('/');
    await unlockParents(page);
    const privacyRow = await openParentsRow(page, 'privacy');
    await privacyRow.locator('[data-parents-attribution-button]').click();
    const dialog = page.getByRole('dialog', {
      name: copy.parents.attributionTitle,
    });
    const button = dialog.locator('[data-license-texts-button]');
    await button.scrollIntoViewIfNeeded();
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(56);

    // A failed load says so, and the same button tries again.
    await button.click();
    await expect(dialog).toContainText(copy.parents.licenseTextsError);
    broken = false;
    await button.click();
    const texts = dialog.locator('[data-license-texts]');
    await expect(texts).toBeFocused();
    // It opens at its first line, near the top of the dialog.
    const textTop = (await texts.boundingBox())!.y;
    const dialogBox = (await dialog.boundingBox())!;
    expect(textTop).toBeGreaterThanOrEqual(dialogBox.y - 1);
    expect(textTop).toBeLessThan(dialogBox.y + 120);
    await expect(button).toHaveCount(0);

    const { dependencies } = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { dependencies: Record<string, string> };
    const shown = (await texts.textContent())!;
    for (const name of [
      ...Object.keys(dependencies),
      'ZETETIC LLC',
      'Apache License',
      'Lexend font',
      'creativecommons.org/licenses/by-sa/4.0',
    ]) {
      expect(shown).toContain(name);
    }
    expect(
      await dialog.evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.goBack();
    await expect(dialog).toHaveCount(0);
    await expect(privacyRow).toBeVisible();
  });

  test('full attribution modal explains CC BY-SA text and media licenses behind the gate', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    // Kid Mode never renders the attribution entry point.
    await expect(page.locator('[data-parents-attribution]')).toHaveCount(0);

    const dialog = await unlockParents(page);
    const privacyRow = await openParentsRow(page, 'privacy');

    const section = privacyRow.locator('[data-parents-attribution]');
    await expect(section).toBeVisible();
    await expect(section).toContainText(copy.parents.attributionTitle);
    await expect(section).toContainText(copy.parents.attributionBody);
    await expect(section).not.toContainText('—');

    const attributionButton = section.locator(
      '[data-parents-attribution-button]',
    );
    await expect(attributionButton).toHaveAttribute('aria-haspopup', 'dialog');
    const buttonBox = await attributionButton.boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(buttonBox!.height).toBeGreaterThanOrEqual(56);

    // A grown-up opens the full credit list as a nested dialog.
    await attributionButton.click();
    const attribution = page.getByRole('dialog', {
      name: copy.parents.attributionTitle,
    });
    await expect(attribution).toBeVisible();
    await expect(attribution).toHaveAttribute('data-modal-variant', 'dialog');

    // Only the top dialog stays modal while Parents' Corner is covered.
    // My Trophies, Parents' Corner, the privacy page and this dialog stack.
    const overlays = page.locator('.overlay');
    await expect(overlays).toHaveCount(4);
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(overlays.nth(1)).toHaveAttribute('aria-hidden', 'true');
    await expect(overlays.nth(1)).toHaveAttribute('inert');
    await expect(overlays.nth(2)).toHaveAttribute('aria-hidden', 'true');
    await expect(overlays.nth(2)).toHaveAttribute('inert');
    await expect(attribution).toHaveAttribute('aria-modal', 'true');

    // Every license group and point is present, including Wikipedia CC BY-SA.
    const groups = attribution.locator('[data-attribution-group]');
    await expect(groups).toHaveCount(copy.parents.attributionGroups.length);
    expect(copy.parents.attributionGroups.length).toBe(3);
    for (const group of copy.parents.attributionGroups) {
      const node = attribution.locator(
        `[data-attribution-group="${group.title}"]`,
      );
      await expect(node).toContainText(group.title);
      for (const point of group.points) {
        await expect(node).toContainText(point);
      }
    }
    const photoLine =
      'Photos are real, and a few stories use drawings made by people, never AI.';
    const mediaPoints = copy.parents.attributionGroups.find(
      (group) => group.title === 'Photos and media',
    )?.points;
    expect(mediaPoints).toContain(photoLine);
    await expect(attribution).toContainText(photoLine);
    await expect(attribution).not.toContainText('All photos are real photographs');
    for (const group of copy.parents.attributionGroups) {
      expect(group.points.join(' ')).not.toContain('—');
    }
    const privacyHtml = readFileSync(
      new URL('../public/privacy.html', import.meta.url),
      'utf8',
    );
    expect(privacyHtml).toContain(photoLine);
    await expect(attribution).toContainText('CC BY-SA 4.0');
    await expect(attribution).toContainText('Wikipedia');
    await expect(attribution).toContainText('SIL Open Font License');
    await expect(attribution).toContainText('MIT License');
    await expect(attribution).not.toContainText('—');

    // Attribution stays plain text with no links or external URLs.
    await expect(
      attribution.locator('a, [role="link"]'),
    ).toHaveCount(0);
    await expect(attribution).not.toContainText('http');

    // The dialog fits both phone and tablet without sideways scrolling.
    const attributionBox = await attribution.boundingBox();
    const viewport = page.viewportSize();
    expect(attributionBox).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(attributionBox!.x).toBeGreaterThanOrEqual(0);
    expect(attributionBox!.x + attributionBox!.width).toBeLessThanOrEqual(
      viewport!.width,
    );
    if (testInfo.project.name === 'tablet') {
      expect(attributionBox!.width).toBeLessThanOrEqual(560);
    }
    expect(
      await attribution.evaluate(
        (node) => node.scrollWidth - node.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    const groupBox = await groups.first().boundingBox();
    expect(groupBox).not.toBeNull();
    expect(groupBox!.x).toBeGreaterThanOrEqual(attributionBox!.x);
    expect(groupBox!.x + groupBox!.width).toBeLessThanOrEqual(
      attributionBox!.x + attributionBox!.width,
    );

    const close = attribution.locator('[data-overlay-close]');
    // Close, and the button for the full license texts.
    await expect(attribution.locator('button')).toHaveCount(2);
    const closeBox = await close.boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.height).toBeGreaterThanOrEqual(56);

    // Back closes the credit list only, leaving the privacy page open.
    await page.goBack();
    await expect(attribution).toHaveCount(0);
    await expect(overlays).toHaveCount(3);
    await expect(overlays.nth(2)).not.toHaveAttribute('aria-hidden');
    await expect(overlays.nth(2)).not.toHaveAttribute('inert');
    await expect(privacyRow).toHaveAttribute('aria-modal', 'true');
    await expect(dialog).toBeHidden();
    await expect(section).toBeVisible();

    // The in-app close button does the same, then Back leaves the area.
    await attributionButton.click();
    await expect(attribution).toBeVisible();
    await close.click();
    await expect(attribution).toHaveCount(0);
    await expect(dialog).toBeHidden();

    await page.goBack();
    await expect(privacyRow).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await closeTrophies(page);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
  });

  test('rate section stays hidden outside the Android app', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.locator('[data-parents-rate]')).toHaveCount(0);

    const dialog = await unlockParents(page);
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-parents-rate]')).toHaveCount(0);
  });

  test('Android Parents Corner opens the Play Store page for rating with no pop-up', async ({
    page,
  }, testInfo) => {
    await pretendAndroid(page);
    const storeRequests: string[] = [];
    await page.route('https://play.google.com/**', (route) => {
      storeRequests.push(route.request().url());
      return route.fulfill({ status: 204 });
    });

    await page.goto('/');
    await expect(page.locator('[data-parents-rate]')).toHaveCount(0);

    // The section stays hidden while the gate is still closed.
    await openParentsGate(page);
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();
    await expect(page.locator('[data-parents-rate]')).toHaveCount(0);

    await unlockParents(page, { gateOpen: true });

    const section = page.locator('[data-parents-rate]');
    await expect(section).toBeVisible();
    await expect(section).toContainText(copy.parents.rowRate);
    await expect(section).toContainText(copy.parents.rowRateLine);
    await expect(section).not.toContainText('—');
    const button = page.locator('[data-parents-rate-button]');
    await expect(button).toHaveCount(1);
    await expect(section).toHaveAttribute('data-parents-rate-button', '');
    const buttonBox = (await button.boundingBox())!;
    expect(buttonBox.height).toBeGreaterThanOrEqual(56);

    // Rows run in order with reset last and its words in red.
    const rowIds = await page
      .locator('[data-parents-rows] [data-parents-row]')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-parents-row')),
      );
    expect(rowIds.slice(-4)).toEqual(['log', 'rate', 'privacy', 'reset']);
    const resetRow = page.locator('[data-parents-row="reset"]');
    const dangerColor = await computedToken(page, '--danger-ink');
    const resetLabelColor = await resetRow
      .locator('.parents-row__label')
      .evaluate((node) => getComputedStyle(node).color);
    expect(resetLabelColor).toBe(dangerColor);

    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.evaluate(() => {
        document.documentElement.dataset.textSize = 'xlarge';
      });
      await section.scrollIntoViewIfNeeded();
      await expect(section).toBeVisible();
      const fit = await section.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth + 1);
      const xlargeBox = (await button.boundingBox())!;
      expect(xlargeBox.height).toBeGreaterThanOrEqual(56);
    }

    // One tap asks for exactly the Play Store page and leaves the gate open.
    const requestPromise = page.waitForRequest(
      (request) => request.url() === PLAY_PAGE,
    );
    await button.click();
    const request = await requestPromise;
    expect(request.url()).toBe(PLAY_PAGE);
    expect(storeRequests).toEqual([PLAY_PAGE]);
    await expect(section).toBeVisible();
    await expect(gate).toBeVisible();

    // Back still closes Parents' Corner one level.
    await page.goBack();
    await expect(gate).toBeHidden();
  });

  test('privacy policy opens only behind the gate and Back steps one level', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    // Kid Mode never renders the privacy entry point.
    await expect(page.locator('[data-parents-privacy]')).toHaveCount(0);

    const dialog = await unlockParents(page);
    const privacyRow = await openParentsRow(page, 'privacy');

    const section = privacyRow.locator('[data-parents-privacy]');
    await expect(section).toBeVisible();
    await expect(section).toContainText(copy.parents.privacyTitle);
    await expect(section).not.toContainText('—');
    const privacyButton = section.locator('[data-parents-privacy-button]');
    await expect(privacyButton).toHaveAttribute('aria-haspopup', 'dialog');
    const buttonBox = await privacyButton.boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(buttonBox!.height).toBeGreaterThanOrEqual(56);
    // The button never touches the words above it, in both notice cards.
    for (const kind of ['privacy', 'attribution']) {
      const gap = await privacyRow
        .locator(`[data-parents-${kind}]`)
        .evaluate((card) => {
          const words = card.querySelector('p')!.getBoundingClientRect();
          return card.querySelector('button')!.getBoundingClientRect().top - words.bottom;
        });
      expect(gap, kind).toBeGreaterThanOrEqual(10);
    }

    // A grown-up opens the short summary as a nested dialog.
    await privacyButton.click();
    const privacy = page.getByRole('dialog', {
      name: copy.parents.privacyTitle,
    });
    await expect(privacy).toBeVisible();
    await expect(privacy).toHaveAttribute('data-modal-variant', 'dialog');

    // Only the top dialog stays modal: the covered Parents panel is inert and
    // hidden from TalkBack so a screen reader cannot wander underneath.
    // My Trophies, Parents' Corner, the privacy page and this dialog stack.
    const overlays = page.locator('.overlay');
    await expect(overlays).toHaveCount(4);
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(overlays.nth(1)).toHaveAttribute('aria-hidden', 'true');
    await expect(overlays.nth(1)).toHaveAttribute('inert');
    await expect(overlays.nth(2)).toHaveAttribute('aria-hidden', 'true');
    await expect(overlays.nth(2)).toHaveAttribute('inert');
    await expect(
      overlays.nth(2).locator('[role="dialog"]'),
    ).not.toHaveAttribute('aria-modal', 'true');
    await expect(privacy).toHaveAttribute('aria-modal', 'true');
    const points = privacy.locator('[data-parents-privacy-points] > li');
    await expect(points).toHaveCount(copy.parents.privacyPoints.length);
    expect(copy.parents.privacyPoints.length).toBeGreaterThanOrEqual(4);
    await expect(privacy).not.toContainText('—');

    const privacyBox = await privacy.boundingBox();
    const viewport = page.viewportSize();
    expect(privacyBox).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(privacyBox!.x).toBeGreaterThanOrEqual(0);
    expect(privacyBox!.x + privacyBox!.width).toBeLessThanOrEqual(
      viewport!.width,
    );
    if (testInfo.project.name === 'tablet') {
      expect(privacyBox!.width).toBeLessThanOrEqual(560);
    }
    expect(
      await privacy.evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThanOrEqual(1);

    const close = privacy.locator('[data-overlay-close]');
    await expect(privacy.locator('button')).toHaveCount(1);
    const closeBox = await close.boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.height).toBeGreaterThanOrEqual(56);

    // Back closes the summary only, leaving the privacy page open.
    await page.goBack();
    await expect(privacy).toHaveCount(0);
    await expect(overlays).toHaveCount(3);
    await expect(overlays.nth(2)).not.toHaveAttribute('aria-hidden');
    await expect(overlays.nth(2)).not.toHaveAttribute('inert');
    await expect(privacyRow).toHaveAttribute('aria-modal', 'true');
    await expect(dialog).toBeHidden();
    await expect(section).toBeVisible();

    // The in-app close button does the same, then Back leaves the area.
    await privacyButton.click();
    await expect(privacy).toBeVisible();
    await close.click();
    await expect(privacy).toHaveCount(0);
    await expect(dialog).toBeHidden();

    await page.goBack();
    await expect(privacyRow).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await closeTrophies(page);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();
  });

  test('a failed drawing delete shows the reset error and keeps kid progress', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem('unrelated.key', 'keep me');
      const originalOpen = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (
        this: IDBFactory,
        name: string,
        version?: number,
      ) {
        if (name === 'wonderbook-notebook') {
          throw new Error('Drawing storage blocked');
        }
        return version === undefined
          ? originalOpen.call(this, name)
          : originalOpen.call(this, name, version);
      };
    });
    await page.goto('/');

    await unlockParents(page);
    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    const resetRow = await openParentsRow(page, 'reset');
    await resetRow.locator('[data-parents-reset-button]').click();
    await expect(
      resetRow.locator('[data-parents-reset-confirm]'),
    ).toBeVisible();
    await resetRow.locator('[data-parents-reset-confirm-button]').click();

    const error = resetRow.locator('[data-parents-reset-error]');
    await expect(error).toBeVisible();
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(error).toHaveText(copy.parents.resetError);
    await expect(resetRow.locator('[data-parents-reset-confirm]')).toHaveCount(0);
    await expect(resetRow.locator('[data-parents-reset-button]')).toBeVisible();
    await expect(page.locator('[data-parent-setup]')).toHaveCount(0);
    await expect(resetRow).toBeVisible();
    expect(
      await page.evaluate(() => ({
        read: window.localStorage.getItem('wonderbook.read.v1'),
        favorites: window.localStorage.getItem('wonderbook.favorites.v1'),
        unrelated: window.localStorage.getItem('unrelated.key'),
      })),
    ).toEqual({
      read: JSON.stringify(['blue-whale']),
      favorites: JSON.stringify(['blue-whale']),
      unrelated: 'keep me',
    });

    // Back on Explore the kid's read stamp and heart are still there.
    await page.goBack();
    await expect(resetRow).toBeHidden();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await closeTrophies(page);
    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    await openAllStories(page);
    await showAllCards(page.locator('[data-shelf-page]'));
    await expect(page.locator('[data-read-stamp="blue-whale"]')).toHaveCount(1);
    await expect(
      page.locator('[data-favorite-toggle="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('local data reset asks first, clears every WonderBook key and returns to setup', async ({
    page,
  }) => {
    const seededKeys = [
      'wonderbook.favorites.v1',
      'wonderbook.read.v1',
      'wonderbook.sound.v1',
      'wonderbook.notebook.v1',
      'wonderbook.cards.v1',
    ];
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem('wonderbook.sound.v1', 'off');
      window.localStorage.setItem(
        'wonderbook.notebook.v1',
        JSON.stringify({ paper: 'cream', strokes: [] }),
      );
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({
          version: 1,
          cards: [
            {
              id: 'card-1',
              title: 'Snow Leopard',
              speed: 4,
              size: 3,
              habitat: 'High mountains',
              funFact: 'It can leap far across the rocks.',
              createdAt: 1000,
            },
          ],
        }),
      );
      window.localStorage.setItem('unrelated.key', 'keep me');
    });
    await page.goto('/');

    const dialog = page.getByRole('dialog', { name: copy.parents.title });
    const storedKeys = () =>
      page.evaluate(() =>
        Object.keys(window.localStorage).filter((key) =>
          key.startsWith('wonderbook.'),
        ),
      );

    await unlockParents(page);
    const resetRow = await openParentsRow(page, 'reset');

    const reset = resetRow.locator('[data-parents-reset]');
    await expect(reset).toBeVisible();
    await expect(reset).not.toContainText('—');
    await expect(reset).toContainText(copy.parents.resetBody);

    const resetButton = resetRow.locator('[data-parents-reset-button]');
    const buttonBox = await resetButton.boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(buttonBox!.height).toBeGreaterThanOrEqual(56);
    const resetBox = await reset.boundingBox();
    const viewport = page.viewportSize();
    expect(resetBox).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(resetBox!.x).toBeGreaterThanOrEqual(0);
    expect(resetBox!.x + resetBox!.width).toBeLessThanOrEqual(viewport!.width);
    expect(
      await resetRow
        .locator('[data-modal-body]')
        .evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThanOrEqual(1);

    // First tap only asks; cancel keeps every saved key in place.
    await resetButton.click();
    const confirm = resetRow.locator('[data-parents-reset-confirm]');
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText(copy.parents.resetConfirm);
    await expect(resetRow.locator('[data-parents-reset-cancel]')).toBeFocused();
    const cancel = resetRow.locator('[data-parents-reset-cancel]');
    const confirmButton = resetRow.locator('[data-parents-reset-confirm-button]');
    for (const control of [cancel, confirmButton]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    expect(await storedKeys()).toEqual(expect.arrayContaining(seededKeys));

    await cancel.click();
    await expect(confirm).toHaveCount(0);
    await expect(confirmButton).toHaveCount(0);
    expect(await storedKeys()).toEqual(
      expect.arrayContaining(seededKeys),
    );

    // Arming the reset then pressing Back closes the row page only, never deletes.
    await resetButton.click();
    await expect(confirm).toBeVisible();
    await page.goBack();
    await expect(resetRow).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await closeTrophies(page);
    expect(await storedKeys()).toEqual(
      expect.arrayContaining(seededKeys),
    );
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();

    // Reopen behind the gate, confirm, and every WonderBook key is cleared.
    await unlockParents(page);
    const resetRowAgain = await openParentsRow(page, 'reset');
    await resetRowAgain.locator('[data-parents-reset-button]').click();
    await resetRowAgain.locator('[data-parents-reset-confirm-button]').click();

    await expect(page.locator('[data-parent-setup]')).toBeVisible();
    await expect(page.locator('[data-setup-age-hint]')).toHaveText(
      copy.setup.pickAge,
    );
    await expect(
      page.getByRole('button', { name: copy.setup.cta }),
    ).toBeDisabled();
    await expect(
      page.locator('.setup__level[data-selected="true"]'),
    ).toHaveCount(0);
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'regular',
    );
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');
    expect(await storedKeys()).toEqual([]);
    expect(
      await page.evaluate(() => window.localStorage.getItem('unrelated.key')),
    ).toBe('keep me');
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.preferences.v1'),
      ),
    ).toBeNull();

    // A fresh cold start on the same device opens first-launch setup again.
    const freshPage = await page.context().newPage();
    await freshPage.goto('/');
    const freshSetup = freshPage.locator('[data-parent-setup]');
    await expect(freshSetup).toBeVisible();
    await expect(
      freshPage.getByRole('heading', { level: 1, name: copy.setup.title }),
    ).toBeVisible();
    await freshPage.close();
  });

  test('local data reset waits for saved drawings before it finishes', async ({
    page,
  }) => {
    await page.goto('/');

    // Save one Notebook drawing, which earns First Drawing.
    const tabbar = page.getByRole('navigation', { name: copy.tabs.label });
    await tabbar
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    const notebook = page.locator('[data-notebook]');
    await expect(notebook).toBeVisible();
    await expect(notebook).toHaveAttribute('data-notebook-migrated', 'true');
    const canvas = page.locator('[data-notebook-canvas]');
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.55, {
      steps: 6,
    });
    await page.mouse.up();
    const status = page.locator('[data-notebook-status]');
    await expect(status).toHaveAttribute('data-notebook-status', 'saving');
    await expect(status).toHaveAttribute('data-notebook-status', 'saved');
    await page.locator('[data-notebook-new]').click();
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '0',
    );

    const savedPageCount = () =>
      page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const request = indexedDB.open('wonderbook-notebook');
            request.onerror = () => resolve(-1);
            request.onsuccess = () => {
              const db = request.result;
              if (!db.objectStoreNames.contains('pages')) {
                db.close();
                resolve(0);
                return;
              }
              const countRequest = db
                .transaction('pages', 'readonly')
                .objectStore('pages')
                .count();
              countRequest.onsuccess = () => {
                resolve(countRequest.result);
                db.close();
              };
              countRequest.onerror = () => {
                resolve(-1);
                db.close();
              };
            };
          }),
      );
    await expect.poll(savedPageCount).toBe(1);

    // Reset from Parents' Corner: the saved drawing is gone before the app
    // returns to setup, so First Drawing can never be re-awarded from it.
    await unlockParents(page);
    const resetRow = await openParentsRow(page, 'reset');
    await resetRow.locator('[data-parents-reset-button]').click();
    await resetRow.locator('[data-parents-reset-confirm-button]').click();
    await expect(page.locator('[data-parent-setup]')).toBeVisible();
    await expect.poll(savedPageCount).toBe(0);
    expect(
      await page.evaluate(() =>
        localStorage.getItem('wonderbook.badges.v1'),
      ),
    ).toBeNull();

    // Hand back to the kid: no First Drawing card from the old drawing.
    await finishSetup(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(
      page.locator('[data-badge-celebration="first-drawing"]'),
    ).toHaveCount(0);
  });

  test('saved data from an earlier version still shows for the kid (T-QA3)', async ({
    page,
  }, testInfo) => {
    const fixtureStorage = savedData.localStorage as Record<string, string>;
    const fixturePages = savedData.notebookPages;
    const readIds = JSON.parse(
      fixtureStorage['wonderbook.read.v1'],
    ) as string[];
    const favoriteIds = JSON.parse(
      fixtureStorage['wonderbook.favorites.v1'],
    ) as string[];
    const starIds = (
      JSON.parse(fixtureStorage['wonderbook.stars.v1']) as { stars: string[] }
    ).stars;
    const scholarReadIds = JSON.parse(
      fixtureStorage['wonderbook.scholar.v1'],
    ) as string[];
    const badgeStore = JSON.parse(
      fixtureStorage['wonderbook.badges.v1'],
    ) as { earned: Record<string, string>; celebrated: string[] };
    const days = (
      JSON.parse(fixtureStorage['wonderbook.days.v1']) as { days: string[] }
    ).days;
    const cards = (
      JSON.parse(fixtureStorage['wonderbook.cards.v1']) as {
        cards: Array<{ id: string; title: string; funFact: string }>;
      }
    ).cards;

    await page.goto('/');
    await page.evaluate(
      async ({ storage, pages }) => {
        window.localStorage.clear();
        for (const [key, value] of Object.entries(storage)) {
          window.localStorage.setItem(key, value);
        }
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
            const store = tx.objectStore('pages');
            for (const item of pages) store.put(item);
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
          };
        });
      },
      { storage: fixtureStorage, pages: fixturePages },
    );
    await reloadSettled(page);

    // Saved reading level and text size apply right away, and progress already
    // seen never replays a badge card.
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    const bodyFontSize = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.body).fontSize),
    );
    expect(bodyFontSize).toBeGreaterThanOrEqual(20);
    await goToTrophies(page);
    await expect(soundButton(page)).toHaveAttribute(
      'data-sound-state',
      'muted',
    );
    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);

    const level = calculateLevel(
      xpFromRecords({ readIds, starIds, scholarReadIds }),
    ).level;
    const stats = calculateProgress({
      readIds,
      starIds,
      scholarReadIds,
      factCards: cards.length,
      drawings: fixturePages.length,
      readingDays: days,
    });
    const progressText = (current: number, total: number) =>
      copy.explore.shelfReadProgress
        .replace('{current}', String(current))
        .replace('{total}', String(total));
    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    await expect(shelf.locator('[data-article-card]')).toHaveCount(0);
    await expect(shelf.locator('[data-shelf-read-progress="all"]')).toHaveText(
      progressText(stats.stories.total, FULL_STORIES.length),
    );
    for (const category of ['animals', 'space', 'history', 'dinosaurs'] as const) {
      await expect(
        shelf.locator(`[data-shelf-read-progress="${category}"]`),
      ).toHaveText(
        progressText(
          stats.stories.byShelf[category],
          stats.stories.shelfTotals[category],
        ),
      );
    }

    await openAllStories(page);
    await showAllCards(shelf);
    for (const id of readIds) {
      await expect(
        shelf.locator(
          `[data-article-card="${id}"] [data-read-stamp="${id}"]`,
        ),
      ).toHaveCount(1);
    }
    await expect(
      shelf.locator('[data-article-card="axolotl"] [data-read-stamp]'),
    ).toHaveCount(0);

    for (const id of favoriteIds) {
      const article = FULL_STORIES.find((item) => item.id === id)!;
      const heart = shelf.locator(
        `[data-article-card="${id}"] [data-favorite-toggle]`,
      );
      await expect(heart).toHaveAttribute('aria-pressed', 'true');
      await expect(heart).toHaveAttribute(
        'aria-label',
        copy.explore.removeFavorite.replace('{title}', article.title),
      );
    }
    await expect(
      shelf.locator('[data-article-card="axolotl"] [data-favorite-toggle]'),
    ).toHaveAttribute('aria-pressed', 'false');

    // T-NEW21a: on phones the reader picture button sits on Explore home.
    if (testInfo.project.name === 'phone') {
      await page.locator('[data-shelf-back]').click();
      await expect(page.locator('[data-explore-home]')).toBeVisible();
    }
    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', String(level));
    await expect(trigger).toHaveAttribute(
      'aria-label',
      copy.levels.card.levelLabel.replace('{level}', String(level)),
    );

    await trigger.click();
    const trophies = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(trophies).toBeVisible();
    await expect(trophies.locator('[data-trophy-stat="stories"]')).toContainText(
      String(stats.stories.total),
    );
    await expect(trophies.locator('[data-trophy-stat="stars"]')).toContainText(
      String(stats.quizStars),
    );
    await expect(trophies.locator('[data-trophy-stat="days"]')).toContainText(
      String(stats.daysExplored),
    );
    const earnedPrefix = copy.trophies.earnedOn.replace('{date}', '').trim();
    for (const badgeId of Object.keys(badgeStore.earned)) {
      const badge = trophies.locator(`[data-trophy-badge="${badgeId}"]`);
      await expect(badge).toHaveAttribute('data-earned', 'true');
      const earnedDate = badge.locator(
        `[data-trophy-earned-date="${badgeId}"]`,
      );
      await expect(earnedDate).toBeVisible();
      await expect(earnedDate).toContainText(earnedPrefix);
    }
    await expect(
      trophies.locator('[data-trophy-badge="stories-10"]'),
    ).toHaveAttribute('data-earned', 'false');
    const expectedBadges = visibleBadges(
      evaluateBadges(stats, badgeStore.earned),
    );
    await expect(trophies.locator('[data-trophy-earned-count]')).toHaveText(
      copy.trophies.earnedCount
        .replace('{earned}', String(expectedBadges.earned))
        .replace('{total}', String(expectedBadges.total)),
    );
    await page.goBack();
    await expect(trophies).toBeHidden();

    // The saved Scholar reading level shows the longer story text.
    const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
    await openAllStories(page);
    await showAllCards(shelf);
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(reader.locator('[data-reader-body]')).toContainText(
      whale.scholarBody.split(/\n\s*\n/)[0].trim(),
    );
    await page.goBack();
    await expect(reader).toBeHidden();

    // My saves keeps both saved cards and both saved drawings.
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    const notebook = page.locator('[data-notebook]');
    await expect(notebook).toBeVisible();
    await notebook.locator('[data-notebook-entries]').click();
    const entries = page.locator('[data-notebook-entries-panel]');
    await expect(entries).toBeVisible();
    await expect(entries.locator('[data-entry-card]')).toHaveCount(
      cards.length,
    );
    await expect(entries.locator('[data-entry-drawing]')).toHaveCount(
      fixturePages.length,
    );
    for (const card of cards) {
      const entry = entries.locator(`[data-entry-card="${card.id}"]`);
      await expect(entry).toBeVisible();
      await expect(entry.locator('.entries__card-title')).toHaveText(
        card.title,
      );
      await expect(entry).toContainText(card.funFact);
    }
    for (const savedPage of fixturePages) {
      const entry = entries.locator(
        `[data-entry-drawing="${savedPage.id}"]`,
      );
      await expect(entry).toBeVisible();
      const thumb = entry.locator(
        `[data-entry-drawing-thumb="${savedPage.id}"]`,
      );
      await expect(thumb).toBeVisible();
      await expect
        .poll(() =>
          thumb.evaluate(
            (node) =>
              (node as HTMLImageElement).complete &&
              (node as HTMLImageElement).naturalWidth > 0,
          ),
        )
        .toBe(true);
    }
    await page.goBack();
    await expect(entries).toBeHidden();
    await expect(notebook).toBeVisible();

    // Every saved key stays present and keeps its kid data.
    const stored = await page.evaluate(() => {
      const out: Record<string, string> = {};
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index);
        if (key?.startsWith('wonderbook.')) {
          out[key] = window.localStorage.getItem(key) ?? '';
        }
      }
      return out;
    });
    for (const key of Object.keys(fixtureStorage)) {
      const value = stored[key];
      expect(value, `${key} was removed`).toBeTruthy();
      expect(value.trim(), `${key} was emptied`).not.toBe('');
      if (value.trim().startsWith('[') || value.trim().startsWith('{')) {
        const parsed = JSON.parse(value) as unknown;
        if (Array.isArray(parsed)) {
          expect(parsed.length, `${key} was emptied`).toBeGreaterThan(0);
        } else if (parsed && typeof parsed === 'object') {
          expect(Object.keys(parsed).length, `${key} was emptied`).toBeGreaterThan(
            0,
          );
        }
      }
    }
    expect(
      JSON.parse(stored['wonderbook.read.v1']) as string[],
    ).toEqual(expect.arrayContaining(readIds));
    expect(
      JSON.parse(stored['wonderbook.favorites.v1']) as string[],
    ).toEqual(expect.arrayContaining(favoriteIds));
    expect(
      (
        JSON.parse(stored['wonderbook.stars.v1']) as { stars: string[] }
      ).stars,
    ).toEqual(expect.arrayContaining(starIds));
    expect(
      JSON.parse(stored['wonderbook.scholar.v1']) as string[],
    ).toEqual(expect.arrayContaining(scholarReadIds));
    expect(
      (
        JSON.parse(stored['wonderbook.cards.v1']) as {
          cards: Array<{ id: string }>;
        }
      ).cards.map((card) => card.id),
    ).toEqual(expect.arrayContaining(cards.map((card) => card.id)));
    expect(
      (
        JSON.parse(stored['wonderbook.days.v1']) as { days: string[] }
      ).days,
    ).toEqual(expect.arrayContaining(days));
    const storedBadges = JSON.parse(stored['wonderbook.badges.v1']) as {
      earned: Record<string, string>;
      celebrated: string[];
    };
    expect(storedBadges.earned).toMatchObject(badgeStore.earned);
    expect(storedBadges.celebrated).toEqual(
      expect.arrayContaining(badgeStore.celebrated),
    );
    expect(
      JSON.parse(stored['wonderbook.preferences.v1']) as unknown,
    ).toEqual(
      JSON.parse(fixtureStorage['wonderbook.preferences.v1']) as unknown,
    );
  });

  test('support card stays hidden with no store and Kid Mode never shows a price', async ({
    page,
  }) => {
    await seedStoriesRead(page, 10);
    await page.goto('/');
    await expect(page.locator('[data-support-card]')).toHaveCount(0);
    await expect(page.locator('[data-support-buy]')).toHaveCount(0);
    await expect(page.getByText(copy.parents.supportTitle)).toHaveCount(0);

    const dialog = await unlockParents(page);
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    await expect(page.locator('[data-support-card]')).toHaveCount(0);
    await expect(page.locator('[data-support-buy]')).toHaveCount(0);
    await expect(dialog).not.toContainText(copy.parents.supportTitle);
  });

  test('support card shows store prices and answers each payment result', async ({
    page,
  }, testInfo) => {
    await seedStoriesRead(page, 10);
    await seedSupportStore(page, {
      prices: {
        support_small: '$1.99',
        support_medium: '$4.99',
        support_large: '$9.99',
      },
      results: ['bought', 'cancelled', 'waiting', 'failed'],
    });
    await page.goto('/');
    const dialog = await unlockParents(page);
    const card = page.locator('[data-support-card]');
    await expect(card).toBeVisible();
    await expect(card).toContainText(copy.parents.supportTitle);
    await expect(card).toContainText(copy.parents.supportBody);
    expect(copy.parents.supportBody).not.toContain('—');

    const buttons = card.locator('[data-support-buy]');
    await expect(buttons).toHaveCount(3);
    expect(await buttons.allTextContents()).toEqual([
      format(copy.parents.supportButton, { price: '$1.99' }),
      format(copy.parents.supportButton, { price: '$4.99' }),
      format(copy.parents.supportButton, { price: '$9.99' }),
    ]);
    const order = await page.evaluate(() => {
      const log = document.querySelector('[data-parents-row="log"]')!;
      const cardNode = document.querySelector('[data-support-card]')!;
      const privacy = document.querySelector('[data-parents-row="privacy"]')!;
      return {
        afterLog: Boolean(
          log.compareDocumentPosition(cardNode) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ),
        beforePrivacy: Boolean(
          cardNode.compareDocumentPosition(privacy) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      };
    });
    expect(order).toEqual({ afterLog: true, beforePrivacy: true });
    for (const button of await buttons.all()) {
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(56);
    }

    const snapshotStorage = () =>
      page.evaluate(() =>
        Object.fromEntries(
          Object.keys(window.localStorage)
            .filter((key) => key.startsWith('wonderbook.'))
            .sort()
            .map((key) => [key, window.localStorage.getItem(key)]),
        ),
      );
    const beforeStorage = await snapshotStorage();

    const messages = [
      copy.parents.supportBought,
      copy.parents.supportCancelled,
      copy.parents.supportWaiting,
      copy.parents.supportFailed,
    ];
    for (const text of messages) {
      const button = buttons.first();
      await button.scrollIntoViewIfNeeded();
      await button.click();
      const message = card.locator('[data-support-message]');
      await expect(message).toHaveAttribute('role', 'status');
      await expect(message).toHaveText(text);
      await expect(message).toBeInViewport();
      await expect(button).toBeEnabled();
    }
    expect(await snapshotStorage()).toEqual(beforeStorage);

    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.evaluate(() => {
        document.documentElement.dataset.textSize = 'xlarge';
      });
      await card.scrollIntoViewIfNeeded();
      await expect(card).toBeVisible();
      const fit = await card.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth + 1);
      const cardBox = (await card.boundingBox())!;
      expect(cardBox.x).toBeGreaterThanOrEqual(0);
      expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(360.5);
      for (const button of await buttons.all()) {
        const box = (await button.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(56);
        const fits = await button.evaluate(
          (node) => node.scrollWidth <= node.clientWidth + 1,
        );
        expect(fits).toBe(true);
      }
    }

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('two fast taps on a support button buy once and buttons stay off while the store is open', async ({
    page,
  }) => {
    await seedStoriesRead(page, 10);
    await seedSupportStore(page, {
      prices: { support_small: '$1.99', support_medium: '$4.99' },
      results: ['bought'],
      delayMs: 500,
    });
    await page.goto('/');
    await unlockParents(page);
    const card = page.locator('[data-support-card]');
    await expect(card).toBeVisible();
    const buttons = card.locator('[data-support-buy]');
    await expect(buttons).toHaveCount(2);
    const first = buttons.first();
    await first.evaluate((node) =>
      node.scrollIntoView({ block: 'center', inline: 'nearest' }),
    );
    const box = (await first.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await Promise.all([
      page.touchscreen.tap(x, y),
      page.touchscreen.tap(x, y),
    ]);
    await expect(first).toBeDisabled();
    await expect(buttons.last()).toBeDisabled();
    const opacity = Number(
      await first.evaluate((node) => getComputedStyle(node).opacity),
    );
    expect(opacity).toBeLessThan(0.8);
    await expect(card.locator('[data-support-message]')).toHaveText(
      copy.parents.supportBought,
    );
    await expect(first).toBeEnabled();
    await expect(buttons.last()).toBeEnabled();
    const calls = await page.evaluate(
      () =>
        (window as unknown as { __supportStoreCalls?: string[] })
          .__supportStoreCalls ?? [],
    );
    expect(calls).toEqual(['support_small']);
  });

  test('support card waits for 10 stories then shows the saved nickname and story count', async ({
    page,
  }) => {
    await seedStoriesRead(page, 9);
    await seedSupportStore(page, { prices: { support_small: '$1.99' } });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.profiles.v1') !== null) {
        return;
      }
      window.localStorage.setItem(
        'wonderbook.profiles.v1',
        JSON.stringify({
          version: 1,
          active: 'p1',
          nextId: 2,
          profiles: [{ id: 'p1', name: 'Mia', avatar: 'fish' }],
        }),
      );
    });
    await page.goto('/');
    await unlockParents(page);
    const card = page.locator('[data-support-card]');
    await expect(card).toHaveCount(0);
    await page.waitForTimeout(150);
    await expect(card).toHaveCount(0);

    await page.evaluate((ids) => {
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, FULL_STORIES.slice(0, 10).map((story) => story.id));
    await reloadSettled(page);
    await unlockParents(page);
    await expect(card).toBeVisible();
    const progress = card.locator('[data-support-progress]');
    await expect(progress).toHaveText(
      format(copy.parents.supportProgress, { name: 'Mia', stories: 10 }),
    );
    await expect(progress).not.toContainText('drawing');
    await expect(card).toContainText(copy.parents.supportBody);
    expect(copy.parents.supportBody).toContain('one-time payment');
    expect(copy.parents.supportBody).toContain('does not unlock anything extra');
  });

  test('support card says Your child with no nickname and counts one drawing', async ({
    page,
  }) => {
    await seedStoriesRead(page, 10);
    await seedSupportStore(page, { prices: { support_small: '$1.99' } });
    await page.goto('/');
    await seedDrawings(page, 1);
    await unlockParents(page);
    const progress = page.locator('[data-support-progress]');
    await expect(progress).toHaveText(
      format(copy.parents.supportProgressOneDrawing, {
        name: copy.parents.supportChildName,
        stories: 10,
      }),
    );
    await expect(progress).toContainText('Your child has read 10 stories');
    await expect(progress).toContainText('saved 1 drawing.');
  });

  test('a second reader with 2 stories sees no support card', async ({ page }) => {
    await seedSupportStore(page, { prices: { support_small: '$1.99' } });
    await page.addInitScript(
      ({ ids, badgeIds }) => {
        const key = 'wonderbook.profiles.v1';
        if (window.localStorage.getItem(key) === null) {
          window.localStorage.setItem(
            key,
            JSON.stringify({
              version: 1,
              active: 'p2',
              nextId: 3,
              profiles: [
                { id: 'p1', name: 'Mia', avatar: 'fish' },
                { id: 'p2', name: 'Theo', avatar: 'rocket' },
              ],
            }),
          );
        }
        if (window.localStorage.getItem('wonderbook.read.v1') === null) {
          window.localStorage.setItem(
            'wonderbook.read.v1',
            JSON.stringify(ids),
          );
        }
        if (
          window.localStorage.getItem('wonderbook.p2.read.v1') === null
        ) {
          window.localStorage.setItem(
            'wonderbook.p2.read.v1',
            JSON.stringify(ids.slice(0, 2)),
          );
        }
        if (
          window.localStorage.getItem('wonderbook.p2.badges.v1') === null
        ) {
          window.localStorage.setItem(
            'wonderbook.p2.badges.v1',
            JSON.stringify({ version: 1, earned: {}, celebrated: badgeIds }),
          );
        }
      },
      {
        ids: FULL_STORIES.slice(0, 10).map((story) => story.id),
        badgeIds: ALL_BADGE_IDS,
      },
    );
    await page.goto('/');
    await unlockParents(page);
    await expect(page.locator('[data-support-card]')).toHaveCount(0);
    await page.waitForTimeout(150);
    await expect(page.locator('[data-support-card]')).toHaveCount(0);
  });

  test('rating card asks the grown-up once, before the support card', async ({
    page,
  }) => {
    await seedStoriesRead(page, 10);
    await seedStoriesRead(page, 10, 'p2');
    await pretendAndroid(page);
    await seedSupportStore(page, { prices: { support_small: '$1.99' } });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.profiles.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.profiles.v1',
        JSON.stringify({
          version: 1,
          active: 'p1',
          nextId: 3,
          profiles: [
            { id: 'p1', name: 'Mia', avatar: 'fish' },
            { id: 'p2', name: 'Sam', avatar: 'fish' },
          ],
        }),
      );
    });
    await page.goto('/');
    const card = page.locator('[data-rate-card]');
    await expect(page.locator('[data-discovery-hero]')).toBeVisible();
    await expect(card).toHaveCount(0);

    await unlockParents(page);
    // Here with the page itself, so nothing is pushed down a moment later.
    expect(await card.count()).toBe(1);
    await expect(card.locator('[data-rate-card-title]')).toHaveText(
      format(copy.parents.supportProgress, { name: 'Mia', stories: 10 }),
    );
    const cardTop = (await card.boundingBox())!.y;
    expect(cardTop).toBeLessThan(
      (await page.locator('[data-parents-levels]').boundingBox())!.y,
    );
    await expect(page.locator('[data-support-card]')).toHaveCount(0);

    await card.locator('[data-rate-card-no]').click();
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-support-card]')).toHaveCount(0);
    await expect(page.locator('[data-parents-rate-button]')).toHaveCount(1);

    // The next visit has the support card, and never the rating card again.
    await page.reload();
    await unlockParents(page);
    await expect(page.locator('[data-support-card]')).toBeVisible();
    await expect(card).toHaveCount(0);

    // One answer counts for the whole family.
    await page.evaluate(() => {
      const key = 'wonderbook.profiles.v1';
      const saved = JSON.parse(window.localStorage.getItem(key)!);
      window.localStorage.setItem(key, JSON.stringify({ ...saved, active: 'p2' }));
    });
    await page.reload();
    await unlockParents(page);
    await expect(page.locator('[data-support-card]')).toContainText('Sam');
    await expect(card).toHaveCount(0);
  });

  test('rating card opens the store page once and is then done', async ({
    page,
  }) => {
    await seedStoriesRead(page, 10);
    await pretendAndroid(page);
    const opened: string[] = [];
    await page.route('https://play.google.com/**', (route) => {
      opened.push(route.request().url());
      return route.fulfill({ status: 204 });
    });
    await page.goto('/');
    await unlockParents(page);
    const card = page.locator('[data-rate-card]');
    await expect(card).toContainText(copy.parents.supportChildName);
    await card.locator('[data-rate-card-yes]').click();
    await expect.poll(() => opened.length).toBe(1);
    expect(opened[0]).toContain('id=com.darelphilipo.wonderbook');
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    await page.reload();
    await unlockParents(page);
    await expect(card).toHaveCount(0);
  });

  test('rating card waits for 10 stories', async ({ page }) => {
    await seedStoriesRead(page, 9);
    await pretendAndroid(page);
    await page.goto('/');
    await unlockParents(page);
    await expect(page.locator('[data-parents-rate-button]')).toHaveCount(1);
    await expect(page.locator('[data-rate-card]')).toHaveCount(0);
  });

  test('rating card never shows outside the Android app', async ({ page }) => {
    await seedStoriesRead(page, 10);
    await page.goto('/');
    await unlockParents(page);
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    await expect(page.locator('[data-rate-card]')).toHaveCount(0);
  });

  test('rating card fits at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'sets its own size');
    await page.setViewportSize({ width: 360, height: 740 });
    await seedStoriesRead(page, 10);
    await pretendAndroid(page);
    await page.goto('/');
    await unlockParents(page);
    await page.evaluate(() => {
      document.documentElement.dataset.textSize = 'xlarge';
    });
    const card = page.locator('[data-rate-card]');
    const fit = await card.evaluate((node) => {
      const above = node.previousElementSibling!.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      const below = node.nextElementSibling!.getBoundingClientRect();
      return {
        inside: node.scrollWidth <= node.clientWidth && box.right <= innerWidth,
        above: box.top - above.bottom,
        below: below.top - box.bottom,
        buttons: [...node.querySelectorAll('button')].map((button) => ({
          height: button.getBoundingClientRect().height,
          inside: button.scrollWidth <= button.clientWidth,
        })),
      };
    });
    expect(fit.inside).toBe(true);
    expect(fit.above).toBeGreaterThanOrEqual(12);
    expect(fit.below).toBeGreaterThanOrEqual(12);
    expect(fit.buttons).toHaveLength(2);
    for (const button of fit.buttons) {
      expect(button.height).toBeGreaterThanOrEqual(56);
      expect(button.inside).toBe(true);
    }
  });

  test('support card fits a 12 letter name at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'sets its own size');
    await page.setViewportSize({ width: 360, height: 740 });
    await seedStoriesRead(page, 10);
    await seedSupportStore(page, { prices: { support_small: '$1.99' } });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.profiles.v1') !== null) {
        return;
      }
      window.localStorage.setItem(
        'wonderbook.profiles.v1',
        JSON.stringify({
          version: 1,
          active: 'p1',
          nextId: 2,
          profiles: [{ id: 'p1', name: 'Maximilianus', avatar: 'fish' }],
        }),
      );
    });
    await page.goto('/');
    await unlockParents(page);
    await page.evaluate(() => {
      document.documentElement.dataset.textSize = 'xlarge';
    });
    const card = page.locator('[data-support-card]');
    await expect(card).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator('[data-support-progress]')).toHaveText(
      format(copy.parents.supportProgress, {
        name: 'Maximilianus',
        stories: 10,
      }),
    );
    const fit = await card.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return {
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
        left: box.left,
        right: box.right,
      };
    });
    expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth + 1);
    expect(fit.left).toBeGreaterThanOrEqual(0);
    expect(fit.right).toBeLessThanOrEqual(360.5);
    const progressFit = await card
      .locator('[data-support-progress]')
      .evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
    expect(progressFit.scrollWidth).toBeLessThanOrEqual(
      progressFit.clientWidth + 1,
    );
  });
});
