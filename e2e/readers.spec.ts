import { expect, test, type Page } from '@playwright/test';
import { format } from '../src/i18n';
import { copy, reloadSettled, seedKidMode } from './helpers';

/**
 * T10a-2: a device with 2 or more readers switches with one tap from the
 * header picture, and each reader keeps their own screen, theme and drawings.
 */

type Profiles = typeof import('../src/storage/profiles');

/** Runs a call on the app's own storage module, same pattern as profiles.spec.ts. */
async function profiles<T>(
  page: Page,
  run: (api: Profiles, arg: string) => T | Promise<T>,
  arg = '',
): Promise<T> {
  return page.evaluate(
    async ({ code, value }) => {
      const path = '/src/storage/profiles.ts';
      const api = await import(/* @vite-ignore */ path);
      return new Function('api', 'arg', `return (${code})(api, arg)`)(api, value);
    },
    { code: run.toString(), value: arg },
  ) as Promise<T>;
}

async function addReader(
  page: Page,
  name: string,
  avatar: string,
  readingLevel: 'explorer' | 'scholar' = 'explorer',
): Promise<void> {
  const added = await profiles(
    page,
    (api, arg) => {
      const data = JSON.parse(arg) as {
        name: string;
        avatar: string;
        readingLevel: 'explorer' | 'scholar';
      };
      return api.addProfile(data.name, data.avatar, data.readingLevel);
    },
    JSON.stringify({ name, avatar, readingLevel }),
  );
  expect(added).not.toBeNull();
  await reloadSettled(page);
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
}

async function activeProfileId(page: Page): Promise<string> {
  return profiles(page, (api) => api.loadProfiles().active);
}

async function openSwitcher(page: Page) {
  const trigger = page.locator('[data-reader-switch]');
  await expect(trigger).toBeVisible();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: copy.readers.title });
  await expect(dialog).toBeVisible();
  await expect(page.locator('[data-reader-switcher]')).toBeVisible();
  return dialog;
}

async function switchReader(page: Page, id: string): Promise<void> {
  const tile = page.locator(`[data-reader-tile="${id}"]`);
  await expect(tile).toBeVisible();
  await tile.click();
  await expect(page.locator('[data-reader-switcher]')).toHaveCount(0);
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
}

async function drawStroke(page: Page): Promise<void> {
  const canvas = page.locator('[data-notebook-canvas]');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const b = box!;
  await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.55, {
    steps: 6,
  });
  await page.mouse.up();
}

async function openNotebook(page: Page): Promise<void> {
  await page.locator('[data-tab="notebook"]').first().click();
  await expect(page.locator('[data-notebook]')).toBeVisible();
  await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await seedKidMode(page);
  await page.goto('/');
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
});

test('one reader keeps the brass book and has no switch button', async ({
  page,
}) => {
  await expect(page.locator('[data-reader-switch]')).toHaveCount(0);
  const mark = page.locator('.wordmark__mark');
  await expect(mark).toBeVisible();
  await expect(mark).toHaveClass(/wb-medallion--brass/);
  await expect(mark.locator('svg')).toHaveCount(1);
  const box = (await mark.boundingBox())!;
  expect(Math.round(box.width)).toBe(44);
  expect(Math.round(box.height)).toBe(44);
  await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);
});

test('two readers show the reading picture and switch there and back', async ({
  page,
}) => {
  await addReader(page, 'Mia', 'fish', 'scholar');
  // Mia's own look and Extra large text load when she starts reading.
  await page.evaluate(() => {
    window.localStorage.setItem(
      'wonderbook.p2.preferences.v1',
      JSON.stringify({
        readingLevel: 'scholar',
        textSize: 'xlarge',
        setupComplete: true,
        theme: 'space',
      }),
    );
  });

  const trigger = page.locator('[data-reader-switch]');
  await expect(trigger).toHaveAttribute('data-reader-picture', 'paw');
  await expect(trigger).toHaveAttribute(
    'aria-label',
    format(copy.readers.change, { name: 'Reader 1' }),
  );
  const buttonBox = (await trigger.boundingBox())!;
  expect(Math.round(buttonBox.width)).toBe(56);
  expect(Math.round(buttonBox.height)).toBe(56);
  const mark = trigger.locator('.wordmark__mark');
  await expect(mark).toHaveClass(/wb-medallion/);
  const markBox = (await mark.boundingBox())!;
  expect(Math.round(markBox.width)).toBe(44);
  expect(Math.round(markBox.height)).toBe(44);
  expect(Math.round(markBox.x - buttonBox.x)).toBe(6);
  expect(Math.round(markBox.y - buttonBox.y)).toBe(6);

  const dialog = await openSwitcher(page);
  await expect(dialog.getByRole('heading', { name: copy.readers.title })).toBeVisible();
  const tiles = dialog.locator('[data-reader-tile]');
  await expect(tiles).toHaveCount(2);
  const p1 = page.locator('[data-reader-tile="p1"]');
  const p2 = page.locator('[data-reader-tile="p2"]');
  await expect(p1).toHaveAttribute('aria-pressed', 'true');
  await expect(p1).toHaveAttribute('data-reader-current', 'true');
  await expect(p1).toContainText('Reader 1');
  await expect(p1).toContainText(copy.readers.readingNow);
  await expect(p1.locator('.reader-tile__now svg')).toHaveCount(1);
  await expect(p2).toHaveAttribute('aria-pressed', 'false');
  await expect(p2).toHaveAttribute('data-reader-current', 'false');
  await expect(p2).toContainText('Mia');
  await expect(p2).not.toContainText(copy.readers.readingNow);
  await expect(p2.locator('.reader-tile__now')).toHaveCount(0);

  // Two in a row, picture and name, with no parent controls or hints.
  const first = (await p1.boundingBox())!;
  const second = (await p2.boundingBox())!;
  expect(Math.abs(first.y - second.y)).toBeLessThan(2);
  expect(second.x).toBeGreaterThan(first.x + first.width);
  expect(second.x - (first.x + first.width)).toBeLessThan(30);
  const popupText = await dialog.innerText();
  expect(popupText).not.toMatch(/\b(add|edit|delete)\b|grown-up|parent/i);
  expect(popupText).not.toContain('—');

  // Tapping the reader who is reading now only closes the pop-up.
  await page.evaluate(() => {
    (window as unknown as { __readerNoReload?: string }).__readerNoReload = 'kept';
  });
  await p1.click();
  await expect(dialog).toBeHidden();
  expect(
    await page.evaluate(
      () => (window as unknown as { __readerNoReload?: string }).__readerNoReload,
    ),
  ).toBe('kept');
  await expect(trigger).toHaveAttribute('data-reader-picture', 'paw');

  // Switch to Mia and land on Explore at the top in her look and text size.
  await page.evaluate(() => {
    document.querySelector('.content')!.setAttribute('style', 'padding-bottom: 1200px');
    window.scrollTo(0, 500);
  });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await openSwitcher(page);
  await switchReader(page, 'p2');
  expect(await activeProfileId(page)).toBe('p2');
  await expect(page.locator('.panel[data-tab="explore"]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'xlarge');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(trigger).toHaveAttribute('data-reader-picture', 'fish');
  await expect(trigger).toHaveAttribute(
    'aria-label',
    format(copy.readers.change, { name: 'Mia' }),
  );

  // Mia is now the marked tile, and switching back restores Reader 1's look.
  const miaDialog = await openSwitcher(page);
  await expect(miaDialog.locator('[data-reader-tile="p2"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(miaDialog.locator('[data-reader-tile="p2"]')).toContainText(
    copy.readers.readingNow,
  );
  await switchReader(page, 'p1');
  expect(await activeProfileId(page)).toBe('p1');
  await expect(page.locator('.panel[data-tab="explore"]')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'regular');
  await expect(trigger).toHaveAttribute('data-reader-picture', 'paw');
});

test('an unmarked brother or sister uses the first free picture', async ({
  page,
}) => {
  // Reader 1 starts with no picture, p2 has an unknown one, p3 has rocket
  // and p4 repeats rocket. Each gets a different free picture, saved valid first.
  await profiles(
    page,
    (api, arg) => {
      const kids = JSON.parse(arg) as { name: string; avatar: string }[];
      return kids.map((kid) => api.addProfile(kid.name, kid.avatar, 'explorer'));
    },
    JSON.stringify([
      { name: 'Leo', avatar: 'not-a-picture' },
      { name: 'Sam', avatar: 'rocket' },
      { name: 'Ann', avatar: 'rocket' },
    ]),
  );
  await reloadSettled(page);
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();

  const dialog = await openSwitcher(page);
  await expect(dialog.locator('[data-reader-tile]')).toHaveCount(4);
  await expect(page.locator('[data-reader-tile="p1"]')).toHaveAttribute(
    'data-reader-picture',
    'paw',
  );
  await expect(page.locator('[data-reader-tile="p2"]')).toHaveAttribute(
    'data-reader-picture',
    'fish',
  );
  await expect(page.locator('[data-reader-tile="p3"]')).toHaveAttribute(
    'data-reader-picture',
    'rocket',
  );
  await expect(page.locator('[data-reader-tile="p4"]')).toHaveAttribute(
    'data-reader-picture',
    'butterfly',
  );
  const names = await dialog.locator('.reader-tile__name').allInnerTexts();
  expect(names).toEqual(['Reader 1', 'Leo', 'Sam', 'Ann']);
});

test('a stroke drawn just before switching stays with the reader who drew it', async ({
  page,
}) => {
  await addReader(page, 'Mia', 'fish');
  await openNotebook(page);
  await drawStroke(page);
  const board = page.locator('[data-notebook-board]');
  await expect(board).toHaveAttribute('data-notebook-strokes', '1');

  // Switch right away, before waiting for the notebook save timer.
  await openSwitcher(page);
  await switchReader(page, 'p2');
  await openNotebook(page);
  await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
    'data-notebook-strokes',
    '0',
  );
  await expect(page.locator('[data-notebook-hint]')).toBeVisible();

  // Back as Reader 1, the stroke is still on the paper.
  await openSwitcher(page);
  await switchReader(page, 'p1');
  await openNotebook(page);
  await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
    'data-notebook-strokes',
    '1',
  );
  const saved = await page.evaluate(() => {
    const first = window.localStorage.getItem('wonderbook.notebook.v1');
    const second = window.localStorage.getItem('wonderbook.p2.notebook.v1');
    return {
      firstStrokes: first
        ? (JSON.parse(first) as { strokes?: unknown[] }).strokes?.length ?? 0
        : 0,
      secondStrokes: second
        ? (JSON.parse(second) as { strokes?: unknown[] }).strokes?.length ?? 0
        : 0,
    };
  });
  expect(saved.firstStrokes).toBe(1);
  expect(saved.secondStrokes).toBe(0);
});

test('switching with a story open lands on Explore and Back closes only the pop-up', async ({
  page,
}) => {
  await addReader(page, 'Mia', 'fish');
  await page.locator('[data-article-open]').first().click();
  const story = page.locator('.overlay--page');
  await expect(story).toBeVisible();
  await expect(story.locator('[data-reader-text]')).toBeVisible();

  await openSwitcher(page);
  await page.goBack();
  await expect(page.locator('[data-reader-switcher]')).toBeHidden();
  await expect(story).toBeVisible();
  await expect(story.locator('[data-reader-text]')).toBeVisible();

  await openSwitcher(page);
  await switchReader(page, 'p2');
  expect(await activeProfileId(page)).toBe('p2');
  await expect(page.locator('.overlay--page')).toHaveCount(0);
  await expect(page.locator('.panel[data-tab="explore"]')).toBeVisible();
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('a failed switch stays open and says to try again', async ({ page }) => {
  await addReader(page, 'Mia', 'fish');
  await openSwitcher(page);
  await page.evaluate(() => {
    const storage = window as unknown as { __originalSetItem?: typeof Storage.prototype.setItem };
    storage.__originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
      if (key === 'wonderbook.profiles.v1') throw new Error('blocked');
      return storage.__originalSetItem!.call(this, key, value);
    };
  });

  await page.locator('[data-reader-tile="p2"]').click();
  const alert = page.locator('[data-reader-switcher] [role="alert"]');
  await expect(alert).toHaveText(copy.readers.switchFailed);
  await expect(page.locator('[data-reader-switcher]')).toBeVisible();
  await expect(page.locator('[data-reader-tile="p2"]')).toBeVisible();
  expect(await activeProfileId(page)).toBe('p1');

  await page.evaluate(() => {
    const storage = window as unknown as { __originalSetItem?: typeof Storage.prototype.setItem };
    Storage.prototype.setItem = storage.__originalSetItem!;
  });
  await switchReader(page, 'p2');
  expect(await activeProfileId(page)).toBe('p2');
});

for (const theme of ['storybook', 'space'] as const) {
  test(`a 12-wide-letter name fits the pop-up at 360x740 with Extra large text in ${theme}`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'small phone edge case');
    await page.setViewportSize({ width: 360, height: 740 });
    await addReader(page, 'WWWWWWWWWWWW', 'bug', 'scholar');

    await page.evaluate((themeId) => {
      for (const key of [
        'wonderbook.preferences.v1',
        'wonderbook.p2.preferences.v1',
      ]) {
        window.localStorage.setItem(
          key,
          JSON.stringify({
            readingLevel: 'scholar',
            textSize: 'xlarge',
            setupComplete: true,
            theme: themeId,
          }),
        );
      }
    }, theme);
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'xlarge');
    if (theme === 'storybook') {
      await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
    } else {
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    }

    const expectFits = async (tileId: string, current: boolean) => {
      const dialog = await openSwitcher(page);
      const tile = page.locator(`[data-reader-tile="${tileId}"]`);
      const name = tile.locator('.reader-tile__name');
      await expect(name).toHaveText('WWWWWWWWWWWW');
      await expect(name).toBeVisible();
      if (current) {
        await expect(tile).toHaveAttribute('aria-pressed', 'true');
        await expect(tile).toContainText(copy.readers.readingNow);
      } else {
        await expect(tile).toHaveAttribute('aria-pressed', 'false');
        await expect(tile).not.toContainText(copy.readers.readingNow);
      }
      const layout = await page.evaluate((tileId) => {
        const dialog = document.querySelector<HTMLElement>('[data-reader-switcher]')!;
        const panel = dialog.closest<HTMLElement>('.overlay__panel')!;
        const tile = document.querySelector<HTMLElement>(
          `[data-reader-tile="${tileId}"]`,
        )!;
        const name = tile.querySelector<HTMLElement>('.reader-tile__name')!;
        const now = tile.querySelector<HTMLElement>('.reader-tile__now');
        const rect = (el: Element) => {
          const box = el.getBoundingClientRect();
          return { left: box.left, right: box.right, width: box.width };
        };
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          panel: rect(panel),
          tile: rect(tile),
          name: rect(name),
          nameScrollWidth: name.scrollWidth,
          nameClientWidth: name.clientWidth,
          nameScrollHeight: name.scrollHeight,
          nameClientHeight: name.clientHeight,
          now: now ? rect(now) : null,
          nowScrollWidth: now ? now.scrollWidth : 0,
          nowClientWidth: now ? now.clientWidth : 0,
        };
      }, tileId);
      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.panel.left).toBeGreaterThanOrEqual(-1);
      expect(layout.panel.right).toBeLessThanOrEqual(360 + 1);
      expect(layout.tile.left).toBeGreaterThanOrEqual(0);
      expect(layout.tile.right).toBeLessThanOrEqual(360 + 1);
      expect(layout.name.left).toBeGreaterThanOrEqual(0);
      expect(layout.name.right).toBeLessThanOrEqual(360 + 1);
      expect(layout.nameScrollWidth).toBeLessThanOrEqual(layout.nameClientWidth + 1);
      expect(layout.nameScrollHeight).toBeLessThanOrEqual(layout.nameClientHeight + 1);
      if (layout.now) {
        expect(layout.now.left).toBeGreaterThanOrEqual(layout.tile.left);
        expect(layout.now.right).toBeLessThanOrEqual(layout.tile.right + 1);
        expect(layout.nowScrollWidth).toBeLessThanOrEqual(layout.nowClientWidth + 1);
      }
      return dialog;
    };

    // The wide name as the other reader, then as the reader who is reading now.
    await expectFits('p2', false);
    await switchReader(page, 'p2');
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'xlarge');
    if (theme === 'storybook') {
      await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
    } else {
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    }
    await expectFits('p2', true);
    await switchReader(page, 'p1');
  });
}

test('the reader button keeps WonderBook in place at 345 and 360', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'narrow phone edge case');

  const measure = () =>
    page.evaluate(() => {
      const box = (selector: string) => {
        const el = document.querySelector(selector);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
          left: r.left,
          right: r.right,
          width: r.width,
          height: r.height,
          display: style.display,
          scrollWidth: (el as HTMLElement).scrollWidth,
          clientWidth: (el as HTMLElement).clientWidth,
        };
      };
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        name: box('.wordmark__name')!,
        mark: box('.wordmark__mark')!,
        button: box('[data-reader-switch]'),
        actions: box('.topbar__actions')!,
      };
    });

  for (const width of [345, 360]) {
    const count = await profiles(page, (api) => api.loadProfiles().profiles.length);
    if (count > 1) {
      await profiles(page, (api) => api.deleteProfile('p2'));
    }
    await page.setViewportSize({ width, height: 740 });
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    const before = await measure();
    expect(before.overflow, `${width} one reader`).toBeLessThanOrEqual(1);
    expect(before.button, `${width} one reader`).toBeNull();
    if (width < 360) {
      expect(before.name.display).toBe('none');
    } else {
      await expect(page.locator('.wordmark__name')).toBeVisible();
    }

    await addReader(page, 'Mia', 'fish');
    await page.setViewportSize({ width, height: 740 });
    const after = await measure();
    expect(after.overflow, `${width} two readers`).toBeLessThanOrEqual(1);
    expect(after.button, `${width} button`).not.toBeNull();
    expect(Math.round(after.button!.width)).toBe(56);
    expect(Math.round(after.button!.height)).toBe(56);
    expect(Math.round(after.mark.width)).toBe(44);
    expect(Math.round(after.mark.height)).toBe(44);
    expect(Math.abs(after.mark.left - before.mark.left)).toBeLessThan(0.5);
    expect(Math.abs(after.mark.right - before.mark.right)).toBeLessThan(0.5);
    if (width < 360) {
      expect(after.name.display).toBe('none');
    } else {
      expect(after.name.display).not.toBe('none');
      expect(after.name.scrollWidth).toBeLessThanOrEqual(after.name.clientWidth + 1);
      expect(Math.abs(after.name.left - before.name.left)).toBeLessThan(0.5);
      expect(after.name.right).toBeLessThanOrEqual(after.actions.left);
    }
  }
});
