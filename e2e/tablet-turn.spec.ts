import { expect, test, type Page } from '@playwright/test';
import { openAllStories } from './helpers';

/** T-FIX66: a real tablet is shorter than 1024x768 and has a status bar. */
const SIDEWAYS = { width: 1200, height: 680 };
/** What is left on a real tablet that shows Android's own buttons. */
const SHORT = { width: 1200, height: 640 };
const UPRIGHT = { width: 750, height: 1130 };
const STATUS_BAR = 36;

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'tablet', 'tablet screens only');
  await page.setViewportSize(SIDEWAYS);
  await page.addInitScript((inset) => {
    window.localStorage.setItem(
      'wonderbook.preferences.v1',
      JSON.stringify({
        readingLevel: 'explorer',
        textSize: 'regular',
        setupComplete: true,
      }),
    );
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.setProperty(
        '--safe-area-inset-top',
        `${inset}px`,
      );
    });
  }, STATUS_BAR);
});

async function box(page: Page, selector: string) {
  const found = await page.locator(selector).first().boundingBox();
  expect(found, selector).not.toBeNull();
  return found!;
}

async function draw(page: Page): Promise<void> {
  const area = await box(page, '[data-notebook-canvas]');
  await page.mouse.move(area.x + area.width * 0.3, area.y + area.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 0.7, area.y + area.height * 0.7, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
    'data-notebook-strokes',
    '1',
  );
}

for (const size of [SIDEWAYS, SHORT]) {
  test(`sideways Notebook shows every tool without scrolling at ${size.height}px tall`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await page.locator('[data-tab="notebook"]').click();
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
    const extra = await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    );
    expect(extra).toBeLessThanOrEqual(0);
    for (const selector of [
      '.notebook__stage',
      '.notebook__actions--bottom',
      '[data-notebook-stamps]',
    ]) {
      const area = await box(page, selector);
      expect(area.y + area.height).toBeLessThanOrEqual(size.height);
    }
  });
}

test('a drawing keeps its shape when the tablet turns and after reload', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('[data-tab="notebook"]').click();
  await draw(page);
  const before = await box(page, '[data-notebook-canvas]');
  const shape = before.width / before.height;

  await page.setViewportSize(UPRIGHT);
  const ratio = async () => {
    const area = await box(page, '[data-notebook-canvas]');
    return Math.abs(area.width / area.height - shape);
  };
  await expect.poll(ratio).toBeLessThan(0.02);
  const turned = await box(page, '[data-notebook-canvas]');
  expect(turned.x).toBeGreaterThanOrEqual(0);
  expect(turned.x + turned.width).toBeLessThanOrEqual(UPRIGHT.width);

  await expect(page.locator('[data-notebook-status="saved"]')).toBeVisible();
  await page.reload();
  await page.locator('[data-tab="notebook"]').click();
  await expect.poll(ratio).toBeLessThan(0.02);

  // An empty page fills the space again.
  await page.locator('[data-notebook-undo]').click();
  await expect
    .poll(async () => (await box(page, '.notebook__stage')).width)
    .toBeGreaterThan(700);
});

test('the opened photo fits above its caption on short tablet screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.goto('/');
  await openAllStories(page);
  await page.locator('[data-article-card] button').first().click();
  await page.locator('[data-reader-photo]').first().click();
  await expect(page.locator('.lightbox__img')).toBeVisible();
  const photo = await box(page, '.lightbox__img');
  const caption = await box(page, '.lightbox__caption');
  expect(photo.y).toBeGreaterThanOrEqual(STATUS_BAR - 1);
  expect(photo.y + photo.height).toBeLessThanOrEqual(caption.y + 1);
  expect(photo.width / photo.height).toBeCloseTo(1.5, 1);
  await page.goBack();
  await expect(page.locator('.lightbox__img')).toHaveCount(0);
  await expect(page.locator('[data-reader-body]')).toBeVisible();
});

test('header buttons and their lips stay inside the header', async ({
  page,
}) => {
  await page.goto('/');
  const header = await box(page, '.topbar');
  const lips = await page
    .locator('.topbar__actions > button')
    .evaluateAll((buttons) =>
      buttons.map((button) => ({
        bottom: button.getBoundingClientRect().bottom,
        shadow: getComputedStyle(button).boxShadow,
      })),
    );
  expect(lips).toHaveLength(3);
  for (const lip of lips) {
    expect(lip.shadow).toMatch(/ 0px 0px 0px 0px$/);
    // The brass line is the last 2px of the header.
    expect(lip.bottom + 2).toBeLessThanOrEqual(header.y + header.height - 2);
  }
});
