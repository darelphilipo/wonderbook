import { expect, test, type Page } from '@playwright/test';
import savedData from './fixtures/saved-data.json' with { type: 'json' };
import {
  reloadSettled,
  showAllCards,
  goToTrophies,
  openAllStories,
} from './helpers';

/** T10a: siblings share one device and never see or change each other's things. */
const OLD = savedData.localStorage as Record<string, string>;

async function storage(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => ({ ...window.localStorage }));
}

async function pageIds(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open('wonderbook-notebook', 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result
            .transaction('pages')
            .objectStore('pages')
            .getAllKeys();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result.map(String));
          };
        };
      }),
  );
}

type Profiles = typeof import('../src/storage/profiles');
type Pages = typeof import('../src/storage/notebookPages');

/** Runs a call on the app's own storage modules, the ones the screen uses. */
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

async function saveDrawing(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const path = '/src/storage/notebookPages.ts';
    const api = (await import(/* @vite-ignore */ path)) as Pages;
    const { page: saved } = await api.saveNotebookPage({
      paper: '#fffdf7',
      thumbnail: '',
      strokes: [
        { color: '#111111', width: 6, erase: false, points: [{ x: 0.5, y: 0.5 }] },
      ],
    });
    return saved!.id;
  });
}

async function drawingCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const path = '/src/storage/notebookPages.ts';
    const api = (await import(/* @vite-ignore */ path)) as Pages;
    return (await api.loadNotebookPages()).pages.length;
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(
    async ({ keys, pages }) => {
      for (const [key, value] of Object.entries(keys)) {
        window.localStorage.setItem(key, value);
      }
      const path = '/src/storage/notebookPages.ts';
      const api = (await import(/* @vite-ignore */ path)) as Pages;
      for (const item of pages) {
        await api.restoreNotebookPage(item as never);
      }
    },
    { keys: OLD, pages: savedData.notebookPages },
  );
  await reloadSettled(page);
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
});

test('two kids never see or change what the other one saved', async ({ page }) => {
  const readId = (JSON.parse(OLD['wonderbook.read.v1']) as string[])[0];
  const stamp = page.locator(`[data-read-stamp="${readId}"]`);
  await openAllStories(page);
  await showAllCards(page.locator('[data-explore-shelf]'));
  await expect(stamp).toHaveCount(1);
  const before = await storage(page);

  const id = await profiles(page, (api) => api.addProfile('Mia', 'fish', 'scholar')!.id);
  expect(id).toBe('p2');
  await profiles(page, (api) => api.chooseProfile('p2'));
  await reloadSettled(page);
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  await expect(page.locator('[data-read-stamp]')).toHaveCount(0);
  expect(await drawingCount(page)).toBe(0);
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'regular');

  const limit = (raw: string) =>
    (JSON.parse(raw) as { limitMinutes: number }).limitMinutes;
  expect(limit((await storage(page))['wonderbook.p2.screentime.v1'])).toBe(
    limit(OLD['wonderbook.screentime.v1']),
  );

  // The daily limit is for the device: a change reaches the other reader too,
  // and the minutes used stay each reader's own.
  const used = (raw: string) =>
    (JSON.parse(raw) as { usedSeconds: number }).usedSeconds;
  const usedBefore = used((await storage(page))['wonderbook.screentime.v1']);
  await profiles(page, (api) => api.saveLimitForAllReaders(45));
  const both = await storage(page);
  expect(limit(both['wonderbook.p2.screentime.v1'])).toBe(45);
  expect(limit(both['wonderbook.screentime.v1'])).toBe(45);
  expect(used(both['wonderbook.screentime.v1'])).toBe(usedBefore);
  await profiles(page, (api) => api.saveLimitForAllReaders(30));

  // The new kid draws. Nothing of the first kid moves.
  expect(await saveDrawing(page)).toMatch(/^p2~page-/);
  expect(await drawingCount(page)).toBe(1);
  await page.locator('[data-tab="notebook"]').click();
  await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
  const after = await storage(page);
  for (const [key, value] of Object.entries(before)) {
    expect(after[key], key).toBe(value);
  }

  await profiles(page, (api) => api.chooseProfile('p1'));
  await reloadSettled(page);
  await openAllStories(page);
  await showAllCards(page.locator('[data-explore-shelf]'));
  await expect(stamp).toHaveCount(1);
  expect(await drawingCount(page)).toBe(savedData.notebookPages.length);
});

test('Back still asks once after a switch made from an open pop-up', async ({
  page,
}) => {
  await profiles(page, (api) => api.addProfile('', '', 'explorer'));
  await goToTrophies(page);
  await expect(page.locator('[role="dialog"]').first()).toBeVisible();
  await profiles(page, (api) => api.chooseProfile('p2'));
  await reloadSettled(page);
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  await goToTrophies(page);
  await expect(page.locator('[role="dialog"]').first()).toBeVisible();
  await page.goBack();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('[data-back-hint]')).toBeVisible();
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
});

test('deleting a kid removes only that kid, and ids are never used again', async ({
  page,
}) => {
  await profiles(page, (api) => api.addProfile('Mia', 'fish', 'explorer'));
  await profiles(page, (api) => api.chooseProfile('p2'));
  await reloadSettled(page);
  await saveDrawing(page);
  // The kid who is reading now can never be deleted.
  expect(await profiles(page, (api) => api.deleteProfile('p2'))).toBe(false);
  await profiles(page, (api) => api.chooseProfile('p1'));
  await reloadSettled(page);
  const before = await storage(page);
  expect(await profiles(page, (api) => api.deleteProfile('p2'))).toBe(true);
  const after = await storage(page);
  expect(Object.keys(after).filter((key) => key.includes('.p2.'))).toEqual([]);
  expect((await pageIds(page)).filter((id) => id.startsWith('p2~'))).toEqual([]);
  expect(await pageIds(page)).toHaveLength(savedData.notebookPages.length);
  for (const key of Object.keys(OLD)) expect(after[key]).toBe(before[key]);
  const again = await profiles(page, (api) => api.addProfile('Leo', '', 'explorer')!.id);
  expect(again).toBe('p3');
});

test('the first kid can be deleted too, and shared settings stay', async ({
  page,
}) => {
  await profiles(page, (api) => api.addProfile('Mia', 'fish', 'explorer'));
  await profiles(page, (api) => api.chooseProfile('p2'));
  await reloadSettled(page);
  expect(await profiles(page, (api) => api.deleteProfile('p1'))).toBe(true);
  const after = await storage(page);
  expect(after['wonderbook.read.v1']).toBeUndefined();
  expect(after['wonderbook.sound.v1']).toBe(OLD['wonderbook.sound.v1']);
  expect(await pageIds(page)).toEqual([]);
  await reloadSettled(page);
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
});

test('a broken kid list finds every kid again, and four is the most', async ({
  page,
}) => {
  await profiles(page, (api) => api.addProfile('Mia', 'fish', 'scholar'));
  await profiles(page, (api) => api.addProfile('Leo', '', 'explorer'));
  await profiles(page, (api) => api.addProfile('Sam', '', 'explorer'));
  expect(await profiles(page, (api) => api.addProfile('Ann', '', 'explorer'))).toBeNull();
  await page.evaluate(() =>
    window.localStorage.setItem('wonderbook.profiles.v1', '{oops'),
  );
  await reloadSettled(page);
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  const found = await profiles(page, (api) => api.loadProfiles());
  expect(found.active).toBe('p1');
  expect(found.nextId).toBe(5);
  expect(found.profiles.map((kid) => kid.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
});

test('a full reset clears every kid and goes back to the first one', async ({
  page,
}) => {
  await profiles(page, (api) => api.addProfile('Mia', 'fish', 'explorer'));
  await profiles(page, (api) => api.chooseProfile('p2'));
  await reloadSettled(page);
  await saveDrawing(page);
  await page.evaluate(async () => {
    const path = '/src/storage/reset.ts';
    await (await import(/* @vite-ignore */ path)).clearAllWonderBookData();
  });
  expect(Object.keys(await storage(page)).filter((key) => key.startsWith('wonderbook.'))).toEqual([]);
  expect(await pageIds(page)).toEqual([]);
  await reloadSettled(page);
  await expect(page.locator('[data-explore-shelf]')).toHaveCount(0);
});
