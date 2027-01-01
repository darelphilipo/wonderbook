import { expect, test, type Page } from '@playwright/test';
import { MORE_COLORS } from '../src/content/paintColors';
import { PAPERS } from '../src/storage/notebookDraft';
import { contrastRatio, copy, reloadSettled, seedKidMode } from './helpers';

/** More colors and Clear drawing in the Field Notebook. */

const FIRST_COLORS = [
  '#2b2118',
  '#c81d3a',
  '#d9531e',
  '#e8b500',
  '#15803d',
  '#1d4ed8',
  '#6d28d9',
  '#7a4b24',
];

async function openNotebook(page: Page): Promise<void> {
  await seedKidMode(page);
  await page.addInitScript(() => {
    const key = 'wonderbook.badges.v1';
    if (window.localStorage.getItem(key) !== null) return;
    window.localStorage.setItem(
      key,
      JSON.stringify({ version: 1, earned: {}, celebrated: ['first-drawing'] }),
    );
  });
  await page.goto('/');
  await goToNotebook(page);
}

async function goToNotebook(page: Page): Promise<void> {
  await page.locator('[data-tab="notebook"]').first().click();
  await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
}

async function drawLine(page: Page, y: number): Promise<void> {
  const box = (await page.locator('[data-notebook-canvas]').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * y, {
    steps: 6,
  });
  await page.mouse.up();
}

const inkAt = (page: Page, y: number) =>
  page.locator('[data-notebook-canvas]').evaluate((node, ny) => {
    const canvas = node as HTMLCanvasElement;
    const data = canvas
      .getContext('2d')!
      .getImageData(canvas.width / 2, Math.round(canvas.height * ny), 1, 1).data;
    return `#${[...data.slice(0, 3)]
      .map((part) => part.toString(16).padStart(2, '0'))
      .join('')}`;
  }, y);

const expectLines = (page: Page, count: number) =>
  expect(page.locator('[data-notebook-board]')).toHaveAttribute(
    'data-notebook-strokes',
    String(count),
  );

async function askToClear(page: Page): Promise<void> {
  const eraserTab = page.locator('[data-notebook-tool="eraser"], [data-notebook-brush="eraser"]');
  if (!(await page.locator('[data-notebook-clear]').isVisible())) {
    await eraserTab.first().click();
  }
  await page.locator('[data-notebook-clear]').click();
  await expect(page.locator('[data-notebook-clear-dialog]')).toBeVisible();
}

test('every paint shows on every paper and no two paints look alike', ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'Plain math, one run is enough.');
  const rgb = (hex: string) =>
    `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;
  for (const { id, value } of MORE_COLORS) {
    for (const paper of PAPERS) {
      expect(
        contrastRatio(rgb(value), rgb(paper.value)),
        `${id} on ${paper.id}`,
      ).toBeGreaterThanOrEqual(1.5);
    }
  }
  // Distance in OKLab, which follows what an eye sees.
  const lab = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const part = parseInt(hex.slice(at, at + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const all = [...FIRST_COLORS, ...MORE_COLORS.map(({ value }) => value)];
  for (const [index, first] of all.entries()) {
    for (const second of all.slice(index + 1)) {
      const a = lab(first);
      const b = lab(second);
      expect(
        Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
        `${first} and ${second}`,
      ).toBeGreaterThan(0.06);
    }
  }
});

test('a color from More colors draws, keeps its own dot and is still there after a reload', async ({
  page,
}) => {
  await openNotebook(page);
  const more = page.locator('[data-notebook-more-colors]');
  const sheet = page.locator('[data-notebook-more-colors-panel]');
  await more.click();
  await expect(sheet).toBeVisible();
  const dots = page.locator('[data-notebook-more-color]');
  await expect(dots).toHaveCount(MORE_COLORS.length);
  const looks = await dots.evaluateAll((all) =>
    all.map((node) => {
      const dot = node.firstElementChild!.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      return {
        dot: Math.min(dot.width, dot.height),
        square: Math.abs(dot.width - dot.height),
        tap: Math.min(box.width, box.height),
        name: node.getAttribute('aria-label'),
      };
    }),
  );
  for (const look of looks) {
    expect(look.dot).toBeGreaterThanOrEqual(56);
    expect(look.square).toBeLessThanOrEqual(1);
    expect(look.tap).toBeGreaterThanOrEqual(56);
    expect(look.name).toBeTruthy();
  }
  expect(new Set(looks.map(({ name }) => name)).size).toBe(MORE_COLORS.length);

  // Back closes only the sheet and changes nothing.
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
  await expect(page.locator('[data-notebook-color="charcoal"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const toolsBefore = await page.locator('[data-notebook-tools]').boundingBox();
  const sky = MORE_COLORS.find(({ id }) => id === 'sky-blue')!;
  await more.click();
  await page.locator('[data-notebook-more-color="sky-blue"]').click();
  await expect(sheet).toBeHidden();
  const extra = page.locator('[data-notebook-color="sky-blue"]');
  await expect(extra).toHaveAttribute('aria-pressed', 'true');
  await expect(extra).toBeInViewport({ ratio: 1 });
  // The new dot pushes nothing: the tools stay exactly as tall.
  expect(await page.locator('[data-notebook-tools]').boundingBox()).toEqual(
    toolsBefore,
  );

  await drawLine(page, 0.5);
  await expectLines(page, 1);
  expect(await inkAt(page, 0.5)).toBe(sky.value);

  // The dot stays when another color is picked, and the next one replaces it.
  await page.locator('[data-notebook-color="brown"]').click();
  await expect(extra).toHaveAttribute('aria-pressed', 'false');
  await extra.click();
  await expect(extra).toHaveAttribute('aria-pressed', 'true');
  await more.click();
  await expect(page.locator('[data-notebook-more-color="sky-blue"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.locator('[data-notebook-more-color="tan"]').click();
  await expect(extra).toHaveCount(0);
  await expect(page.locator('[data-notebook-color="tan"]')).toBeVisible();

  await expect(page.locator('[data-notebook-status]')).toHaveAttribute(
    'data-notebook-status',
    'saved',
  );
  await reloadSettled(page);
  await goToNotebook(page);
  await expectLines(page, 1);
  await expect.poll(() => inkAt(page, 0.5)).toBe(sky.value);
});

test('Clear asks first, Keep it and Back keep the drawing, and Undo brings it back', async ({
  page,
}, testInfo) => {
  await openNotebook(page);
  if (testInfo.project.name === 'phone') {
    await page.locator('[data-notebook-brush="eraser"]').click();
  }
  const clear = page.locator('[data-notebook-clear]');
  const undo = page.locator('[data-notebook-undo]');
  await expect(clear).toBeDisabled();
  await expect(undo).toBeDisabled();
  if (testInfo.project.name === 'phone') {
    await page.locator('[data-notebook-tool="brush"]').click();
  }
  await drawLine(page, 0.3);
  await drawLine(page, 0.6);
  await expectLines(page, 2);

  const dialog = page.locator('[data-notebook-clear-dialog]');
  await askToClear(page);
  await expect(dialog.getByText(copy.notebook.clearTitle)).toBeVisible();
  await page.locator('[data-notebook-clear-keep]').click();
  await expect(dialog).toBeHidden();
  await expectLines(page, 2);

  await askToClear(page);
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
  await expectLines(page, 2);

  await askToClear(page);
  await page.locator('[data-notebook-clear-yes]').click();
  await expect(dialog).toBeHidden();
  await expectLines(page, 0);
  await expect(clear).toBeDisabled();
  await expect(undo).toBeEnabled();
  await undo.click();
  await expectLines(page, 2);
  expect(await inkAt(page, 0.3)).toBe(FIRST_COLORS[0]);

  // A line drawn after Clear goes first, then the cleared drawing comes back.
  await askToClear(page);
  await page.locator('[data-notebook-clear-yes]').click();
  await expectLines(page, 0);
  await page
    .locator('[data-notebook-tool="brush"], [data-notebook-color="red"]')
    .first()
    .click();
  await drawLine(page, 0.8);
  await expectLines(page, 1);
  await undo.click();
  await expectLines(page, 0);
  await undo.click();
  await expectLines(page, 2);
});

test('Clear never touches My saves, and a new page forgets the cleared one', async ({
  page,
}) => {
  await openNotebook(page);
  await drawLine(page, 0.3);
  await expectLines(page, 1);
  await page.locator('[data-notebook-new]').click();
  await expectLines(page, 0);
  await expect(page.locator('[data-notebook-undo]')).toBeDisabled();

  await drawLine(page, 0.5);
  await askToClear(page);
  await page.locator('[data-notebook-clear-yes]').click();
  await expectLines(page, 0);
  await expect(page.locator('[data-notebook-undo]')).toBeEnabled();

  await page.locator('[data-notebook-entries]').click();
  await expect(page.locator('[data-notebook-entries-panel]')).toBeVisible();
  await expect(page.locator('[data-entry-drawing]')).toHaveCount(1);
});

/** Large and small tablets, both ways up. The small one upright is the phone layout. */
for (const [label, sideways, upright] of [
  ['large tablet', { width: 1500, height: 940 }, { width: 950, height: 1500 }],
  ['small tablet', { width: 1024, height: 768 }, { width: 750, height: 1130 }],
] as const) {
  for (const way of ['sideways', 'upright'] as const) {
    test(`a picked color and a cleared drawing survive turning a ${label} that starts ${way}`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'Sets its own sizes.');
      const [first, second] =
        way === 'sideways' ? [sideways, upright] : [upright, sideways];
      const shape = async () => {
        const box = (await page.locator('[data-notebook-canvas]').boundingBox())!;
        return box.width / box.height;
      };
      await page.setViewportSize(first);
      await openNotebook(page);
      const teal = MORE_COLORS.find(({ id }) => id === 'teal')!;
      await page.locator('[data-notebook-more-colors]').click();
      // The open sheet stays open when the tablet turns, and its dots still work.
      await page.setViewportSize(second);
      await expect(page.locator('[data-notebook-more-colors-panel]')).toBeVisible();
      await page.setViewportSize(first);
      await page.locator('[data-notebook-more-color="teal"]').click();
      await drawLine(page, 0.4);
      await expectLines(page, 1);
      const before = await shape();

      await page.setViewportSize(second);
      const dot = page.locator('[data-notebook-color="teal"]');
      await expect(dot).toHaveAttribute('aria-pressed', 'true');
      await expect(dot).toBeInViewport({ ratio: 1 });
      await expect.poll(shape).toBeCloseTo(before, 1);
      await drawLine(page, 0.7);
      await expectLines(page, 2);
      expect(await inkAt(page, 0.7)).toBe(teal.value);

      // Asked one way up, answered the other way up.
      await askToClear(page);
      await page.setViewportSize(first);
      await page.locator('[data-notebook-clear-yes]').click();
      await expectLines(page, 0);
      await page.setViewportSize(second);
      await page.locator('[data-notebook-undo]').click();
      await expectLines(page, 2);
      // It comes back in its own shape, never stretched.
      await expect.poll(shape).toBeCloseTo(before, 1);
      await expect.poll(() => inkAt(page, 0.4)).toBe(teal.value);
      await expect.poll(() => inkAt(page, 0.7)).toBe(teal.value);
    });
  }
}
