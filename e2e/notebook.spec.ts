import { expect, test, type Page } from '@playwright/test';
import { fillRegion, type FillImage } from '../src/components/floodFill';
import {
  copy,
  reloadSettled,
  seedKidMode,
  seedSeenBadges,
  computedToken,
  contrastRatio,
  normalizeCssColor,
} from './helpers';

/**
 * Seed Kid Mode for the existing Notebook mechanics tests. First Drawing and
 * First Fact Card are marked as already seen so those tests keep testing the
 * tools instead of the T-FIX59 celebration cards. The T-FIX59 tests pass
 * `freshFirstBadges` to see the cards exactly as a new kid does.
 */
async function seedNotebookKidMode(
  page: Page,
  options: { freshFirstBadges?: boolean } = {},
): Promise<void> {
  await seedKidMode(page);
  if (options.freshFirstBadges) return;
  await page.addInitScript(() => {
    const key = 'wonderbook.badges.v1';
    if (window.localStorage.getItem(key) !== null) return;
    window.localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        earned: {},
        celebrated: ['first-drawing', 'first-card'],
      }),
    );
  });
}

async function openNotebook(
  page: Page,
  options: { freshFirstBadges?: boolean } = {},
): Promise<void> {
  await seedNotebookKidMode(page, options);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: copy.tabs.label })
    .getByRole('button', { name: copy.tabs.notebook.label })
    .click();
  const heading = page.getByRole('heading', {
    level: 1,
    name: copy.tabs.notebook.title,
  });
  await expect(heading).toHaveClass(/sr-only/);
  await expect(page.getByText(copy.tabs.notebook.kicker)).toHaveCount(0);
  await expect(page.getByText(copy.tabs.notebook.blurb)).toHaveCount(0);
  await expect(page.locator('[data-notebook]')).toBeVisible();
}

const savedEntries = [
  {
    id: 'card-1',
    title: 'Snow Leopard',
    speed: 4,
    size: 2,
    habitat: 'High mountains',
    funFact: 'It can leap far across the rocks.',
    createdAt: 1000,
  },
  {
    id: 'card-2',
    title: 'Blue Whale',
    speed: 3,
    size: 5,
    habitat: 'Open ocean',
    funFact: 'It is the biggest animal on Earth.',
    createdAt: 2000,
    photo: 'blue-whale.webp',
  },
];

/** Seed two saved Fact Cards, open the notebook and open My Entries. */
async function openSavedEntries(page: Page): Promise<void> {
  await seedNotebookKidMode(page);
  await page.addInitScript((cards) => {
    if (window.localStorage.getItem('wonderbook.cards.v1') !== null) return;
    window.localStorage.setItem(
      'wonderbook.cards.v1',
      JSON.stringify({ version: 1, cards }),
    );
  }, savedEntries);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: copy.tabs.label })
    .getByRole('button', { name: copy.tabs.notebook.label })
    .click();
  await page.locator('[data-notebook-entries]').click();
}

async function drawStroke(page: Page): Promise<void> {
  const canvas = page.locator('[data-notebook-canvas]');
  // The phone page scrolls to reach the tools; bring the paper back first.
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

async function waitForSaved(page: Page): Promise<void> {
  const status = page.locator('[data-notebook-status]');
  await expect(status).toHaveAttribute('data-notebook-status', 'saving');
  await expect(status).toHaveAttribute('data-notebook-status', 'saved');
}

async function seedReadStories(page: Page, ids: string[]): Promise<void> {
  await page.addInitScript((readIds) => {
    if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
    window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(readIds));
  }, ids);
}

async function tapNotebookAt(
  page: Page,
  nx: number,
  ny: number,
): Promise<void> {
  const canvas = page.locator('[data-notebook-canvas]');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width * nx, box!.y + box!.height * ny);
}

async function openNotebookStampPicker(page: Page): Promise<void> {
  // isVisible() does not wait, so the page has to be there first.
  await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
  const button = page.locator('[data-notebook-stamps]');
  if (await button.isVisible().catch(() => false)) {
    await button.click();
    return;
  }
  await page.locator('[data-notebook-tool="stamp"]').click();
  const picker = page.locator('[data-notebook-stamps-panel]');
  if (!(await picker.isVisible().catch(() => false))) {
    await page.locator('[data-notebook-stamps]').click();
  }
  await expect(picker).toBeVisible();
}

async function pickNotebookColor(page: Page, id: string): Promise<void> {
  await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
  const swatch = page.locator(`[data-notebook-color="${id}"]`);
  if (!(await swatch.isVisible().catch(() => false))) {
    const fill = page.locator('[data-notebook-brush="fill"]');
    const inFill = (await fill.getAttribute('aria-pressed')) === 'true';
    await page
      .locator(inFill ? '[data-notebook-brush="fill"]' : '[data-notebook-tool="brush"]')
      .first()
      .click();
  }
  await swatch.click();
}

async function pickNotebookPaper(page: Page, id: string): Promise<void> {
  await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
  const swatch = page.locator(`[data-notebook-paper-swatch="${id}"]`);
  if (!(await swatch.isVisible().catch(() => false))) {
    await page.locator('[data-notebook-tool="paper"]').click();
  }
  await swatch.click();
}

async function pickNotebookBrush(page: Page, id: string): Promise<void> {
  const target = page.locator(`[data-notebook-brush="${id}"]`);
  if (await target.isVisible().catch(() => false)) {
    await target.click();
    return;
  }
  const brushTool = page.locator('[data-notebook-tool="brush"]');
  if ((await brushTool.getAttribute('aria-pressed')) !== 'true') {
    await brushTool.click();
  }
  await page.locator('[data-notebook-size-toggle]').click();
  await target.click();
}

async function pickStampInPicker(
  page: Page,
  size: 'small' | 'medium' | 'large',
  stampId: string,
): Promise<void> {
  await openNotebookStampPicker(page);
  const picker = page.locator('[data-notebook-stamps-panel]');
  await expect(picker).toBeVisible();
  await page.locator(`[data-notebook-stamp-size="${size}"]`).click();
  await page.locator(`[data-notebook-stamp-pick="${stampId}"]`).click();
  await expect(picker).toBeHidden();
}

/** Tiny valid PNG data URL used as a saved drawing thumbnail in seed data. */
const PINNED_THUMB =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

type SeededPage = {
  id: string;
  createdAt: number;
  thumbnail: string;
  paper?: string;
  strokes?: unknown[];
};

/** Seed saved drawing pages directly in IndexedDB before opening My saves. */
async function seedSavedPages(
  page: Page,
  rows: SeededPage[],
): Promise<void> {
  await page.evaluate(async (pages) => {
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
        for (const row of pages) {
          store.put({
            ...row,
            paper: row.paper ?? '#fffdf7',
            strokes: row.strokes ?? [],
          });
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
  }, rows);
}

/** Seed the shared cards, open the notebook, add saved pages and open My saves. */
async function openEntriesWithPages(
  page: Page,
  rows: SeededPage[],
): Promise<void> {
  await seedNotebookKidMode(page);
  await page.addInitScript((cards) => {
    if (window.localStorage.getItem('wonderbook.cards.v1') !== null) return;
    window.localStorage.setItem(
      'wonderbook.cards.v1',
      JSON.stringify({ version: 1, cards }),
    );
  }, savedEntries);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: copy.tabs.label })
    .getByRole('button', { name: copy.tabs.notebook.label })
    .click();
  await expect(page.locator('[data-notebook]')).toHaveAttribute(
    'data-notebook-migrated',
    'true',
  );
  await seedSavedPages(page, rows);
  await page.locator('[data-notebook-entries]').click();
}

/** Seed the current Notebook draft before the app starts. */
async function seedNotebookDraft(
  page: Page,
  draft: { paper?: string; strokes: unknown[] },
  options: { migrated?: boolean } = {},
): Promise<void> {
  await page.addInitScript(
    ({ data, migrated }) => {
      if (window.localStorage.getItem('wonderbook.notebook.v1') === null) {
        window.localStorage.setItem(
          'wonderbook.notebook.v1',
          JSON.stringify(data),
        );
      }
      if (
        migrated &&
        window.localStorage.getItem('wonderbook.notebook.migrated.v1') === null
      ) {
        window.localStorage.setItem('wonderbook.notebook.migrated.v1', '1');
      }
    },
    {
      data: { paper: draft.paper ?? '#fffdf7', strokes: draft.strokes },
      migrated: options.migrated ?? true,
    },
  );
}

/** Open the Notebook with a prepared page draft. */
async function openNotebookWithDraft(
  page: Page,
  draft: { paper?: string; strokes: unknown[] },
  options: { migrated?: boolean } = {},
): Promise<void> {
  await seedNotebookDraft(page, draft, options);
  await openNotebook(page);
}

async function readSavedPages(
  page: Page,
): Promise<Array<{ id: string; strokes: number }>> {
  return page.evaluate(
    () =>
      new Promise<Array<{ id: string; strokes: number }>>(
        (resolve, reject) => {
          const request = indexedDB.open('wonderbook-notebook', 1);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction('pages', 'readonly');
            const all = tx.objectStore('pages').getAll();
            all.onsuccess = () =>
              resolve(
                (all.result ?? []).map(
                  (row: { id?: unknown; strokes?: unknown }) => ({
                    id: typeof row.id === 'string' ? row.id : '',
                    strokes: Array.isArray(row.strokes)
                      ? row.strokes.length
                      : 0,
                  }),
                ),
              );
            all.onerror = () => reject(all.error);
          };
        },
      ),
  );
}

async function readSavedPageIds(page: Page): Promise<string[]> {
  return (await readSavedPages(page)).map((row) => row.id);
}

/** Sample the canvas pixel under the middle of the test stroke. */
async function strokePixel(page: Page): Promise<number[]> {
  return page.locator('[data-notebook-canvas]').evaluate((node) => {
    const canvas = node as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    const x = Math.round(canvas.width * 0.45);
    const y = Math.round(canvas.height * 0.425);
    return Array.from(ctx.getImageData(x, y, 1, 1).data);
  });
}

/** Sample one canvas pixel at a normalized point (0 to 1). */
async function pixelAt(page: Page, nx: number, ny: number): Promise<number[]> {
  return page.locator('[data-notebook-canvas]').evaluate(
    (node, { x, y }) => {
      const canvas = node as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) return [];
      return Array.from(
        ctx.getImageData(
          Math.round(canvas.width * x),
          Math.round(canvas.height * y),
          1,
          1,
        ).data,
      );
    },
    { x: nx, y: ny },
  );
}

function isRedInk(pixel: number[]): boolean {
  return (
    pixel.length === 4 &&
    Math.abs(pixel[0] - 200) <= 6 &&
    Math.abs(pixel[1] - 29) <= 6 &&
    Math.abs(pixel[2] - 58) <= 6
  );
}

function isOrangeInk(pixel: number[]): boolean {
  return (
    pixel.length === 4 &&
    Math.abs(pixel[0] - 217) <= 6 &&
    Math.abs(pixel[1] - 83) <= 6 &&
    Math.abs(pixel[2] - 30) <= 6
  );
}

function isCharcoalInk(pixel: number[]): boolean {
  return (
    pixel.length === 4 &&
    pixel[0] <= 80 &&
    pixel[1] <= 70 &&
    pixel[2] <= 60
  );
}

function isYellowInk(pixel: number[]): boolean {
  return (
    pixel.length === 4 &&
    Math.abs(pixel[0] - 232) <= 8 &&
    Math.abs(pixel[1] - 181) <= 8 &&
    pixel[2] <= 10
  );
}

function isBrownInk(pixel: number[]): boolean {
  return (
    pixel.length === 4 &&
    Math.abs(pixel[0] - 122) <= 8 &&
    Math.abs(pixel[1] - 75) <= 8 &&
    Math.abs(pixel[2] - 36) <= 8
  );
}

function isCreamPaper(pixel: number[]): boolean {
  return (
    pixel.length === 4 &&
    Math.abs(pixel[0] - 255) <= 6 &&
    Math.abs(pixel[1] - 253) <= 6 &&
    Math.abs(pixel[2] - 247) <= 6
  );
}

const CHEETAH_STAMP = {
  stamp: 'cheetah',
  x: 0.5,
  y: 0.5,
  size: 'large',
};

function isStampPhoto(pixel: number[]): boolean {
  return (
    pixel.length === 4 &&
    Math.abs(pixel[0] - 127) <= 35 &&
    Math.abs(pixel[1] - 108) <= 35 &&
    Math.abs(pixel[2] - 69) <= 35
  );
}

function isBlueInk(pixel: number[]): boolean {
  return (
    pixel.length === 4 &&
    Math.abs(pixel[0] - 29) <= 8 &&
    Math.abs(pixel[1] - 78) <= 8 &&
    Math.abs(pixel[2] - 216) <= 8
  );
}

async function waitForStampAt(
  page: Page,
  nx: number,
  ny: number,
): Promise<void> {
  await expect
    .poll(async () => isStampPhoto(await pixelAt(page, nx, ny)))
    .toBe(true);
}

/** Exact canvas bitmap fingerprint so two paints can be compared. */
async function canvasSignature(page: Page): Promise<string> {
  return page.locator('[data-notebook-canvas]').evaluate((node) => {
    const canvas = node as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let hash = 2166136261;
    for (let i = 0; i < data.length; i += 1) {
      hash ^= data[i];
      hash = Math.imul(hash, 16777619);
    }
    return `${canvas.width}x${canvas.height}:${hash >>> 0}`;
  });
}

/** Sample one pixel from an image data URL thumbnail in the page. */
async function imageDataUrlPixel(
  page: Page,
  src: string,
  nx: number,
  ny: number,
): Promise<number[]> {
  return page.evaluate(
    ({ source, x, y }) =>
      new Promise<number[]>((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve([]);
            return;
          }
          ctx.drawImage(image, 0, 0);
          resolve(
            Array.from(
              ctx.getImageData(
                Math.round((image.naturalWidth - 1) * x),
                Math.round((image.naturalHeight - 1) * y),
                1,
                1,
              ).data,
            ),
          );
        };
        image.onerror = () => reject(new Error('picture failed to load'));
        image.src = source;
      }),
    { source: src, x: nx, y: ny },
  );
}

function makeFillImage(
  width: number,
  height: number,
  rgb: readonly [number, number, number],
): FillImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = rgb[0];
    data[i * 4 + 1] = rgb[1];
    data[i * 4 + 2] = rgb[2];
    data[i * 4 + 3] = 255;
  }
  return { data, width, height };
}

function fillPixel(image: FillImage, x: number, y: number): number[] {
  const offset = (y * image.width + x) * 4;
  return Array.from(image.data.slice(offset, offset + 4));
}

test.describe('Field Notebook fill bucket core (T-FIX39)', () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name !== 'phone', 'core test runs once');
  });

  test('a close fill color fills a 900x1200 area completely and fast', () => {
    const width = 900;
    const height = 1200;
    const image = makeFillImage(width, height, [235, 233, 227]);
    const start = performance.now();
    const filled = fillRegion(
      image,
      { x: width / 2, y: height / 2 },
      '#fffdf7',
    );
    const elapsed = performance.now() - start;

    expect(filled).toBe(width * height);
    expect(elapsed).toBeLessThan(300);
    for (const [x, y] of [
      [0, 0],
      [width - 1, 0],
      [0, height - 1],
      [width - 1, height - 1],
      [width / 2, height / 2],
    ]) {
      expect(fillPixel(image, x, y)).toEqual([255, 253, 247, 255]);
    }
  });

  test('a far fill color fills 100% of the paper', () => {
    const width = 200;
    const height = 150;
    const image = makeFillImage(width, height, [255, 255, 255]);
    const filled = fillRegion(image, { x: 10, y: 10 }, '#c81d3a');

    expect(filled).toBe(width * height);
    expect(fillPixel(image, 0, 0)).toEqual([200, 29, 58, 255]);
    expect(fillPixel(image, width - 1, height - 1)).toEqual([200, 29, 58, 255]);
  });

  test('a fill stops at a drawn line', () => {
    const width = 200;
    const height = 200;
    const image = makeFillImage(width, height, [255, 255, 255]);
    for (let y = 0; y < height; y += 1) {
      for (let x = 100; x < 104; x += 1) {
        const offset = (y * width + x) * 4;
        image.data[offset] = 30;
        image.data[offset + 1] = 30;
        image.data[offset + 2] = 30;
      }
    }
    const filled = fillRegion(image, { x: 20, y: 20 }, '#1d4ed8');

    expect(filled).toBe(100 * height);
    expect(fillPixel(image, 50, 50)).toEqual([29, 78, 216, 255]);
    expect(fillPixel(image, 101, 50)).toEqual([30, 30, 30, 255]);
    expect(fillPixel(image, 150, 50)).toEqual([255, 255, 255, 255]);
  });

  test('tapping an area already in the fill color does nothing', () => {
    const image = makeFillImage(50, 50, [255, 253, 247]);
    expect(fillRegion(image, { x: 25, y: 25 }, '#fffdf7')).toBe(0);
  });
});

test.describe('WonderBook Field Notebook drawing page', () => {
  test('draws ink, undoes it and restores the page after reload', async ({
    page,
  }) => {
    await openNotebook(page);

    const board = page.locator('[data-notebook-board]');
    const undo = page.locator('[data-notebook-undo]');
    const hint = page.locator('[data-notebook-hint]');

    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText(copy.notebook.emptyHint);
    await expect(page.locator('body')).not.toContainText('on this device');
    await expect(undo).toBeDisabled();

    await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect(hint).toHaveCount(0);
    await expect(undo).toBeEnabled();

    // Real dark ink lands on the parchment bitmap, not just state.
    await expect.poll(() => strokePixel(page)).not.toEqual([255, 253, 247, 255]);

    await waitForSaved(page);
    await undo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    await expect(undo).toBeDisabled();
    await waitForSaved(page);

    // Undoing survives a cold start, so the page clears for real.
    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    await drawStroke(page);
    await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await waitForSaved(page);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect.poll(() => strokePixel(page)).not.toEqual([255, 253, 247, 255]);
  });

  test('a just-drawn stroke survives switching tabs at once', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');

    await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');

    // Leave the notebook before the 350ms autosave debounce can fire.
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.explore.label })
      .click();
    await expect(page.locator('[data-notebook]')).toHaveCount(0);

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null'),
    );
    expect(stored?.strokes).toHaveLength(1);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
  });

  test('keeps all 260 strokes without dropping the first', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');

    await drawStroke(page);
    await page.evaluate((count) => {
      const canvas = document.querySelector(
        '[data-notebook-canvas]',
      ) as HTMLCanvasElement | null;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      for (let index = 0; index < count; index += 1) {
        const x = rect.left + rect.width * (0.1 + (index % 8) * 0.09);
        const y = rect.top + rect.height * (0.1 + (Math.floor(index / 8) % 8) * 0.09);
        const init = {
          bubbles: true,
          clientX: x,
          clientY: y,
          pointerId: 1,
          pointerType: 'mouse',
          button: 0,
        };
        canvas.dispatchEvent(new PointerEvent('pointerdown', init));
        canvas.dispatchEvent(new PointerEvent('pointerup', init));
      }
    }, 259);

    await expect(board).toHaveAttribute('data-notebook-strokes', '260');
    await expect(page.locator('[data-notebook-status]')).toHaveAttribute(
      'data-notebook-status',
      'saved',
    );

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null'),
    );
    expect(stored.strokes).toHaveLength(260);
    expect(stored.strokes[0].points.length).toBeGreaterThan(1);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '260');
  });

  test('New page saves the drawing, opens a blank page and survives reload', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );

    await drawStroke(page);
    await waitForSaved(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');

    // No confirm dialog: New page saves the drawing and hands over a fresh page.
    await expect(page.locator('[data-notebook-new]')).toContainText(
      copy.notebook.newPage,
    );
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    await expect(page.locator('[data-notebook-hint]')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // The blank fresh page survives reload.
    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    // The saved drawing is in My saves with a 600px thumbnail.
    await page.locator('[data-notebook-entries]').click();
    const entriesDialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(entriesDialog).toBeVisible();
    const drawing = page.locator('[data-entry-drawing]');
    await expect(drawing).toHaveCount(1);
    const thumb = drawing.locator('[data-entry-drawing-thumb]');
    await expect(thumb).toBeVisible();
    const thumbSrc = (await thumb.getAttribute('src')) ?? '';
    expect(thumbSrc.startsWith('data:image/webp') || thumbSrc.startsWith('data:image/jpeg')).toBe(true);
    await expect
      .poll(() => thumb.evaluate((node) => (node as HTMLImageElement).naturalWidth))
      .toBe(600);
    // T-POLISH12: the whole drawing stays in its 4/3 tile and the letterbox
    // sides match the drawing's own paper color instead of beige bars.
    const thumbChrome = await thumb.evaluate((node) => {
      const style = getComputedStyle(node);
      const stored = JSON.parse(
        window.localStorage.getItem('wonderbook.notebook.v1') ?? '{}',
      ) as { paper?: string };
      const probe = document.createElement('span');
      probe.style.backgroundColor = stored.paper || '#fffdf7';
      document.body.appendChild(probe);
      const paperColor = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return {
        objectFit: style.objectFit,
        background: style.backgroundColor,
        paperColor,
      };
    });
    expect(thumbChrome.objectFit).toBe('contain');
    expect(thumbChrome.background).toBe(thumbChrome.paperColor);

    const openButton = drawing.locator('[data-entry-drawing-open]');
    const openBox = await openButton.boundingBox();
    expect(openBox).not.toBeNull();
    expect(openBox!.height).toBeGreaterThanOrEqual(56);
    expect(openBox!.width).toBeGreaterThanOrEqual(56);
    await expect(entriesDialog).not.toContainText('on this device');

    // The saved drawing stays saved after another reload.
    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await page.locator('[data-notebook-entries]').click();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(1);
  });

  test('no fixed badge card covers Notebook tools after New page on phone', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone tool layout check');
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    const covered = await page
      .locator('[data-notebook-tools] button')
      .evaluateAll((nodes) =>
        nodes.flatMap((node) => {
          const el = node as HTMLElement;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return [];
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          if (
            x < 0 ||
            y < 0 ||
            x > window.innerWidth ||
            y > window.innerHeight
          ) {
            return [];
          }
          // A tool swatch clipped by its sideways scroll row is not covered.
          let parent = el.parentElement;
          while (parent && parent !== document.body) {
            const overflow = getComputedStyle(parent);
            if (
              /(auto|scroll|hidden|clip)/.test(
                `${overflow.overflowX} ${overflow.overflowY}`,
              )
            ) {
              const clip = parent.getBoundingClientRect();
              if (
                x < clip.left ||
                x > clip.right ||
                y < clip.top ||
                y > clip.bottom
              ) {
                return [];
              }
            }
            parent = parent.parentElement;
          }
          const top = document.elementFromPoint(x, y);
          if (top && (top === el || el.contains(top))) return [];
          return [
            el.getAttribute('data-notebook-color') ??
              el.getAttribute('data-notebook-brush') ??
              el.getAttribute('data-notebook-paper-swatch') ??
              el.getAttribute('aria-label') ??
              el.textContent?.trim() ??
              'button',
          ];
        }),
      );
    expect(covered).toEqual([]);
  });

  test('New page says where the drawing went and Open shows My saves', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    const notice = page.locator('[data-notebook-saved-notice]');
    await expect(notice).toHaveCount(0);

    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').scrollIntoViewIfNeeded();
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    // T-POLISH13: the fresh page says where the drawing went.
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(copy.notebook.savedToSaves);

    // T-FIX54b: the note is fully on screen after New page. On phones it pins
    // just above the bottom tab bar; on tablets it sits over the top of the
    // paper (already in view without scrolling).
    const noticeBox = await notice.boundingBox();
    expect(noticeBox).not.toBeNull();
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    expect(noticeBox!.x).toBeGreaterThanOrEqual(0);
    expect(noticeBox!.x + noticeBox!.width).toBeLessThanOrEqual(
      viewport!.width,
    );
    expect(noticeBox!.y).toBeGreaterThanOrEqual(0);
    expect(noticeBox!.y + noticeBox!.height).toBeLessThanOrEqual(
      viewport!.height,
    );
    // T-NEW25b: on phones the tools sit above the bottom tab bar, so the note
    // sits over the top of the fresh paper (clear of the tools) in both sizes.
    const canvasBox = await page
      .locator('[data-notebook-canvas]')
      .boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(noticeBox!.y).toBeGreaterThanOrEqual(canvasBox!.y);
    expect(noticeBox!.y + noticeBox!.height).toBeLessThanOrEqual(
      canvasBox!.y + canvasBox!.height,
    );
    if (testInfo.project.name === 'phone') {
      const toolsBox = await page
        .locator('[data-notebook-tools]')
        .boundingBox();
      expect(toolsBox).not.toBeNull();
      expect(noticeBox!.y + noticeBox!.height).toBeLessThanOrEqual(
        toolsBox!.y,
      );
    }

    // The Open button is a real 56px kid target that lands in My saves.
    const open = page.locator('[data-notebook-saved-open]');
    await expect(open).toContainText(copy.notebook.savedOpen);
    const openBox = await open.boundingBox();
    expect(openBox).not.toBeNull();
    expect(openBox!.height).toBeGreaterThanOrEqual(56);
    expect(openBox!.width).toBeGreaterThanOrEqual(56);
    await open.click();
    await expect(notice).toHaveCount(0);

    const dialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(1);

    // Back closes My saves and never brings the note back.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(notice).toHaveCount(0);
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    // T-FIX47: New page is off on an empty page and nothing is announced.
    await expect(page.locator('[data-notebook-new]')).toBeDisabled();
    await expect(notice).toHaveCount(0);

    // The note also goes away by itself after about 4 seconds.
    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    await expect(notice).toBeVisible();
    await expect(notice).toHaveCount(0, { timeout: 7000 });
  });

  test('First Drawing shows right after New page, Back closes the card and the saved note waits (T-FIX59)', async ({
    page,
  }) => {
    await openNotebook(page, { freshFirstBadges: true });
    const board = page.locator('[data-notebook-board]');
    const notice = page.locator('[data-notebook-saved-notice]');
    const drawingCard = page.locator(
      '[data-badge-celebration="first-drawing"]',
    );

    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').scrollIntoViewIfNeeded();
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    // T-FIX59: First Drawing shows in the Notebook right after the save.
    await expect(drawingCard).toBeVisible();
    await expect(drawingCard.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['first-drawing'].praise,
    );
    // The saved note waits in the same phone spot while the card is open.
    await expect(notice).toHaveCount(0);

    // Back closes only the card, then the note shows with a working Open.
    await page.goBack();
    await expect(drawingCard).toHaveCount(0);
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(copy.notebook.savedToSaves);
    await page.locator('[data-notebook-saved-open]').click();
    const saves = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(saves).toBeVisible();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(1);
    await page.goBack();
    await expect(saves).toBeHidden();

    // A second drawing shows no First Drawing card again.
    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    await expect(notice).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
  });

  test('drawing on a new page dismisses First Drawing without replaying confetti or breaking Back (T-FIX67)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openNotebook(page, { freshFirstBadges: true });
    const board = page.locator('[data-notebook-board]');
    const notice = page.locator('[data-notebook-saved-notice]');
    const drawingCard = page.locator(
      '[data-badge-celebration="first-drawing"]',
    );

    await page.evaluate(() => {
      const w = window as Window & { __confettiAdded?: number };
      w.__confettiAdded = 0;
      new MutationObserver((records) => {
        for (const record of records) {
          for (const node of Array.from(record.addedNodes)) {
            if (
              node instanceof HTMLCanvasElement &&
              node.hasAttribute('data-confetti')
            ) {
              w.__confettiAdded = (w.__confettiAdded ?? 0) + 1;
            }
          }
        }
      }).observe(document.body, { childList: true });
    });

    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').scrollIntoViewIfNeeded();
    await page.locator('[data-notebook-new]').click();
    await expect(drawingCard).toBeVisible();
    await expect(page.locator('canvas[data-confetti]')).toHaveCount(1);
    await expect(notice).toHaveCount(0);

    // Count only confetti bursts that start after this card is already up.
    await page.evaluate(() => {
      (window as Window & { __confettiAdded?: number }).__confettiAdded = 0;
    });

    const canvas = page.locator('[data-notebook-canvas]');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    const b = box!;

    // The first stroke dismisses the card at once, and the saved note never
    // pops up on the paper in its place.
    await page.mouse.move(b.x + b.width * 0.25, b.y + b.height * 0.25);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.45, {
      steps: 6,
    });
    await expect(drawingCard).toHaveCount(0);
    await expect(notice).toHaveCount(0);
    await page.mouse.up();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await page.waitForTimeout(300);
    await expect(drawingCard).toHaveCount(0);
    await expect(notice).toHaveCount(0);

    // A second stroke shows no card again and no new confetti burst.
    await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect(drawingCard).toHaveCount(0);
    expect(
      await page.evaluate(
        () => (window as Window & { __confettiAdded?: number }).__confettiAdded,
      ),
    ).toBe(0);

    // Back still closes My saves in one step and keeps the Notebook open.
    await page.locator('[data-notebook-entries]').click();
    const saves = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(saves).toBeVisible();
    await page.goBack();
    await expect(saves).toBeHidden();
    await expect(canvas).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('the brush sizes close on a line, on Back and on a tap outside', async ({
    page,
  }) => {
    test.skip(page.viewportSize()!.width >= 900, 'Tablets show every size.');
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    const toggle = page.locator('[data-notebook-size-toggle]');
    const sizes = page.locator('[data-notebook-brushes]');

    // A line is drawn, and the sizes get out of the way.
    await toggle.click();
    await expect(sizes).toBeVisible();
    await drawStroke(page);
    await expect(sizes).toHaveCount(0);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');

    // Back closes only the sizes, with no exit hint.
    await toggle.click();
    await expect(sizes).toBeVisible();
    await page.goBack();
    await expect(sizes).toHaveCount(0);
    await expect(page.locator('[data-back-hint]')).toHaveCount(0);
    await expect(board).toBeVisible();

    // A tap on Undo only closes the sizes. The next tap undoes.
    await toggle.click();
    await page.locator('[data-notebook-undo]').click();
    await expect(sizes).toHaveCount(0);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await page.locator('[data-notebook-undo]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
  });

  test('a line that starts under the saved note is drawn and the note goes away', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    const notice = page.locator('[data-notebook-saved-notice]');
    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    await expect(notice).toBeVisible();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    const box = (await notice.boundingBox())!;
    await page.mouse.move(box.x + 16, box.y + box.height / 2);
    await page.mouse.down();
    await expect(notice).toHaveCount(0);
    await page.mouse.move(box.x + 120, box.y + box.height, { steps: 4 });
    await page.mouse.up();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
  });

  test('a waiting Level 2 page stays hidden on the Notebook and shows on Explore (T-FIX59)', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const levelCard = page.locator('[data-level-celebration="2"]');
    const drawingCard = page.locator(
      '[data-badge-celebration="first-drawing"]',
    );
    const tabbar = page.getByRole('navigation', { name: copy.tabs.label });

    // Open the Notebook before any level is pending, then earn the level there.
    await tabbar
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale', 'axolotl']),
      );
      window.localStorage.setItem(
        'wonderbook.level.v1',
        JSON.stringify({ version: 2, highest: 2, celebrated: 1 }),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: {},
          celebrated: ['first-story'],
        }),
      );
    });

    // The waiting Level 2 page hides in the Notebook.
    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    await expect(drawingCard).toBeVisible();
    await expect(levelCard).toHaveCount(0);
    await page.goBack();
    await expect(drawingCard).toHaveCount(0);
    await expect(levelCard).toHaveCount(0);

    // Leaving the Notebook lets the waiting Level 2 page show.
    await tabbar
      .getByRole('button', { name: copy.tabs.explore.label })
      .click();
    await expect(levelCard).toBeVisible();
    await levelCard.locator('[data-badge-dismiss]').click();
    await expect(levelCard).toHaveCount(0);
  });

  test('a saved drawing opens big, Back steps one level and Keep drawing loads it back', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );

    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    await page.locator('[data-notebook-entries]').click();
    const entriesDialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(entriesDialog).toBeVisible();
    const openDrawing = page.locator('[data-entry-drawing-open]');
    await expect(openDrawing).toHaveCount(1);
    await openDrawing.click();

    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();
    const image = viewer.locator('[data-notebook-drawing-image]');
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute('alt', copy.notebook.drawingAlt);
    await expect(viewer).not.toContainText('on this device');

    for (const selector of [
      '[data-notebook-drawing-back]',
      '[data-notebook-keep-drawing]',
      '[data-notebook-drawing-delete]',
    ]) {
      const box = await viewer.locator(selector).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // Back closes only the big drawing viewer.
    await page.goBack();
    await expect(viewer).toHaveCount(0);
    await expect(entriesDialog).toBeVisible();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(1);

    // Reopen and Keep drawing loads it back onto the canvas.
    await openDrawing.click();
    await expect(viewer).toBeVisible();
    await viewer.locator('[data-notebook-keep-drawing]').click();
    await expect(viewer).toHaveCount(0);
    await expect(entriesDialog).toHaveCount(0);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect(page.locator('[data-notebook-status]')).toHaveAttribute(
      'data-notebook-status',
      'saved',
    );
    await expect.poll(() => strokePixel(page)).not.toEqual([255, 253, 247, 255]);

    // The loaded drawing is now the current page and survives reload.
    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null'),
    );
    expect(stored.strokes).toHaveLength(1);
    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await page.locator('[data-notebook-entries]').click();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(0);
  });

  test('Keep drawing saves the canvas first and keeps both drawings', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');

    // Draw 2 lines, then tap New page to save them to My saves.
    await drawStroke(page);
    await drawStroke(page);
    await waitForSaved(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    const firstIds = await readSavedPageIds(page);
    expect(firstIds).toHaveLength(1);
    const firstId = firstIds[0];

    // Draw 5 more lines on the fresh page.
    for (let i = 0; i < 5; i += 1) await drawStroke(page);
    await waitForSaved(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '5');

    // Keep the first drawing: the 5 lines are saved first, then the 2 lines load.
    await page.locator('[data-notebook-entries]').click();
    const entriesDialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(entriesDialog).toBeVisible();
    await page.locator(`[data-entry-drawing-open="${firstId}"]`).click();
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();
    await viewer.locator('[data-notebook-keep-drawing]').click();
    await expect(viewer).toHaveCount(0);
    await expect(entriesDialog).toHaveCount(0);
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect(page.locator('[data-notebook-status]')).toHaveAttribute(
      'data-notebook-status',
      'saved',
    );

    // The 5 lines were kept as their own saved page; the picked page is gone.
    const pages = await readSavedPages(page);
    expect(pages.map((row) => row.strokes)).toEqual([5]);
    expect(pages.map((row) => row.id)).not.toContain(firstId);

    // The drawing the kid kept is the current page and survives reload.
    const stored = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null',
      ),
    );
    expect(stored.strokes).toHaveLength(2);
    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await page.locator('[data-notebook-entries]').click();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(1);
  });

  test('a card keeps its picture after Keep drawing', async ({ page }) => {
    await seedNotebookKidMode(page);
    await page.addInitScript((card) => {
      if (window.localStorage.getItem('wonderbook.cards.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({ version: 1, cards: [card] }),
      );
    }, {
      id: 'card-keep',
      title: 'Kept Dino',
      speed: 3,
      size: 4,
      habitat: 'Valley',
      funFact: 'It has a long tail.',
      createdAt: 5000,
      pageId: 'page-card',
    });
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await seedSavedPages(page, [
      {
        id: 'page-card',
        createdAt: 9000,
        thumbnail: PINNED_THUMB,
      },
    ]);
    await drawStroke(page);
    await waitForSaved(page);

    await page.locator('[data-notebook-entries]').click();
    await page.locator('[data-entry-drawing-open="page-card"]').click();
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();
    await viewer.locator('[data-notebook-keep-drawing]').click();
    await expect(viewer).toHaveCount(0);

    // The card's picture page stays in My saves and keeps its link.
    expect(await readSavedPageIds(page)).toContain('page-card');
    await page.locator('[data-notebook-entries]').click();
    const cardEntry = page.locator('[data-entry-card="card-keep"]');
    const picture = cardEntry.locator('[data-entry-card-picture]');
    await expect(picture).toHaveAttribute('src', PINNED_THUMB);
    await expect(cardEntry.locator('[data-entry-card-medallion]')).toHaveCount(
      0,
    );
    const stored = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.cards.v1') ?? 'null',
      ),
    );
    expect(stored.cards[0].pageId).toBe('page-card');
  });

  test('a failed save keeps the viewer open and changes nothing', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    const firstIds = await readSavedPageIds(page);
    expect(firstIds).toHaveLength(1);
    const savedId = firstIds[0];

    for (let i = 0; i < 3; i += 1) await drawStroke(page);
    await waitForSaved(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');

    // Block the page draft write the same way a full quota does.
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === 'wonderbook.notebook.v1') {
          const error = new Error('full');
          error.name = 'QuotaExceededError';
          throw error;
        }
        return original.call(this, key, value);
      };
    });

    // T-FIX63: repeated failed Keep drawing taps leave no extra saved pages.
    const pagesBeforeFailed = await readSavedPageIds(page);
    expect(pagesBeforeFailed).toEqual([savedId]);

    await page.locator('[data-notebook-entries]').click();
    await page.locator(`[data-entry-drawing-open="${savedId}"]`).click();
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();
    const error = viewer.locator('[data-notebook-drawing-error]');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await viewer.locator('[data-notebook-keep-drawing]').click();
      await expect(page.locator('[data-notebook-status]')).toHaveAttribute(
        'data-notebook-status',
        'error',
      );
      await expect(error).toBeVisible();
      await expect(error).toContainText(copy.notebook.keepDrawingFailed);
      expect(await readSavedPageIds(page)).toEqual(pagesBeforeFailed);
    }

    // The viewer stays open with a short error and the canvas is untouched.
    await expect(viewer).toBeVisible();
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    expect(await readSavedPageIds(page)).toContain(savedId);
    const stored = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null',
      ),
    );
    expect(stored.strokes).toHaveLength(3);

    // Back closes only the viewer and the canvas still has all 3 lines.
    await page.goBack();
    await expect(viewer).toHaveCount(0);
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
  });

  test('New page is off on an empty page and looks flat like Undo', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    const newPage = page.locator('[data-notebook-new]');
    const undo = page.locator('[data-notebook-undo]');
    const redo = page.locator('[data-notebook-redo]');

    await expect(newPage).toBeDisabled();
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    const looks = await Promise.all(
      [newPage, undo, redo].map((button) =>
        button.evaluate((node) => {
          const style = getComputedStyle(node);
          return { opacity: Number(style.opacity), shadow: style.boxShadow };
        }),
      ),
    );
    expect(looks[0].opacity).toBeLessThanOrEqual(0.6);
    expect(looks[0].shadow).toBe('none');
    expect(looks[0]).toEqual(looks[1]);
    expect(looks[1]).toEqual(looks[2]);

    await drawStroke(page);
    await expect(newPage).toBeEnabled();
    await waitForSaved(page);
    await newPage.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    await expect(newPage).toBeDisabled();
    await expect(redo).toBeDisabled();
  });

  test('blocked storage says the page was not saved', async ({ page }) => {
    await openNotebook(page);
    const status = page.locator('[data-notebook-status]');
    // A browser that blocks localStorage makes writePage return unavailable.
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === 'wonderbook.notebook.v1') {
          throw new Error('blocked');
        }
        return original.call(this, key, value);
      };
    });
    await drawStroke(page);
    await expect(status).toHaveAttribute('data-notebook-status', 'error');
    await expect(status).toContainText(copy.notebook.saveFailed);
  });

  test('two-tap delete removes a drawing and Back never deletes', async ({
    page,
  }) => {
    await openNotebook(page);
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '0',
    );

    await page.locator('[data-notebook-entries]').click();
    const entriesDialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(entriesDialog).toBeVisible();
    const openDrawing = page.locator('[data-entry-drawing-open]');
    await expect(openDrawing).toHaveCount(1);
    await openDrawing.click();
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();

    const remove = viewer.locator('[data-notebook-drawing-delete]');
    await remove.click();
    await expect(remove).toHaveAttribute('data-armed', 'true');
    await expect(remove).toContainText(copy.notebook.deleteDrawingConfirm);
    await expect
      .poll(() => remove.evaluate((node) => getComputedStyle(node).color))
      .toBe('rgb(180, 35, 24)');

    // Back closes the viewer and never deletes the drawing.
    await page.goBack();
    await expect(viewer).toHaveCount(0);
    await expect(entriesDialog).toBeVisible();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(1);

    // Reopen: the delete is not armed, then two taps delete it.
    await openDrawing.click();
    await expect(viewer).toBeVisible();
    await expect(remove).toHaveAttribute('data-armed', 'false');
    await remove.click();
    await expect(remove).toHaveAttribute('data-armed', 'true');
    await remove.click();
    await expect(viewer).toHaveCount(0);
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(0);
    await expect(
      page.locator('[data-notebook-entries-empty]'),
    ).toHaveText(copy.notebook.entriesEmpty);

    // Deletion persists across reload.
    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await page.locator('[data-notebook-entries]').click();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(0);
  });

  test('My saves lists drawings and fact cards together, newest first', async ({
    page,
  }) => {
    await seedNotebookKidMode(page);
    await page.addInitScript((cards) => {
      if (window.localStorage.getItem('wonderbook.cards.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({ version: 1, cards }),
      );
    }, savedEntries);
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );

    // Seed one saved drawing between card-1 (1000) and card-2 (2000).
    await page.evaluate(async () => {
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
          tx.objectStore('pages').put({
            id: 'page-1',
            createdAt: 3000,
            paper: '#fffdf7',
            thumbnail: '',
            strokes: [
              {
                color: '#2b2118',
                width: 11,
                erase: false,
                points: [
                  { x: 0.2, y: 0.2 },
                  { x: 0.6, y: 0.5 },
                ],
              },
            ],
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      });
    });

    await page.locator('[data-notebook-entries]').click();
    await expect(page.locator('[data-entry-drawing="page-1"]')).toBeVisible();
    const order = await page
      .locator('[data-entry-card], [data-entry-drawing]')
      .evaluateAll((nodes) =>
        nodes.map(
          (node) =>
            node.getAttribute('data-entry-card') ??
            node.getAttribute('data-entry-drawing'),
        ),
      );
    expect(order).toEqual(['page-1', 'card-2', 'card-1']);
  });

  test('first run migrates the current page into saved drawings once', async ({
    page,
  }) => {
    await seedNotebookKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.notebook.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.notebook.v1',
        JSON.stringify({
          paper: '#fffdf7',
          strokes: [
            {
              color: '#2b2118',
              width: 11,
              erase: false,
              points: [
                { x: 0.3, y: 0.3 },
                { x: 0.6, y: 0.55 },
              ],
            },
          ],
        }),
      );
    });
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '1',
    );

    await page.locator('[data-notebook-entries]').click();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(1);
    await expect(
      page.locator('[data-entry-drawing-thumb]'),
    ).toBeVisible();

    // The old current-page key is never deleted.
    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null'),
    );
    expect(stored.strokes).toHaveLength(1);

    // Migration runs once, so another reload never duplicates the drawing.
    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await page.locator('[data-notebook-entries]').click();
    await expect(page.locator('[data-entry-drawing]')).toHaveCount(1);
  });

  test('every paint color and paper shows as a full round or square dot', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);
    const expectFullDots = async (row: string) => {
      const dots = page.locator(`${row} .notebook__swatch-dot`);
      expect(await dots.count()).toBeGreaterThan(3);
      const sizes = await dots.evaluateAll((all) =>
        all.map((dot) => {
          const box = dot.getBoundingClientRect();
          return { width: box.width, height: box.height };
        }),
      );
      for (const { width, height } of sizes) {
        expect(width).toBeGreaterThanOrEqual(24);
        expect(Math.abs(width - height)).toBeLessThanOrEqual(1);
      }
    };
    await expectFullDots('[data-notebook-colors]');
    if (testInfo.project.name === 'phone') {
      await page.locator('[data-notebook-tool="paper"]').click();
    }
    await expectFullDots('[data-notebook-papers]');
  });

  test('the brush size dots stand out in the Space look on phones', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Tablets show all sizes at once.');
    await openNotebook(page);
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'space';
    });
    await page.locator('[data-notebook-size-toggle]').click();
    const buttons = page.locator('.notebook__size-btn, .notebook__size-option');
    expect(await buttons.count()).toBeGreaterThan(2);
    const light = await buttons.evaluateAll((all) =>
      all.map((button) => {
        const canvas = document.createElement('canvas');
        const paint = canvas.getContext('2d')!;
        paint.fillStyle = getComputedStyle(button).backgroundColor;
        paint.fillRect(0, 0, 1, 1);
        return Math.min(...paint.getImageData(0, 0, 1, 1).data);
      }),
    );
    // Light paper behind the dark dots: every color part and the opacity.
    for (const value of light) expect(value).toBeGreaterThan(200);
  });

  test('T-NEW25b: phone tools show only the picked tool choices, keep last choices and scroll clear of the fade', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);
    if (testInfo.project.name !== 'phone') {
      // Tablets keep the full rail until T-NEW26a.
      await expect(page.locator('[data-notebook-colors]')).toBeVisible();
      await expect(page.locator('[data-notebook-papers]')).toBeVisible();
      await expect(page.locator('[data-notebook-brushes]')).toBeVisible();
      await expect(page.locator('[data-notebook-stamps-group]')).toBeVisible();
      return;
    }

    const tabs = page.locator('.notebook__tab');
    await expect(tabs).toHaveCount(6);
    await expect(page.locator('.notebook__tab[aria-pressed="true"]')).toHaveCount(1);
    await expect(page.locator('[data-notebook-tool="brush"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('[data-notebook-colors]')).toBeVisible();
    await expect(page.locator('[data-notebook-size-toggle]')).toBeVisible();
    await expect(page.locator('[data-notebook-papers]')).toHaveCount(0);
    await expect(page.locator('[data-notebook-brushes]')).toHaveCount(0);

    // Each tool shows its own choices and keeps the last color, size, paper
    // and stamp.
    await pickNotebookColor(page, 'green');
    await pickNotebookBrush(page, 'thick');
    await page.locator('[data-notebook-size-toggle]').click();
    await expect(page.locator('[data-notebook-brush="thick"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.locator('[data-notebook-size-toggle]').click();
    await page.locator('[data-notebook-brush="sketch"]').click();
    await expect(page.locator('[data-notebook-colors]')).toHaveCount(0);
    await expect(page.locator('[data-notebook-size-toggle]')).toHaveCount(0);
    await page.locator('[data-notebook-brush="eraser"]').click();
    await expect(page.locator('[data-notebook-brush="eraser"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('[data-notebook-colors]')).toHaveCount(0);

    await page.locator('[data-notebook-tool="brush"]').click();
    await expect(page.locator('[data-notebook-color="green"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.locator('[data-notebook-size-toggle]').click();
    await expect(page.locator('[data-notebook-brush="thick"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.locator('[data-notebook-size-toggle]').click();

    await page.locator('[data-notebook-brush="fill"]').click();
    await expect(page.locator('[data-notebook-colors]')).toBeVisible();
    await expect(page.locator('[data-notebook-size-toggle]')).toHaveCount(0);
    await expect(page.locator('[data-notebook-color="green"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.locator('[data-notebook-tool="paper"]').click();
    await expect(page.locator('[data-notebook-papers]')).toBeVisible();
    await expect(page.locator('[data-notebook-colors]')).toHaveCount(0);
    await expect(
      page.locator('[data-notebook-tool="paper"]'),
    ).toHaveAccessibleName(copy.notebook.groupPaper);
    for (const name of [
      copy.notebook.paperCream,
      copy.notebook.paperSand,
      copy.notebook.paperSky,
      copy.notebook.paperMint,
    ]) {
      await expect(
        page.locator('[data-notebook-paper-swatch]').and(
          page.getByRole('button', { name, exact: true }),
        ),
      ).toHaveCount(1);
    }
    await page.locator('[data-notebook-paper-swatch="sky"]').click();
    await expect(
      page.locator('[data-notebook-paper-swatch="sky"]'),
    ).toHaveAttribute('aria-pressed', 'true');

    await page.locator('[data-notebook-tool="stamp"]').click();
    const picker = page.locator('[data-notebook-stamps-panel]');
    await expect(picker).toBeVisible();
    await page.goBack();
    await expect(picker).toBeHidden();
    await expect(page.locator('[data-notebook-stamps-group]')).toBeVisible();
    const stampChange = page.locator('[data-notebook-stamps]');
    await expect(stampChange).toHaveAccessibleName(copy.notebook.pickStamp);
    await expect(page.locator('[data-notebook-colors]')).toHaveCount(0);

    // The color row scrolls the picked color clear of its edge fade.
    await page.locator('[data-notebook-tool="brush"]').click();
    await pickNotebookColor(page, 'brown');
    await page.waitForTimeout(80);
    const room = await page.evaluate(() => {
      const row = document
        .querySelector('[data-notebook-colors]')!
        .getBoundingClientRect();
      const picked = document
        .querySelector('[data-notebook-color="brown"]')!
        .getBoundingClientRect();
      return { left: picked.left - row.left, right: row.right - picked.right };
    });
    expect(room.left).toBeGreaterThanOrEqual(3);
    expect(room.right).toBeGreaterThanOrEqual(3);

    // Every tool button has a spoken name for screen readers.
    for (const [selector, name] of [
      ['[data-notebook-brush="sketch"]', copy.notebook.brushSketch],
      ['[data-notebook-tool="brush"]', copy.notebook.brush],
      ['[data-notebook-brush="fill"]', copy.notebook.fillBucket],
      ['[data-notebook-brush="eraser"]', copy.notebook.eraser],
      ['[data-notebook-tool="stamp"]', copy.notebook.groupStamps],
      ['[data-notebook-tool="paper"]', copy.notebook.groupPaper],
    ]) {
      await expect(page.locator(selector)).toHaveAccessibleName(name);
    }
  });

  test('tool, color and paper controls are 56px and remember the paper', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);
    const isPhone = testInfo.project.name === 'phone';

    const check56 = async (locator: ReturnType<Page['locator']>) => {
      const all = await locator.all();
      for (const control of all) {
        if (!(await control.isVisible().catch(() => false))) continue;
        const box = await control.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(56);
        expect(box!.height).toBeGreaterThanOrEqual(56);
      }
    };

    await check56(page.locator('[data-notebook-tools] button'));
    await check56(page.locator('[data-notebook-undo], [data-notebook-redo], [data-notebook-new], [data-notebook-card-open], [data-notebook-entries]'));
    if (isPhone) {
      await expect(page.locator('.notebook__tab')).toHaveCount(6);
      await check56(page.locator('[data-notebook-color]'));
      await page.locator('[data-notebook-size-toggle]').click();
      await check56(page.locator('[data-notebook-brushes] button'));
      await expect(page.locator('[data-notebook-brush="medium"]')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('[data-notebook-size-toggle]').click();
      await page.locator('[data-notebook-tool="paper"]').click();
    }

    // Every paper tile has its own spoken name for screen readers.
    await expect(
      page.getByRole('group', { name: copy.notebook.paperLabel }),
    ).toBeVisible();
    await check56(page.locator('[data-notebook-paper-swatch]'));
    for (const name of [
      copy.notebook.paperCream,
      copy.notebook.paperSand,
      copy.notebook.paperSky,
      copy.notebook.paperMint,
    ]) {
      await expect(
        page.locator('[data-notebook-paper-swatch]').and(
          page.getByRole('button', { name, exact: true }),
        ),
      ).toHaveCount(1);
    }

    const red = page.locator('[data-notebook-color="red"]');
    const blue = page.locator('[data-notebook-color="blue"]');
    const medium = page.locator('[data-notebook-brush="medium"]');
    const sketch = page.locator('[data-notebook-brush="sketch"]');
    const eraser = page.locator('[data-notebook-brush="eraser"]');

    if (!isPhone) {
      await expect(medium).toHaveAttribute('aria-pressed', 'true');
    }
    await pickNotebookColor(page, 'red');
    await expect(red).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.locator('[data-notebook-color="charcoal"]'),
    ).toHaveAttribute('aria-pressed', 'false');

    // The light sketch pencil takes over from the color.
    await pickNotebookBrush(page, 'sketch');
    await expect(sketch).toHaveAttribute('aria-pressed', 'true');

    await pickNotebookBrush(page, 'eraser');
    await expect(eraser).toHaveAttribute('aria-pressed', 'true');

    // Picking a color leaves the eraser and picks the last brush again.
    if (isPhone) {
      await page.locator('[data-notebook-tool="brush"]').click();
      await expect(red).toHaveAttribute('aria-pressed', 'true');
    }
    await pickNotebookColor(page, 'blue');
    await expect(blue).toHaveAttribute('aria-pressed', 'true');
    if (isPhone) {
      await page.locator('[data-notebook-size-toggle]').click();
    }
    await expect(eraser).toHaveAttribute('aria-pressed', 'false');
    await expect(medium).toHaveAttribute('aria-pressed', 'true');

    const board = page.locator('[data-notebook-board]');
    await expect(board).toHaveAttribute('data-notebook-paper', 'cream');
    await pickNotebookPaper(page, 'sky');
    const sky = page.locator('[data-notebook-paper-swatch="sky"]');
    await expect(sky).toHaveAttribute('aria-pressed', 'true');
    await expect(board).toHaveAttribute('data-notebook-paper', 'sky');
    await waitForSaved(page);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await pickNotebookPaper(page, 'sky');
    await expect(board).toHaveAttribute('data-notebook-paper', 'sky');
    await expect(sky).toHaveAttribute('aria-pressed', 'true');
  });

  test('T-INK4: eight colors work in order, yellow has a dark outline and yellow and brown ink save', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);
    const colorIds = [
      'charcoal',
      'red',
      'orange',
      'yellow',
      'green',
      'blue',
      'purple',
      'brown',
    ];
    await expect
      .poll(() =>
        page.locator('[data-notebook-color]').evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-notebook-color')),
        ),
      )
      .toEqual(colorIds);
    await expect(page.locator('[data-notebook-color="yellow"]')).toHaveAttribute(
      'aria-label',
      copy.notebook.colors.yellow,
    );
    await expect(page.locator('[data-notebook-color="brown"]')).toHaveAttribute(
      'aria-label',
      copy.notebook.colors.brown,
    );

    // The yellow dot keeps its dark outline on every paper color.
    const yellowDot = page.locator(
      '[data-notebook-color="yellow"] .notebook__swatch-dot',
    );
    const outline = () =>
      yellowDot.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          color: style.borderTopColor,
          width: parseFloat(style.borderTopWidth),
        };
      });
    const darkOutline = await outline();
    expect(darkOutline.width).toBeGreaterThanOrEqual(2);
    expect(darkOutline.color).toBe(await computedToken(page, '--ink-primary'));
    for (const paper of ['sand', 'sky', 'mint', 'cream']) {
      await pickNotebookPaper(page, paper);
      if (testInfo.project.name === 'phone') {
        // Phone shows one tool's choices at a time, so bring the colors back.
        await page.locator('[data-notebook-tool="brush"]').click();
      }
      expect(await outline(), paper).toEqual(darkOutline);
    }

    // Yellow and brown strokes save with their own colors and survive reload.
    const board = page.locator('[data-notebook-board]');
    await pickNotebookColor(page, 'yellow');
    await tapNotebookAt(page, 0.25, 0.68);
    await pickNotebookColor(page, 'brown');
    await tapNotebookAt(page, 0.75, 0.68);
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await waitForSaved(page);
    const stored = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null',
      ),
    );
    expect(stored.strokes.map((stroke: { color: string }) => stroke.color)).toEqual([
      '#e8b500',
      '#7a4b24',
    ]);
    await expect
      .poll(async () => isYellowInk(await pixelAt(page, 0.25, 0.68)))
      .toBe(true);
    await expect
      .poll(async () => isBrownInk(await pixelAt(page, 0.75, 0.68)))
      .toBe(true);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect
      .poll(async () => isYellowInk(await pixelAt(page, 0.25, 0.68)))
      .toBe(true);
    await expect
      .poll(async () => isBrownInk(await pixelAt(page, 0.75, 0.68)))
      .toBe(true);

    const row = page.locator('[data-notebook-colors]');
    if (testInfo.project.name === 'phone') {
      // Phone: one swipeable row with no snap and the edge fade; every color
      // is reachable at 390 and 360 and the picked color stays in view.
      const wrap = page.locator(
        '.notebook__colors-wrap, .notebook__choice-scroll',
      );
      for (const width of [390, 360]) {
        await page.setViewportSize({
          width,
          height: width === 390 ? 844 : 740,
        });
        await expect(page.locator('[data-notebook]')).toBeVisible();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        ).toBeLessThanOrEqual(1);
        const rowStyle = await row.evaluate((node) => {
          const style = getComputedStyle(node);
          node.scrollLeft = 0;
          node.dispatchEvent(new Event('scroll'));
          return {
            overflowX: style.overflowX,
            snap: style.scrollSnapType,
            scrollWidth: node.scrollWidth,
            clientWidth: node.clientWidth,
          };
        });
        expect(rowStyle.overflowX).toBe('auto');
        expect(rowStyle.snap).toBe('none');
        expect(rowStyle.scrollWidth).toBeGreaterThan(rowStyle.clientWidth);
        await expect(wrap).toHaveAttribute('data-fade-right', 'true');
        await expect(wrap).toHaveAttribute('data-fade-left', 'false');

        if (width === 390) {
          // The next colors wait past the right edge in the one-row strip.
          const hiddenRight = await row.evaluate((node) => {
            const rowBox = node.getBoundingClientRect();
            return [...node.querySelectorAll('[data-notebook-color]')].filter(
              (el) => {
                const box = el.getBoundingClientRect();
                return (
                  box.left >= rowBox.left && box.right > rowBox.right + 0.5
                );
              },
            ).length;
          });
          expect(hiddenRight).toBeGreaterThan(0);
        }

        const swatchFits = (id: string) =>
          page.locator(`[data-notebook-color="${id}"]`).evaluate((node) => {
            const rowNode = node.parentElement!;
            const rowBox = rowNode.getBoundingClientRect();
            const box = node.getBoundingClientRect();
            return (
              box.left >= rowBox.left - 0.5 &&
              box.right <= rowBox.right + 0.5
            );
          });

        for (const id of colorIds) {
          const swatch = page.locator(`[data-notebook-color="${id}"]`);
          await swatch.evaluate((node) => {
            const rowNode = node.parentElement!;
            const rowBox = rowNode.getBoundingClientRect();
            const box = node.getBoundingClientRect();
            if (box.left < rowBox.left) {
              rowNode.scrollLeft -= rowBox.left - box.left + 4;
            } else if (box.right > rowBox.right) {
              rowNode.scrollLeft += box.right - rowBox.right + 4;
            }
          });
          await expect.poll(() => swatchFits(id)).toBe(true);
          await swatch.click();
          await expect(swatch).toHaveAttribute('aria-pressed', 'true');
          expect(await swatchFits(id), `${id} picked at ${width}`).toBe(true);
        }
        await row.evaluate((node) => {
          node.scrollLeft = node.scrollWidth;
          node.dispatchEvent(new Event('scroll'));
        });
        await expect(wrap).toHaveAttribute('data-fade-left', 'true');
        await expect(wrap).toHaveAttribute('data-fade-right', 'false');

        // Picking a partly hidden color from the start scrolls it fully in.
        await row.evaluate((node) => {
          node.scrollLeft = 0;
          node.dispatchEvent(new Event('scroll'));
        });
        await page
          .locator('[data-notebook-color="purple"]')
          .evaluate((node) => (node as HTMLButtonElement).click());
        await expect(
          page.locator('[data-notebook-color="purple"]'),
        ).toHaveAttribute('aria-pressed', 'true');
        await expect.poll(() => swatchFits('purple')).toBe(true);
        expect(
          await row.evaluate((node) => node.scrollLeft),
          `picked purple shown at ${width}`,
        ).toBeGreaterThan(0);
      }
    } else {
      // Tablet: two even rows of four, all visible without sideways scroll.
      const colorRows = await page
        .locator('[data-notebook-color]')
        .evaluateAll((nodes) => {
          const rows: number[] = [];
          let lastY: number | null = null;
          for (const node of nodes) {
            const y = Math.round(node.getBoundingClientRect().y);
            if (y !== lastY) {
              rows.push(1);
              lastY = y;
            } else {
              rows[rows.length - 1] += 1;
            }
          }
          return rows;
        });
      expect(colorRows).toEqual([4, 4]);
      const overflow = await row.evaluate(
        (node) => node.scrollWidth - node.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    }
  });

  test('T-INK4: Undo 3 and Redo 3 restores the same picture and a new stroke turns Redo off', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    const undo = page.locator('[data-notebook-undo]');
    const redo = page.locator('[data-notebook-redo]');
    const reopenNotebook = async () => {
      await reloadSettled(page);
      await page
        .getByRole('navigation', { name: copy.tabs.label })
        .getByRole('button', { name: copy.tabs.notebook.label })
        .click();
    };

    await expect(redo).toBeDisabled();
    await drawStroke(page);
    await drawStroke(page);
    await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    await waitForSaved(page);
    // Reload so the first picture is a full paint of the three strokes.
    await reopenNotebook();
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    const picture = await canvasSignature(page);

    for (let index = 0; index < 3; index += 1) await undo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    await expect(undo).toBeDisabled();
    await expect(redo).toBeEnabled();

    for (let index = 0; index < 3; index += 1) await redo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    await expect(redo).toBeDisabled();
    await waitForSaved(page);
    // Reload again so the redone picture is a full paint too, then compare.
    await reopenNotebook();
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    expect(await canvasSignature(page)).toBe(picture);

    // A new stroke clears the redo steps.
    await undo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect(redo).toBeEnabled();
    await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    await expect(redo).toBeDisabled();

    // Redo steps live in memory only, so a reload clears them.
    await undo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect(redo).toBeEnabled();
    await waitForSaved(page);
    await reopenNotebook();
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect(redo).toBeDisabled();
    await expect(undo).toBeEnabled();
  });

  test('T-INK4: filling, changing paper, New page and Keep drawing clear Redo', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    const undo = page.locator('[data-notebook-undo]');
    const redo = page.locator('[data-notebook-redo]');

    // Filling clears redo too.
    await drawStroke(page);
    await undo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    await expect(redo).toBeEnabled();
    await page.locator('[data-notebook-fill]').click();
    await tapNotebookAt(page, 0.5, 0.5);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect(redo).toBeDisabled();

    // Changing paper clears redo.
    await drawStroke(page);
    await undo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect(redo).toBeEnabled();
    await pickNotebookPaper(page, 'sky');
    await expect(redo).toBeDisabled();

    // New page clears redo.
    await drawStroke(page);
    await undo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect(redo).toBeEnabled();
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    await expect(redo).toBeDisabled();

    // Keep drawing clears redo.
    await drawStroke(page);
    await drawStroke(page);
    await undo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect(redo).toBeEnabled();
    await page.locator('[data-notebook-entries]').click();
    const entries = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(entries).toBeVisible();
    await page.locator('[data-entry-drawing-open]').first().click();
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();
    await viewer.locator('[data-notebook-keep-drawing]').click();
    await expect(viewer).toHaveCount(0);
    await expect(entries).toHaveCount(0);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect(redo).toBeDisabled();
  });

  test('T-NEW25a: phone actions fit and every tool can be tapped above the tab bar at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone text size check');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.preferences.v1') !== null) {
        return;
      }
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: {},
          celebrated: ['first-story', 'first-drawing', 'first-card'],
        }),
      );
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);

    const pale = await computedToken(page, '--surface-sunk');
    const top = await page.evaluate(() => {
      const selectors = [
        '[data-notebook-undo]',
        '[data-notebook-redo]',
        '[data-notebook-entries]',
        '[data-notebook-new]',
      ];
      return selectors.map((selector) => {
        const el = document.querySelector(selector) as HTMLElement;
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const span = el.querySelector('span')!;
        const spanBox = span.getBoundingClientRect();
        return {
          name: el.getAttribute('aria-label') ?? span.textContent?.trim() ?? '',
          text: span.textContent?.trim() ?? '',
          top: box.top,
          left: box.left,
          right: box.right,
          width: box.width,
          height: box.height,
          background: style.backgroundColor,
          radius: style.borderTopLeftRadius,
          opacity: Number(style.opacity),
          shadow: style.boxShadow,
          labelVisible: spanBox.width > 2 && spanBox.height > 2,
          labelClipped: span.scrollWidth > span.clientWidth + 1,
        };
      });
    });
    expect(top.map((button) => button.name)).toEqual([
      copy.notebook.undo,
      copy.notebook.redo,
      copy.notebook.entries,
      copy.notebook.newPage,
    ]);
    for (const button of top) {
      expect(button.width, button.name).toBeGreaterThanOrEqual(56);
      expect(button.height, button.name).toBeGreaterThanOrEqual(56);
      expect(button.left, button.name).toBeGreaterThanOrEqual(0);
      expect(button.right, button.name).toBeLessThanOrEqual(360.5);
      expect(button.background, button.name).toBe(pale);
      expect(button.top, button.name).toBe(top[0].top);
    }
    // Undo, Redo and New page are round icon buttons; My saves keeps its word.
    for (const index of [0, 1, 3]) {
      expect(top[index].radius, top[index].name).toBe('50%');
      expect(top[index].labelVisible, top[index].name).toBe(false);
      expect(top[index].opacity, top[index].name).toBeLessThanOrEqual(0.6);
      expect(top[index].shadow, top[index].name).toBe('none');
      expect(top[index].opacity, top[index].name).toBe(top[0].opacity);
    }
    expect(top[2].text).toBe(copy.notebook.entries);
    expect(top[2].labelVisible).toBe(true);
    expect(top[2].labelClipped).toBe(false);
    expect(top[2].radius).toBe('999px');
    expect(top[0].right).toBeLessThanOrEqual(top[1].left);
    expect(top[1].right).toBeLessThanOrEqual(top[2].left);
    expect(top[2].right).toBeLessThanOrEqual(top[3].left);

    const boxOf = async (selector: string) => {
      const box = await page.locator(selector).first().boundingBox();
      expect(box, selector).not.toBeNull();
      return box!;
    };
    const tabSelectors = [
      '[data-notebook-brush="sketch"]',
      '[data-notebook-tool="brush"]',
      '[data-notebook-brush="fill"]',
      '[data-notebook-brush="eraser"]',
      '[data-notebook-tool="stamp"]',
      '[data-notebook-tool="paper"]',
    ];
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
    ]) {
      const tag = `${viewport.width}x${viewport.height}`;
      await page.setViewportSize(viewport);
      await page.locator('[data-notebook-tool="brush"]').click();
      await page.waitForTimeout(50);
      const style = await page
        .locator('[data-notebook-board]')
        .evaluate((node) => {
          const after = getComputedStyle(node, '::after');
          return {
            box: after.backgroundColor,
            radius: parseFloat(after.borderTopLeftRadius),
          };
        });
      expect(style.box, tag).toBe(await computedToken(page, '--brand-lip'));
      expect(style.radius, tag).toBeGreaterThanOrEqual(24);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        tag,
      ).toBeLessThanOrEqual(1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollHeight - window.innerHeight,
        ),
        tag,
      ).toBeLessThanOrEqual(1);
      const tabbar = await boxOf('.tabbar');
      const checkInView = async (selector: string) => {
        const button = page.locator(selector).first();
        await expect(button, `${tag} ${selector}`).toBeVisible();
        await button.scrollIntoViewIfNeeded();
        const box = await button.boundingBox();
        expect(box, `${tag} ${selector}`).not.toBeNull();
        expect(box!.x, `${tag} ${selector}`).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width, `${tag} ${selector}`).toBeLessThanOrEqual(
          viewport.width + 0.5,
        );
        expect(box!.y, `${tag} ${selector}`).toBeGreaterThanOrEqual(0);
        expect(box!.y + box!.height, `${tag} ${selector}`).toBeLessThanOrEqual(
          tabbar.y + 0.5,
        );
        return button;
      };
      for (const selector of tabSelectors) {
        await checkInView(selector);
      }
      for (const id of [
        'charcoal',
        'red',
        'orange',
        'yellow',
        'green',
        'blue',
        'purple',
        'brown',
      ]) {
        const swatch = await checkInView(`[data-notebook-color="${id}"]`);
        await swatch.click();
      }
      const sizeToggle = await checkInView('[data-notebook-size-toggle]');
      await sizeToggle.click();
      for (const id of ['thin', 'medium', 'thick']) {
        const size = await checkInView(`[data-notebook-brush="${id}"]`);
        await size.click();
        if (id !== 'thick') await sizeToggle.click();
      }
      await checkInView('[data-notebook-brush="fill"]').then((b) => b.click());
      await checkInView('[data-notebook-tool="paper"]').then((b) => b.click());
      for (const id of ['cream', 'sand', 'sky', 'mint']) {
        await checkInView(`[data-notebook-paper-swatch="${id}"]`);
      }
      await checkInView('[data-notebook-tool="stamp"]').then((b) => b.click());
      const stamps = page.locator('[data-notebook-stamps-panel]');
      await expect(stamps, tag).toBeVisible();
      await page.goBack();
      await expect(stamps, tag).toBeHidden();
      await checkInView('[data-notebook-stamps]');
      const card = await checkInView('[data-notebook-card-open]');
      await card.click();
      const cardDialog = page.getByRole('dialog', {
        name: copy.notebook.cardTitle,
      });
      await expect(cardDialog, tag).toBeVisible();
      await page.goBack();
      await expect(cardDialog, tag).toBeHidden();
      const entries = await checkInView('[data-notebook-entries]');
      await entries.click();
      const saves = page.getByRole('dialog', {
        name: copy.notebook.entriesTitle,
      });
      await expect(saves, tag).toBeVisible();
      await page.goBack();
      await expect(saves, tag).toBeHidden();
    }

    // Drawing still works on the smallest screen and Undo, Redo and New page
    // are tappable above the bar.
    await drawStroke(page);
    await waitForSaved(page);
    const tabbar = await boxOf('.tabbar');
    for (const selector of [
      '[data-notebook-undo]',
      '[data-notebook-redo]',
      '[data-notebook-new]',
    ]) {
      const button = page.locator(selector);
      const box = await button.boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.y, selector).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height, selector).toBeLessThanOrEqual(
        tabbar.y + 0.5,
      );
    }
    await expect(page.locator('[data-notebook-redo]')).toBeDisabled();
    await page.locator('[data-notebook-undo]').click();
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '0',
    );
    await expect(page.locator('[data-notebook-redo]')).toBeEnabled();
    await page.locator('[data-notebook-redo]').click();
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '1',
    );
  });

  test('tool groups show short 14px labels above their buttons', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);
    if (testInfo.project.name === 'phone') {
      // T-NEW25b: phones show one row of tool buttons and only the choices
      // the picked tool needs, each with its spoken name.
      const tabs = page.locator('[data-notebook-tools] .notebook__tab');
      await expect(tabs).toHaveCount(6);
      await expect(tabs.nth(0)).toHaveAttribute('aria-label', copy.notebook.brushSketch);
      await expect(tabs.nth(1)).toHaveAttribute('aria-label', copy.notebook.brush);
      await expect(tabs.nth(2)).toHaveAttribute('aria-label', copy.notebook.fillBucket);
      await expect(tabs.nth(3)).toHaveAttribute('aria-label', copy.notebook.eraser);
      await expect(tabs.nth(4)).toHaveAttribute('aria-label', copy.notebook.groupStamps);
      await expect(tabs.nth(5)).toHaveAttribute('aria-label', copy.notebook.groupPaper);
      await expect(tabs.nth(1)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.notebook__label')).toHaveCount(0);
      await expect(page.locator('[data-notebook-colors]')).toBeVisible();
      await expect(page.locator('[data-notebook-brushes]')).toHaveCount(0);
      await expect(page.locator('[data-notebook-papers]')).toHaveCount(0);
      await expect(page.locator('[data-notebook-size-toggle]')).toBeVisible();
      await page.locator('[data-notebook-size-toggle]').click();
      await expect(page.locator('[data-notebook-brushes]')).toBeVisible();
      await page.locator('[data-notebook-tool="paper"]').click();
      await expect(page.locator('[data-notebook-papers]')).toBeVisible();
      await expect(page.locator('[data-notebook-colors]')).toHaveCount(0);
      return;
    }

    const groups = [
      { label: copy.notebook.groupColor, target: '[data-notebook-colors]' },
      { label: copy.notebook.groupSize, target: '[data-notebook-brushes]' },
      {
        label: copy.notebook.groupTools,
        target: '[data-notebook-tool-group]',
      },
      { label: copy.notebook.groupPaper, target: '[data-notebook-papers]' },
      {
        label: copy.notebook.groupStamps,
        target: '[data-notebook-stamps-group]',
      },
    ];
    const labels = page
      .locator('[data-notebook-tools]')
      .locator('.notebook__label');
    await expect(labels).toHaveCount(groups.length);

    const labelYs: number[] = [];
    for (const [index, group] of groups.entries()) {
      const label = labels.nth(index);
      await expect(label).toHaveText(group.label);
      const fontSize = await label.evaluate(
        (node) => getComputedStyle(node).fontSize,
      );
      expect(fontSize).toBe('14px');

      const labelBox = await label.boundingBox();
      const firstButton = await page
        .locator(`${group.target} button`)
        .first()
        .boundingBox();
      expect(labelBox).not.toBeNull();
      expect(firstButton).not.toBeNull();
      // The label sits right above its own buttons, flush with their left edge.
      expect(labelBox!.y + labelBox!.height).toBeLessThanOrEqual(
        firstButton!.y,
      );
      expect(Math.abs(labelBox!.x - firstButton!.x)).toBeLessThanOrEqual(1);
      labelYs.push(labelBox!.y);
    }

    const mainYs = labelYs.slice(0, 4);
    expect(mainYs).toEqual([...mainYs].sort((a, b) => a - b));
    expect(labelYs[4]).toBe(labelYs[2]);
  });

  test('phone stacks tools under the canvas and tablet keeps the rail on the left', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);

    const canvasBox = await page.locator('[data-notebook-canvas]').boundingBox();
    const toolsBox = await page.locator('[data-notebook-tools]').boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(toolsBox).not.toBeNull();
    const c = canvasBox!;
    const t = toolsBox!;

    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();

    if (testInfo.project.name === 'phone') {
      const v = viewport!;
      // T-NEW25a: canvas spans the content width with the tools below it.
      expect(c.width).toBeGreaterThanOrEqual(300);
      expect(c.height).toBeGreaterThanOrEqual(200);
      expect(t.y).toBeGreaterThanOrEqual(c.y + c.height);
      expect(c.height).toBeLessThanOrEqual(v.height * 0.58);
      expect(t.height).toBeLessThanOrEqual(460);
      // Undo, Redo, My saves and New page share one top row; Fact card sits
      // in the dark tool box under the tools.
      const action = (selector: string) =>
        page
          .locator(selector)
          .evaluate((node) => {
            const rect = node.getBoundingClientRect();
            return { top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
          });
      const [undo, redo, entries, newPage, card] = await Promise.all([
        action('[data-notebook-undo]'),
        action('[data-notebook-redo]'),
        action('[data-notebook-entries]'),
        action('[data-notebook-new]'),
        action('[data-notebook-card-open]'),
      ]);
      expect(undo.top).toBe(redo.top);
      expect(redo.top).toBe(entries.top);
      expect(entries.top).toBe(newPage.top);
      expect(card.top).toBeGreaterThan(undo.top);
      expect(card.top).toBeGreaterThanOrEqual(t.y + t.height);
    } else {
      // Tablet: tools sit in a left rail, canvas fills the rest.
      expect(t.x + t.width).toBeLessThanOrEqual(c.x + 1);
      expect(c.width).toBeGreaterThan(500);
      expect(c.height).toBeGreaterThanOrEqual(420);
      // The canvas reaches near the bottom of the screen and the status line
      // stays above the system bar.
      const v = viewport!;
      const canvasBottom = c.y + c.height;
      expect(canvasBottom).toBeLessThanOrEqual(v.height);
      expect(v.height - canvasBottom).toBeLessThanOrEqual(80);
      const statusBox = await page
        .locator('[data-notebook-status]')
        .boundingBox();
      expect(statusBox).not.toBeNull();
      expect(statusBox!.y + statusBox!.height).toBeLessThanOrEqual(
        v.height - 20,
      );
      // All four paper tiles share one row so no swatch wraps alone.
      const paperYs = await page
        .locator('[data-notebook-paper-swatch]')
        .evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().y)),
        );
      expect(paperYs).toHaveLength(4);
      expect(new Set(paperYs).size).toBe(1);
    }

    expect(c.x + c.width).toBeLessThanOrEqual(viewport!.width);
  });

  test('action labels stay on one line, colors never sit alone and Saved stays in view (T-POLISH18/T-POLISH21)', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);

    const actionLines = () =>
      page.locator('.notebook__action span').evaluateAll((nodes) =>
        nodes.map((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getClientRects().length;
        }),
      );
    const colorRows = () =>
      page.locator('[data-notebook-colors] button').evaluateAll((nodes) => {
        const rows: number[] = [];
        let lastY: number | null = null;
        for (const node of nodes) {
          const y = Math.round(node.getBoundingClientRect().y);
          if (y !== lastY) {
            rows.push(1);
            lastY = y;
          } else {
            rows[rows.length - 1] += 1;
          }
        }
        return rows;
      });
    const savedCentered = async () => {
      const status = await page
        .locator('[data-notebook-status]')
        .boundingBox();
      const canvas = await page
        .locator('[data-notebook-canvas]')
        .boundingBox();
      expect(status).not.toBeNull();
      expect(canvas).not.toBeNull();
      return Math.abs(
        status!.x +
          status!.width / 2 -
          (canvas!.x + canvas!.width / 2),
      );
    };
    const savedAboveTools = () =>
      page.evaluate(() => {
        const box = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect();
        const status = box('[data-notebook-status]');
        const canvas = box('[data-notebook-canvas]');
        const tools = box('[data-notebook-tools]');
        const tabbar = box('.tabbar');
        return {
          statusTop: status.top,
          statusBottom: status.bottom,
          statusRight: status.right,
          canvasBottom: canvas.bottom,
          toolsTop: tools.top,
          toolsRight: tools.right,
          tabbarTop: tabbar.top,
        };
      });
    const expectSavedAboveTools = async (labelText: string) => {
      const placement = await savedAboveTools();
      expect(placement.statusTop, labelText).toBeGreaterThanOrEqual(
        placement.canvasBottom - 0.5,
      );
      expect(placement.statusBottom, labelText).toBeLessThanOrEqual(
        placement.toolsTop + 0.5,
      );
      expect(
        Math.abs(placement.statusRight - (placement.toolsRight - 8)),
        labelText,
      ).toBeLessThanOrEqual(1);
      expect(placement.statusBottom, labelText).toBeLessThanOrEqual(
        placement.tabbarTop + 0.5,
      );
    };

    expect((await actionLines()).every((count) => count === 1)).toBe(true);

    if (testInfo.project.name === 'phone') {
      // T-NEW25a: 390px shows all eight colors in one swipeable row and Saved
      // sits above the dark tool box.
      expect(await colorRows()).toEqual([8]);
      await expectSavedAboveTools('390x844');

      // 360px keeps the same one-row swipeable strip.
      await page.setViewportSize({ width: 360, height: 740 });
      expect(await colorRows()).toEqual([8]);
      expect((await actionLines()).every((count) => count === 1)).toBe(true);
      await expectSavedAboveTools('360x740');
    } else {
      // Tablet centers the Saved line under the canvas and shows the eight
      // colors as two even rows of four.
      expect(await savedCentered()).toBeLessThanOrEqual(2);
      expect(await colorRows()).toEqual([4, 4]);
    }

    const rows = await colorRows();
    expect(rows.reduce((sum, count) => sum + count, 0)).toBe(8);
    expect(rows.every((count) => count > 1)).toBe(true);
  });

  test('Undo + Redo + New page sit above the page and phone tools clear the bottom bar (T-FIX60)', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);

    if (testInfo.project.name !== 'phone') {
      // Tablet keeps the left tool rail with Undo, Redo and New page inside it.
      const canvasBox = await page
        .locator('[data-notebook-canvas]')
        .boundingBox();
      const undoBox = await page.locator('[data-notebook-undo]').boundingBox();
      const toolsBox = await page.locator('[data-notebook-tools]').boundingBox();
      expect(canvasBox).not.toBeNull();
      expect(undoBox).not.toBeNull();
      expect(toolsBox).not.toBeNull();
      expect(undoBox!.x + undoBox!.width).toBeLessThanOrEqual(canvasBox!.x);
      expect(toolsBox!.x + toolsBox!.width).toBeLessThanOrEqual(canvasBox!.x);
      return;
    }

    const viewports = [
      { width: 360, height: 740 },
      { width: 390, height: 844 },
      { width: 412, height: 915 },
    ];

    for (const viewport of viewports) {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await expect(page.locator('[data-notebook]')).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));

      const box = (selector: string) =>
        page.locator(selector).evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return {
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
            right: rect.right,
            width: rect.width,
            height: rect.height,
          };
        });

      const [
        scrollY,
        tabbar,
        undo,
        redo,
        newPage,
        entries,
        canvas,
        tabs,
        colors,
        sizeBtn,
        cardAction,
        status,
      ] = await Promise.all([
          page.evaluate(() => window.scrollY),
          box('.tabbar'),
          box('[data-notebook-undo]'),
          box('[data-notebook-redo]'),
          box('[data-notebook-new]'),
          box('[data-notebook-entries]'),
          box('[data-notebook-canvas]'),
          box('.notebook__tabs'),
          box('[data-notebook-colors]'),
          box('[data-notebook-size-toggle]'),
          box('[data-notebook-card-open]'),
          box('[data-notebook-status]'),
        ]);

      // No scrolling was needed to see the required controls.
      expect(scrollY).toBe(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollHeight - window.innerHeight,
        ),
      ).toBeLessThanOrEqual(1);
      const barTop = tabbar.top;

      // T-NEW25a: Undo, Redo, My saves and New page share one row above the page.
      expect(undo.top).toBe(newPage.top);
      expect(redo.top).toBe(newPage.top);
      expect(entries.top).toBe(newPage.top);
      for (const button of [undo, redo, newPage, entries]) {
        expect(button.width).toBeGreaterThanOrEqual(56);
        expect(button.height).toBeGreaterThanOrEqual(56);
        expect(button.top).toBeGreaterThanOrEqual(0);
        expect(button.bottom).toBeLessThanOrEqual(barTop);
      }
      expect(canvas.top).toBeGreaterThanOrEqual(undo.bottom);
      expect(canvas.top - undo.bottom).toBeLessThanOrEqual(16);

      // The page, the status line, the dark tool box (tool tabs and the
      // picked tool's choices) and Fact card all clear the bottom bar.
      expect(canvas.height).toBeGreaterThanOrEqual(40);
      expect(canvas.bottom).toBeLessThanOrEqual(barTop);
      expect(status.top).toBeGreaterThanOrEqual(canvas.bottom - 0.5);
      expect(status.bottom).toBeLessThanOrEqual(tabs.top + 0.5);
      expect(status.bottom).toBeLessThanOrEqual(barTop);
      expect(tabs.width).toBeGreaterThanOrEqual(336);
      expect(tabs.bottom).toBeLessThanOrEqual(barTop);
      expect(colors.top).toBeGreaterThanOrEqual(tabs.bottom);
      expect(colors.bottom).toBeLessThanOrEqual(barTop);
      expect(sizeBtn.width).toBeGreaterThanOrEqual(56);
      expect(sizeBtn.height).toBeGreaterThanOrEqual(56);
      expect(sizeBtn.bottom).toBeLessThanOrEqual(barTop);
      expect(cardAction.top).toBeGreaterThanOrEqual(colors.bottom);
      expect(cardAction.bottom).toBeLessThanOrEqual(barTop);
      expect(cardAction.width).toBeGreaterThanOrEqual(viewport.width - 64);
    }
  });

  test('phone colors and 375px tools fit without clipping or overflow (T-FIX65)', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);

    if (testInfo.project.name !== 'phone') {
      const tablet = await page.evaluate(() => {
        const row = document.querySelector('[data-notebook-colors]')!;
        const style = getComputedStyle(row);
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          overflowX: style.overflowX,
          columns: style.gridTemplateColumns.split(' ').filter(Boolean).length,
        };
      });
      expect(tablet.overflow).toBeLessThanOrEqual(1);
      expect(tablet.overflowX).toBe('visible');
      expect(tablet.columns).toBe(4);
      return;
    }

    const waitFrames = () =>
      page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );

    for (const viewport of [
      { width: 360, height: 740 },
      { width: 375, height: 700 },
      { width: 383, height: 716 },
      { width: 390, height: 844 },
      { width: 412, height: 780 },
    ]) {
      const label = `${viewport.width}x${viewport.height}`;
      await page.setViewportSize(viewport);
      await page.evaluate(() => window.scrollTo(0, 0));
      await waitFrames();

      const layout = await page.evaluate(() => {
        const rect = (selector: string) => {
          const box = document.querySelector(selector)!.getBoundingClientRect();
          return {
            left: box.left,
            right: box.right,
            top: box.top,
            bottom: box.bottom,
            width: box.width,
            height: box.height,
          };
        };
        const tabBoxes = [...document.querySelectorAll('.notebook__tab')].map(
          (node) => node.getBoundingClientRect(),
        );
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          tabCount: tabBoxes.length,
          tabRows: new Set(tabBoxes.map((box) => Math.round(box.top))).size,
          tabLeft: Math.min(...tabBoxes.map((box) => box.left)),
          tabRight: Math.max(...tabBoxes.map((box) => box.right)),
          tabWidths: tabBoxes.map((box) => box.width),
          choices: rect('.notebook__choices'),
          colors: rect('[data-notebook-colors]'),
          sizeBtn: rect('[data-notebook-size-toggle]'),
          card: rect('[data-notebook-card-open]'),
          tabbar: rect('.tabbar'),
        };
      });

      // Nothing spills sideways and all six tool buttons share one row.
      expect(layout.overflow, label).toBeLessThanOrEqual(1);
      expect(layout.tabCount, label).toBe(6);
      expect(layout.tabRows, label).toBe(1);
      expect(layout.tabLeft, label).toBeGreaterThanOrEqual(0);
      expect(layout.tabRight, label).toBeLessThanOrEqual(viewport.width);
      for (const width of layout.tabWidths) {
        expect(width, label).toBeGreaterThanOrEqual(56);
      }
      expect(layout.sizeBtn.width, label).toBeGreaterThanOrEqual(56);
      expect(layout.sizeBtn.height, label).toBeGreaterThanOrEqual(56);
      expect(layout.sizeBtn.right, label).toBeLessThanOrEqual(viewport.width);
      expect(layout.sizeBtn.left, label).toBeGreaterThanOrEqual(
        layout.colors.right - 1,
      );
      expect(layout.card.bottom, label).toBeLessThanOrEqual(layout.tabbar.top);
      expect(layout.choices.right, label).toBeLessThanOrEqual(viewport.width);

      // Every color swatch keeps its full ring inside the row box as the row
      // scrolls to it.
      await page
        .locator('[data-notebook-colors]')
        .evaluate((row) => {
          row.scrollLeft = 0;
        });
      const colorIds = await page
        .locator('[data-notebook-color]')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-notebook-color')!),
        );
      expect(colorIds, label).toHaveLength(8);
      for (const id of colorIds) {
        const swatch = page.locator(`[data-notebook-color="${id}"]`);
        await swatch.evaluate((node) => (node as HTMLElement).click());
        await expect(swatch).toHaveAttribute('aria-pressed', 'true');
        await waitFrames();
        const room = await page.evaluate((colorId) => {
          const row = document
            .querySelector('[data-notebook-colors]')!
            .getBoundingClientRect();
          const button = document
            .querySelector(`[data-notebook-color="${colorId}"]`)!
            .getBoundingClientRect();
          return {
            left: button.left - row.left,
            right: row.right - button.right,
          };
        }, id);
        expect(room.left, `${label} ${id}`).toBeGreaterThanOrEqual(0);
        expect(room.right, `${label} ${id}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  test('an old saved drawing still opens in its own shape (T-FIX60)', async ({
    page,
  }) => {
    // Old phone pages were tall (600x800), unlike the shorter new page.
    const tallThumb =
      'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800">' +
          '<rect width="600" height="800" fill="#fffdf7"/>' +
          '<path d="M60 60 L540 740" stroke="#c81d3a" stroke-width="18"/>' +
          '</svg>',
      );
    await openEntriesWithPages(page, [
      { id: 'page-old-shape', createdAt: 3000, thumbnail: tallThumb },
    ]);

    const thumb = page.locator(
      '[data-entry-drawing-thumb="page-old-shape"]',
    );
    await expect(thumb).toBeVisible();
    await expect(thumb).toHaveCSS('object-fit', 'contain');

    await page.locator('[data-entry-drawing-open="page-old-shape"]').click();
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();
    const image = viewer.locator('[data-notebook-drawing-image]');
    await expect(image).toBeVisible();
    await expect(image).toHaveCSS('object-fit', 'contain');

    const shape = await image.evaluate((node) => {
      const img = node as HTMLImageElement;
      const style = getComputedStyle(img);
      const rect = img.getBoundingClientRect();
      return {
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        width: rect.width,
        height: rect.height,
        aspectRatio: style.aspectRatio,
      };
    });
    expect(shape.naturalWidth).toBe(600);
    expect(shape.naturalHeight).toBe(800);
    // The viewer never forces the new page shape or crops the old drawing.
    expect(shape.aspectRatio).toBe('auto');
    expect(shape.width).toBeGreaterThan(0);
    expect(shape.height).toBeGreaterThan(0);

    // Back closes only the drawing preview.
    await page.goBack();
    await expect(viewer).toHaveCount(0);
    await expect(
      page.getByRole('dialog', { name: copy.notebook.entriesTitle }),
    ).toBeVisible();
  });

  test('tab uses a short one-line label with the full name, and action icons match', async ({
    page,
  }, testInfo) => {
    await seedNotebookKidMode(page);
    await page.goto('/');

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const notebookTab = nav.getByRole('button', {
      name: copy.tabs.notebook.label,
    });
    await expect(notebookTab).toBeVisible();
    await expect(notebookTab.locator('.tabbar__label')).toHaveText(
      copy.tabs.notebook.shortLabel,
    );

    // Every tab label stays on one line on phone and tablet.
    const lineCounts = await nav.locator('.tabbar__label').evaluateAll((nodes) =>
      nodes.map((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getClientRects().length;
      }),
    );
    expect(lineCounts.length).toBeGreaterThan(0);
    for (const count of lineCounts) expect(count).toBe(1);

    await notebookTab.click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    const icons = page.locator('.notebook__action svg');
    await expect(icons).toHaveCount(5);
    const roundIcons = page.locator(
      '[data-notebook-undo] svg, [data-notebook-redo] svg, [data-notebook-new] svg',
    );
    const otherIcons = page.locator(
      '[data-notebook-entries] svg, [data-notebook-card-open] svg',
    );
    // T-NEW25a: on phones the three round buttons use the larger icon token,
    // while My saves and Fact card keep the smaller one. Tablets keep all 22.
    for (const icon of await roundIcons.all()) {
      const box = await icon.boundingBox();
      expect(box).not.toBeNull();
      const expected = testInfo.project.name === 'phone' ? 26 : 22;
      expect(Math.round(box!.width)).toBe(expected);
      expect(Math.round(box!.height)).toBe(expected);
    }
    for (const icon of await otherIcons.all()) {
      const box = await icon.boundingBox();
      expect(box).not.toBeNull();
      expect(Math.round(box!.width)).toBe(22);
      expect(Math.round(box!.height)).toBe(22);
    }
  });

  test('fill bucket floods the paper and remembers it after reload', async ({
    page,
  }) => {
    await openNotebook(page);

    const board = page.locator('[data-notebook-board]');
    const fill = page.locator('[data-notebook-fill]');
    const red = page.locator('[data-notebook-color="red"]');

    await fill.click();
    await expect(fill).toHaveAttribute('aria-pressed', 'true');

    // Picking a color keeps the bucket ready for the next tap.
    await red.click();
    await expect(red).toHaveAttribute('aria-pressed', 'true');
    await expect(fill).toHaveAttribute('aria-pressed', 'true');

    const canvas = page.locator('[data-notebook-canvas]');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    const b = box!;
    await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);

    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect
      .poll(async () => isRedInk(await pixelAt(page, 0.8, 0.2)))
      .toBe(true);
    await waitForSaved(page);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect
      .poll(async () => isRedInk(await pixelAt(page, 0.8, 0.2)))
      .toBe(true);
  });

  test('fill bucket fills inside a drawn shape and stops at the line', async ({
    page,
  }) => {
    await openNotebook(page);

    const canvas = page.locator('[data-notebook-canvas]');
    const board = page.locator('[data-notebook-board]');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    const b = box!;
    const at = (nx: number, ny: number) => ({
      x: b.x + b.width * nx,
      y: b.y + b.height * ny,
    });

    // Draw one closed rectangle with the default medium brush.
    const corners = [
      at(0.3, 0.3),
      at(0.7, 0.3),
      at(0.7, 0.7),
      at(0.3, 0.7),
      at(0.3, 0.3),
    ];
    await page.mouse.move(corners[0].x, corners[0].y);
    await page.mouse.down();
    for (const corner of corners.slice(1)) {
      await page.mouse.move(corner.x, corner.y, { steps: 8 });
    }
    await page.mouse.up();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');

    // Fill inside the closed shape with orange and check it stops at the line.
    await page.locator('[data-notebook-fill]').click();
    await pickNotebookColor(page, 'orange');
    await canvas.scrollIntoViewIfNeeded();
    const fillBox = await canvas.boundingBox();
    expect(fillBox).not.toBeNull();
    await page.mouse.click(
      fillBox!.x + fillBox!.width * 0.5,
      fillBox!.y + fillBox!.height * 0.5,
    );

    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect
      .poll(async () => isOrangeInk(await pixelAt(page, 0.5, 0.5)))
      .toBe(true);
    await expect
      .poll(async () => isCreamPaper(await pixelAt(page, 0.1, 0.1)))
      .toBe(true);
    await expect
      .poll(async () => isCharcoalInk(await pixelAt(page, 0.3, 0.5)))
      .toBe(true);
  });

  test('drawing after four fills draws only the new line (T-FIX42)', async ({
    page,
  }) => {
    await openNotebook(page);

    const canvas = page.locator('[data-notebook-canvas]');
    const board = page.locator('[data-notebook-board]');
    await expect(canvas).toHaveAttribute('data-notebook-paints', '1');

    // Four whole-page fills: each one is a new stroke, so each draws on top.
    const fillColors = ['red', 'blue', 'green', 'orange'];
    await page.locator('[data-notebook-fill]').click();
    for (let index = 0; index < fillColors.length; index += 1) {
      await pickNotebookColor(page, fillColors[index]);
      await canvas.scrollIntoViewIfNeeded();
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      await page.mouse.click(
        box!.x + box!.width * (0.25 + index * 0.15),
        box!.y + box!.height * 0.5,
      );
      await expect(board).toHaveAttribute(
        'data-notebook-strokes',
        String(index + 1),
      );
    }
    await expect(canvas).toHaveAttribute('data-notebook-fills', '4');
    await expect(canvas).toHaveAttribute('data-notebook-paints', '1');
    await expect
      .poll(async () => isOrangeInk(await pixelAt(page, 0.8, 0.2)))
      .toBe(true);

    // A new line on top of the fills must not repaint the page or rerun fills.
    await pickNotebookBrush(page, 'thick');
    await pickNotebookColor(page, 'charcoal');
    await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '5');
    await expect(canvas).toHaveAttribute('data-notebook-paints', '1');
    await expect(canvas).toHaveAttribute('data-notebook-fills', '4');
    await expect
      .poll(async () => isCharcoalInk(await strokePixel(page)))
      .toBe(true);

    // Undo still replays the page and removes only the last stroke.
    await page.locator('[data-notebook-undo]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '4');
    await expect(canvas).toHaveAttribute('data-notebook-paints', '2');
    await expect(canvas).toHaveAttribute('data-notebook-fills', '8');
    await expect
      .poll(async () => isOrangeInk(await strokePixel(page)))
      .toBe(true);
  });

  test('a resize repaints the same filled picture (T-FIX42)', async ({
    page,
  }) => {
    await openNotebook(page);

    const canvas = page.locator('[data-notebook-canvas]');
    const board = page.locator('[data-notebook-board]');
    await expect(canvas).toHaveAttribute('data-notebook-paints', '1');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    const b = box!;
    const at = (nx: number, ny: number) => ({
      x: b.x + b.width * nx,
      y: b.y + b.height * ny,
    });

    // Draw a closed rectangle, then fill inside it with orange.
    const corners = [
      at(0.3, 0.3),
      at(0.7, 0.3),
      at(0.7, 0.7),
      at(0.3, 0.7),
      at(0.3, 0.3),
    ];
    await page.mouse.move(corners[0].x, corners[0].y);
    await page.mouse.down();
    for (const corner of corners.slice(1)) {
      await page.mouse.move(corner.x, corner.y, { steps: 8 });
    }
    await page.mouse.up();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');

    await page.locator('[data-notebook-fill]').click();
    await pickNotebookColor(page, 'orange');
    await canvas.scrollIntoViewIfNeeded();
    const fillBox = await canvas.boundingBox();
    expect(fillBox).not.toBeNull();
    await page.mouse.click(
      fillBox!.x + fillBox!.width * 0.5,
      fillBox!.y + fillBox!.height * 0.5,
    );
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect(canvas).toHaveAttribute('data-notebook-paints', '1');
    await expect(canvas).toHaveAttribute('data-notebook-fills', '1');
    await expect
      .poll(async () => isOrangeInk(await pixelAt(page, 0.5, 0.5)))
      .toBe(true);
    await expect
      .poll(async () => isCreamPaper(await pixelAt(page, 0.1, 0.1)))
      .toBe(true);

    // Resizing the window replays every stroke and keeps the same picture.
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    await page.setViewportSize({
      width: viewport!.width - 24,
      height: viewport!.height - 32,
    });
    await expect
      .poll(async () => canvas.getAttribute('data-notebook-paints'))
      .not.toBe('1');
    await expect
      .poll(async () => Number(await canvas.getAttribute('data-notebook-fills')))
      .toBeGreaterThanOrEqual(2);
    await expect
      .poll(async () => isOrangeInk(await pixelAt(page, 0.5, 0.5)))
      .toBe(true);
    await expect
      .poll(async () => isCreamPaper(await pixelAt(page, 0.1, 0.1)))
      .toBe(true);
    await expect
      .poll(async () => isCharcoalInk(await pixelAt(page, 0.3, 0.5)))
      .toBe(true);
  });

  test('a stamp on the saved page shows after reload', async ({ page }) => {
    await openNotebookWithDraft(page, { strokes: [CHEETAH_STAMP] });
    const board = page.locator('[data-notebook-board]');

    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await waitForStampAt(page, 0.5, 0.5);
    const before = await canvasSignature(page);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await waitForStampAt(page, 0.5, 0.5);
    expect(await canvasSignature(page)).toBe(before);
  });

  test('an old page without stamps opens the same', async ({ page }) => {
    await openNotebookWithDraft(page, {
      strokes: [
        {
          color: '#2b2118',
          width: 11,
          erase: false,
          points: [
            { x: 0.3, y: 0.3 },
            { x: 0.6, y: 0.55 },
          ],
        },
      ],
    });
    const board = page.locator('[data-notebook-board]');
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect.poll(() => strokePixel(page)).not.toEqual([255, 253, 247, 255]);
    const before = await canvasSignature(page);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect.poll(() => canvasSignature(page)).toBe(before);
  });

  test('T-INK1: an old saved stroke without smooth draws the same straight pixels', async ({
    page,
  }) => {
    const oldStroke = {
      color: '#2b2118',
      width: 11,
      erase: false,
      points: [
        { x: 0.2, y: 0.2 },
        { x: 0.5, y: 0.8 },
        { x: 0.8, y: 0.2 },
      ],
    };
    await openNotebookWithDraft(page, { strokes: [oldStroke] });
    const board = page.locator('[data-notebook-board]');
    const canvas = page.locator('[data-notebook-canvas]');
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect(canvas).toHaveAttribute('data-notebook-paints', '1');

    const matchesLegacy = await canvas.evaluate((node, stroke) => {
      const source = node as HTMLCanvasElement;
      const ctx = source.getContext('2d');
      if (!ctx) return false;
      const rect = source.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
      const reference = document.createElement('canvas');
      reference.width = source.width;
      reference.height = source.height;
      const ref = reference.getContext('2d');
      if (!ref) return false;
      ref.setTransform(ratio, 0, 0, ratio, 0, 0);
      ref.fillStyle = '#fffdf7';
      ref.fillRect(0, 0, width, height);
      ref.strokeStyle = stroke.color;
      ref.fillStyle = stroke.color;
      ref.lineWidth = stroke.width;
      ref.lineCap = 'round';
      ref.lineJoin = 'round';
      const points = stroke.points.map((point) => ({
        x: point.x * width,
        y: point.y * height,
      }));
      ref.beginPath();
      ref.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i += 1) {
        ref.lineTo(points[i].x, points[i].y);
      }
      ref.stroke();
      const actual = ctx.getImageData(0, 0, source.width, source.height);
      const expected = ref.getImageData(0, 0, source.width, source.height);
      if (actual.data.length !== expected.data.length) return false;
      for (let i = 0; i < actual.data.length; i += 1) {
        if (actual.data[i] !== expected.data[i]) return false;
      }
      return true;
    }, oldStroke);
    expect(matchesLegacy).toBe(true);

    // Saving an old page never adds the new field to an old stroke.
    await pickNotebookPaper(page, 'sand');
    await waitForSaved(page);
    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null'),
    );
    expect('smooth' in stored.strokes[0]).toBe(false);
  });

  test('a palm or second finger never joins, cuts or loses the line being drawn', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-strokes]');
    const savedDraft = () =>
      page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null'),
      );
    const touch = (type: string, x: number, y: number, id: number) =>
      page.locator('[data-notebook-canvas]').evaluate(
        (node, event) => {
          const box = node.getBoundingClientRect();
          node.dispatchEvent(
            new PointerEvent(event.type, {
              bubbles: true,
              pointerId: event.id,
              pointerType: 'touch',
              isPrimary: event.id !== 2,
              clientX: box.left + box.width * event.x,
              clientY: box.top + box.height * event.y,
            }),
          );
        },
        { type, x, y, id },
      );
    await touch('pointerdown', 0.1, 0.2, 1);
    await touch('pointermove', 0.3, 0.2, 1);
    await touch('pointerdown', 0.9, 0.9, 2);
    await touch('pointermove', 0.8, 0.9, 2);
    await touch('pointermove', 0.6, 0.2, 1);
    await touch('pointerup', 0.8, 0.9, 2);
    await touch('pointermove', 0.7, 0.2, 1);
    await touch('pointerup', 0.7, 0.2, 1);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect.poll(async () => (await savedDraft())?.strokes[0]?.points.length).toBe(4);
    const draft = await savedDraft();
    expect(draft.strokes[0].points.every((point: { y: number }) => point.y < 0.25)).toBe(true);
    expect(isCreamPaper(await pixelAt(page, 0.8, 0.9))).toBe(true);

    // A lift that never arrives keeps that line, and the next touch draws.
    await touch('pointerdown', 0.1, 0.5, 3);
    await touch('pointermove', 0.7, 0.5, 3);
    await touch('pointerdown', 0.4, 0.3, 4);
    await touch('pointermove', 0.4, 0.8, 4);
    await touch('pointerup', 0.4, 0.8, 4);
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    const drawn = await canvasSignature(page);
    expect(isCreamPaper(await pixelAt(page, 0.2, 0.5))).toBe(false);
    await waitForSaved(page);
    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    await expect.poll(() => canvasSignature(page)).toBe(drawn);
  });

  test('T-INK1: a closed circle with few points fills only inside after reload', async ({
    page,
  }) => {
    await openNotebook(page);
    const canvas = page.locator('[data-notebook-canvas]');
    const board = page.locator('[data-notebook-board]');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    const b = box!;
    const rx = 0.22;
    const ry = (rx * b.width) / b.height;
    const points = Array.from({ length: 8 }, (_, index) => {
      const angle = (Math.PI * 2 * index) / 8;
      return {
        x: 0.5 + Math.cos(angle) * rx,
        y: 0.5 + Math.sin(angle) * ry,
      };
    });
    points.push(points[0]);

    const pointerAt = (point: { x: number; y: number }) => ({
      bubbles: true,
      clientX: b.x + b.width * point.x,
      clientY: b.y + b.height * point.y,
      pointerId: 7,
      pointerType: 'mouse',
      button: 0,
    });
    await page.evaluate((events) => {
      const node = document.querySelector(
        '[data-notebook-canvas]',
      ) as HTMLCanvasElement | null;
      if (!node) return;
      node.dispatchEvent(new PointerEvent('pointerdown', events[0]));
      for (const event of events.slice(1)) {
        node.dispatchEvent(new PointerEvent('pointermove', event));
      }
    }, points.map(pointerAt));
    // Keep the live line, to compare it with the saved one after the lift.
    await canvas.evaluate((node) => {
      const live = node as HTMLCanvasElement;
      const { data } = live
        .getContext('2d')!
        .getImageData(0, 0, live.width, live.height);
      (window as unknown as { liveInk: Uint8ClampedArray }).liveInk = data;
    });
    await page.evaluate((event) => {
      const node = document.querySelector(
        '[data-notebook-canvas]',
      ) as HTMLCanvasElement | null;
      node?.dispatchEvent(new PointerEvent('pointerup', event));
    }, pointerAt(points[points.length - 1]));
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    // Nothing may move on lift: a pixel can differ only on the soft edge of the
    // line, where ink and paper are both within one pixel.
    const moved = await canvas.evaluate((node) => {
      const saved = node as HTMLCanvasElement;
      const { width, height } = saved;
      const { data } = saved.getContext('2d')!.getImageData(0, 0, width, height);
      const live = (window as unknown as { liveInk: Uint8ClampedArray }).liveInk;
      if (live.length !== data.length) return -1;
      let count = 0;
      for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
          const at = (y * width + x) * 4;
          if (Math.abs(data[at] - live[at]) < 3) continue;
          let low = 255;
          let high = 0;
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const near = data[at + (dy * width + dx) * 4];
              low = Math.min(low, near);
              high = Math.max(high, near);
            }
          }
          if (high - low < 100) count += 1;
        }
      }
      return count;
    });
    expect(moved).toBe(0);
    await waitForSaved(page);
    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null'),
    );
    expect(stored.strokes[0].smooth).toBe(true);

    await page.locator('[data-notebook-fill]').click();
    await pickNotebookColor(page, 'orange');
    await canvas.scrollIntoViewIfNeeded();
    const fillBox = await canvas.boundingBox();
    expect(fillBox).not.toBeNull();
    await page.mouse.click(
      fillBox!.x + fillBox!.width * 0.5,
      fillBox!.y + fillBox!.height * 0.5,
    );
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect
      .poll(async () => isOrangeInk(await pixelAt(page, 0.5, 0.5)))
      .toBe(true);
    await expect
      .poll(async () => isCreamPaper(await pixelAt(page, 0.1, 0.1)))
      .toBe(true);
    await waitForSaved(page);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect
      .poll(async () => isOrangeInk(await pixelAt(page, 0.5, 0.5)))
      .toBe(true);
    await expect
      .poll(async () => isCreamPaper(await pixelAt(page, 0.1, 0.1)))
      .toBe(true);
  });

  test('T-INK1: smooth stays on strokes after save, reload, Undo, Redo, Keep drawing and safe copy', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    const undo = page.locator('[data-notebook-undo]');
    const redo = page.locator('[data-notebook-redo]');
    const readDraft = () =>
      page.evaluate(() =>
        JSON.parse(
          window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null',
        ),
      );

    await drawStroke(page);
    await waitForSaved(page);
    expect((await readDraft()).strokes[0].smooth).toBe(true);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');

    await drawStroke(page);
    await waitForSaved(page);
    let draft = await readDraft();
    expect(draft.strokes).toHaveLength(2);
    expect(draft.strokes.every((item: { smooth?: boolean }) => item.smooth === true)).toBe(true);

    await undo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await expect.poll(() => strokePixel(page)).not.toEqual([255, 253, 247, 255]);
    await waitForSaved(page);
    draft = await readDraft();
    expect(draft.strokes).toHaveLength(1);
    expect(draft.strokes[0].smooth).toBe(true);

    await redo.click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await waitForSaved(page);
    draft = await readDraft();
    expect(draft.strokes).toHaveLength(2);
    expect(draft.strokes.every((item: { smooth?: boolean }) => item.smooth === true)).toBe(true);

    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    const savedSmooth = await page.evaluate(
      () =>
        new Promise<boolean>((resolve, reject) => {
          const request = indexedDB.open('wonderbook-notebook', 1);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const all = db.transaction('pages', 'readonly').objectStore('pages').getAll();
            all.onsuccess = () => {
              const rows = Array.isArray(all.result) ? all.result : [];
              resolve(
                rows.length > 0 &&
                  rows.every((row: { strokes?: Array<{ smooth?: boolean }> }) =>
                    (row.strokes ?? []).every((item) => item.smooth === true),
                  ),
              );
            };
            all.onerror = () => reject(all.error);
          };
        }),
    );
    expect(savedSmooth).toBe(true);

    await page.locator('[data-notebook-entries]').click();
    await page.locator('[data-entry-drawing-open]').first().click();
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();
    await viewer.locator('[data-notebook-keep-drawing]').click();
    await expect(viewer).toHaveCount(0);
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    draft = await readDraft();
    expect(draft.strokes.every((item: { smooth?: boolean }) => item.smooth === true)).toBe(true);

    const safeCopy = await page.evaluate(async () => {
      const path = '/src/storage/notebookPages.ts';
      const api = (await import(/* @vite-ignore */ path)) as {
        normalizePage(value: unknown): {
          strokes: Array<{ smooth?: boolean }>;
        } | null;
      };
      const saved = api.normalizePage({
        id: 'page-t-ink1',
        createdAt: 1,
        paper: '#fffdf7',
        thumbnail: '',
        strokes: [
          {
            color: '#2b2118',
            width: 11,
            erase: false,
            smooth: true,
            points: [
              { x: 0.2, y: 0.2 },
              { x: 0.4, y: 0.5 },
            ],
          },
        ],
      });
      return saved?.strokes[0]?.smooth ?? null;
    });
    expect(safeCopy).toBe(true);
  });

  test('a bad stamp item is skipped and an unknown story stamp stays harmless', async ({
    page,
  }) => {
    await openNotebookWithDraft(page, {
      strokes: [
        {
          color: '#c81d3a',
          width: 9,
          erase: false,
          points: [
            { x: 0.15, y: 0.2 },
            { x: 0.85, y: 0.2 },
          ],
        },
        { stamp: 'cheetah', x: 1.5, y: 0.5, size: 'large' },
        { stamp: 'not-a-real-story', x: 0.5, y: 0.5, size: 'large' },
        {
          color: '#1d4ed8',
          width: 9,
          erase: false,
          points: [
            { x: 0.15, y: 0.8 },
            { x: 0.85, y: 0.8 },
          ],
        },
      ],
    });
    const board = page.locator('[data-notebook-board]');

    // The bad stamp is dropped, while the two lines and the unknown story stay.
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    await expect.poll(async () => isRedInk(await pixelAt(page, 0.5, 0.2))).toBe(
      true,
    );
    await expect.poll(async () => isBlueInk(await pixelAt(page, 0.5, 0.8))).toBe(
      true,
    );
    await expect.poll(async () => isCreamPaper(await pixelAt(page, 0.5, 0.5))).toBe(
      true,
    );

    // Saving another change writes only the clean items and keeps the unknown stamp.
    await pickNotebookPaper(page, 'sand');
    await waitForSaved(page);
    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null'),
    );
    expect(stored.strokes).toHaveLength(3);
    expect(stored.strokes.filter((item: object) => 'stamp' in item)).toEqual([
      { stamp: 'not-a-real-story', x: 0.5, y: 0.5, size: 'large' },
    ]);
  });

  test('ink, stamp and fill give the same picture after reload', async ({
    page,
  }) => {
    await openNotebookWithDraft(page, {
      strokes: [
        {
          color: '#2b2118',
          width: 9,
          erase: false,
          points: [
            { x: 0.12, y: 0.12 },
            { x: 0.88, y: 0.12 },
          ],
        },
        CHEETAH_STAMP,
      ],
    });
    const board = page.locator('[data-notebook-board]');
    const canvas = page.locator('[data-notebook-canvas]');
    await waitForStampAt(page, 0.5, 0.5);

    await page.locator('[data-notebook-fill]').click();
    await pickNotebookColor(page, 'orange');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(
      box!.x + box!.width * 0.5,
      box!.y + box!.height * 0.88,
    );
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    await expect
      .poll(async () => isOrangeInk(await pixelAt(page, 0.1, 0.88)))
      .toBe(true);
    await expect
      .poll(async () => isStampPhoto(await pixelAt(page, 0.5, 0.5)))
      .toBe(true);
    await waitForSaved(page);
    const before = await canvasSignature(page);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    await expect
      .poll(async () => isStampPhoto(await pixelAt(page, 0.5, 0.5)))
      .toBe(true);
    expect(await canvasSignature(page)).toBe(before);
  });

  test('New page keeps a stamp in the My saves preview', async ({ page }) => {
    await openNotebookWithDraft(page, { strokes: [CHEETAH_STAMP] });
    const board = page.locator('[data-notebook-board]');
    await waitForStampAt(page, 0.5, 0.5);

    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    await page.locator('[data-notebook-entries]').click();
    const thumb = page.locator('[data-entry-drawing-thumb]');
    await expect(thumb).toHaveCount(1);
    await expect(thumb).toBeVisible();
    const src = (await thumb.getAttribute('src')) ?? '';
    expect(
      src.startsWith('data:image/webp') || src.startsWith('data:image/jpeg'),
    ).toBe(true);
    expect(isStampPhoto(await imageDataUrlPixel(page, src, 0.5, 0.5))).toBe(
      true,
    );
  });

  test('first run copy waits for a stamp before saving its preview', async ({
    page,
  }) => {
    await openNotebookWithDraft(
      page,
      { strokes: [CHEETAH_STAMP] },
      { migrated: false },
    );
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );

    await page.locator('[data-notebook-entries]').click();
    const thumb = page.locator('[data-entry-drawing-thumb]');
    await expect(thumb).toHaveCount(1);
    const src = (await thumb.getAttribute('src')) ?? '';
    expect(isStampPhoto(await imageDataUrlPixel(page, src, 0.5, 0.5))).toBe(
      true,
    );
  });

  test('Keep drawing brings a stamp page back on the canvas', async ({
    page,
  }) => {
    await openEntriesWithPages(page, [
      {
        id: 'page-stamp',
        createdAt: 9000,
        thumbnail: PINNED_THUMB,
        strokes: [CHEETAH_STAMP],
      },
    ]);
    const entriesDialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(entriesDialog).toBeVisible();
    await page.locator('[data-entry-drawing-open="page-stamp"]').click();
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();
    await viewer.locator('[data-notebook-keep-drawing]').click();
    await expect(viewer).toHaveCount(0);
    await expect(entriesDialog).toHaveCount(0);

    const board = page.locator('[data-notebook-board]');
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await waitForStampAt(page, 0.5, 0.5);
    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null'),
    );
    expect(stored.strokes).toHaveLength(1);
    expect(stored.strokes[0]).toMatchObject(CHEETAH_STAMP);

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await waitForStampAt(page, 0.5, 0.5);
  });

  test('the fact card picture shows a stamp on the page', async ({ page }) => {
    await openNotebookWithDraft(page, { strokes: [CHEETAH_STAMP] });
    await waitForStampAt(page, 0.5, 0.5);

    const dialog = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    await page.locator('[data-notebook-card-open]').click();
    await expect(dialog).toBeVisible();
    const preview = page.locator('[data-notebook-card-preview]');
    await expect(preview).toBeVisible();
    const previewSrc = (await preview.getAttribute('src')) ?? '';
    expect(
      isStampPhoto(await imageDataUrlPixel(page, previewSrc, 0.5, 0.5)),
    ).toBe(true);

    await page.locator('[data-notebook-card-name]').fill('Stamp Cheetah');
    await page.locator('[data-notebook-card-fact]').fill('It runs very fast.');
    await page.locator('[data-notebook-card-save]').click();
    await expect(dialog).toBeHidden();

    await page.locator('[data-notebook-entries]').click();
    const cardEntry = page.locator('[data-entry-card]').filter({
      hasText: 'Stamp Cheetah',
    });
    const picture = cardEntry.locator('[data-entry-card-picture]');
    await expect(picture).toHaveAttribute('src', previewSrc);
    expect(
      isStampPhoto(await imageDataUrlPixel(page, previewSrc, 0.5, 0.5)),
    ).toBe(true);
  });

  test('Stamps picker lists only earned stamps newest first and remembers size and stamp', async ({
    page,
  }, testInfo) => {
    await seedSeenBadges(page);
    await seedReadStories(page, ['cheetah', 'blue-whale']);
    await openNotebook(page);
    const isPhone = testInfo.project.name === 'phone';

    const stamps = page.locator(
      isPhone ? '[data-notebook-tool="stamp"]' : '[data-notebook-stamps]',
    );
    const stampBox = await stamps.boundingBox();
    expect(stampBox).not.toBeNull();
    expect(stampBox!.width).toBeGreaterThanOrEqual(56);
    expect(stampBox!.height).toBeGreaterThanOrEqual(56);
    await expect(stamps).toHaveAttribute('aria-pressed', 'false');
    if (!isPhone) {
      await expect(
        page.getByRole('group', { name: copy.notebook.groupStamps }),
      ).toBeVisible();
    }

    await openNotebookStampPicker(page);
    const picker = page.locator('[data-notebook-stamps-panel]');
    await expect(picker).toBeVisible();
    await expect(
      picker.getByRole('heading', { name: copy.notebook.stampsTitle }),
    ).toBeVisible();
    await expect(page.locator('[data-overlay-close]')).toHaveCount(0);
    await expect(page.locator('[data-notebook-stamps-back]')).toBeVisible();

    const pickOrder = () =>
      page
        .locator('[data-notebook-stamp-pick]')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-notebook-stamp-pick')),
        );
    expect(await pickOrder()).toEqual(['blue-whale', 'cheetah']);
    await expect(
      page.locator('[data-notebook-stamp-pick="saturn-rings"]'),
    ).toHaveCount(0);
    await expect(page.locator('[data-stamp-earned="false"]')).toHaveCount(0);

    const small = page.locator('[data-notebook-stamp-size="small"]');
    const medium = page.locator('[data-notebook-stamp-size="medium"]');
    const large = page.locator('[data-notebook-stamp-size="large"]');
    await expect(small).toHaveText(copy.notebook.stampSizeSmall);
    await expect(medium).toHaveText(copy.notebook.stampSizeMedium);
    await expect(large).toHaveText(copy.notebook.stampSizeBig);
    await expect(medium).toHaveAttribute('aria-pressed', 'true');
    await expect(small).toHaveAttribute('aria-pressed', 'false');
    await expect(large).toHaveAttribute('aria-pressed', 'false');

    await large.click();
    await expect(large).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-notebook-stamp-pick="cheetah"]').click();
    await expect(picker).toBeHidden();

    await expect(stamps).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.locator('.notebook__stamp-photo img').first(),
    ).toBeVisible();
    await expect(page.locator('[data-notebook-status]')).toContainText(
      copy.notebook.stampHint,
    );
    for (const swatch of await page.locator('[data-notebook-color]').all()) {
      await expect(swatch).toHaveAttribute('aria-pressed', 'false');
    }

    // The last size and last stamp stay picked while the Notebook is open.
    await openNotebookStampPicker(page);
    await expect(picker).toBeVisible();
    await expect(large).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.locator('[data-notebook-stamp-pick="cheetah"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.locator('[data-notebook-stamp-pick="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'false');
    await page.locator('[data-notebook-stamps-back]').click();
    await expect(picker).toBeHidden();
    await expect(stamps).toHaveAttribute('aria-pressed', 'true');

    // A story finished while the Notebook is open shows the next time.
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['cheetah', 'blue-whale', 'saturn-rings']),
      );
    });
    await openNotebookStampPicker(page);
    await expect(picker).toBeVisible();
    expect(await pickOrder()).toEqual([
      'saturn-rings',
      'blue-whale',
      'cheetah',
    ]);
  });

  test('Stamps place in three sizes, clamp at the edge, undo and survive reload', async ({
    page,
  }, testInfo) => {
    await seedReadStories(page, ['cheetah']);
    await openNotebook(page);

    const board = page.locator('[data-notebook-board]');
    const stamps = page.locator(
      testInfo.project.name === 'phone'
        ? '[data-notebook-tool="stamp"]'
        : '[data-notebook-stamps]',
    );
    await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');
    await waitForSaved(page);

    await pickStampInPicker(page, 'small', 'cheetah');
    await tapNotebookAt(page, 0.25, 0.5);
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await waitForStampAt(page, 0.25, 0.5);
    await waitForSaved(page);

    await pickStampInPicker(page, 'medium', 'cheetah');
    await tapNotebookAt(page, 0.5, 0.5);
    await expect(board).toHaveAttribute('data-notebook-strokes', '3');
    await waitForStampAt(page, 0.5, 0.5);
    await waitForSaved(page);

    await pickStampInPicker(page, 'large', 'cheetah');
    await tapNotebookAt(page, 0.75, 0.5);
    await expect(board).toHaveAttribute('data-notebook-strokes', '4');
    await waitForStampAt(page, 0.75, 0.5);
    await waitForSaved(page);

    // A tap in the corner moves in so the whole stamp stays on the page.
    await tapNotebookAt(page, 0.01, 0.01);
    await expect(board).toHaveAttribute('data-notebook-strokes', '5');
    await waitForSaved(page);
    await expect(stamps).toHaveAttribute('aria-pressed', 'true');

    const readStored = () =>
      page.evaluate(() =>
        JSON.parse(
          window.localStorage.getItem('wonderbook.notebook.v1') ?? 'null',
        ),
      ) as Promise<{ strokes: Array<Record<string, unknown>> }>;
    const isStampItem = (item: Record<string, unknown>) =>
      typeof item === 'object' && item !== null && 'stamp' in item;
    const stored = await readStored();
    expect(stored.strokes).toHaveLength(5);
    expect(Array.isArray(stored.strokes[0].points)).toBe(true);
    const placed = stored.strokes.filter(isStampItem);
    expect(placed).toHaveLength(4);
    expect(placed.map((item) => item.size)).toEqual([
      'small',
      'medium',
      'large',
      'large',
    ]);
    expect(placed[0].x).toBeCloseTo(0.25, 4);
    expect(placed[1].x).toBeCloseTo(0.5, 4);
    expect(placed[2].x).toBeCloseTo(0.75, 4);

    const canvasBox = await page
      .locator('[data-notebook-canvas]')
      .boundingBox();
    expect(canvasBox).not.toBeNull();
    const bigRatio = 0.34;
    const halfX = bigRatio / 2;
    // The canvas works in whole CSS pixels (T-FIX66), so clamp math uses them.
    const pageWidth = Math.round(canvasBox!.width);
    const pageHeight = Math.round(canvasBox!.height);
    const halfY = (pageWidth * bigRatio) / (2 * pageHeight);
    expect(placed[3].x).toBeCloseTo(halfX, 4);
    expect(placed[3].y).toBeCloseTo(halfY, 4);
    expect((placed[3].x as number) - halfX).toBeGreaterThanOrEqual(-0.0001);
    expect((placed[3].x as number) + halfX).toBeLessThanOrEqual(1.0001);
    expect((placed[3].y as number) - halfY).toBeGreaterThanOrEqual(-0.0001);
    expect((placed[3].y as number) + halfY).toBeLessThanOrEqual(1.0001);

    // Undo removes only the corner stamp, keeping the line and older stamps.
    await page.locator('[data-notebook-undo]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '4');
    await waitForSaved(page);
    const afterUndo = await readStored();
    expect(afterUndo.strokes).toHaveLength(4);
    expect(Array.isArray(afterUndo.strokes[0].points)).toBe(true);
    const keptStamps = afterUndo.strokes.filter(isStampItem);
    expect(keptStamps).toHaveLength(3);
    expect(keptStamps[2].x).toBeCloseTo(0.75, 4);
    await expect
      .poll(async () => isCreamPaper(await pixelAt(page, halfX, halfY)))
      .toBe(true);
    await expect
      .poll(async () => isCharcoalInk(await pixelAt(page, 0.3, 0.3)))
      .toBe(true);

    // Another tool turns Stamps off; reload keeps the saved stamps.
    await pickNotebookBrush(page, 'eraser');
    await expect(stamps).toHaveAttribute('aria-pressed', 'false');
    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '4');
    await waitForStampAt(page, 0.5, 0.5);
    await expect
      .poll(async () => isCharcoalInk(await pixelAt(page, 0.3, 0.3)))
      .toBe(true);
  });

  test('a color tap leaves Stamps and goes back to the last brush', async ({
    page,
  }, testInfo) => {
    await seedReadStories(page, ['cheetah']);
    await openNotebook(page);
    const isPhone = testInfo.project.name === 'phone';

    const thick = page.locator('[data-notebook-brush="thick"]');
    const stamps = page.locator('[data-notebook-stamps]');
    await pickNotebookBrush(page, 'thick');
    if (isPhone) await page.locator('[data-notebook-size-toggle]').click();
    await expect(thick).toHaveAttribute('aria-pressed', 'true');
    if (isPhone) await page.locator('[data-notebook-size-toggle]').click();

    await pickStampInPicker(page, 'medium', 'cheetah');
    await expect(stamps).toHaveAttribute('aria-pressed', 'true');
    if (!isPhone) {
      await expect(thick).toHaveAttribute('aria-pressed', 'false');
      for (const swatch of await page.locator('[data-notebook-color]').all()) {
        await expect(swatch).toHaveAttribute('aria-pressed', 'false');
      }
    } else {
      await expect(page.locator('[data-notebook-colors]')).toHaveCount(0);
    }
    await expect(page.locator('[data-notebook-status]')).toContainText(
      copy.notebook.stampHint,
    );

    await pickNotebookColor(page, 'blue');
    const blue = page.locator('[data-notebook-color="blue"]');
    await expect(blue).toHaveAttribute('aria-pressed', 'true');
    if (isPhone) {
      await expect(page.locator('[data-notebook-tool="stamp"]')).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      await page.locator('[data-notebook-size-toggle]').click();
      await expect(thick).toHaveAttribute('aria-pressed', 'true');
    } else {
      await expect(thick).toHaveAttribute('aria-pressed', 'true');
      await expect(stamps).toHaveAttribute('aria-pressed', 'false');
      await expect(stamps.locator('.notebook__stamp-photo')).toHaveCount(0);
    }
    await expect(page.locator('[data-notebook-status]')).toContainText(
      copy.notebook.saved,
    );
  });

  test('empty stamp picker shows Rex and the read hint with no sizes', async ({
    page,
  }) => {
    await openNotebook(page);
    await openNotebookStampPicker(page);
    const picker = page.locator('[data-notebook-stamps-panel]');
    await expect(picker).toBeVisible();
    const empty = picker.locator('[data-notebook-stamps-empty]');
    await expect(empty).toBeVisible();
    await expect(empty.locator('.rex')).toBeVisible();
    await expect(empty).toContainText(copy.notebook.stampEmpty);
    await expect(picker.locator('[data-notebook-stamp-sizes]')).toHaveCount(0);
    await expect(picker.locator('[data-notebook-stamp-list]')).toHaveCount(0);
    await expect(picker.locator('[data-notebook-stamp-pick]')).toHaveCount(0);

    await page.locator('[data-notebook-stamps-back]').click();
    await expect(picker).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
  });

  test('Back closes only the stamp picker while a new badge card waits', async ({
    page,
  }) => {
    await seedNotebookKidMode(page);
    await seedReadStories(page, ['blue-whale']);
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    await openNotebookStampPicker(page);
    const picker = page.locator('[data-notebook-stamps-panel]');
    await expect(picker).toBeVisible();
    await page.goBack();
    await expect(picker).toBeHidden();
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('New page after a Fact card keeps one copy of the drawing', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await openNotebook(page);
    const pages = () =>
      page.evaluate(async () => {
        const api = await import('/src/storage/notebookPages.ts' as string);
        return (await api.loadNotebookPages()).pages.length as number;
      });
    const saveCard = async () => {
      await page.locator('[data-notebook-card-open]').click();
      const dialog = page.getByRole('dialog', {
        name: copy.notebook.cardTitle,
      });
      await dialog.locator('input').first().fill('Fox');
      await dialog.locator('textarea').first().fill('It hunts at night.');
      await dialog.locator('[data-notebook-card-save]').click();
      await expect(dialog).toBeHidden();
    };
    await drawStroke(page);
    await waitForSaved(page);
    await saveCard();
    expect(await pages()).toBe(1);
    await page.locator('[data-notebook-new]').click();
    const board = page.locator('[data-notebook-board]');
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    expect(await pages()).toBe(1);

    // A drawing that changed after the card is a new drawing and is kept.
    await drawStroke(page);
    await waitForSaved(page);
    await saveCard();
    expect(await pages()).toBe(2);
    await page.locator('[data-notebook-undo]').click();
    await page.locator('[data-notebook-redo]').click();
    await page.locator('[data-notebook-new]').click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    expect(await pages()).toBe(3);
  });

  test('Stamps group and picker fit at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone text size check');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.preferences.v1') !== null) {
        return;
      }
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: {},
          celebrated: ['first-story', 'first-drawing', 'first-card'],
        }),
      );
    });
    await seedReadStories(page, ['cheetah', 'blue-whale']);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);

    const rail = await page
      .locator('[data-notebook-tools]')
      .evaluate((node) => {
        const box = (el: Element) => {
          const rect = el.getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            width: rect.width,
            height: rect.height,
            clipped: el.scrollWidth > el.clientWidth + 1,
          };
        };
        const tabs = [...node.querySelectorAll('.notebook__tab')].map(box);
        return { tabs };
      });
    expect(rail.tabs).toHaveLength(6);
    for (const tab of rail.tabs) {
      expect(tab.width).toBeGreaterThanOrEqual(56);
      expect(tab.height).toBeGreaterThanOrEqual(56);
      expect(tab.clipped).toBe(false);
      expect(tab.left).toBeGreaterThanOrEqual(0);
      expect(tab.right).toBeLessThanOrEqual(360.5);
    }
    await openNotebookStampPicker(page);
    const picker = page.locator('[data-notebook-stamps-panel]');
    await expect(picker).toBeVisible();
    await page.locator('[data-notebook-stamps-back]').click();
    await expect(picker).toBeHidden();
    const stampBox = await page.locator('[data-notebook-stamps]').evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
        clipped: node.scrollWidth > node.clientWidth + 1,
      };
    });
    expect(stampBox.width).toBeGreaterThanOrEqual(56);
    expect(stampBox.height).toBeGreaterThanOrEqual(56);
    expect(stampBox.left).toBeGreaterThanOrEqual(0);
    expect(stampBox.right).toBeLessThanOrEqual(360.5);
    expect(stampBox.clipped).toBe(false);
    await openNotebookStampPicker(page);
    await expect(picker).toBeVisible();
    const pickerFit = await picker.evaluate((panel) => {
      const box = (node: Element) => {
        const rect = node.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          width: rect.width,
          height: rect.height,
          clipped: node.scrollWidth > node.clientWidth + 1,
        };
      };
      const textLines = (node: Element) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getClientRects().length;
      };
      const sizes = [...panel.querySelectorAll('[data-notebook-stamp-size]')].map(
        (node) => ({
          text: node.textContent?.trim() ?? '',
          lines: textLines(node),
          ...box(node),
        }),
      );
      const back = panel.ownerDocument.querySelector(
        '[data-notebook-stamps-back]',
      )!;
      const body = panel.closest('.modal__body')!;
      const titles = [
        ...panel.querySelectorAll('.overlay__title, .stamps__name'),
      ].map((node) => ({
        text: node.textContent?.trim() ?? '',
        ...box(node),
      }));
      return {
        pageOverflow:
          document.documentElement.scrollWidth - window.innerWidth,
        bodyOverflow: body.scrollWidth - body.clientWidth,
        sizes,
        back: box(back),
        titles,
      };
    });
    expect(pickerFit.pageOverflow).toBeLessThanOrEqual(1);
    expect(pickerFit.bodyOverflow).toBeLessThanOrEqual(1);
    expect(pickerFit.sizes.map((size) => size.text)).toEqual([
      copy.notebook.stampSizeSmall,
      copy.notebook.stampSizeMedium,
      copy.notebook.stampSizeBig,
    ]);
    for (const size of pickerFit.sizes) {
      expect(size.lines, size.text).toBe(1);
      expect(size.clipped, size.text).toBe(false);
      expect(size.left, size.text).toBeGreaterThanOrEqual(0);
      expect(size.right, size.text).toBeLessThanOrEqual(360.5);
      expect(size.width, size.text).toBeGreaterThanOrEqual(56);
      expect(size.height, size.text).toBeGreaterThanOrEqual(56);
    }
    expect(pickerFit.back.width).toBeGreaterThanOrEqual(56);
    expect(pickerFit.back.height).toBeGreaterThanOrEqual(56);
    expect(pickerFit.back.left).toBeGreaterThanOrEqual(0);
    expect(pickerFit.back.right).toBeLessThanOrEqual(360.5);
    for (const title of pickerFit.titles) {
      expect(title.clipped, title.text).toBe(false);
      expect(title.left, title.text).toBeGreaterThanOrEqual(0);
      expect(title.right, title.text).toBeLessThanOrEqual(360.5);
    }
    await page.locator('[data-notebook-stamps-back]').click();
    await expect(picker).toBeHidden();
  });

  test('fact card Speed and Size labels show the ends and fit at 360 with Extra large text', async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
    }
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.preferences.v1') !== null) {
        return;
      }
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
    });
    await openNotebook(page);
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await page.locator('[data-notebook-card-open]').click();
    const dialog = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    await expect(dialog).toBeVisible();

    const expected = [
      copy.notebook.cardSpeedSlow,
      copy.notebook.cardSpeedFast,
      copy.notebook.cardSizeSmall,
      copy.notebook.cardSizeHuge,
    ];
    const scale = dialog.locator('[data-stat-scale]');
    await expect(scale).toHaveCount(2);
    await expect(scale.first()).toContainText(copy.notebook.cardSpeedSlow);
    await expect(scale.first()).toContainText(copy.notebook.cardSpeedFast);
    await expect(scale.nth(1)).toContainText(copy.notebook.cardSizeSmall);
    await expect(scale.nth(1)).toContainText(copy.notebook.cardSizeHuge);

    const fit = await scale.evaluateAll((rows, labels) => {
      const viewport = window.innerWidth;
      return rows.map((row, index) => {
        const spans = [...row.querySelectorAll('span')];
        const bar = row.previousElementSibling!;
        const rowBox = row.getBoundingClientRect();
        const barBox = bar.getBoundingClientRect();
        const first = spans[0]!.getBoundingClientRect();
        const last = spans[1]!.getBoundingClientRect();
        return {
          text: spans.map((span) => span.textContent?.trim() ?? ''),
          expected: [labels[index * 2], labels[index * 2 + 1]],
          fontSizes: spans.map((span) =>
            parseFloat(getComputedStyle(span).fontSize),
          ),
          clipped: spans.some(
            (span) => span.scrollWidth > span.clientWidth + 1,
          ),
          left: first.left,
          right: last.right,
          top: rowBox.top,
          bottom: rowBox.bottom,
          barLeft: barBox.left,
          barRight: barBox.right,
          barBottom: barBox.bottom,
          viewport,
        };
      });
    }, expected);

    for (const row of fit) {
      expect(row.text).toEqual(row.expected);
      for (const size of row.fontSizes) expect(size).toBeGreaterThanOrEqual(14);
      expect(row.clipped).toBe(false);
      expect(row.left).toBeGreaterThanOrEqual(0);
      expect(row.right).toBeLessThanOrEqual(row.viewport + 1);
      expect(row.left).toBeGreaterThanOrEqual(row.barLeft - 1);
      expect(row.right).toBeLessThanOrEqual(row.barRight + 1);
      expect(row.top).toBeGreaterThanOrEqual(row.barBottom - 1);
    }

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
  });

  test('fact card closes on Back and saves safely on device', async ({
    page,
  }) => {
    await openNotebook(page);
    const dialog = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    const openCard = page.locator('[data-notebook-card-open]');

    await openCard.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-notebook-card-save]')).toBeDisabled();

    // Android / browser Back closes the form without saving anything.
    await page.goBack();
    await expect(dialog).toBeHidden();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.cards.v1'),
      ),
    ).toBeNull();

    await openCard.click();
    await expect(dialog).toBeVisible();

    const pips = [
      ...(await page.locator('[data-notebook-speed]').all()),
      ...(await page.locator('[data-notebook-size]').all()),
    ];
    expect(pips.length).toBe(10);
    for (const pip of pips) {
      const pipBox = await pip.boundingBox();
      expect(pipBox).not.toBeNull();
      expect(pipBox!.width).toBeGreaterThanOrEqual(56);
      expect(pipBox!.height).toBeGreaterThanOrEqual(56);
    }
    const closeBox = await dialog
      .locator('[data-overlay-close]')
      .boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.width).toBeGreaterThanOrEqual(56);
    expect(closeBox!.height).toBeGreaterThanOrEqual(56);

    await page.locator('[data-notebook-card-name]').fill('Snow Leopard');
    await page
      .locator('[data-notebook-card-habitat]')
      .fill('High mountains');
    await page
      .locator('[data-notebook-card-fact]')
      .fill('It can leap far across the rocks.');
    await page.locator('[data-notebook-speed="4"]').click();
    await page.locator('[data-notebook-size="2"]').click();
    await expect(page.locator('[data-notebook-speed="4"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('[data-notebook-size="2"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const save = page.locator('[data-notebook-card-save]');
    await expect(save).toBeEnabled();
    await save.click();
    await expect(dialog).toBeHidden();
    const cardSaved = page.locator('[data-notebook-card-status]');
    await expect(cardSaved).toHaveText(copy.notebook.cardSaved);
    await expect(cardSaved).not.toContainText('on this device');

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.cards.v1') ?? 'null'),
    );
    expect(stored.version).toBe(1);
    expect(stored.cards).toHaveLength(1);
    expect(stored.cards[0]).toMatchObject({
      title: 'Snow Leopard',
      speed: 4,
      size: 2,
      habitat: 'High mountains',
      funFact: 'It can leap far across the rocks.',
    });
    expect(typeof stored.cards[0].id).toBe('string');

    // Saved cards stay intact across a cold start.
    await reloadSettled(page);
    const afterReload = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.cards.v1') ?? 'null'),
    );
    expect(afterReload.cards).toHaveLength(1);
    expect(afterReload.cards[0].title).toBe('Snow Leopard');
  });

  test('disabled Save card is faded, names what is missing and needs a fun fact', async ({
    page,
  }) => {
    await openNotebook(page);
    const dialog = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    await page.locator('[data-notebook-card-open]').click();
    await expect(dialog).toBeVisible();

    const save = page.locator('[data-notebook-card-save]');
    const hint = page.locator('[data-notebook-card-hint]');
    await expect(save).toBeDisabled();
    await expect(hint).toHaveText(copy.notebook.cardMissingBoth);

    const look = await save.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        opacity: Number(style.opacity),
        shadow: style.boxShadow,
        color: style.color,
        background: style.backgroundColor,
      };
    });
    // T-PICTURES: the disabled gold button is solid neutral with readable ink
    // instead of a faded layer that made the label look doubled and pale.
    expect(look.opacity).toBe(1);
    expect(look.shadow).toBe('none');
    expect(normalizeCssColor(look.background)).toBe(
      normalizeCssColor(await computedToken(page, '--surface-sunk')),
    );
    expect(contrastRatio(look.color, look.background)).toBeGreaterThanOrEqual(
      4.5,
    );

    const form = page.locator('[data-notebook-card-form]');
    const name = page.locator('[data-notebook-card-name]');
    const fact = page.locator('[data-notebook-card-fact]');

    // A name alone is not enough: the Save card stays off and a submit still
    // cannot save the card.
    await name.fill('Snow Leopard');
    await expect(save).toBeDisabled();
    await expect(hint).toHaveText(copy.notebook.cardMissingFact);
    await form.evaluate((node) => (node as HTMLFormElement).requestSubmit());
    await expect(dialog).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.cards.v1'),
      ),
    ).toBeNull();

    await fact.fill('   ');
    await expect(save).toBeDisabled();
    await expect(hint).toHaveText(copy.notebook.cardMissingFact);

    await fact.fill('It can leap far across the rocks.');
    await expect(save).toBeEnabled();
    await expect(hint).toHaveCount(0);

    await name.fill('   ');
    await expect(save).toBeDisabled();
    await expect(hint).toHaveText(copy.notebook.cardMissingName);

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
  });

  test('Card saved. scrolls into view after saving', async ({ page }) => {
    await openNotebook(page);
    await page.locator('[data-notebook-card-open]').click();
    await page.locator('[data-notebook-card-name]').fill('Snow Leopard');
    await page
      .locator('[data-notebook-card-fact]')
      .fill('It can leap far across the rocks.');
    await page.locator('[data-notebook-card-save]').click();

    const saved = page.locator('[data-notebook-card-status]');
    await expect(saved).toBeVisible();
    await expect(saved).toHaveText(copy.notebook.cardSaved);
    await expect
      .poll(() =>
        saved.evaluate((node) => {
          const box = node.getBoundingClientRect();
          const middle = document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height / 2,
          );
          return (
            box.top >= 0 &&
            box.bottom <= window.innerHeight &&
            (middle === node || (middle !== null && node.contains(middle)))
          );
        }),
      )
      .toBe(true);
  });

  test('a color goes back to the last brush size after Eraser or Sketch', async ({
    page,
  }, testInfo) => {
    await openNotebook(page);
    const isPhone = testInfo.project.name === 'phone';
    const thick = page.locator('[data-notebook-brush="thick"]');
    const eraser = page.locator('[data-notebook-brush="eraser"]');
    const sketch = page.locator('[data-notebook-brush="sketch"]');
    const blue = page.locator('[data-notebook-color="blue"]');
    const red = page.locator('[data-notebook-color="red"]');

    await pickNotebookBrush(page, 'thick');
    if (isPhone) await page.locator('[data-notebook-size-toggle]').click();
    await expect(thick).toHaveAttribute('aria-pressed', 'true');
    if (isPhone) await page.locator('[data-notebook-size-toggle]').click();

    await pickNotebookBrush(page, 'eraser');
    await expect(eraser).toHaveAttribute('aria-pressed', 'true');
    if (!isPhone) {
      await expect(thick).toHaveAttribute('aria-pressed', 'false');
    }

    await pickNotebookColor(page, 'blue');
    await expect(blue).toHaveAttribute('aria-pressed', 'true');
    await expect(eraser).toHaveAttribute('aria-pressed', 'false');
    if (isPhone) {
      await page.locator('[data-notebook-size-toggle]').click();
    }
    await expect(thick).toHaveAttribute('aria-pressed', 'true');
    if (isPhone) {
      await page.locator('[data-notebook-size-toggle]').click();
    } else {
      await expect(thick).toHaveAttribute('aria-pressed', 'true');
    }

    await pickNotebookBrush(page, 'sketch');
    await expect(sketch).toHaveAttribute('aria-pressed', 'true');
    await pickNotebookColor(page, 'red');
    await expect(red).toHaveAttribute('aria-pressed', 'true');
    await expect(sketch).toHaveAttribute('aria-pressed', 'false');
    if (isPhone) {
      await page.locator('[data-notebook-size-toggle]').click();
    }
    await expect(thick).toHaveAttribute('aria-pressed', 'true');
  });

  test('the fact card close X never covers the form while scrolling', async ({
    page,
  }) => {
    await openNotebook(page);
    await page.locator('[data-notebook-card-open]').click();
    const dialog = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    await expect(dialog).toBeVisible();

    const close = dialog.locator('[data-overlay-close]');
    await expect(close).toBeVisible();
    const body = dialog.locator('[data-notebook-card-body]');

    for (const ratio of [0, 0.5, 1]) {
      await body.evaluate((node, value) => {
        node.scrollTop = Math.round(
          (node.scrollHeight - node.clientHeight) * value,
        );
      }, ratio);
      const overlaps = await dialog.evaluate((panel) => {
        const closeBox = panel
          .querySelector('[data-overlay-close]')!
          .getBoundingClientRect();
        const fieldBox = panel
          .querySelector('[data-notebook-card-name]')!
          .getBoundingClientRect();
        return !(
          closeBox.right <= fieldBox.left ||
          closeBox.left >= fieldBox.right ||
          closeBox.bottom <= fieldBox.top ||
          closeBox.top >= fieldBox.bottom
        );
      });
      expect(overlaps).toBe(false);
    }

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
  });

  test('my saves lists saved cards newest first', async ({ page }) => {
    await openSavedEntries(page);

    const dialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toContainText('on this device');

    const snow = page.locator('[data-entry-card="card-1"]');
    const whale = page.locator('[data-entry-card="card-2"]');
    await expect(snow).toBeVisible();
    await expect(whale).toBeVisible();
    await expect(snow).toContainText('Snow Leopard');
    await expect(snow).toContainText('High mountains');
    await expect(snow).toContainText('It can leap far across the rocks.');
    await expect(whale).toContainText('Blue Whale');
    await expect(snow.locator('[data-filled="true"]')).toHaveCount(6);

    // Older cards without any picture show a soft medallion instead.
    await expect(
      snow.locator('[data-entry-card-medallion="card-1"]'),
    ).toBeVisible();
    await expect(snow.locator('[data-entry-card-picture]')).toHaveCount(0);

    // T9c-3b: a card with a story photo shows it above the stats.
    const whalePhoto = whale.locator('[data-entry-card-picture]');
    await expect(whalePhoto).toBeVisible();
    await expect(whalePhoto).toHaveAttribute('data-card-photo', 'true');
    expect(await whalePhoto.getAttribute('src')).toMatch(
      /\/media\/articles\/blue-whale\.webp$/,
    );
    await expect(whalePhoto).toHaveAttribute(
      'alt',
      copy.notebook.cardStoryPhotoAlt,
    );
    await expect(
      whale.locator('[data-entry-card-medallion]'),
    ).toHaveCount(0);
    await expect
      .poll(() =>
        whalePhoto.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBe(800);
    const whalePhotoAboveStats = await whale.evaluate((node) => {
      const img = node.querySelector('[data-entry-card-picture]');
      const stats = node.querySelector('.entries__stats');
      if (!img || !stats) return false;
      return (
        img.getBoundingClientRect().bottom <=
        stats.getBoundingClientRect().top + 1
      );
    });
    expect(whalePhotoAboveStats).toBe(true);

    // card-2 is newer (createdAt 2000), so it must render above card-1 (1000).
    const listed = await page
      .locator('[data-entry-card]')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-entry-card')),
      );
    expect(listed).toEqual(['card-2', 'card-1']);

    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    const cardBox = await snow.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(cardBox!.x).toBeGreaterThanOrEqual(0);
    expect(cardBox!.x + cardBox!.width).toBeLessThanOrEqual(viewport!.width);

    const deleteBox = await page
      .locator('[data-entry-delete="card-1"]')
      .boundingBox();
    expect(deleteBox).not.toBeNull();
    expect(deleteBox!.width).toBeGreaterThanOrEqual(56);
    expect(deleteBox!.height).toBeGreaterThanOrEqual(56);

    // The panel Back button closes only this overlay.
    await page.locator('[data-notebook-entries-back]').click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
  });

  test('two-tap delete persists and Back never deletes', async ({ page }) => {
    await openSavedEntries(page);

    const dialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(dialog).toBeVisible();

    const snow = page.locator('[data-entry-card="card-1"]');
    const whale = page.locator('[data-entry-card="card-2"]');
    const deleteSnow = snow.locator('[data-entry-delete="card-1"]');
    const deleteWhale = whale.locator('[data-entry-delete="card-2"]');

    // First tap arms the delete, second tap on the same card removes it.
    await deleteSnow.click();
    await expect(deleteSnow).toHaveAttribute('data-armed', 'true');
    await expect(deleteSnow).toContainText(copy.notebook.deleteCardConfirm);
    await expect
      .poll(() => deleteSnow.evaluate((node) => getComputedStyle(node).color))
      .toBe('rgb(180, 35, 24)');
    await expect(snow).toBeVisible();

    await deleteWhale.click();
    await expect(deleteWhale).toHaveAttribute('data-armed', 'true');
    await expect(deleteSnow).toHaveAttribute('data-armed', 'false');
    await expect(snow).toBeVisible();

    await deleteWhale.click();
    await expect(whale).toHaveCount(0);
    await expect(snow).toBeVisible();

    const storedAfterDelete = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.cards.v1') ?? 'null'),
    );
    expect(storedAfterDelete.cards).toHaveLength(1);
    expect(storedAfterDelete.cards[0].id).toBe('card-1');

    // Android / browser Back closes My Entries and returns to the notebook.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();

    // The removal stayed saved across close and reopen.
    await page.locator('[data-notebook-entries]').click();
    await expect(snow).toBeVisible();
    await expect(whale).toHaveCount(0);

    // Arming a card and pressing Back must never delete it.
    await page.locator('[data-entry-delete="card-1"]').click();
    await expect(page.locator('[data-entry-delete="card-1"]')).toHaveAttribute(
      'data-armed',
      'true',
    );
    await page.goBack();
    await expect(dialog).toBeHidden();

    await page.locator('[data-notebook-entries]').click();
    await expect(snow).toBeVisible();
    await expect(page.locator('[data-entry-delete="card-1"]')).toHaveAttribute(
      'data-armed',
      'false',
    );

    await page.locator('[data-entry-delete="card-1"]').click();
    await page.locator('[data-entry-delete="card-1"]').click();
    await expect(page.locator('[data-entry-card="card-1"]')).toHaveCount(0);
    await expect(page.locator('[data-notebook-entries-empty]')).toHaveText(
      copy.notebook.entriesEmpty,
    );

    const storedEmpty = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.cards.v1') ?? 'null'),
    );
    expect(storedEmpty.cards).toHaveLength(0);

    await page.locator('[data-notebook-entries-back]').click();
    await expect(dialog).toBeHidden();

    await reloadSettled(page);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await page.locator('[data-notebook-entries]').click();
    await expect(page.locator('[data-notebook-entries-empty]')).toBeVisible();
  });

  test('fact card uses the current drawing and My saves shows it above the stats', async ({
    page,
  }) => {
    await openNotebook(page);
    const dialog = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    const openCard = page.locator('[data-notebook-card-open]');

    // With no drawing yet the form has no picture and no toggle.
    await openCard.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-notebook-card-preview]')).toHaveCount(0);
    await expect(page.locator('[data-notebook-card-use-drawing]')).toHaveCount(0);
    await dialog.locator('[data-overlay-close]').click();
    await expect(dialog).toBeHidden();

    await drawStroke(page);
    await waitForSaved(page);

    // The form previews the current drawing with the switch on by default.
    await openCard.click();
    await expect(dialog).toBeVisible();
    const preview = page.locator('[data-notebook-card-preview]');
    await expect(preview).toBeVisible();
    const previewSrc = (await preview.getAttribute('src')) ?? '';
    expect(
      previewSrc.startsWith('data:image/webp') ||
        previewSrc.startsWith('data:image/jpeg'),
    ).toBe(true);
    await expect(preview).toHaveAttribute('alt', copy.notebook.cardPictureAlt);
    const toggle = page.locator('[data-notebook-card-use-drawing]');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(toggle).toContainText(copy.notebook.cardUseDrawing);
    const toggleBox = await toggle.boundingBox();
    expect(toggleBox).not.toBeNull();
    expect(toggleBox!.width).toBeGreaterThanOrEqual(56);
    expect(toggleBox!.height).toBeGreaterThanOrEqual(56);

    // Back closes the form without saving; reopening defaults on again.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await openCard.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');

    // Toggling off dims the preview and on keeps the picture ready.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(preview).toHaveAttribute('data-enabled', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(preview).toHaveAttribute('data-enabled', 'true');

    await page.locator('[data-notebook-card-name]').fill('My Dino');
    await page
      .locator('[data-notebook-card-fact]')
      .fill('It has big teeth.');
    await page.locator('[data-notebook-card-save]').click();
    await expect(dialog).toBeHidden();

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.cards.v1') ?? 'null'),
    );
    expect(stored.cards).toHaveLength(1);
    const pageId = stored.cards[0].pageId;
    expect(typeof pageId).toBe('string');
    expect(pageId.length).toBeGreaterThan(0);

    // The picture is saved as a T9c-1 page and referenced by its page id.
    const savedPage = (await page.evaluate(async (id) => {
      return await new Promise((resolve, reject) => {
        const request = indexedDB.open('wonderbook-notebook', 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('pages', 'readonly');
          const get = tx.objectStore('pages').get(id);
          get.onsuccess = () => resolve(get.result ?? null);
          get.onerror = () => reject(get.error);
        };
      });
    }, pageId)) as { thumbnail: string; strokes: unknown[] } | null;
    expect(savedPage).not.toBeNull();
    expect(savedPage!.thumbnail).toBe(previewSrc);
    expect(savedPage!.strokes).toHaveLength(1);

    // Saving with the switch off stores no pageId.
    await openCard.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await page.locator('[data-notebook-card-name]').fill('Dino Ref');
    await page
      .locator('[data-notebook-card-fact]')
      .fill('It has big teeth.');
    await page.locator('[data-notebook-card-save]').click();
    await expect(dialog).toBeHidden();
    const storedBoth = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.cards.v1') ?? 'null'),
    );
    const noPictureCard = storedBoth.cards.find(
      (card: { title: string }) => card.title === 'Dino Ref',
    );
    expect(noPictureCard).toBeTruthy();
    expect(noPictureCard.pageId).toBeUndefined();

    // My saves shows the picture above the stats and a medallion when off.
    await page.locator('[data-notebook-entries]').click();
    const entriesDialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(entriesDialog).toBeVisible();
    const withPicture = page
      .locator('[data-entry-card]')
      .filter({ hasText: 'My Dino' });
    const picture = withPicture.locator('[data-entry-card-picture]');
    await expect(picture).toBeVisible();
    await expect(picture).toHaveAttribute('src', previewSrc);
    await expect(picture).toHaveAttribute('alt', copy.notebook.cardPictureAlt);
    await expect(
      withPicture.locator('[data-entry-card-medallion]'),
    ).toHaveCount(0);
    const pictureBox = await picture.boundingBox();
    const statsBox = await withPicture.locator('.entries__stats').boundingBox();
    expect(pictureBox).not.toBeNull();
    expect(statsBox).not.toBeNull();
    expect(pictureBox!.y + pictureBox!.height).toBeLessThanOrEqual(
      statsBox!.y + 1,
    );
    await expect
      .poll(() =>
        picture.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBe(600);
    const statsBelowOnTablet = await withPicture.evaluate((node) => {
      const img = node.querySelector('[data-entry-card-picture]');
      const stats = node.querySelector('.entries__stats');
      if (!img || !stats) return false;
      return (
        img.getBoundingClientRect().bottom <=
        stats.getBoundingClientRect().top + 1
      );
    });
    expect(statsBelowOnTablet).toBe(true);

    const noPicture = page
      .locator('[data-entry-card]')
      .filter({ hasText: 'Dino Ref' });
    await expect(
      noPicture.locator('[data-entry-card-medallion]'),
    ).toBeVisible();
    await expect(noPicture.locator('[data-entry-card-picture]')).toHaveCount(0);

    // Back closes My saves and returns to the notebook canvas.
    await page.goBack();
    await expect(entriesDialog).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
  });

  test('fact card preview and My saves picture use the drawing paper color (T-POLISH20d)', async ({
    page,
  }) => {
    const skyRgb = 'rgb(228, 240, 251)';
    await openNotebook(page);
    await pickNotebookPaper(page, 'sky');
    await waitForSaved(page);
    await drawStroke(page);
    await waitForSaved(page);

    const dialog = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    await page.locator('[data-notebook-card-open]').click();
    await expect(dialog).toBeVisible();
    const preview = page.locator('[data-notebook-card-preview]');
    await expect(preview).toBeVisible();
    await expect(preview).toHaveCSS('background-color', skyRgb);
    await page.locator('[data-notebook-card-name]').fill('Sky Dino');
    await page
      .locator('[data-notebook-card-fact]')
      .fill('It stomps in the mud.');
    await page.locator('[data-notebook-card-save]').click();
    await expect(dialog).toBeHidden();

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.cards.v1') ?? 'null'),
    );
    const pageId = stored.cards[0].pageId as string;
    expect(typeof pageId).toBe('string');

    await page.locator('[data-notebook-entries]').click();
    const cardEntry = page.locator('[data-entry-card]').filter({
      hasText: 'Sky Dino',
    });
    const picture = cardEntry.locator('[data-entry-card-picture]');
    await expect(picture).toBeVisible();
    await expect(picture).toHaveCSS('background-color', skyRgb);

    const savedPaper = (await page.evaluate(async (id) => {
      return await new Promise<string | null>((resolve, reject) => {
        const request = indexedDB.open('wonderbook-notebook', 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('pages', 'readonly');
          const get = tx.objectStore('pages').get(id);
          get.onsuccess = () => resolve(get.result?.paper ?? null);
          get.onerror = () => reject(get.error);
        };
      });
    }, pageId)) as string | null;
    expect(savedPaper).toBe('#e4f0fb');
  });

  test('saving page 61 keeps the picture of a card made from a drawing', async ({
    page,
  }) => {
    await seedNotebookKidMode(page);
    await page.addInitScript((card) => {
      if (window.localStorage.getItem('wonderbook.cards.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({ version: 1, cards: [card] }),
      );
    }, {
      id: 'card-pinned',
      title: 'Pinned Dino',
      speed: 3,
      size: 4,
      habitat: 'Valley',
      funFact: 'It has a long tail.',
      createdAt: 5000,
      pageId: 'page-00-old',
    });
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );

    // Seed 60 pages; the oldest one is the card's picture.
    await seedSavedPages(
      page,
      Array.from({ length: 60 }, (_, index) => ({
        id: `page-${String(index).padStart(2, '0')}-old`,
        createdAt: 1000 + index * 1000,
        thumbnail: index === 0 ? PINNED_THUMB : '',
      })),
    );

    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    await expect
      .poll(async () => {
        const ids = await readSavedPageIds(page);
        return {
          count: ids.length,
          oldCount: ids.filter((id) => id.endsWith('-old')).length,
          pinned: ids.includes('page-00-old'),
          oldestUnpinnedKept: ids.includes('page-01-old'),
        };
      })
      .toEqual({
        count: 61,
        oldCount: 60,
        pinned: true,
        oldestUnpinnedKept: true,
      });

    const storedCards = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.cards.v1') ?? 'null',
      ),
    );
    expect(storedCards.cards[0].pageId).toBe('page-00-old');

    // The card still shows its drawing picture in My saves.
    await page.locator('[data-notebook-entries]').click();
    const cardEntry = page.locator('[data-entry-card="card-pinned"]');
    await expect(cardEntry).toBeVisible();
    const picture = cardEntry.locator('[data-entry-card-picture]');
    await expect(picture).toHaveAttribute('src', PINNED_THUMB);
    await expect(cardEntry.locator('[data-entry-card-medallion]')).toHaveCount(
      0,
    );
  });

  test('card 61 keeps card 1', async ({ page }) => {
    await seedNotebookKidMode(page);
    await page.addInitScript((cards) => {
      if (window.localStorage.getItem('wonderbook.cards.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({ version: 1, cards }),
      );
    }, Array.from({ length: 60 }, (_, index) => ({
      id: `card-${String(index).padStart(2, '0')}`,
      title: `Card ${index + 1}`,
      speed: 3,
      size: 3,
      habitat: 'Home',
      funFact: `Fun fact ${index + 1}.`,
      createdAt: 1000 + index,
    })));
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );

    const dialog = page.getByRole('dialog', { name: copy.notebook.cardTitle });
    await page.locator('[data-notebook-card-open]').click();
    await expect(dialog).toBeVisible();
    await page.locator('[data-notebook-card-name]').fill('Card 61');
    await page.locator('[data-notebook-card-fact]').fill('A brand new fact.');
    await page.locator('[data-notebook-card-save]').click();
    await expect(dialog).toBeHidden();

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.cards.v1') ?? 'null'),
    );
    expect(stored.cards).toHaveLength(61);
    expect(stored.cards[0].id).toBe('card-00');
    expect(stored.cards[0].title).toBe('Card 1');
    expect(stored.cards[60].title).toBe('Card 61');
  });

  test('at the limit the message shows and nothing is deleted', async ({
    page,
  }) => {
    await seedNotebookKidMode(page);
    await page.addInitScript((cards) => {
      if (window.localStorage.getItem('wonderbook.cards.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({ version: 1, cards }),
      );
    }, Array.from({ length: 300 }, (_, index) => ({
      id: `card-${String(index).padStart(3, '0')}`,
      title: `Card ${index + 1}`,
      speed: 3,
      size: 3,
      habitat: 'Home',
      funFact: `Fun fact ${index + 1}.`,
      createdAt: 1000 + index,
    })));
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await seedSavedPages(
      page,
      Array.from({ length: 200 }, (_, index) => ({
        id: `page-${String(index).padStart(3, '0')}-old`,
        createdAt: 1000 + index,
        thumbnail: index === 0 ? PINNED_THUMB : '',
      })),
    );

    // A new drawing page at the 200-page limit is refused and stays drawn.
    await drawStroke(page);
    await waitForSaved(page);
    await page.locator('[data-notebook-new]').click();
    const status = page.locator('[data-notebook-status]');
    await expect(status).toHaveAttribute('data-notebook-status', 'full');
    await expect(status).toContainText(copy.notebook.savesFull);
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '1',
    );
    await expect
      .poll(async () => {
        const ids = await readSavedPageIds(page);
        return {
          count: ids.length,
          oldest: ids.includes('page-000-old'),
          newest: ids.includes('page-199-old'),
        };
      })
      .toEqual({ count: 200, oldest: true, newest: true });

    // A new card at the 300-card limit is refused and stays filled in.
    const dialog = page.getByRole('dialog', { name: copy.notebook.cardTitle });
    await page.locator('[data-notebook-card-open]').click();
    await expect(dialog).toBeVisible();
    const toggle = page.locator('[data-notebook-card-use-drawing]');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await page.locator('[data-notebook-card-name]').fill('Card 301');
    await page.locator('[data-notebook-card-fact]').fill('It will not save.');
    await page.locator('[data-notebook-card-save]').click();
    const error = page.locator('[data-notebook-card-error]');
    await expect(error).toBeVisible();
    await expect(error).toContainText(copy.notebook.savesFull);
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-notebook-card-name]')).toHaveValue(
      'Card 301',
    );
    await expect(page.locator('[data-notebook-card-fact]')).toHaveValue(
      'It will not save.',
    );
    const storedCards = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.cards.v1') ?? 'null'),
    );
    expect(storedCards.cards).toHaveLength(300);
    expect(storedCards.cards[0].id).toBe('card-000');
    expect(storedCards.cards[299].id).toBe('card-299');
    expect(
      storedCards.cards.some(
        (card: { title?: string }) => card.title === 'Card 301',
      ),
    ).toBe(false);
    expect(await readSavedPageIds(page)).toHaveLength(200);
  });

  test('a failed card save leaves no extra drawing', async ({ page }) => {
    await openNotebook(page);
    await drawStroke(page);
    await waitForSaved(page);
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === 'wonderbook.cards.v1') {
          const error = new Error('full');
          error.name = 'QuotaExceededError';
          throw error;
        }
        return original.call(this, key, value);
      };
    });

    const dialog = page.getByRole('dialog', { name: copy.notebook.cardTitle });
    await page.locator('[data-notebook-card-open]').click();
    await expect(dialog).toBeVisible();
    const toggle = page.locator('[data-notebook-card-use-drawing]');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await page.locator('[data-notebook-card-name]').fill('No Save');
    await page.locator('[data-notebook-card-fact]').fill('The card fails.');
    await page.locator('[data-notebook-card-save]').click();
    const error = page.locator('[data-notebook-card-error]');
    await expect(error).toBeVisible();
    await expect(error).toContainText(copy.notebook.cardSaveFailed);
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-notebook-card-name]')).toHaveValue(
      'No Save',
    );
    expect(await readSavedPageIds(page)).toHaveLength(0);

    // A second try removes its own new drawing too.
    await page.locator('[data-notebook-card-save]').click();
    await expect(error).toBeVisible();
    await expect
      .poll(async () => (await readSavedPageIds(page)).length)
      .toBe(0);
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '1',
    );
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('deleting a drawing a card uses warns first and leaves the card plain', async ({
    page,
  }) => {
    await seedNotebookKidMode(page);
    await page.addInitScript((card) => {
      if (window.localStorage.getItem('wonderbook.cards.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({ version: 1, cards: [card] }),
      );
    }, {
      id: 'card-linked',
      title: 'Linked Dino',
      speed: 3,
      size: 4,
      habitat: 'Valley',
      funFact: 'It has a long tail.',
      createdAt: 5000,
      pageId: 'page-shared',
    });
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await seedSavedPages(page, [
      {
        id: 'page-shared',
        createdAt: 9000,
        thumbnail: PINNED_THUMB,
      },
    ]);

    await page.locator('[data-notebook-entries]').click();
    const entriesDialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(entriesDialog).toBeVisible();
    await page.locator('[data-entry-drawing-open="page-shared"]').click();
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    await expect(viewer).toBeVisible();
    const deleteBtn = viewer.locator('[data-notebook-drawing-delete]');

    // First tap asks again and says the card picture goes too.
    await deleteBtn.click();
    const warning = page.locator('[data-notebook-drawing-linked-warning]');
    await expect(warning).toBeVisible();
    await expect(warning).toContainText(copy.notebook.deleteDrawingUsed);
    await expect(deleteBtn).toContainText(copy.notebook.deleteDrawingUsedConfirm);
    expect(await readSavedPageIds(page)).toContain('page-shared');
    const storedBefore = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.cards.v1') ?? 'null',
      ),
    );
    expect(storedBefore.cards[0].pageId).toBe('page-shared');

    // Second tap removes the drawing and the card shows its plain look.
    await deleteBtn.click();
    await expect(viewer).toHaveCount(0);
    await expect(page.locator('[data-entry-drawing="page-shared"]')).toHaveCount(
      0,
    );
    await expect
      .poll(async () => (await readSavedPageIds(page)).includes('page-shared'))
      .toBe(false);
    const cardEntry = page.locator('[data-entry-card="card-linked"]');
    await expect(cardEntry.locator('[data-entry-card-picture]')).toHaveCount(0);
    await expect(cardEntry.locator('[data-entry-card-medallion]')).toBeVisible();
    const storedAfter = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.cards.v1') ?? 'null',
      ),
    );
    expect(storedAfter.cards[0].pageId).toBeUndefined();

    // Back closes My saves.
    await page.goBack();
    await expect(entriesDialog).toBeHidden();
  });

  test('short notebook copy fits at 360x740', async ({ page }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await page.setViewportSize({ width: 360, height: 740 });
    await openNotebook(page);

    // My saves chip stays whole inside a narrow phone.
    const entriesButton = page.locator('[data-notebook-entries]');
    await expect(entriesButton).toContainText('My saves');
    const chipBox = await entriesButton.boundingBox();
    expect(chipBox).not.toBeNull();
    expect(chipBox!.x).toBeGreaterThanOrEqual(0);
    expect(chipBox!.x + chipBox!.width).toBeLessThanOrEqual(360);

    // Sketch brush reads Pencil.
    await expect(page.locator('[data-notebook-brush="sketch"]')).toHaveAttribute(
      'aria-label',
      'Pencil',
    );

    // Fact card form uses Name and Home with no sideways cut off.
    await page.locator('[data-notebook-card-open]').click();
    const dialog = page.getByRole('dialog', { name: copy.notebook.cardTitle });
    await expect(dialog).toBeVisible();
    const labels = await dialog
      .locator('.notebook__field-label')
      .allTextContents();
    expect(labels).toContain('Name');
    expect(labels).toContain('Home');
    for (const field of [
      page.locator('[data-notebook-card-name]'),
      page.locator('[data-notebook-card-habitat]'),
    ]) {
      const box = await field.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    }
    const noSidewaysScroll = await dialog.evaluate((node) => {
      const panel = node.querySelector('.overlay__panel') ?? node;
      return panel.scrollWidth <= panel.clientWidth + 1;
    });
    expect(noSidewaysScroll).toBe(true);
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Make a fact card closes on Back one level while a new badge waits (T-FIX38c)', async ({
    page,
  }) => {
    await seedNotebookKidMode(page);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, ['blue-whale']);
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    await page.locator('[data-notebook-card-open]').click();
    const card = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    await expect(card).toBeVisible();

    await page.goBack();
    await expect(card).toBeHidden();
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.cards.v1'),
      ),
    ).toBeNull();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('Fact cards show their saved date beside the title', async ({
    page,
  }) => {
    await openSavedEntries(page);
    const dialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(dialog).toBeVisible();

    const fmt = (ms: number) =>
      new Date(ms).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
    for (const [id, createdAt] of [
      ['card-1', 1000],
      ['card-2', 2000],
    ] as const) {
      const card = page.locator(`[data-entry-card="${id}"]`);
      const date = card.locator('[data-entry-card-date]');
      await expect(date).toBeVisible();
      await expect(date).toHaveText(fmt(createdAt));
      await expect(date).toHaveText(/^[A-Z][a-z]{2} \d{1,2}$/);
      // Same top line as the card title, on the right like drawings.
      const titleBox = await card
        .locator('.entries__card-title')
        .boundingBox();
      const dateBox = await date.boundingBox();
      expect(titleBox).not.toBeNull();
      expect(dateBox).not.toBeNull();
      expect(Math.abs(titleBox!.y - dateBox!.y)).toBeLessThan(16);
      expect(dateBox!.x).toBeGreaterThan(titleBox!.x);
    }
  });

  test('a Drawing card keeps its own height beside a taller Fact card', async ({
    page,
  }) => {
    await openEntriesWithPages(page, [
      {
        id: 'page-row',
        createdAt: 3000,
        thumbnail: PINNED_THUMB,
      },
    ]);
    const list = page.locator('.entries__list');
    await expect(list).toBeVisible();
    await expect(list).toHaveCSS('align-items', 'start');

    const drawing = page.locator('[data-entry-drawing="page-row"]');
    const card = page.locator('[data-entry-card="card-2"]');
    const drawingBox = await drawing.boundingBox();
    const cardBox = await card.boundingBox();
    expect(drawingBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    // The taller Fact card never stretches the Drawing card to match.
    expect(drawingBox!.height).toBeLessThan(cardBox!.height - 20);
    if (page.viewportSize()!.width >= 900) {
      // Tablet puts both in one row, so the stretch bug would show here.
      expect(Math.abs(drawingBox!.y - cardBox!.y)).toBeLessThan(2);
      expect(cardBox!.x).toBeGreaterThan(drawingBox!.x);
    }
  });

  test('a drawing on Sky, Sand or Mint paper fills the viewer with that paper', async ({
    page,
  }) => {
    const papers = [
      { id: 'sky', paper: '#e4f0fb', rgb: 'rgb(228, 240, 251)' },
      { id: 'sand', paper: '#f7e8c6', rgb: 'rgb(247, 232, 198)' },
      { id: 'mint', paper: '#e4f5e9', rgb: 'rgb(228, 245, 233)' },
    ];
    await openEntriesWithPages(
      page,
      papers.map((entry, index) => ({
        id: `page-${entry.id}`,
        createdAt: 3000 + index,
        thumbnail: PINNED_THUMB,
        paper: entry.paper,
      })),
    );
    const entriesDialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    const viewer = page.getByRole('dialog', {
      name: copy.notebook.drawingViewerTitle,
    });
    for (const entry of papers) {
      await page.locator(`[data-entry-drawing-open="page-${entry.id}"]`).click();
      await expect(viewer).toBeVisible();
      const image = viewer.locator('[data-notebook-drawing-image]');
      await expect(image).toBeVisible();
      await expect(image).toHaveCSS('background-color', entry.rgb);
      // Back closes only the drawing preview.
      await page.goBack();
      await expect(viewer).toHaveCount(0);
      await expect(entriesDialog).toBeVisible();
    }
  });

  test('empty My saves has a 56px Start drawing button that closes only My saves (T-KID2)', async ({
    page,
  }) => {
    await openNotebook(page);
    const notebook = page.locator('[data-notebook]');
    await expect(notebook).toBeVisible();

    await page.locator('[data-notebook-entries]').click();
    const dialog = page.getByRole('dialog', {
      name: copy.notebook.entriesTitle,
    });
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-notebook-entries-empty]')).toHaveText(
      copy.notebook.entriesEmpty,
    );
    const mascot = dialog.locator('[data-rex-pose="drawing"]');
    await expect(mascot).toBeVisible();

    expect(copy.notebook.entriesStart).toBe('Start drawing');
    const start = dialog.locator('[data-notebook-entries-start]');
    await expect(start).toHaveText(copy.notebook.entriesStart);
    const box = (await start.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(56);
    expect(box.width).toBeGreaterThanOrEqual(56);

    // One tap returns to the drawing page and leaves the notebook open.
    await start.click();
    await expect(dialog).toBeHidden();
    await expect(notebook).toBeVisible();
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
  });

  test('T-NEW26b: My saves, fact card and stamp picker use the flat look with 20 saves', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedReadStories(page, ['blue-whale', 'cheetah']);
    await seedNotebookKidMode(page);
    const manyCards = Array.from({ length: 20 }, (_, index) => ({
      id: `many-${index + 1}`,
      title: `Fact ${index + 1}`,
      size: (index % 5) + 1,
      habitat: 'Somewhere',
      funFact: 'A short fact.',
      createdAt: 1000 + index,
      ...(index % 4 === 0 ? { photo: 'blue-whale.webp' } : {}),
    }));
    await page.addInitScript((cards) => {
      if (window.localStorage.getItem('wonderbook.cards.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({ version: 1, cards }),
      );
    }, manyCards);
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();

    const surfaceCard = normalizeCssColor(
      await computedToken(page, '--surface-card'),
    );
    const gold = normalizeCssColor(await computedToken(page, '--accent-gold'));

    // Fact card form: round stat choices, one yellow Save, white sheet.
    await page.locator('[data-notebook-card-open]').click();
    const form = page.locator('.overlay__panel--sheet');
    await expect(form).toBeVisible();
    const sheetBg = await form.evaluate(
      (node) => getComputedStyle(node).backgroundColor,
    );
    expect(normalizeCssColor(sheetBg)).toBe(surfaceCard);
    const pip = page.locator('[data-notebook-size="3"]');
    expect(
      await pip.evaluate((node) => getComputedStyle(node).borderTopLeftRadius),
    ).toBe('50%');
    const save = page.locator('[data-notebook-card-save]');
    await expect(save).toBeDisabled();
    await page.locator('[data-notebook-card-name]').fill('Jaguar');
    await page.locator('[data-notebook-card-fact]').fill('It swims well.');
    await expect(save).toBeEnabled();
    const saveStyle = await save.evaluate((node) => {
      const style = getComputedStyle(node);
      return { fill: style.backgroundImage, border: style.borderTopColor };
    });
    expect(saveStyle.fill).toContain(gold);
    expect(normalizeCssColor(saveStyle.border)).toBe(gold);
    await page.goBack();
    await expect(form).toBeHidden();

    // Stamp picker: white page, solid top bar, round size choices flat picked.
    await openNotebookStampPicker(page);
    const picker = page.locator('[data-notebook-stamps-panel]');
    await expect(picker).toBeVisible();
    const pickerBodyBg = await page
      .locator('[data-notebook-stamps-panel]')
      .evaluate((node) => {
        const body = node.closest('.modal__body');
        return body ? getComputedStyle(body).backgroundColor : '';
      });
    expect(normalizeCssColor(pickerBodyBg)).toBe(surfaceCard);
    const pickerBar = await page.locator('.stamps__top-bar').evaluate((node) => {
      const style = getComputedStyle(node);
      return { bg: style.backgroundColor, border: style.borderBottomWidth };
    });
    expect(normalizeCssColor(pickerBar.bg)).toBe(surfaceCard);
    expect(pickerBar.border).toBe('0px');
    const pickedSize = page.locator('[data-notebook-stamp-size="medium"]');
    const pickedStyle = await pickedSize.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        radius: parseFloat(style.borderTopLeftRadius),
        shadow: style.boxShadow,
      };
    });
    expect(pickedStyle.radius).toBeGreaterThanOrEqual(999);
    expect(pickedStyle.shadow).toBe('none');
    await page.goBack();
    await expect(picker).toBeHidden();

    // My saves: 20 cards, white page, solid top bar, rounded photos and cards.
    await page.locator('[data-notebook-entries]').click();
    const entries = page.locator('[data-notebook-entries-panel]');
    await expect(entries).toBeVisible();
    await expect(page.locator('[data-entry-card]')).toHaveCount(20);
    await expect(page.locator('[data-entry-card="many-20"]')).toBeVisible();
    const entriesBodyBg = await entries.evaluate((node) => {
      const body = node.closest('.modal__body');
      return body ? getComputedStyle(body).backgroundColor : '';
    });
    expect(normalizeCssColor(entriesBodyBg)).toBe(surfaceCard);
    const entriesBar = await page
      .locator('.entries__top-bar')
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return { bg: style.backgroundColor, border: style.borderBottomWidth };
      });
    expect(normalizeCssColor(entriesBar.bg)).toBe(surfaceCard);
    expect(entriesBar.border).toBe('0px');
    const cardRadius = parseFloat(
      await page
        .locator('[data-entry-card="many-20"]')
        .evaluate((node) => getComputedStyle(node).borderTopLeftRadius),
    );
    expect(cardRadius).toBeGreaterThanOrEqual(20);
    const photo = page.locator('[data-entry-card-picture="many-1"]');
    const photoRadius = parseFloat(
      await photo.evaluate((node) => getComputedStyle(node).borderTopLeftRadius),
    );
    expect(photoRadius).toBeGreaterThanOrEqual(20);
    await page.goBack();
    await expect(entries).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
  });

  test('notebook copy stays kid-simple with zero em dashes', () => {
    const strings: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (typeof value === 'string') {
        strings.push(value);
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

    walk(copy.notebook, 'notebook');
    walk(copy.tabs.notebook, 'tabs.notebook');
    expect(strings.length).toBeGreaterThan(20);
    const joined = strings.join(' ');
    expect(joined).not.toContain('—');
    expect(joined.toLowerCase()).not.toContain('offline');
    expect(joined.toLowerCase()).not.toContain('no ads');
  });
});
