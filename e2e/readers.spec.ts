import { expect, test, type Page } from '@playwright/test';
import { format } from '../src/i18n';
import {
  levelForXp,
  XP_PER_LONGER_STORY,
  XP_PER_STAR,
  XP_PER_STORY,
} from '../src/content/levels';
import {
  FULL_STORIES,
  closeTrophies,
  copy,
  goToTrophies,
  openAllStories,
  openQuiz,
  reloadSettled,
  seedKidMode,
  showAllCards,
  tapInView,
  trophiesButton,
  unlockParents,
  openParentsRow,
} from './helpers';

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

/**
 * Waits for Explore after the whole page loads again. Adding or switching a
 * reader does that, and it took 11 seconds on a browser slowed 8 times, so the
 * usual 5 seconds are not enough on CI (run #614).
 */
async function expectExploreLoaded(page: Page): Promise<void> {
  await expect(page.locator('[data-explore-shelf]')).toBeVisible({
    timeout: 25_000,
  });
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
  await expectExploreLoaded(page);
}

async function activeProfileId(page: Page): Promise<string> {
  return profiles(page, (api) => api.loadProfiles().active);
}

async function openSwitcher(page: Page) {
  const trigger = page.locator('[data-reader-switch]');
  // T-NEW21c: the reader switch lives in My Trophies on every viewport.
  if (!(await trigger.isVisible().catch(() => false))) {
    await goToTrophies(page);
  }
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
  const fromTrophies = await page.locator('[data-trophies-panel]').isVisible();
  await tile.click();
  await expect(page.locator('[data-reader-switcher]')).toHaveCount(0);
  await expectExploreLoaded(page);
  // My Trophies opens again by itself, a moment later on a slow phone.
  if (fromTrophies) {
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  }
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
  const trophies = page.locator('[data-trophies-panel]');
  if (await trophies.isVisible().catch(() => false)) {
    await page.locator('[data-trophies-back]').click();
    await expect(trophies).toBeHidden();
  }
  await page.locator('[data-tab="notebook"]').first().click();
  await expect(page.locator('[data-notebook]')).toBeVisible();
  await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await seedKidMode(page);
  await page.goto('/');
  await expectExploreLoaded(page);
});

test('one reader shows the reader picture and has no switch button', async ({
  page,
}) => {
  await expect(page.locator('[data-reader-switch]')).toHaveCount(0);
  const trigger = trophiesButton(page);
  await expect(trigger).toBeVisible();
  await expect(trigger.locator('.trophies-trigger__picture svg')).toHaveCount(1);
  await expect(trigger.locator('.trophies-trigger__picture')).toHaveClass(
    /reader-picture--paw/,
  );
  const box = (await trigger.boundingBox())!;
  expect(Math.round(box.width)).toBe(64);
  expect(Math.round(box.height)).toBe(64);
  await goToTrophies(page);
  await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  await expect(page.locator('[data-reader-switch]')).toHaveCount(0);
});

test('two readers show the reading picture and switch there and back', async ({
  page,
}) => {
  await addReader(page, 'Mia', 'fish', 'scholar');
  // Mia's own look, progress and Extra large text load when she starts reading.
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
    window.localStorage.setItem(
      'wonderbook.p2.read.v1',
      JSON.stringify(['blue-whale']),
    );
  });

  const trigger = trophiesButton(page);
  await expect(trigger.locator('.trophies-trigger__picture')).toHaveClass(
    /reader-picture--paw/,
  );
  const buttonBox = (await trigger.boundingBox())!;
  expect(Math.round(buttonBox.width)).toBe(64);
  expect(Math.round(buttonBox.height)).toBe(64);
  const markBox = (await trigger.locator('.trophies-trigger__picture').boundingBox())!;
  expect(Math.round(markBox.width)).toBe(47);
  expect(Math.round(markBox.height)).toBe(47);

  const dialog = await openSwitcher(page);
  await expect(page.locator('[data-reader-switch]')).toHaveCount(1);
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
  // Each reader tile carries their own round picture with their level ring.
  await expect(p1.locator('[data-ring-photo]')).toHaveCount(1);
  await expect(p2.locator('[data-ring-photo]')).toHaveCount(1);
  expect(Number(await p1.locator('[data-ring-photo]').getAttribute('data-ring-done'))).toBe(0);
  expect(
    Number(await p2.locator('[data-ring-photo]').getAttribute('data-ring-done')),
  ).toBeGreaterThan(0);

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
  await expect(trigger.locator('.trophies-trigger__picture')).toHaveClass(
    /reader-picture--paw/,
  );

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
  await expect(trigger.locator('.trophies-trigger__picture')).toHaveClass(
    /reader-picture--fish/,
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
  await expect(trigger.locator('.trophies-trigger__picture')).toHaveClass(
    /reader-picture--paw/,
  );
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
  await expectExploreLoaded(page);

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

test('four readers with the longest names fit at 360x740 with Extra large text', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'small phone edge case');
  await page.setViewportSize({ width: 360, height: 740 });
  await profiles(
    page,
    (api, arg) => {
      const names = JSON.parse(arg) as string[];
      return names.map((name, index) =>
        api.addProfile(name, ['fish', 'rocket', 'planet'][index], 'explorer'),
      );
    },
    JSON.stringify(['WWWWWWWWWWWW', 'MMMMMMMMMMMM', 'WWMWMWMWMWMW']),
  );
  await page.evaluate(() => {
    window.localStorage.setItem(
      'wonderbook.preferences.v1',
      JSON.stringify({
        readingLevel: 'explorer',
        textSize: 'xlarge',
        setupComplete: true,
      }),
    );
  });
  await reloadSettled(page);
  await expectExploreLoaded(page);
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'xlarge');

  const dialog = await openSwitcher(page);
  const tiles = dialog.locator('[data-reader-tile]');
  await expect(tiles).toHaveCount(4);
  for (const tile of await tiles.all()) {
    await expect(tile.locator('[data-ring-photo]')).toHaveCount(1);
    const name = tile.locator('.reader-tile__name');
    await expect(name).toBeVisible();
    const fits = await name.evaluate((node) => ({
      clientWidth: node.clientWidth,
      scrollWidth: node.scrollWidth,
    }));
    expect(fits.scrollWidth).toBeLessThanOrEqual(fits.clientWidth + 1);
  }
  const layout = await page.evaluate(() => {
    const switcher = document.querySelector<HTMLElement>('[data-reader-switcher]')!;
    const panel = switcher.closest<HTMLElement>('.overlay__panel')!;
    const panelBox = panel.getBoundingClientRect();
    const tileBoxes = [
      ...document.querySelectorAll<HTMLElement>('[data-reader-tile]'),
    ].map((tile) => {
      const box = tile.getBoundingClientRect();
      return { left: box.left, right: box.right };
    });
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      panelLeft: panelBox.left,
      panelRight: panelBox.right,
      tileBoxes,
    };
  });
  expect(layout.overflow).toBeLessThanOrEqual(1);
  expect(layout.panelLeft).toBeGreaterThanOrEqual(-1);
  expect(layout.panelRight).toBeLessThanOrEqual(361);
  for (const box of layout.tileBoxes) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(361);
  }
  await page.goBack();
  await expect(page.locator('[data-reader-switcher]')).toBeHidden();
});

test('a stroke drawn just before switching stays with the reader who drew it', async ({
  page,
}) => {
  // Two reader switches reload the whole app, so give this test room on busy CI.
  test.slow();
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

/** Everything saved for each reader: their keys and their drawings. */
async function savedByReader(page: Page): Promise<Record<string, string>> {
  return page.evaluate(async () => {
    const path = '/src/storage/localStore.ts';
    const store = await import(/* @vite-ignore */ path);
    const pagesPath = '/src/storage/notebookPages.ts';
    const art = await import(/* @vite-ignore */ pagesPath);
    const all: Record<string, string[]> = { p1: [], p2: [], p3: [], p4: [] };
    for (const key of store.savedKeys().sort()) {
      if (!store.isKidKey(key)) continue;
      all[store.kidOfKey(key)].push(`${key}=${localStorage.getItem(key)}`);
    }
    for (const id of (await art.listNotebookPageIds()).sort()) {
      const drawing = await art.getNotebookPageForCopy(id);
      all[art.kidOfPage(id)].push(JSON.stringify(drawing));
    }
    return Object.fromEntries(
      Object.entries(all).map(([kid, saved]) => [kid, saved.join('\n')]),
    );
  });
}

/** Got it on every waiting level page and badge card, as a kid would tap. */
async function closeCards(page: Page): Promise<void> {
  const button = page.locator('[data-badge-dismiss]');
  for (let quiet = 0; quiet < 3; ) {
    if (await button.first().isVisible().catch(() => false)) {
      await button.first().click();
      quiet = 0;
    } else quiet += 1;
    await page.waitForTimeout(120);
  }
}

type FamilyKid = {
  id: string;
  reads: string[];
  quiz: boolean;
  hearts: number;
  pages: number;
  draft: number;
  card: string;
  look: 'storybook' | 'space';
};

const SHELF = FULL_STORIES.filter(
  (story) => story.category === 'animals',
).map((story) => story.id);

/** Four kids who each do something else. The last one does nothing at all. */
const FAMILY: FamilyKid[] = [
  { id: 'p1', reads: SHELF.slice(0, 1), quiz: false, hearts: 1, pages: 1, draft: 1, card: '', look: 'storybook' },
  { id: 'p2', reads: SHELF.slice(1, 3), quiz: true, hearts: 0, pages: 2, draft: 0, card: 'Mia fish', look: 'space' },
  { id: 'p3', reads: SHELF.slice(3, 8), quiz: false, hearts: 2, pages: 0, draft: 2, card: '', look: 'storybook' },
  { id: 'p4', reads: [], quiz: false, hearts: 0, pages: 0, draft: 0, card: '', look: 'storybook' },
];

async function playAs(page: Page, kid: FamilyKid): Promise<void> {
  // My Trophies opens again after a switch made from there.
  await closeCards(page);
  await closeTrophies(page);
  for (const [index, id] of kid.reads.entries()) {
    await openAllStories(page);
    await showAllCards(page.locator('[data-explore-shelf]'));
    await tapInView(page.locator(`[data-article-open="${id}"]`).first());
    const reader = page.locator('.reader-page');
    await expect(reader).toBeVisible();
    if (index < kid.hearts) await reader.locator('[data-reader-favorite]').first().click();
    if (kid.quiz && index === 0) {
      const quiz = await openQuiz(page);
      for (let question = 0; question < 3; question += 1) {
        await quiz.locator('[data-quiz-choice]').first().click();
        if (question < 2) await page.locator('[data-quiz-next]').click();
      }
      await page.locator('[data-quiz-read-it]').click();
    } else {
      await tapInView(reader.locator('[data-read-it]'));
    }
    await closeCards(page);
    // The quiz page sits over the story, so it can take more than one Back.
    for (let back = 0; back < 3 && (await reader.isVisible()); back += 1) {
      await page.goBack();
      await closeCards(page);
    }
    await expect(reader).toBeHidden();
    await closeCards(page);
  }
  if (kid.pages || kid.draft || kid.card) {
    await openNotebook(page);
    const board = page.locator('[data-notebook-board]');
    for (let drawing = 0; drawing < kid.pages; drawing += 1) {
      await drawStroke(page);
      await expect(board).toHaveAttribute('data-notebook-strokes', '1');
      await tapInView(page.locator('[data-notebook-new]'));
      await expect(board).toHaveAttribute('data-notebook-strokes', '0');
      await closeCards(page);
    }
    if (kid.card) {
      await tapInView(page.locator('[data-notebook-card-open]'));
      await page.locator('[data-notebook-card-name]').fill(kid.card);
      await page.locator('[data-notebook-card-fact]').fill('It is fast.');
      await tapInView(page.locator('[data-notebook-card-save]'));
      await closeCards(page);
    }
    for (let stroke = 0; stroke < kid.draft; stroke += 1) await drawStroke(page);
    await expect(board).toHaveAttribute('data-notebook-strokes', String(kid.draft));
  }
  await goToTrophies(page);
  await page.locator(`[data-theme-option="${kid.look}"]`).click();
  await closeCards(page);
}

async function expectOnlyTheirs(page: Page, kid: FamilyKid): Promise<void> {
  await closeCards(page);
  if (!(await page.locator('[data-trophies-panel]').isVisible())) await goToTrophies(page);
  const panel = page.locator('[data-trophies-panel]');
  const stat = (name: string) => panel.locator(`[data-trophy-stat="${name}"]`);
  await expect(stat('stories')).toContainText(new RegExp(`^${kid.reads.length}\\D`));
  await expect(stat('stars')).toContainText(kid.quiz ? /^1\D/ : /^0\D/);
  await expect(stat('days')).toContainText(kid.reads.length ? /^1\D/ : /^0\D/);
  const longer = kid.id === 'p3' ? kid.reads.length : 0;
  const badges = [
    kid.reads.length >= 1 && 'first-story',
    kid.reads.length >= 5 && 'stories-5',
    kid.quiz && 'first-star',
    longer >= 3 && 'deep-diver',
    // A drawing counts once New page puts it in My saves.
    kid.pages > 0 && 'first-drawing',
    kid.card && 'first-card',
  ].filter(Boolean);
  expect(
    (
      await panel
        .locator('[data-trophy-badge][data-earned="true"]')
        .evaluateAll((nodes) =>
          nodes.map((node) => (node as HTMLElement).dataset.trophyBadge),
        )
    ).sort(),
  ).toEqual([...badges].sort());
  const xp =
    kid.reads.length * XP_PER_STORY +
    (kid.quiz ? XP_PER_STAR : 0) +
    longer * XP_PER_LONGER_STORY;
  await expect(
    panel.locator('[data-theme-option][aria-pressed="true"]'),
  ).toHaveAttribute('data-theme-option', kid.look);
  await openNotebook(page);
  await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
    'data-notebook-strokes',
    String(kid.draft),
  );
  await tapInView(page.locator('[data-notebook-entries]'));
  await expect(page.locator('[data-notebook-entries-panel]')).toBeVisible();
  await expect(page.locator('[data-notebook-entries-loading]')).toHaveCount(0);
  await expect(page.locator('[data-entry-drawing]')).toHaveCount(kid.pages);
  await expect(page.locator('[data-entry-card]')).toHaveCount(kid.card ? 1 : 0);
  await page.goBack();
  await page.locator('[data-tab="explore"]').first().click();
  await expect(trophiesButton(page)).toHaveAttribute(
    'aria-label',
    format(copy.levels.card.levelLabel, { level: levelForXp(xp) }),
  );
}

test('a family of four: reads, stars, badges, levels, looks and drawings never mix', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await addReader(page, 'Mia', 'fish');
  await addReader(page, 'Leo', 'rocket', 'scholar');
  await addReader(page, 'Zoe', 'bird');

  // Each one plays in turn. Only what belongs to them may change.
  for (const kid of FAMILY) {
    if ((await activeProfileId(page)) !== kid.id) {
      await openSwitcher(page);
      await switchReader(page, kid.id);
    }
    const before = await savedByReader(page);
    await playAs(page, kid);
    const after = await savedByReader(page);
    for (const other of FAMILY) {
      if (other.id !== kid.id) expect(after[other.id], `${kid.id} changed ${other.id}`).toBe(before[other.id]);
    }
  }

  // Everyone comes back in another order and finds only their own things.
  for (const kid of [FAMILY[2], FAMILY[0], FAMILY[3], FAMILY[1]]) {
    if ((await activeProfileId(page)) !== kid.id) {
      await openSwitcher(page);
      await switchReader(page, kid.id);
    }
    await expectOnlyTheirs(page, kid);
  }
});

test('switching with a story open lands on Explore and Back unwinds each layer', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'tablet',
    'on phones a full story covers the reader picture',
  );
  await addReader(page, 'Mia', 'fish');
  await openAllStories(page);
  await page.locator('[data-article-open]').first().click();
  const story = page.locator('.overlay--page');
  await expect(story).toBeVisible();
  await expect(story.locator('[data-reader-text]')).toBeVisible();

  await openSwitcher(page);
  await page.goBack();
  await expect(page.locator('[data-reader-switcher]')).toBeHidden();
  // The switcher closes back to My Trophies, and one more Back reaches the story.
  await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-trophies-panel]')).toBeHidden();
  await expect(story).toBeVisible();
  await expect(story.locator('[data-reader-text]')).toBeVisible();

  await openSwitcher(page);
  await switchReader(page, 'p2');
  expect(await activeProfileId(page)).toBe('p2');
  await expect(page.locator('.overlay--page')).toHaveCount(0);
  await expect(page.locator('.panel[data-tab="explore"]')).toBeVisible();
  await expectExploreLoaded(page);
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
    await expectExploreLoaded(page);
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

test('the reader picture stays 64px and never overflows at 345 and 360', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'narrow phone edge case');

  const measure = () =>
    page.evaluate(() => {
      const el = document.querySelector('[data-trophies-trigger]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        left: r.left,
        right: r.right,
        width: r.width,
        height: r.height,
      };
    });

  for (const width of [345, 360]) {
    const count = await profiles(page, (api) => api.loadProfiles().profiles.length);
    if (count > 1) {
      await profiles(page, (api) => api.deleteProfile('p2'));
    }
    await page.setViewportSize({ width, height: 740 });
    await reloadSettled(page);
    await expectExploreLoaded(page);
    const before = await measure();
    expect(before, `${width} one reader`).not.toBeNull();
    expect(before!.overflow, `${width} one reader`).toBeLessThanOrEqual(1);
    expect(Math.round(before!.width)).toBe(64);
    expect(Math.round(before!.height)).toBe(64);

    await addReader(page, 'Mia', 'fish');
    await page.setViewportSize({ width, height: 740 });
    const after = await measure();
    expect(after, `${width} two readers`).not.toBeNull();
    expect(after!.overflow, `${width} two readers`).toBeLessThanOrEqual(1);
    expect(Math.round(after!.width)).toBe(64);
    expect(Math.round(after!.height)).toBe(64);
    expect(after!.left).toBeGreaterThanOrEqual(0);
    expect(after!.right).toBeLessThanOrEqual(width + 1);
  }
});

test("readers stay out of Kid Mode and open first behind the gate", async ({
  page,
}) => {
  await expect(page.locator('[data-parents-readers]')).toHaveCount(0);
  await expect(page.locator('[data-readers-add]')).toHaveCount(0);

  const dialog = await unlockParents(page);
  await expect(page.locator('[data-parents-row="readers"]')).toContainText(
    format(copy.parents.rowReadersLine, { count: 1, max: 4 }),
  );
  const rowDialog = await openParentsRow(page, 'readers');
  const panel = rowDialog.locator('[data-parents-readers]');
  await expect(panel).toBeVisible();

  const row = panel.locator('[data-reader-row="p1"]');
  await expect(panel.locator('[data-reader-row]')).toHaveCount(1);
  await expect(row).toContainText('Reader 1');
  await expect(row).toHaveAttribute('data-reader-picture', 'paw');
  await expect(panel.locator('[data-reader-edit="p1"]')).toBeVisible();
  await expect(panel.locator('[data-reader-delete="p1"]')).toHaveCount(0);
  // One reader has nobody to change to, so the delete note stays away.
  await expect(panel.locator('[data-reader-delete-blocked]')).toHaveCount(0);
  await expect(panel.locator('[data-readers-add]')).toBeVisible();
  await expect(page.locator('[data-parents-settings-for]')).toHaveCount(0);

  await page.goBack();
  await expect(rowDialog).toBeHidden();
  await page.goBack();
  await expect(dialog).toBeHidden();
});

test('add, edit and delete readers updates My Trophies at once', async ({
  page,
}) => {
  await expect(page.locator('[data-reader-switch]')).toHaveCount(0);
  const dialog = await unlockParents(page);
  const rowDialog = await openParentsRow(page, 'readers');
  const panel = rowDialog.locator('[data-parents-readers]');
  await expect(panel).toBeVisible();

  // Add with a nickname, picture and reading level.
  await panel.locator('[data-readers-add]').click();
  const addForm = panel.locator('[data-reader-form="add"]');
  await expect(addForm).toBeVisible();
  const saveButton = addForm.locator('[data-reader-form-save]');
  await expect(saveButton).toBeEnabled();
  await addForm.locator('[data-reader-name-input]').fill('Mia');
  await addForm.locator('[data-reader-picture-option="fish"]').click();
  await addForm.locator('.setup__level[data-level="scholar"]').click();
  await saveButton.click();
  await expect(addForm).toHaveCount(0);

  const row = panel.locator('[data-reader-row="p2"]');
  await expect(row).toBeVisible();
  await expect(row).toContainText('Mia');
  await expect(row).toHaveAttribute('data-reader-picture', 'fish');
  const added = await profiles(page, (api) => api.loadProfiles());
  expect(added.profiles.find((reader) => reader.id === 'p2')).toEqual({
    id: 'p2',
    name: 'Mia',
    avatar: 'fish',
  });
  expect(
    await page.evaluate(
      () =>
        JSON.parse(
          window.localStorage.getItem('wonderbook.p2.preferences.v1') ?? 'null',
        )?.readingLevel,
    ),
  ).toBe('scholar');

  // The My Trophies switch shows at once, and two-reader copy appears.
  const trigger = page.locator('[data-reader-switch]');
  await expect(trigger).toBeVisible();
  await expect(page.locator('[data-parents-settings-for]')).toHaveText(
    format(copy.readers.settingsFor, { name: 'Reader 1' }),
  );

  // Edit changes nickname and picture only. Leaving without saving changes nothing.
  await panel.locator('[data-reader-edit="p2"]').click();
  const editForm = panel.locator('[data-reader-form="edit"]');
  await expect(editForm).toBeVisible();
  await expect(editForm.locator('input[type="radio"]')).toHaveCount(0);
  await expect(
    editForm.locator('[data-reader-picture-option="fish"]'),
  ).toHaveAttribute('data-selected', 'true');
  const taken = editForm.locator('[data-reader-picture-option="paw"]');
  await expect(taken).toBeDisabled();
  await expect(taken).toContainText(copy.readers.taken);
  await expect(
    editForm.locator('[data-reader-picture-option="fish"]'),
  ).toBeEnabled();
  await editForm.locator('[data-reader-name-input]').fill('Zoe');
  await editForm.locator('[data-reader-form-cancel]').click();
  await expect(editForm).toHaveCount(0);
  await expect(row).toContainText('Mia');
  await expect(row).toHaveAttribute('data-reader-picture', 'fish');

  await panel.locator('[data-reader-edit="p2"]').click();
  await editForm.locator('[data-reader-name-input]').fill('Leo');
  await editForm.locator('[data-reader-picture-option="rocket"]').click();
  await editForm.locator('[data-reader-form-save]').click();
  await expect(editForm).toHaveCount(0);
  await expect(row).toContainText('Leo');
  await expect(row).toHaveAttribute('data-reader-picture', 'rocket');
  expect(
    (await profiles(page, (api) => api.loadProfiles())).profiles[1],
  ).toEqual({ id: 'p2', name: 'Leo', avatar: 'rocket' });

  // Delete takes two taps and lists what goes.
  await panel.locator('[data-reader-delete="p2"]').click();
  const confirm = panel.locator('[data-reader-delete-confirm="p2"]');
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText(
    format(copy.readers.deletePrompt, { name: 'Leo' }),
  );
  await expect(confirm).toContainText(copy.readers.deleteIntro);
  for (const item of copy.readers.deleteItems) {
    await expect(confirm).toContainText(item);
  }
  await expect(confirm).toContainText(copy.readers.deleteWarning);
  expect(
    (await profiles(page, (api) => api.loadProfiles())).profiles,
  ).toHaveLength(2);
  await confirm.locator('[data-reader-delete-cancel]').click();
  await expect(confirm).toHaveCount(0);
  await expect(row).toBeVisible();

  await panel.locator('[data-reader-delete="p2"]').click();
  await confirm.locator('[data-reader-delete-confirm-button]').click();
  await expect(panel.locator('[data-reader-row="p2"]')).toHaveCount(0);
  await expect(page.locator('[data-reader-switch]')).toHaveCount(0);
  expect(
    (await profiles(page, (api) => api.loadProfiles())).profiles.map(
      (reader) => reader.id,
    ),
  ).toEqual(['p1']);
  await expect(page.locator('[data-parents-settings-for]')).toHaveCount(0);

  await page.goBack();
  await expect(rowDialog).toBeHidden();
  const logRow = await openParentsRow(page, 'log');
  await expect(logRow.locator('#parents-log-title')).toHaveText(
    copy.parents.readingLogTitle,
  );
  await page.goBack();
  await expect(logRow).toBeHidden();
  await expect(page.locator('[data-parents-row="readers"]')).toContainText(
    format(copy.parents.rowReadersLine, { count: 1, max: 4 }),
  );
  await page.goBack();
  await expect(dialog).toBeHidden();
});

test('four readers is the most and rows stay editable', async ({ page }) => {
  await profiles(page, (api) => {
    api.addProfile('Leo', 'rocket', 'explorer');
    api.addProfile('Sam', 'fish', 'scholar');
    api.addProfile('Ann', 'leaf', 'explorer');
  });
  await reloadSettled(page);
  await expectExploreLoaded(page);
  await unlockParents(page);
  const rowDialog = await openParentsRow(page, 'readers');

  const panel = rowDialog.locator('[data-parents-readers]');
  await expect(panel.locator('[data-reader-row]')).toHaveCount(4);
  await expect(panel.locator('[data-readers-add]')).toHaveCount(0);
  await expect(panel.locator('[data-readers-max]')).toHaveText(
    copy.readers.maxReached,
  );
  for (const id of ['p1', 'p2', 'p3', 'p4']) {
    await expect(panel.locator(`[data-reader-edit="${id}"]`)).toBeVisible();
  }
  await expect(panel.locator('[data-reader-delete="p1"]')).toHaveCount(0);
  await expect(panel.locator('[data-reader-delete-blocked]')).toHaveText(
    copy.readers.deleteBlocked,
  );
  for (const id of ['p2', 'p3', 'p4']) {
    await expect(panel.locator(`[data-reader-delete="${id}"]`)).toBeVisible();
  }
});

test('the reader who is reading now cannot be deleted, and two-reader copy names them', async ({
  page,
}) => {
  await addReader(page, 'Mia', 'fish');
  await profiles(page, (api) => api.chooseProfile('p2'));
  await reloadSettled(page);
  await expectExploreLoaded(page);
  const dialog = await unlockParents(page);
  const rowDialog = await openParentsRow(page, 'readers');
  const panel = rowDialog.locator('[data-parents-readers]');

  await expect(panel.locator('[data-reader-delete="p2"]')).toHaveCount(0);
  await expect(
    panel.locator('[data-reader-row="p2"] [data-reader-delete-blocked]'),
  ).toHaveText(copy.readers.deleteBlocked);
  await expect(panel.locator('[data-reader-delete="p1"]')).toBeVisible();
  await expect(panel.locator('[data-reader-edit="p2"]')).toBeVisible();
  await expect(page.locator('[data-parents-settings-for]')).toHaveText(
    format(copy.readers.settingsFor, { name: 'Mia' }),
  );
  await page.goBack();
  await expect(rowDialog).toBeHidden();

  const logRow = await openParentsRow(page, 'log');
  await expect(logRow.locator('#parents-log-title')).toHaveText(
    format(copy.readers.logTitle, { name: 'Mia' }),
  );
  await page.goBack();
  await expect(logRow).toBeHidden();

  const resetRow = await openParentsRow(page, 'reset');
  const reset = resetRow.locator('[data-parents-reset]');
  await expect(reset).toContainText(copy.readers.resetBodyMany);
  await reset.locator('[data-parents-reset-button]').click();
  await expect(
    reset.locator('[data-parents-reset-confirm]'),
  ).toContainText(copy.readers.resetConfirmMany);
  await reset.locator('[data-parents-reset-cancel]').click();
  await page.goBack();
  await expect(resetRow).toBeHidden();

  const privacyRow = await openParentsRow(page, 'privacy');
  await privacyRow.locator('[data-parents-privacy-button]').click();
  const privacy = page.getByRole('dialog', {
    name: copy.parents.privacyTitle,
  });
  await expect(privacy).toContainText(
    'Reader nicknames stay on this device only.',
  );
  await page.goBack();
  await expect(privacy).toHaveCount(0);
  await page.goBack();
  await expect(privacyRow).toBeHidden();
  await page.goBack();
  await expect(dialog).toBeHidden();
});

test('a failed reader delete shows an error line and keeps the reader', async ({
  page,
}) => {
  await addReader(page, 'Mia', 'fish');
  await unlockParents(page);
  const rowDialog = await openParentsRow(page, 'readers');
  const panel = rowDialog.locator('[data-parents-readers]');
  const row = panel.locator('[data-reader-row="p2"]');
  await expect(row).toBeVisible();
  await panel.locator('[data-reader-delete="p2"]').click();
  const confirm = panel.locator('[data-reader-delete-confirm="p2"]');
  await expect(confirm).toBeVisible();

  await page.evaluate(() => {
    const storage = window as unknown as {
      __originalSetItem?: typeof Storage.prototype.setItem;
    };
    storage.__originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
      if (key === 'wonderbook.profiles.v1') throw new Error('blocked');
      return storage.__originalSetItem!.call(this, key, value);
    };
  });
  await confirm.locator('[data-reader-delete-confirm-button]').click();
  const alert = confirm.locator('[data-reader-error="delete"]');
  await expect(alert).toBeVisible();
  await expect(alert).toHaveText(copy.readers.deleteError);
  await expect(row).toBeVisible();
  expect(
    (await profiles(page, (api) => api.loadProfiles())).profiles,
  ).toHaveLength(2);

  await page.evaluate(() => {
    const storage = window as unknown as {
      __originalSetItem?: typeof Storage.prototype.setItem;
    };
    Storage.prototype.setItem = storage.__originalSetItem!;
  });
  await expect(
    confirm.locator('[data-reader-delete-confirm-button]'),
  ).toBeEnabled();
  await confirm.locator('[data-reader-delete-confirm-button]').click();
  await expect(panel.locator('[data-reader-row="p2"]')).toHaveCount(0);
});

test('readers panel and add form fit at 360 with Extra large text', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone text size check');
  await page.setViewportSize({ width: 360, height: 740 });
  await seedKidMode(page);
  await page.addInitScript(() => {
    const key = 'wonderbook.preferences.v1';
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    window.localStorage.setItem(
      key,
      JSON.stringify({ ...JSON.parse(raw), textSize: 'xlarge' }),
    );
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute(
    'data-text-size',
    'xlarge',
  );
  await unlockParents(page);
  const rowDialog = await openParentsRow(page, 'readers');
  const panel = rowDialog.locator('[data-parents-readers]');
  await expect(panel).toBeVisible();

  await panel.locator('[data-readers-add]').click();
  const form = panel.locator('[data-reader-form="add"]');
  await expect(form).toBeVisible();
  await form.locator('[data-reader-name-input]').fill('Alexandria');

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  const boxes = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return null;
    const panelEl = dialog.querySelector('[data-parents-readers]');
    const buttons = [...dialog.querySelectorAll('button')].filter((node) => {
      const r = node.getBoundingClientRect();
      return r.width > 2 && r.height > 2 && node.checkVisibility();
    });
    const small = buttons
      .filter((node) => node.getBoundingClientRect().height < 56)
      .map((node) => (node.textContent ?? '').trim());
    const overflow = [
      ...(panelEl?.querySelectorAll('button, input') ?? []),
    ]
      .filter((node) => {
        const r = node.getBoundingClientRect();
        const parent = panelEl!.getBoundingClientRect();
        return r.left < parent.left - 1 || r.right > parent.right + 1;
      })
      .map((node) => (node.textContent ?? '').trim());
    const dialogOverflow =
      dialog.scrollWidth - dialog.clientWidth;
    return { small, overflow, dialogOverflow };
  });
  expect(boxes).not.toBeNull();
  expect(boxes!.small).toEqual([]);
  expect(boxes!.overflow).toEqual([]);
  expect(boxes!.dialogOverflow).toBeLessThanOrEqual(1);
  const pictureButtons = form.locator('[data-reader-picture-option]');
  await expect(pictureButtons).toHaveCount(8);
  for (const button of await pictureButtons.all()) {
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(56);
  }
});

// One test per size: three sizes in one test ran out of time on slow machines.
for (const [width, textSize] of [
  [360, 'xlarge'],
  [390, 'regular'],
  [750, 'large'],
] as const) {
  test(`picture names never break in the middle of a word (${width} ${textSize})`, async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await page.evaluate((size) => {
      const key = 'wonderbook.preferences.v1';
      const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
      localStorage.setItem(key, JSON.stringify({ ...saved, textSize: size }));
    }, textSize);
    await page.reload();
    await unlockParents(page);
    await openParentsRow(page, 'readers');
    await page.locator('[data-readers-add]').click();
    const broken = await page
      .locator('.reader-form__picture-name')
      .evaluateAll((names) =>
        names
          .filter((name) => {
            const range = document.createRange();
            range.selectNodeContents(name);
            const box = name.parentElement!.getBoundingClientRect();
            const text = range.getBoundingClientRect();
            return (
              range.getClientRects().length > 1 ||
              text.left < box.left ||
              text.right > box.right
            );
          })
          .map((name) => name.textContent),
      );
    expect(broken, `${width} ${textSize}`).toEqual([]);
  });
}

for (const [width, height, textSize] of [
  [390, 844, 'standard'],
  [360, 740, 'xlarge'],
  [1024, 768, 'standard'],
] as const) {
  test(`the close X never lies on a reader at ${width}x${height} with ${textSize} text`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'sets its own sizes');
    await page.setViewportSize({ width, height });
    await profiles(page, (api) => [api.addProfile('Mia', 'fish', 'explorer')]);
    await page.evaluate((size) => {
      localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'explorer', textSize: size, setupComplete: true }),
      );
    }, textSize);
    await reloadSettled(page);
    await expectExploreLoaded(page);
    const dialog = await openSwitcher(page);
    const close = (await dialog.locator('.overlay__close').boundingBox())!;
    const title = (await dialog.locator('.overlay__title').boundingBox())!;
    expect(title.x + title.width, 'title beside the X').toBeLessThanOrEqual(close.x + 1);
    for (const tile of await dialog.locator('[data-reader-tile]').all()) {
      const box = (await tile.boundingBox())!;
      expect(box.y, 'card under the X').toBeGreaterThanOrEqual(close.y + close.height);
    }
  });
}
