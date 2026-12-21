import { expect, test, type Page } from '@playwright/test';
import { copy, seedKidMode } from './helpers';

/**
 * Design rules from DESIGN_SYSTEM.md sections 5 to 8, checked on the main Kid
 * Mode screens. Runs on the phone and tablet projects. If a rule changes,
 * update DESIGN_SYSTEM.md and this spec together.
 */

const MIN_TEXT_PX = 14;
const MIN_TARGET_PX = 56;
const MAX_PROSE_PX = 680;

/** Parent-facing claims that never belong on a kid screen (section 1). */
const PARENT_COPY =
  /on this device|no ads|no accounts|no tracking|100% offline|nothing is saved|leaving clears it/i;

/** Desktop words that make no sense on an Android touch screen (section 5). */
const DESKTOP_WORDS = /\b(mouse|keyboard|click)\b/i;

/** Every exit control a full-screen view could show (section 7). */
const EXIT_SELECTOR = [
  '[data-overlay-close]',
  '[data-reader-back]',
  '[data-days-old-back]',
  '[data-days-old-close]',
  '[data-trophies-back]',
  '[data-error-action="app"]',
].join(', ');

/** Button labels that also act as an exit, read from en.json. */
function exitLabels(): string[] {
  const labels = new Set<string>();
  const walk = (node: unknown, key = '') => {
    if (typeof node === 'string') {
      if (/^(close|readerClose)$/.test(key)) labels.add(node.trim());
    } else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) walk(v, k);
    }
  };
  walk(copy);
  return [...labels];
}

type Scan = {
  smallText: string[];
  smallTargets: string[];
  exits: string[];
  text: string;
};

/**
 * Looks at every visible element inside `rootSelector` (scrolled or not), and
 * skips anything under an inert background.
 */
async function scan(page: Page, rootSelector: string): Promise<Scan> {
  return page.evaluate(
    ({ rootSelector, exitSelector, labels, minText, minTarget }) => {
      const root = document.querySelector(rootSelector);
      if (!root) throw new Error(`No element for ${rootSelector}`);
      const shown = (el: Element) => {
        if (el.closest('[inert], [aria-hidden="true"]')) return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 2 || r.height <= 2) return false;
        // Skip links and similar helpers parked off the page until focused.
        if (r.bottom + scrollY <= 0 || r.right + scrollX <= 0) return false;
        return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      };
      const label = (el: Element) =>
        (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);

      const smallText = new Set<string>();
      for (const el of root.querySelectorAll('*')) {
        const ownText = [...el.childNodes].some(
          (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
        );
        if (!ownText || !shown(el)) continue;
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < minText) smallText.add(`${size}px "${label(el)}"`);
      }

      const smallTargets = new Set<string>();
      const controls = root.querySelectorAll(
        'button, a[href], [role="button"], [role="tab"], select, input:not([type="radio"]):not([type="checkbox"])',
      );
      for (const el of controls) {
        if (!shown(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width < minTarget || r.height < minTarget) {
          smallTargets.add(`${Math.round(r.width)}x${Math.round(r.height)} "${label(el)}"`);
        }
      }

      const exits = [...root.querySelectorAll('button, a[href]')]
        .filter(shown)
        .filter((el) => el.matches(exitSelector) || labels.includes((el.textContent || '').trim()))
        .map(label);

      return {
        smallText: [...smallText],
        smallTargets: [...smallTargets],
        exits,
        text: (root as HTMLElement).innerText,
      };
    },
    {
      rootSelector,
      exitSelector: EXIT_SELECTOR,
      labels: exitLabels(),
      minText: MIN_TEXT_PX,
      minTarget: MIN_TARGET_PX,
    },
  );
}

function expectCleanScreen(result: Scan) {
  expect.soft(result.smallText, `Kid text under ${MIN_TEXT_PX}px`).toEqual([]);
  expect.soft(result.smallTargets, `Kid controls under ${MIN_TARGET_PX}px`).toEqual([]);
  expect.soft(result.text, 'Em dash in Kid Mode').not.toContain('—');
  expect.soft(result.text, 'Parent copy in Kid Mode').not.toMatch(PARENT_COPY);
  expect.soft(result.text, 'Desktop words in Kid Mode').not.toMatch(DESKTOP_WORDS);
}

test.describe('WonderBook design rules (DESIGN_SYSTEM.md 5 to 8)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('header is a slim 64px bar with a 44px medallion and 56px controls', async ({
    page,
  }) => {
    const topbar = page.locator('.topbar');
    const bar = (await topbar.boundingBox())!;
    expect(bar.height).toBeLessThanOrEqual(64);

    const padding = await topbar.evaluate((node) => {
      const style = getComputedStyle(node);
      return parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    });
    expect(padding).toBeLessThanOrEqual(6);

    const varHeight = await page.evaluate(() =>
      getComputedStyle(document.querySelector('.app-shell')!)
        .getPropertyValue('--topbar-height')
        .trim(),
    );
    expect(varHeight).toContain('64px');

    // 44px brand medallion and a single-line app name, no tagline anywhere.
    const mark = (await topbar.locator('.wordmark__mark').boundingBox())!;
    expect(Math.round(mark.width)).toBe(44);
    expect(Math.round(mark.height)).toBe(44);
    const name = topbar.locator('.wordmark__name');
    await expect(name).toHaveText(copy.app.name);
    const nameBox = (await name.boundingBox())!;
    expect(nameBox.height).toBeLessThanOrEqual(28);
    expect(await page.locator('.wordmark__tagline').count()).toBe(0);
    expect(await page.getByText('A guide for curious kids').count()).toBe(0);

    // Star, sound and lock stay 56px controls on one row.
    const controls = [
      page.locator('[data-trophies-trigger]'),
      page.locator('[data-sound-toggle]'),
      page.getByRole('button', { name: copy.parents.open }),
    ];
    for (const control of controls) {
      const box = (await control.boundingBox())!;
      expect(Math.round(box.width)).toBe(56);
      expect(Math.round(box.height)).toBe(56);
      expect(Math.abs(box.y - bar.y - (bar.height - 56) / 2)).toBeLessThanOrEqual(8);
    }
  });

  test('Explore shelf and empty search follow the rules', async ({ page }) => {
    expectCleanScreen(await scan(page, '.app-shell'));

    await page.getByRole('searchbox').fill('xyzzy');
    await expect(page.locator('[data-shelf-empty]')).toBeVisible();
    expectCleanScreen(await scan(page, '.app-shell'));
  });

  test('story reader follows the rules, with one exit and a short line length', async ({
    page,
  }) => {
    await page.locator('[data-article-open]').first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Answer one quiz question so the feedback and Next button are checked too.
    const choice = dialog.locator('[data-quiz-choice]').first();
    if (await choice.count()) {
      await choice.scrollIntoViewIfNeeded();
      await choice.click();
    }

    const result = await scan(page, '[role="dialog"]');
    expectCleanScreen(result);
    expect.soft(result.exits, 'Exactly one exit in the reader').toHaveLength(1);

    for (const selector of ['[data-reader-text]', '[data-reader-facts]', '[data-reader-glossary]']) {
      const box = dialog.locator(selector).first();
      if (!(await box.count())) continue;
      const width = await box.evaluate((el) => el.getBoundingClientRect().width);
      expect.soft(width, `${selector} line length`).toBeLessThanOrEqual(MAX_PROSE_PX);
    }

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Days Old activity follows the rules with one exit', async ({ page }) => {
    await page.locator('[data-trophies-trigger]').click();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await page.locator('[data-trophies-panel] [data-days-old-open]').click();
    await expect(page.locator('[data-days-old]')).toBeVisible();

    const result = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(result);
    expect.soft(result.exits, 'Exactly one exit in Days Old').toHaveLength(1);

    await page.goBack();
    await expect(page.locator('[data-days-old]')).toBeHidden();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  });

  test('app crash shows a calm card and Back to Explore keeps saved progress', async ({
    page,
  }) => {
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.reload();

    const card = page.locator('[data-article-card="blue-whale"]');
    await expect(card.locator('[data-favorite-toggle]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(card.locator('[data-read-stamp]').first()).toBeVisible();

    await page.evaluate(() => {
      window.__wbTestCrash = 'app';
    });
    await page
      .locator('.tabbar')
      .getByRole('button', { name: copy.tabs.explore.label })
      .click();

    const errorScreen = page.locator('[data-error-screen="app"]');
    await expect(errorScreen).toBeVisible();
    await expect(errorScreen).toContainText(copy.error.appMessage);
    await expect(errorScreen.locator('.rex')).toBeVisible();

    const result = await scan(page, '[data-error-screen="app"]');
    expectCleanScreen(result);
    expect
      .soft(result.exits, 'Exactly one exit on the app error card')
      .toHaveLength(1);

    const button = errorScreen.locator('[data-error-action="app"]');
    await expect(button).toHaveText(copy.error.appAction);
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);

    await button.click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(
      page.locator('[data-article-card="blue-whale"] [data-favorite-toggle]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.locator('[data-article-card="blue-whale"] [data-read-stamp]').first(),
    ).toBeVisible();
  });

  test('story crash leaves header and tabs working and Back closes it', async ({
    page,
  }) => {
    const shelf = page.locator('[data-explore-shelf]');
    await page.evaluate(() => {
      window.__wbTestCrash = 'story';
    });
    await shelf.locator('[data-article-open]').first().click();

    const errorScreen = page.locator('[data-error-screen="story"]');
    await expect(errorScreen).toBeVisible();
    await expect(errorScreen).toContainText(copy.error.storyMessage);
    await expect(errorScreen.locator('.rex')).toBeVisible();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const result = await scan(page, '[role="dialog"]');
    expectCleanScreen(result);
    expect
      .soft(result.exits, 'Exactly one exit on the story error card')
      .toHaveLength(1);

    const back = dialog.locator('[data-reader-back]');
    await expect(back).toHaveText(copy.explore.readerBack);
    const backBox = (await back.boundingBox())!;
    expect(backBox.width).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(backBox.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);

    // The header stays live while the story error page is open.
    const sound = page.locator('[data-sound-toggle]');
    await expect(sound).toHaveAttribute('data-sound-state', 'on');
    await sound.click();
    await expect(sound).toHaveAttribute('data-sound-state', 'muted');

    await page.goBack();
    await expect(errorScreen).toBeHidden();
    await expect(shelf).toBeVisible();

    // Tabs stay live while a story error is open.
    await shelf.locator('[data-article-open]').first().click();
    await expect(errorScreen).toBeVisible();
    await page
      .locator('.tabbar')
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(errorScreen).toBeHidden();
  });

  test('My Trophies follows the rules with one exit', async ({ page }) => {
    await page.locator('[data-trophies-trigger]').click();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await expect(page.locator('[data-trophy-badge]').first()).toBeVisible();

    const result = await scan(page, '[role="dialog"]');
    expectCleanScreen(result);
    expect.soft(result.exits, 'Exactly one exit in My Trophies').toHaveLength(1);

    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();
  });

  test('Field Notebook follows the rules', async ({ page }) => {
    await page.locator('[data-tab="notebook"]').first().click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    expectCleanScreen(await scan(page, '.app-shell'));
  });

  test('both fact card sheets keep exactly one exit', async ({ page }) => {
    // Story sheet, opened from the end of a story.
    await page.locator('[data-article-open]').first().click();
    const reader = page.getByRole('dialog').first();
    await expect(reader).toBeVisible();
    await page.locator('[data-make-fact-card]').click();
    const sheet = page.locator('.overlay__panel--sheet');
    await expect(sheet).toBeVisible();

    const storyResult = await scan(page, '.overlay__panel--sheet');
    expectCleanScreen(storyResult);
    expect
      .soft(storyResult.exits, 'Exactly one exit in the story fact card')
      .toHaveLength(1);

    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();

    // Notebook sheet, opened from the Field Notebook.
    await page.locator('[data-tab="notebook"]').first().click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.locator('[data-notebook-card-open]').click();
    const cardForm = page.locator('[data-notebook-card-form]');
    await expect(cardForm).toBeVisible();

    const notebookResult = await scan(page, '.overlay__panel--sheet');
    expectCleanScreen(notebookResult);
    expect
      .soft(notebookResult.exits, 'Exactly one exit in the notebook fact card')
      .toHaveLength(1);

    await page.goBack();
    await expect(cardForm).toBeHidden();
  });

  test('Explore, reader, Days Old, My Trophies and Notebook clear the gesture bar', async ({
    page,
  }) => {
    const SAFE_TOP = 32;
    const SAFE_BOTTOM = 48;
    const limit =
      (await page.evaluate(() => window.innerHeight)) - SAFE_BOTTOM;

    // Pretend Android 16 edge-to-edge draws a status bar and a 48px gesture bar.
    await page.addStyleTag({
      content: `:root {
        --safe-area-inset-top: ${SAFE_TOP}px;
        --safe-area-inset-bottom: ${SAFE_BOTTOM}px;
      }`,
    });

    const lowestAtEnd = (rootSelector: string) =>
      page.evaluate((selector) => {
        const root = document.querySelector<HTMLElement>(selector);
        if (!root) return Number.NaN;
        window.scrollTo(0, document.documentElement.scrollHeight);
        for (
          let node = root as HTMLElement | null;
          node;
          node = node.parentElement
        ) {
          node.scrollTop = node.scrollHeight;
        }
        let lowest = Number.NEGATIVE_INFINITY;
        for (const el of root.querySelectorAll('*')) {
          const box = el.getBoundingClientRect();
          if (box.width < 2 || box.height < 2) continue;
          if (
            el.checkVisibility &&
            !el.checkVisibility({
              opacityProperty: false,
              visibilityProperty: true,
            })
          ) {
            continue;
          }
          lowest = Math.max(lowest, box.bottom);
        }
        return lowest;
      }, rootSelector);

    // Explore: the last row of story cards stays above the gesture bar.
    expect(await lowestAtEnd('.content')).toBeLessThan(limit);

    // Reader: scroll the full-page story to the end.
    await page.locator('[data-article-open]').first().click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    expect(await lowestAtEnd('[role="dialog"] .modal__body')).toBeLessThan(
      limit,
    );
    await page.goBack();
    await expect(reader).toBeHidden();

    // My Trophies full-screen page.
    await page.locator('[data-trophies-trigger]').click();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await expect(page.locator('[data-trophy-badge]').first()).toBeVisible();
    expect(await lowestAtEnd('[data-trophies-panel]')).toBeLessThan(limit);

    // Days Old full-screen activity opens from the All about me card.
    await page.locator('[data-trophies-panel] [data-days-old-open]').click();
    await expect(page.locator('[data-days-old]')).toBeVisible();
    expect(await lowestAtEnd('[data-days-old]')).toBeLessThan(limit);
    await page.goBack();
    await expect(page.locator('[data-days-old]')).toBeHidden();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();

    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();

    // Field Notebook tab inside the shell.
    await page.locator('[data-tab="notebook"]').first().click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    expect(await lowestAtEnd('.content')).toBeLessThan(limit);
  });
});
