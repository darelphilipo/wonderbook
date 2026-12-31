import { expect, test, type Page } from '@playwright/test';
import {
  FULL_STORIES,
  copy,
  openAllStories,
  pickShelf,
  searchFor,
} from './helpers';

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

for (const size of [
  { width: 1024, height: 768 },
  SHORT,
  { width: 1280, height: 800 },
] as const) {
  test(`tablet Notebook keeps every round tool in the dark panel and clear of the screen at ${size.width}x${size.height} (T-NEW26a)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await page.locator('[data-tab="notebook"]').click();
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
    await page.evaluate(() => document.fonts?.ready);

    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      ),
    ).toBeLessThanOrEqual(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);

    // Every tool group is open in the panel at once.
    for (const selector of [
      '[data-notebook-colors]',
      '[data-notebook-brushes]',
      '[data-notebook-tool-group]',
      '[data-notebook-papers]',
      '[data-notebook-stamps-group]',
    ]) {
      await expect(page.locator(selector)).toBeVisible();
    }

    const panel = await box(page, '[data-notebook-tools]');
    const panelLook = await page
      .locator('[data-notebook-tools]')
      .evaluate((node) => {
        const style = getComputedStyle(node);
        const probe = document.createElement('span');
        probe.style.color = 'var(--brand-lip)';
        document.body.append(probe);
        const token = getComputedStyle(probe).color;
        probe.remove();
        return {
          background: style.backgroundColor,
          token,
          radius: parseFloat(style.borderTopLeftRadius),
        };
      });
    expect(panelLook.background).toBe(panelLook.token);
    expect(panelLook.radius).toBeGreaterThanOrEqual(20);
    expect(panel.y).toBeGreaterThanOrEqual(STATUS_BAR - 1);
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(size.width);
    expect(panel.y + panel.height).toBeLessThanOrEqual(size.height);

    const tools = await page
      .locator('[data-notebook-tools] button')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const style = getComputedStyle(node);
          const rect = node.getBoundingClientRect();
          return {
            name: node.getAttribute('aria-label') ?? node.textContent ?? '',
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
            radius: parseFloat(style.borderTopLeftRadius),
            clipped: node.scrollWidth > node.clientWidth + 1,
          };
        }),
      );
    expect(tools).toHaveLength(19);
    for (const tool of tools) {
      expect(tool.width, tool.name).toBeGreaterThanOrEqual(56);
      expect(tool.height, tool.name).toBeGreaterThanOrEqual(56);
      expect(tool.radius, tool.name).toBeGreaterThanOrEqual(20);
      expect(tool.clipped, tool.name).toBe(false);
      expect(tool.left, tool.name).toBeGreaterThanOrEqual(panel.x - 1);
      expect(tool.right, tool.name).toBeLessThanOrEqual(
        panel.x + panel.width + 1,
      );
      expect(tool.top, tool.name).toBeGreaterThanOrEqual(STATUS_BAR - 1);
      expect(tool.bottom, tool.name).toBeLessThanOrEqual(size.height);
    }

    for (const selector of [
      '[data-notebook-undo]',
      '[data-notebook-redo]',
      '[data-notebook-new]',
      '[data-notebook-entries]',
      '[data-notebook-card-open]',
    ]) {
      const action = await box(page, selector);
      expect(action.y, selector).toBeGreaterThanOrEqual(STATUS_BAR - 1);
      expect(action.y + action.height, selector).toBeLessThanOrEqual(
        size.height,
      );
      expect(action.x + action.width, selector).toBeLessThanOrEqual(
        size.width,
      );
      expect(action.width, selector).toBeGreaterThanOrEqual(56);
      expect(action.height, selector).toBeGreaterThanOrEqual(56);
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

// On December 31 a real tablet showed blank paper under a turned drawing that
// could not be drawn on, so a line stopped at an edge nobody could see.
for (const [from, to] of [
  [SIDEWAYS, UPRIGHT],
  [UPRIGHT, SIDEWAYS],
  [
    { width: 1500, height: 940 },
    { width: 950, height: 1500 },
  ],
  [{ width: 1280, height: 800 }, { width: 800, height: 1280 }],
]) {
  test(`all paper can be drawn on after turning from ${from.width}x${from.height} to ${to.width}x${to.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(from);
    await page.goto('/');
    await page.locator('[data-tab="notebook"]').click();
    await draw(page);
    const before = await box(page, '[data-notebook-canvas]');
    await page.setViewportSize(to);
    await expect
      .poll(async () => {
        const area = await box(page, '[data-notebook-canvas]');
        return Math.abs(area.width / area.height - before.width / before.height);
      })
      .toBeLessThan(0.02);

    // Everything that looks like paper is the page itself.
    const strip = await page.locator('.notebook__stage').evaluate((node) => {
      const paper = node.querySelector('canvas')!.getBoundingClientRect();
      const around = node.getBoundingClientRect();
      const clear = getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)';
      return {
        left: paper.left - around.left,
        right: around.right - paper.right,
        top: paper.top - around.top,
        bottom: around.bottom - paper.bottom,
        clear,
      };
    });
    for (const side of ['left', 'right', 'top', 'bottom'] as const) {
      expect(strip[side], side).toBeGreaterThanOrEqual(0);
      if (!strip.clear) expect(strip[side], side).toBeLessThanOrEqual(3);
    }
    expect(Math.abs(strip.top - strip.bottom)).toBeLessThanOrEqual(1);
    expect(Math.abs(strip.left - strip.right)).toBeLessThanOrEqual(1);

    // It is as big as the space allows, and its last corner takes ink.
    const area = await box(page, '[data-notebook-canvas]');
    expect(Math.min(strip.left, strip.top)).toBeLessThanOrEqual(3);
    await page.mouse.click(area.x + area.width - 12, area.y + area.height - 12);
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '2',
    );
  });
}

test('a drawing started sideways stays big on a large upright tablet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'sets its own size');
  await page.setViewportSize({ width: 1500, height: 940 });
  await page.goto('/');
  await page.locator('[data-tab="notebook"]').click();
  await draw(page);
  await page.setViewportSize({ width: 950, height: 1500 });
  // The tools lie above the paper, so the paper gets the whole width.
  await expect
    .poll(async () => (await box(page, '[data-notebook-canvas]')).width)
    .toBeGreaterThan(700);
  const tools = await box(page, '[data-notebook-tools]');
  const paper = await box(page, '[data-notebook-canvas]');
  expect(tools.y + tools.height).toBeLessThanOrEqual(paper.y);
  expect(tools.height).toBeLessThan(260);
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight - innerHeight),
  ).toBeLessThanOrEqual(0);
});

test('the opened photo fits above its caption on short tablet screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.goto('/');
  await openAllStories(page);
  await page.locator('[data-article-card] button').first().click();
  await page.locator('[data-reader-photo-open]').first().click();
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

test('a tall photo stays whole above its caption and arrows stay put at 1200x640 and after turning', async ({
  page,
}) => {
  await page.route('**/blue-whale.webp', async (route) => {
    await route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="800"><rect width="400" height="800" fill="#2b6cb0"/></svg>',
    });
  });
  await page.setViewportSize(SHORT);
  await page.goto('/');
  await openAllStories(page);
  await page.locator('[data-article-open="blue-whale"]').click();
  await page.locator('[data-reader-photo-open]').click();
  const lightbox = page.locator('.overlay__panel--lightbox');
  await expect(lightbox).toBeVisible();

  const checkFits = async (size: { width: number; height: number }) => {
    const photo = await box(page, '.lightbox__img');
    const caption = await box(page, '.lightbox__caption');
    expect(photo.width / photo.height).toBeCloseTo(0.5, 1);
    expect(photo.x).toBeGreaterThanOrEqual(-1);
    expect(photo.x + photo.width).toBeLessThanOrEqual(size.width + 1);
    expect(photo.y).toBeGreaterThanOrEqual(STATUS_BAR - 1);
    expect(photo.y + photo.height).toBeLessThanOrEqual(caption.y + 1);
    const prev = await box(page, '[data-lightbox-prev]');
    const next = await box(page, '[data-lightbox-next]');
    for (const arrow of [prev, next]) {
      expect(arrow.width).toBeGreaterThanOrEqual(56);
      expect(arrow.height).toBeGreaterThanOrEqual(56);
      expect(arrow.x).toBeGreaterThanOrEqual(0);
      expect(arrow.x + arrow.width).toBeLessThanOrEqual(size.width + 1);
      expect(arrow.y).toBeGreaterThanOrEqual(STATUS_BAR - 1);
    }
  };

  await checkFits(SHORT);

  await page.setViewportSize(UPRIGHT);
  await expect
    .poll(async () => Math.round((await box(page, '.lightbox__img')).height))
    .toBeGreaterThan(0);
  await checkFits(UPRIGHT);

  await page.goBack();
  await expect(lightbox).toBeHidden();
  await expect(page.locator('[data-reader-body]')).toBeVisible();
});

test('there is no header, the rail picture clears the clock and the four tab names stay on one line at 640px height', async ({
  page,
}) => {
  await page.setViewportSize(SHORT);
  await page.addInitScript(() => {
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
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  await page.evaluate(() => document.fonts?.ready);
  await expect(page.locator('.app-shell > header')).toHaveCount(0);

  const rail = await box(page, '.tabbar');
  const trigger = await box(page, '[data-trophies-trigger]');
  expect(rail.y).toBeLessThanOrEqual(1);
  expect(rail.height).toBeGreaterThanOrEqual(SHORT.height - 1);
  expect(trigger.y).toBeGreaterThanOrEqual(STATUS_BAR);
  expect(trigger.y + trigger.height).toBeLessThanOrEqual(SHORT.height);

  const labels = await page.locator('.tabbar__label').evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        text: node.textContent ?? '',
        left: box.left,
        right: box.right,
        height: box.height,
        font: parseFloat(style.fontSize),
      };
    }),
  );
  expect(labels).toHaveLength(4);
  for (const label of labels) {
    expect(label.left, label.text).toBeGreaterThanOrEqual(rail.x - 1);
    expect(label.right, label.text).toBeLessThanOrEqual(rail.x + rail.width + 1);
    expect(label.height, label.text).toBeLessThanOrEqual(label.font * 1.6);
  }
});

for (const size of [
  { width: 1024, height: 768 },
  SHORT,
  UPRIGHT,
] as const) {
  test(`Explore uses the two-sided tablet layout at ${size.width}x${size.height} (T-NEW11)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await page.evaluate(() => document.fonts?.ready);
    const landscape = size.width >= 900;

    await expect(page.locator('.app-shell > header')).toHaveCount(0);
    const rail = await box(page, '.tabbar');
    const hero = await box(page, '[data-discovery-hero]');
    const sheet = await box(page, '[data-explore-shelf]:not([data-shelf-page])');
    const cta = await box(page, '.discovery-hero__cta');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // The photo's Read story button is seen without scrolling at every size.
    expect(cta.x).toBeGreaterThanOrEqual(0);
    expect(cta.x + cta.width).toBeLessThanOrEqual(size.width + 1);
    expect(cta.y).toBeGreaterThanOrEqual(0);
    expect(cta.y + cta.height).toBeLessThanOrEqual(size.height);

    // The words in the photo never overlap each other or leave the photo.
    const heroBoxes = await Promise.all(
      [
        '.discovery-hero__eyebrow',
        '.discovery-hero__title',
        '.discovery-hero__hook',
        '.discovery-hero__actions',
      ].map(async (selector) => {
        const found = await page.locator(selector).boundingBox();
        expect(found, selector).not.toBeNull();
        return found!;
      }),
    );
    for (const [index, box] of heroBoxes.entries()) {
      expect(box.x, `hero box ${index}`).toBeGreaterThanOrEqual(hero.x - 1);
      expect(box.x + box.width, `hero box ${index}`).toBeLessThanOrEqual(
        hero.x + hero.width + 1,
      );
      expect(box.y, `hero box ${index}`).toBeGreaterThanOrEqual(hero.y - 1);
      expect(box.y + box.height, `hero box ${index}`).toBeLessThanOrEqual(
        hero.y + hero.height + 1,
      );
      if (index > 0) {
        const previous = heroBoxes[index - 1];
        expect(box.y, `hero box ${index}`).toBeGreaterThanOrEqual(
          previous.y + previous.height - 1,
        );
      }
    }

    if (landscape) {
      // Tall sticky photo beside the shelf column, no sheet over the photo.
      const expectedWidth = Math.max(
        320,
        Math.min(392, (size.width - rail.width) * 0.36),
      );
      expect(hero.x).toBeCloseTo(rail.x + rail.width, 0);
      expect(hero.y).toBeCloseTo(0, 0);
      expect(hero.width).toBeCloseTo(expectedWidth, 0);
      expect(hero.height).toBeCloseTo(size.height, 0);
      expect(sheet.x).toBeCloseTo(hero.x + hero.width, 0);
      expect(sheet.y).toBeCloseTo(hero.y, 0);
      expect(sheet.width).toBeCloseTo(
        size.width - rail.width - hero.width,
        0,
      );
      const sticky = await page.locator('[data-discovery-hero]').evaluate((node) => {
        const style = getComputedStyle(node);
        return { position: style.position, top: style.top, radius: style.borderTopLeftRadius };
      });
      expect(sticky.position).toBe('sticky');
      expect(sticky.top).toBe('0px');
      expect(sticky.radius).toBe('0px');

      // Only the three round actions exist on the right, two tiles across.
      await expect(page.locator('[data-search-open]')).toHaveCount(1);
      await expect(page.locator('[data-surprise-me]')).toHaveCount(1);
      await expect(page.locator('.shelf__fav-filter')).toHaveCount(1);
      await expect(page.locator('[data-surprise-card]')).toHaveCount(0);
      await expect(page.locator('.shelf-rows .shelf__fav-filter')).toHaveCount(0);
      await expect(page.locator('.shelf-head__actions button')).toHaveCount(3);
      const headingBox = (await page.locator('.shelf-head h2').boundingBox())!;
      const actionsBox = (await page
        .locator('.shelf-head__actions')
        .boundingBox())!;
      expect(headingBox.x + headingBox.width).toBeLessThanOrEqual(
        actionsBox.x + 1,
      );
      expect(actionsBox.x + actionsBox.width).toBeLessThanOrEqual(
        sheet.x + sheet.width + 1,
      );
      const tileColumns = await page
        .locator('.shelf-tiles')
        .evaluate(
          (node) =>
            getComputedStyle(node).gridTemplateColumns
              .split(' ')
              .filter(Boolean).length,
        );
      expect(tileColumns).toBe(2);
      const tiles = await page.locator('.shelf-tile').evaluateAll((nodes) =>
        nodes.slice(0, 2).map((node) => node.getBoundingClientRect().toJSON()),
      );
      expect(tiles).toHaveLength(2);
      expect(tiles[0].top).toBeCloseTo(tiles[1].top, 0);
      expect(tiles[0].right).toBeLessThanOrEqual(tiles[1].left + 0.5);

      // Scrolling keeps the photo in place while the right side moves.
      await page.evaluate(() => window.scrollTo(0, 180));
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      const shownHero = await box(page, '[data-discovery-hero]');
      expect(shownHero.y).toBeCloseTo(0, 0);
    } else {
      // Under 900px the phone layout stays, with four tiles across when wide.
      expect(hero.width).toBeCloseTo(size.width, 0);
      expect(sheet.y).toBeCloseTo(hero.y + hero.height - 32, 0);
      expect(cta.y + cta.height).toBeLessThanOrEqual(sheet.y + 1);
      await expect(page.locator('[data-search-open]')).toHaveCount(1);
      await expect(page.locator('[data-surprise-me]')).toHaveCount(1);
      await expect(page.locator('.shelf__fav-filter')).toHaveCount(1);
      await expect(page.locator('.shelf-head__actions')).toHaveCount(0);
      await expect(page.locator('[data-surprise-card]')).toBeVisible();
      await expect(page.locator('.shelf-rows .shelf__fav-filter')).toBeVisible();
      const tileColumns = await page
        .locator('.shelf-tiles')
        .evaluate(
          (node) =>
            getComputedStyle(node).gridTemplateColumns
              .split(' ')
              .filter(Boolean).length,
        );
      expect(tileColumns).toBe(4);
    }

    // The last row clears the bottom edge or the phone bottom bar.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const allRow = await box(page, '.shelf-rows [data-category="all"]');
    const bottomLimit = landscape
      ? size.height
      : (await box(page, '.tabbar')).y;
    expect(allRow.y + allRow.height).toBeLessThanOrEqual(bottomLimit + 1);

    if (landscape) {
      // Tablet shelf pages keep a short top and three story cards across.
      await pickShelf(page, 'space');
      const shelfPage = page.locator('[data-shelf-page]');
      await expect(shelfPage).toBeVisible();
      const topBox = (await shelfPage
        .locator('[data-shelf-page-top]')
        .boundingBox())!;
      expect(topBox.height).toBeLessThanOrEqual(240);
      const columns = await shelfPage.locator('.shelf__grid').evaluate((node) =>
        getComputedStyle(node).gridTemplateColumns
          .split(' ')
          .filter(Boolean).length,
      );
      expect(columns).toBe(3);
    }
  });
}

test('Explore keeps Read story clear at 1200x640 with Extra large text (T-NEW11)', async ({
  page,
}) => {
  await page.setViewportSize(SHORT);
  await page.addInitScript(() => {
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
  await page.evaluate(() => document.fonts?.ready);

  await expect(page.locator('.app-shell > header')).toHaveCount(0);
  const hero = await box(page, '[data-discovery-hero]');
  const sheet = await box(page, '[data-explore-shelf]:not([data-shelf-page])');
  const cta = await box(page, '.discovery-hero__cta');
  expect(cta.y).toBeGreaterThanOrEqual(0);
  expect(cta.y + cta.height).toBeLessThanOrEqual(SHORT.height);
  expect(cta.x).toBeGreaterThanOrEqual(hero.x - 1);
  expect(cta.x + cta.width).toBeLessThanOrEqual(hero.x + hero.width + 1);

  // Every word and action stays inside the tall photo with no overlap.
  const boxes = await Promise.all(
    [
      '.discovery-hero__eyebrow',
      '.discovery-hero__title',
      '.discovery-hero__hook',
      '.discovery-hero__actions',
    ].map(async (selector) => (await page.locator(selector).boundingBox())!),
  );
  for (const [index, box] of boxes.entries()) {
    expect(box.x, `box ${index}`).toBeGreaterThanOrEqual(hero.x - 1);
    expect(box.x + box.width, `box ${index}`).toBeLessThanOrEqual(
      hero.x + hero.width + 1,
    );
    expect(box.y, `box ${index}`).toBeGreaterThanOrEqual(hero.y - 1);
    expect(box.y + box.height, `box ${index}`).toBeLessThanOrEqual(
      hero.y + hero.height + 1,
    );
    if (index > 0) {
      const previous = boxes[index - 1];
      expect(box.y, `box ${index}`).toBeGreaterThanOrEqual(
        previous.y + previous.height - 1,
      );
    }
  }
  expect(hero.width).toBeCloseTo(
    Math.max(320, Math.min(392, (SHORT.width - 148) * 0.36)),
    0,
  );
  expect(sheet.x).toBeCloseTo(hero.x + hero.width, 0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test('turning the tablet keeps the open shelf, typed words and place (T-NEW11)', async ({
  page,
}) => {
  await page.setViewportSize(SIDEWAYS);
  await page.goto('/');
  await pickShelf(page, 'space');
  const shelfPage = page.locator('[data-shelf-page]');
  await expect(shelfPage).toBeVisible();
  await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
    copy.explore.categories.space,
  );
  const place = await page.evaluate(async () => {
    window.scrollTo(0, 180);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    return window.scrollY;
  });
  expect(place).toBeGreaterThan(0);

  await page.setViewportSize(UPRIGHT);
  await expect(shelfPage).toBeVisible();
  await expect(shelfPage.locator('[data-shelf-page-title]')).toHaveText(
    copy.explore.categories.space,
  );
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBe(place);

  await page.setViewportSize(SIDEWAYS);
  await expect(shelfPage).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBe(place);

  // Back home, type words in Search, and turn again: page, words and place stay.
  await shelfPage.locator('[data-shelf-back]').click();
  await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
  await page.locator('[data-search-open]').click();
  const searchPage = page.locator('[data-search-page]');
  await expect(searchPage).toBeVisible();
  const input = page.locator('#explore-search');
  await input.fill('water');
  await expect(searchPage.locator('[data-shelf-results]')).toBeVisible();
  const searchPlace = await page.evaluate(async () => {
    window.scrollTo(0, 160);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    return window.scrollY;
  });
  expect(searchPlace).toBeGreaterThan(0);
  await page.evaluate(() => document.fonts?.ready);

  await page.setViewportSize(UPRIGHT);
  await expect(searchPage).toBeVisible();
  await expect(input).toHaveValue('water');
  await expect(searchPage.locator('[data-shelf-results]')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBe(searchPlace);
  await expect(page.locator('.tabbar')).toBeVisible();
  await expect(page.locator('.shelf-head__actions')).toHaveCount(0);

  await page.setViewportSize(SIDEWAYS);
  await expect(searchPage).toBeVisible();
  await expect(input).toHaveValue('water');
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBe(searchPlace);
});

const STORY_FIT_SIZES = [
  { width: 1024, height: 768, xlarge: false },
  { width: 1200, height: 640, xlarge: true },
  { width: 1280, height: 800, xlarge: false },
  { width: 750, height: 1130, xlarge: false },
] as const;

for (const size of STORY_FIT_SIZES) {
  test(`T-NEW16: longest story title and hook fit at ${size.width}x${size.height}${size.xlarge ? ' with Extra large text' : ''}`, async ({
    page,
  }) => {
    if (size.xlarge) {
      await page.addInitScript(() => {
        window.localStorage.setItem(
          'wonderbook.preferences.v1',
          JSON.stringify({
            readingLevel: 'explorer',
            textSize: 'xlarge',
            setupComplete: true,
          }),
        );
      });
    }
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/');
    const article = [...FULL_STORIES].sort(
      (a, b) =>
        b.title.length + b.hook.length - (a.title.length + a.hook.length),
    )[0]!;
    await searchFor(page, article.title);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-reader-body]')).toBeVisible();

    const fit = await dialog.evaluate((node) => {
      const head = node.querySelector('.reader__head')!.getBoundingClientRect();
      const hero = node.querySelector('.reader__hero')!.getBoundingClientRect();
      const title = node.querySelector('#article-reader-title')!;
      const hook = node.querySelector('.reader__hook')!;
      const titleBox = title.getBoundingClientRect();
      const hookBox = hook.getBoundingClientRect();
      const wordsInside = (el: Element) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return [...range.getClientRects()]
          .filter((rect) => rect.width > 0 && rect.height > 0)
          .every(
            (rect) =>
              rect.left >= head.left - 1 && rect.right <= head.right + 1,
          );
      };
      return {
        headBottom: head.bottom,
        heroHeight: hero.height,
        heroWidth: hero.width,
        headWidth: head.width,
        titleInside:
          titleBox.top >= head.top - 1 && titleBox.bottom <= head.bottom + 1,
        hookInside:
          hookBox.top >= head.top - 1 && hookBox.bottom <= head.bottom + 1,
        titleWordsInside: wordsInside(title),
        hookWordsInside: wordsInside(hook),
      };
    });
    expect(fit.titleInside).toBe(true);
    expect(fit.hookInside).toBe(true);
    expect(fit.titleWordsInside).toBe(true);
    expect(fit.hookWordsInside).toBe(true);
    if (size.width >= 900) {
      expect(fit.heroHeight).toBeGreaterThan(40);
      expect(Math.abs(fit.heroWidth - fit.headWidth)).toBeLessThanOrEqual(1);
    }

    await dialog.locator('[data-reader-photo-open]').click();
    const lightbox = page.locator('[data-photo-lightbox]');
    await expect(lightbox).toBeVisible();
    await page.goBack();
    await expect(lightbox).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
  });
}

test('T-NEW16: only the right story pane scrolls and the badge card clears the bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await openAllStories(page);
  await page.locator('[data-article-open="blue-whale"]').click();
  const dialog = page.getByRole('dialog', { name: 'Blue Whale' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-reader-body]')).toBeVisible();

  const head = (await dialog.locator('.reader__head').boundingBox())!;
  const sheet = dialog.locator('.reader__sheet');
  const pane = (await sheet.boundingBox())!;
  const bar = (await dialog.locator('.story-bar').boundingBox())!;
  expect(pane.x).toBeGreaterThanOrEqual(head.x + head.width - 1);
  expect(bar.x).toBeGreaterThanOrEqual(pane.x - 1);
  const scrolled = await sheet.evaluate((node) => {
    node.scrollTop = 300;
    return node.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(100);
  const body = dialog.locator('[data-modal-body]');
  expect(await body.evaluate((node) => node.scrollTop)).toBe(0);
  expect((await dialog.locator('.reader__head').boundingBox())!.y).toBeCloseTo(
    head.y,
    0,
  );
  expect((await dialog.locator('.story-bar').boundingBox())!.y).toBeCloseTo(
    bar.y,
    0,
  );

  await dialog.locator('[data-read-it]').scrollIntoViewIfNeeded();
  await dialog.locator('[data-read-it]').click();
  const badge = page.locator('[data-badge-celebration="first-story"]');
  await expect(badge).toBeVisible();
  const badgeBox = (await badge.boundingBox())!;
  expect(badgeBox.y + badgeBox.height).toBeLessThanOrEqual(bar.y + 1);
  await badge.locator('[data-badge-dismiss]').click();
  await expect(badge).toHaveCount(0);
  await page.goBack();
  await expect(dialog).toBeHidden();
});

test('T-NEW16: turning the tablet keeps the place in the story', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await openAllStories(page);
  await page.locator('[data-article-open="blue-whale"]').click();
  const dialog = page.getByRole('dialog', { name: 'Blue Whale' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-reader-body]')).toBeVisible();
  const sheet = dialog.locator('.reader__sheet');
  const place = await sheet.evaluate((node) => {
    node.scrollTop = 320;
    return node.scrollTop;
  });
  expect(place).toBeGreaterThan(100);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );

  await page.setViewportSize(UPRIGHT);
  await expect(dialog).toBeVisible();
  const body = dialog.locator('[data-modal-body]');
  await expect
    .poll(() => body.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(100);
  // The phone layout may be shorter, so the place clamps to its own end.
  const uprightPlace = await body.evaluate((node) => node.scrollTop);

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(dialog).toBeVisible();
  await expect
    .poll(() => sheet.evaluate((node) => node.scrollTop))
    .toBe(uprightPlace);
});

test('the Top 10 lists still fade at the edge after the tablet turns', async ({
  page,
}) => {
  const wrap = page.locator('[data-top10-lists-wrap]');
  await page.goto('/');
  await page.locator('[data-tab="top10"]').click();
  await expect(wrap).toHaveAttribute('data-fade-right', 'true');
  for (const size of [UPRIGHT, SIDEWAYS]) {
    await page.setViewportSize(size);
    await expect(wrap).toHaveAttribute('data-fade-right', 'true');
    await expect(wrap).toHaveAttribute('data-fade-left', 'false');
    // The end of the row still counts too, so the listener is on the new row.
    const row = wrap.locator('.top10__lists');
    await row.evaluate((node) => (node.scrollLeft = node.scrollWidth));
    await expect(wrap).toHaveAttribute('data-fade-right', 'false');
    await expect(wrap).toHaveAttribute('data-fade-left', 'true');
    await row.evaluate((node) => (node.scrollLeft = 0));
  }
});
