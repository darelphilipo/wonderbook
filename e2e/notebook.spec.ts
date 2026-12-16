import { expect, test, type Page } from '@playwright/test';
import { copy, seedKidMode } from './helpers';

async function openNotebook(page: Page): Promise<void> {
  await seedKidMode(page);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: copy.tabs.label })
    .getByRole('button', { name: copy.tabs.notebook.label })
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: copy.tabs.notebook.title }),
  ).toBeVisible();
  await expect(page.locator('[data-notebook]')).toBeVisible();
}

async function drawStroke(page: Page): Promise<void> {
  const canvas = page.locator('[data-notebook-canvas]');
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
    await page.reload();
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');

    await drawStroke(page);
    await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await waitForSaved(page);

    await page.reload();
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '2');
    await expect.poll(() => strokePixel(page)).not.toEqual([255, 253, 247, 255]);
  });

  test('asks before a new card and Back keeps the drawing', async ({
    page,
  }) => {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');

    await drawStroke(page);
    await waitForSaved(page);

    const dialog = page.getByRole('dialog', {
      name: copy.notebook.confirmTitle,
    });

    await page.locator('[data-notebook-new]').click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(copy.notebook.confirmBody)).toBeVisible();

    // Android / browser Back closes the question and keeps the art.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');

    // "Keep drawing" also leaves the page untouched.
    await page.locator('[data-notebook-new]').click();
    await expect(dialog).toBeVisible();
    await page.locator('[data-notebook-confirm-keep]').click();
    await expect(dialog).toBeHidden();
    await expect(board).toHaveAttribute('data-notebook-strokes', '1');

    await page.locator('[data-notebook-new]').click();
    await page.locator('[data-notebook-confirm-start]').click();
    await expect(dialog).toBeHidden();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
    await waitForSaved(page);

    await page.reload();
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-strokes', '0');
  });

  test('tool, color and paper controls are 56px and remember the paper', async ({
    page,
  }) => {
    await openNotebook(page);

    const controls = [
      ...(await page.locator('[data-notebook-color]').all()),
      ...(await page.locator('[data-notebook-brush]').all()),
      ...(await page.locator('[data-notebook-paper-swatch]').all()),
      ...(await page.locator('[data-notebook-undo]').all()),
      ...(await page.locator('[data-notebook-new]').all()),
    ];
    expect(controls.length).toBeGreaterThanOrEqual(16);
    for (const control of controls) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    const red = page.locator('[data-notebook-color="red"]');
    const blue = page.locator('[data-notebook-color="blue"]');
    const medium = page.locator('[data-notebook-brush="medium"]');
    const sketch = page.locator('[data-notebook-brush="sketch"]');
    const eraser = page.locator('[data-notebook-brush="eraser"]');

    await expect(medium).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-notebook-color="charcoal"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await red.click();
    await expect(red).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.locator('[data-notebook-color="charcoal"]'),
    ).toHaveAttribute('aria-pressed', 'false');

    // The light sketch pencil takes over from the color.
    await sketch.click();
    await expect(sketch).toHaveAttribute('aria-pressed', 'true');
    await expect(red).toHaveAttribute('aria-pressed', 'false');

    await eraser.click();
    await expect(eraser).toHaveAttribute('aria-pressed', 'true');
    await expect(medium).toHaveAttribute('aria-pressed', 'false');

    // Picking a color leaves the eraser and picks a brush again.
    await blue.click();
    await expect(blue).toHaveAttribute('aria-pressed', 'true');
    await expect(eraser).toHaveAttribute('aria-pressed', 'false');
    await expect(medium).toHaveAttribute('aria-pressed', 'true');

    const board = page.locator('[data-notebook-board]');
    await expect(board).toHaveAttribute('data-notebook-paper', 'cream');
    const sky = page.locator('[data-notebook-paper-swatch="sky"]');
    await sky.click();
    await expect(sky).toHaveAttribute('aria-pressed', 'true');
    await expect(board).toHaveAttribute('data-notebook-paper', 'sky');
    await waitForSaved(page);

    await page.reload();
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(board).toHaveAttribute('data-notebook-paper', 'sky');
    await expect(sky).toHaveAttribute('aria-pressed', 'true');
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

    if (testInfo.project.name === 'phone') {
      // Phone: canvas spans the content width with the tools below it.
      expect(c.width).toBeGreaterThanOrEqual(340);
      expect(c.height).toBeGreaterThanOrEqual(240);
      expect(t.y).toBeGreaterThanOrEqual(c.y + c.height);
    } else {
      // Tablet: tools sit in a left rail, canvas fills the rest.
      expect(t.x + t.width).toBeLessThanOrEqual(c.x + 1);
      expect(c.width).toBeGreaterThan(500);
      expect(c.height).toBeGreaterThanOrEqual(420);
    }

    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    expect(c.x + c.width).toBeLessThanOrEqual(viewport!.width);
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
