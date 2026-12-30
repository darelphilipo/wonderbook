import { expect, type Locator, type Page } from '@playwright/test';
import en from '../src/i18n/en.json' with { type: 'json' };
import type { Copy } from '../src/i18n';
import { STARTER_ARTICLES, type ExploreArticle } from '../src/content/explore';
import { BADGE_IDS, BADGE_RULES } from '../src/content/progress';
import {
  mapStoryBody,
  type StoryBodySource,
} from '../src/content/storyLoader';
import starterPack from '../public/packs/starter/articles.json' with { type: 'json' };

export const copy: Copy = en;

const PACK_STORIES = new Map(
  (
    starterPack.articles as Array<StoryBodySource & { id: string }>
  ).map((article) => [article.id, article]),
);

/** Bundled index entries merged with their full story text for tests. */
export const FULL_STORIES: ExploreArticle[] = STARTER_ARTICLES.map(
  (article) => {
    const raw = PACK_STORIES.get(article.id);
    if (!raw) throw new Error(`Missing pack story for "${article.id}".`);
    return { ...article, ...mapStoryBody(raw) };
  },
);

/**
 * Adds test stories to the dev Explore module and answers their local story
 * file requests so the reader can load their text.
 */
export async function injectStories(
  page: Page,
  stories: Array<Record<string, unknown>>,
): Promise<void> {
  const injected = stories.map((story) => JSON.stringify(story)).join(',\n');
  await page.route('**/src/content/explore.ts*', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      'const STARTER_ARTICLES_BASE = [',
      `const STARTER_ARTICLES_BASE = [\n${injected},`,
    );
    await route.fulfill({ response, body });
  });
  for (const story of stories) {
    const raw: Record<string, unknown> = { ...story };
    if ('glossary' in raw) {
      raw.word_to_know = raw.glossary;
      delete raw.glossary;
    }
    const id = String(story.id);
    await page.route(`**/packs/starter/stories/${id}.json`, (route) =>
      route.fulfill({ json: raw }),
    );
  }
}
export const PHONE = { width: 390, height: 844 };
export const TABLET = { width: 1024, height: 768 };
export const SETUP_KEY = 'wonderbook.preferences.v1';

/** Pick an age on first-launch setup, hand it over and start exploring. */
export async function finishSetup(
  page: Page,
  level: 'explorer' | 'scholar' = 'explorer',
): Promise<void> {
  await page.locator(`.setup__level[data-level="${level}"]`).click();
  await page.getByRole('button', { name: copy.setup.cta }).click();
  await page
    .getByRole('button', { name: copy.setup.handoff.start })
    .click();
}

/**
 * Seed an already-completed grown-up setup so feature tests start in Kid Mode.
 * The setup spec opts out with ?setup=1 and keeps its own storage writes.
 */
/** Resolve a CSS custom property to the browser's computed color string. */
export async function computedToken(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
}

export function parseCssColor(value: string): number[] {
  const raw = value.trim();
  const hex = raw.match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1];
  if (hex) {
    const full =
      hex.length === 3
        ? hex
            .split('')
            .map((char) => char + char)
            .join('')
        : hex;
    return [0, 2, 4].map((index) =>
      parseInt(full.slice(index, index + 2), 16),
    );
  }
  const srgb = raw.match(
    /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*[\d.]+)?\)$/i,
  );
  if (srgb) {
    return srgb.slice(1, 4).map((part) => Number(part) * 255);
  }
  return raw.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [0, 0, 0];
}

/** Canonical rgb() string so color-mix() color(srgb ...) values compare equal. */
export function normalizeCssColor(value: string): string {
  const channels = parseCssColor(value)
    .slice(0, 3)
    .map((channel) => Math.round(channel));
  return `rgb(${channels.join(', ')})`;
}

export function relativeLuminance(value: string): number {
  const channels = parseCssColor(value).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return (
    0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  );
}

export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * Reload once any overlay history trim has settled. Closing an overlay calls
 * history.back(); reloading while that traversal is still in flight can abort
 * or time out. Wait until history.state reads the same on two polls in a row.
 */
export async function reloadSettled(page: Page): Promise<void> {
  let lastState: string | undefined;
  await expect
    .poll(
      async () => {
        const state = await page.evaluate(() =>
          JSON.stringify(window.history.state ?? null),
        );
        const stable = state === lastState;
        lastState = state;
        return stable;
      },
      { intervals: [75, 75, 150, 250, 500] },
    )
    .toBe(true);
  await page.reload();
}

export async function seedKidMode(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    if (window.location.search.includes('setup=1')) return;
    if (window.localStorage.getItem(key)) return;
    window.localStorage.setItem(
      key,
      JSON.stringify({ readingLevel: 'explorer', setupComplete: true }),
    );
  }, SETUP_KEY);
}

/**
 * Open Parents' Corner (unless its gate is already open), solve the math
 * gate, and wait for the unlocked settings panel. Returns the dialog locator.
 */
export async function unlockParents(
  page: Page,
  options: { gateOpen?: boolean } = {},
): Promise<Locator> {
  const dialog = page.getByRole('dialog', { name: copy.parents.title });
  if (!options.gateOpen) {
    await openParentsGate(page);
  }
  await expect(dialog).toBeVisible();
  const input = dialog.getByRole('textbox');
  const question = await dialog.locator('label').innerText();
  const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
  expect(numbers).not.toBeNull();
  await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
  await dialog.getByRole('button', { name: copy.parents.submit }).click();
  await expect(page.locator('[data-parents-rows]')).toBeVisible();
  return dialog;
}

/** Open one of the settings rows in Parents' Corner and return its dialog. */
export async function openParentsRow(
  page: Page,
  row: 'readers' | 'text' | 'pin' | 'log' | 'privacy' | 'reset',
): Promise<Locator> {
  await page.locator(`[data-parents-row="${row}"]`).click();
  const title =
    row === 'readers'
      ? copy.readers.sectionTitle
      : row === 'text'
        ? copy.parents.rowText
        : row === 'pin'
          ? copy.parents.pinTitle
          : row === 'log'
            ? copy.parents.rowLog
            : row === 'privacy'
              ? copy.parents.rowPrivacy
              : copy.parents.resetTitle;
  const dialog = page.getByRole('dialog', { name: title });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Clicks Show more until no more story cards can be added. */
export async function showAllCards(shelf: Locator): Promise<void> {
  const dismissals = shelf.page().locator('[data-badge-dismiss]');
  const more = shelf.locator('[data-show-more]');
  const cards = shelf.locator('[data-article-card]');
  await expect(cards.first()).toBeVisible();
  // A badge card can arrive at any moment and cover Show more, so each try
  // closes it first instead of looking for it only once.
  await expect(async () => {
    for (let step = 0; step < 30 && (await more.count()) > 0; step += 1) {
      if (await dismissals.first().isVisible()) {
        await dismissals.first().click({ timeout: 1500 });
      }
      const before = await cards.count();
      await more.click({ timeout: 1500 });
      await expect(cards).not.toHaveCount(before, { timeout: 1500 });
    }
    await expect(more).toHaveCount(0, { timeout: 1500 });
  }).toPass({ timeout: 20_000 });
}

/** Waits until no bar redraw has happened for half a second. */
export async function barsAreQuiet(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let timer = 0;
        const observer = new MutationObserver(() => wait());
        const wait = () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            observer.disconnect();
            resolve();
          }, 500);
        };
        observer.observe(document.body, {
          subtree: true,
          attributes: true,
          attributeFilter: ['data-repaint'],
        });
        wait();
      }),
  );
}

/** Every badge the app has today, with the ones it makes as stories grow. */
export const ALL_BADGE_IDS: string[] = BADGE_RULES.map((rule) => rule.id);

/**
 * Badge medals in My Trophies with an icon of their own. Growing badges such
 * as `stories-300` share one seal, so they are left out.
 */
export async function ownBadgeIcons(dialog: Locator): Promise<string[]> {
  return dialog.locator('[data-trophy-medallion]').evaluateAll(
    (nodes, own) =>
      nodes
        .filter((node) =>
          own.includes((node as HTMLElement).dataset.trophyMedallion ?? ''),
        )
        .map((node) => node.innerHTML),
    [...BADGE_IDS] as string[],
  );
}

/**
 * Marks every badge card as already seen, before the app opens. Use it in a
 * test that starts with stories read, so a late card never covers a button.
 * Badges a test saved itself are left alone.
 */
export async function seedSeenBadges(page: Page): Promise<void> {
  await page.addInitScript((ids) => {
    const key = 'wonderbook.badges.v1';
    if (window.localStorage.getItem(key) !== null) return;
    window.localStorage.setItem(
      key,
      JSON.stringify({ version: 1, earned: {}, celebrated: ids }),
    );
  }, ALL_BADGE_IDS);
}

/**
 * T-KID2: every number of badges ends in a tidy row. Takes badges away one by
 * one, so each possible last row is checked whatever number ships today, then
 * puts them back.
 */
export async function expectBalancedLastRow(
  grid: Locator,
  expectedColumns?: number,
): Promise<void> {
  const { columns, rows } = await grid.evaluate((node) => {
    const root = node as HTMLElement;
    const all = Array.from(root.children) as HTMLElement[];
    const columnCount =
      getComputedStyle(root).gridTemplateColumns.split(' ').length;
    const measured = [];
    for (let gone = 0; gone < columnCount; gone += 1) {
      if (gone > 0) all[all.length - gone].remove();
      const items = Array.from(root.children) as HTMLElement[];
      const boxes = items.map((item) => item.getBoundingClientRect());
      const last = boxes[boxes.length - 1];
      const box = root.getBoundingClientRect();
      measured.push({
        count: items.length,
        inLastRow: boxes.filter((b) => Math.abs(b.y - last.y) < 2).length,
        widthGap: Math.abs(last.width - boxes[0].width),
        offCenter: Math.abs(last.left - box.left - (box.right - last.right)),
      });
    }
    root.append(...all);
    return { columns: columnCount, rows: measured };
  });
  expect(columns).toBeGreaterThan(1);
  if (expectedColumns) expect(columns).toBe(expectedColumns);
  expect(rows.some((row) => row.inLastRow === 1)).toBe(true);
  for (const row of rows) {
    const label = `${row.count} badges`;
    expect(row.inLastRow, label).toBe(row.count % columns || columns);
    expect(row.widthGap, label).toBeLessThanOrEqual(1);
    if (row.inLastRow === 1) {
      expect(row.offCenter, label).toBeLessThanOrEqual(2);
    }
  }
}

/** Where each thing sits today. When a button moves, change it only here. */
export function trophiesButton(page: Page): Locator {
  return page.locator('[data-trophies-trigger]');
}

export async function goToTrophies(page: Page): Promise<void> {
  // T-NEW21a: on phones the button is on Explore home only, so leave another
  // tab or close a shelf/search page first and tap the real button.
  if (!(await trophiesButton(page).isVisible().catch(() => false))) {
    const leavePages = async () => {
      for (const name of ['[data-shelf-back]', '[data-search-back]']) {
        const back = page.locator(name);
        if (await back.isVisible().catch(() => false)) await back.click();
      }
    };
    await leavePages();
    const current = page.locator('.tabbar [data-tab][aria-current="page"]');
    const currentTab = (await current.count())
      ? await current.getAttribute('data-tab')
      : null;
    if (currentTab !== 'explore') {
      const explore = page.locator('.tabbar [data-tab="explore"]');
      if (await explore.isVisible().catch(() => false)) {
        await explore.click();
        await expect(page.locator('[data-explore-shelf]')).toBeVisible();
        // Explore comes back with the shelf page a kid left open.
        await leavePages();
      }
    }
  }
  await trophiesButton(page).click();
}

/** Close My Trophies with Back, when it is open. */
export async function closeTrophies(page: Page): Promise<void> {
  const panel = page.locator('[data-trophies-panel]');
  if (!(await panel.isVisible().catch(() => false))) return;
  await page.goBack();
  await expect(panel).toBeHidden();
}

/** Tap the lock. It lives in My Trophies, so that opens first when needed. */
export async function openParentsGate(page: Page): Promise<void> {
  if (!(await parentsButton(page).isVisible().catch(() => false))) {
    await goToTrophies(page);
  }
  await parentsButton(page).click();
}

/** Check the saved sound choice on its switch in My Trophies, then go back. */
export async function expectSound(
  page: Page,
  state: 'on' | 'muted',
): Promise<void> {
  if (!(await soundButton(page).isVisible().catch(() => false))) {
    await goToTrophies(page);
  }
  const mute = soundButton(page);
  await expect(mute).toHaveAttribute('data-sound-state', state);
  await expect(mute).toHaveAttribute('aria-pressed', String(state === 'on'));
  await expect(mute).toHaveAttribute('aria-label', copy.sound.label);
  await expect(page.locator('html')).toHaveAttribute(
    'data-sound',
    state === 'on' ? 'on' : 'off',
  );
  await closeTrophies(page);
}

/** Tap the sound switch in My Trophies, then go back to the screen below. */
export async function tapSoundSwitch(
  page: Page,
  next: 'on' | 'muted',
): Promise<void> {
  await goToTrophies(page);
  await soundButton(page).click();
  await expectSound(page, next);
}

/**
 * T-NEW21c: there is no header on any viewport, so the sound, lock and reader
 * controls live in My Trophies. Callers open My Trophies first.
 */
export function soundButton(page: Page): Locator {
  return page.locator('.trophies__top-bar [data-sound-toggle]').last();
}

export function parentsButton(page: Page): Locator {
  return page.locator('.trophies__top-bar [data-parents-trigger]').last();
}

export function readerSwitchButton(page: Page): Locator {
  return page.locator('[data-trophies-panel] [data-reader-switch]').last();
}

/** T-NEW20 controls on My Trophies, found inside its bar or panel. */
export function trophiesSoundButton(page: Page): Locator {
  return page.locator('.trophies__top-bar [data-sound-toggle]');
}

export function trophiesParentsButton(page: Page): Locator {
  return page.locator('.trophies__top-bar [data-parents-trigger]');
}

export function trophiesReadersButton(page: Page): Locator {
  return page.locator('[data-trophies-panel] [data-reader-switch]');
}

/** The Explore search box on its own page. Opens the page when not open. */
export async function searchBox(page: Page): Promise<Locator> {
  const box = page.locator('#explore-search');
  if ((await box.count()) === 0) {
    const open = page.locator('[data-search-open]');
    if (await open.isVisible()) {
      await open.click();
      await expect(box).toBeVisible();
    }
  }
  return box;
}

/** Type words into the Explore search box, opening its page when needed. */
export async function searchFor(page: Page, words: string): Promise<void> {
  const box = await searchBox(page);
  await box.fill(words);
}

/** Scroll a button to the middle, clear of the floating badge card and the
 * tab bar, then tap it for real. If anything still covers it, the tap fails,
 * because a kid could not tap it either. */
export async function tapInView(locator: Locator): Promise<void> {
  await locator.evaluate((node) =>
    node.scrollIntoView({ block: 'center', inline: 'nearest' }),
  );
  await locator.click();
}

/** Close the new-level full page with its one Got it button (T-NEW17b). */
export async function closeLevelPage(page: Page): Promise<void> {
  const levelPage = page.locator('[data-level-celebration]');
  await expect(levelPage).toBeVisible();
  await levelPage.locator('[data-badge-dismiss]').click();
  await expect(levelPage).toHaveCount(0);
}

/** Open the quiz full page from an open story (T-NEW15a). */
export async function openQuiz(page: Page): Promise<Locator> {
  const card = page.locator('[data-quiz-card]');
  await expect(card).toBeVisible();
  const opener = card.locator('[data-quiz-open]');
  await opener.evaluate((node) =>
    node.scrollIntoView({ block: 'center', inline: 'nearest' }),
  );
  await opener.click();
  const quiz = page.locator('[data-quiz-page] [data-reader-quiz]');
  await expect(quiz).toBeVisible();
  return quiz;
}

/** Open the All stories page from Explore home and wait for its first card. */
export async function openAllStories(page: Page): Promise<void> {
  const searchBack = page.locator('[data-search-back]');
  if (await searchBack.isVisible()) {
    await searchBack.click();
    await expect(searchBack).toBeHidden();
  }
  const shelfPage = page.locator('[data-shelf-page]');
  if (!(await shelfPage.isVisible())) {
    await tapInView(
      page.locator('[data-explore-shelf] .shelf-cat[data-category="all"]'),
    );
  }
  await expect(shelfPage).toBeVisible();
  await expect(shelfPage.locator('[data-article-card]').first()).toBeVisible();
}

/** Open one shelf page on Explore, or `all`, from the home part. */
export async function pickShelf(page: Page, shelf: string): Promise<void> {
  const searchBack = page.locator('[data-search-back]');
  if (await searchBack.isVisible()) {
    await searchBack.click();
    await expect(searchBack).toBeHidden();
  }
  const back = page.locator('[data-shelf-back]');
  if (await back.isVisible()) {
    await back.click();
    await expect(back).toBeHidden();
  }
  await tapInView(
    page.locator(
      `[data-explore-shelf] .shelf-cat[data-category="${shelf}"]`,
    ),
  );
  await expect(page.locator('[data-shelf-page]')).toBeVisible();
}
