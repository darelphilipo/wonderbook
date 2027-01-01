import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
  DISCOVERY_ROTATION,
  articlePhotoFile,
  articlePhotoSrc,
  todaysDiscovery,
} from '../src/content/explore';
import { SHELVES } from '../src/content/shelves';
import { THEMES } from '../src/content/themes';
import {
  FULL_STORIES,
  contrastRatio as tokenContrast,
  copy,
  reloadSettled,
  seedKidMode,
  SETUP_KEY,
  unlockParents,
  openParentsRow,
  seedSeenBadges,
  finishSetup,
  computedToken,
  goToTrophies,
  openAllStories,
  searchBox,
  closeTrophies,
} from './helpers';

/**
 * T10b-1: real-pixel contrast check for the Space theme.
 *
 * axe skips text drawn on gradients and color-mix() tints, so this check
 * samples the actual pixels behind each visible text box. Text is made
 * transparent, a screenshot is taken, and every text box compares its CSS
 * color with the median pixel color of that same box.
 */

/** The page color of each look, as it is written and as the browser says it. */
const [DAY, SPACE] = THEMES.map(({ themeColor }) => ({
  hex: themeColor,
  rgb: `rgb(${[1, 3, 5].map((at) => parseInt(themeColor.slice(at, at + 2), 16)).join(', ')})`,
}));

type Box = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type TextTarget = {
  text: string;
  label: string;
  rect: Box;
  color: string;
  fontSize: number;
  fontWeight: number;
  large: boolean;
  medallion: boolean;
};

type Collected = {
  targets: TextTarget[];
  dpr: number;
};

type ContrastFailure = {
  text: string;
  label: string;
  color: string;
  background: string;
  ratio: number;
  required: number;
};

const MIN_NORMAL_RATIO = 4.5;
const MIN_LARGE_RATIO = 3;

/** Three very light and three very dark real photos used for contrast checks. */
const LIGHT_DARK_PHOTO_IDS = [
  'bones-and-skeleton',
  'batteries',
  'printing-press',
  'black-holes',
  'jupiter-red-spot',
  'voyager-1',
];

async function collectTextTargets(
  page: Page,
  scopeSelector = 'body',
): Promise<Collected> {
  return page.evaluate((scope) => {
    const root = document.querySelector(scope) ?? document.body;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA']);
    const MEDALLION_SELECTOR = [
      '.wb-medallion',
      '.level-card__medallion',
      '.trophies-trigger',
      '.top10-card__rank',
      '.stamps__ring',
    ].join(', ');
    const DISABLED_SELECTOR = [
      'button:disabled',
      'input:disabled',
      'select:disabled',
      'textarea:disabled',
      '[aria-disabled="true"]',
    ].join(', ');

    const obstacles = Array.from(document.querySelectorAll('body *')).filter(
      (node) => {
        if (node.closest('[inert], [aria-hidden="true"]')) return false;
        const style = getComputedStyle(node);
        if (style.position !== 'fixed' && style.position !== 'sticky') {
          return false;
        }
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      },
    );

    const effectiveOpacity = (element: Element): number => {
      let value = 1;
      let node: Element | null = element;
      while (node && node !== document.documentElement) {
        const opacity = Number(getComputedStyle(node).opacity);
        if (Number.isFinite(opacity)) value *= opacity;
        node = node.parentElement;
      }
      return value;
    };

    const layerZ = (node: Element): number => {
      let current: Element | null = node;
      while (current && current !== document.documentElement) {
        const value = Number.parseInt(getComputedStyle(current).zIndex, 10);
        if (Number.isFinite(value)) return value;
        current = current.parentElement;
      }
      return 0;
    };

    const blockedByBar = (element: Element, rect: DOMRect): boolean => {
      const cx = Math.min(
        viewportWidth - 1,
        Math.max(0, (rect.left + rect.right) / 2),
      );
      const cy = Math.min(
        viewportHeight - 1,
        Math.max(0, (rect.top + rect.bottom) / 2),
      );
      const elementLayer = layerZ(element);
      return obstacles.some((bar) => {
        if (bar === element || bar.contains(element) || element.contains(bar)) {
          return false;
        }
        if (layerZ(bar) < elementLayer) return false;
        const barRect = bar.getBoundingClientRect();
        return (
          cx >= barRect.left &&
          cx <= barRect.right &&
          cy >= barRect.top &&
          cy <= barRect.bottom
        );
      });
    };

    const clippedBox = (rect: DOMRect): Box | null => {
      const left = Math.max(0, rect.left);
      const top = Math.max(0, rect.top);
      const right = Math.min(viewportWidth, rect.right);
      const bottom = Math.min(viewportHeight, rect.bottom);
      if (right - left < 1 || bottom - top < 1) return null;
      return { left, top, right, bottom };
    };

    const coveredByOtherElement = (element: Element, box: Box): boolean => {
      const cx = (box.left + box.right) / 2;
      const cy = (box.top + box.bottom) / 2;
      const top = document.elementFromPoint(cx, cy);
      if (!top) return true;
      return !(
        top === element ||
        element.contains(top) ||
        top.contains(element)
      );
    };

    const labelFor = (element: Element): string => {
      const tag = element.tagName.toLowerCase();
      const cls =
        typeof element.className === 'string' && element.className.trim()
          ? `.${element.className.trim().split(/\s+/).slice(0, 2).join('.')}`
          : '';
      return `${tag}${cls}`;
    };

    const makeTarget = (
      element: Element,
      rect: DOMRect,
      text: string,
      color: string,
      fontSize: number,
      fontWeight: number,
      medallion: boolean,
    ): TextTarget | null => {
      if (element.closest('[inert]')) return null;
      if (SKIP_TAGS.has(element.tagName)) return null;
      if (element.closest(DISABLED_SELECTOR)) return null;
      if (element.closest('.sr-only')) return null;
      const style = getComputedStyle(element);
      if (style.visibility === 'hidden' || style.visibility === 'collapse') {
        return null;
      }
      if (style.display === 'none') return null;
      if (Number(style.opacity) === 0) return null;
      if (effectiveOpacity(element) < 0.9) return null;
      if (!color || color === 'rgba(0, 0, 0, 0)' || color === 'transparent') {
        return null;
      }
      const box = clippedBox(rect);
      if (!box) return null;
      if (blockedByBar(element, new DOMRect(box.left, box.top, box.right - box.left, box.bottom - box.top))) {
        return null;
      }
      if (coveredByOtherElement(element, box)) return null;
      const large =
        fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      return {
        text: text.replace(/\s+/g, ' ').trim().slice(0, 48),
        label: labelFor(element),
        rect: box,
        color,
        fontSize,
        fontWeight,
        large,
        medallion,
      };
    };

    const targets: TextTarget[] = [];
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
    );
    let node = walker.nextNode();
    while (node) {
      const text = node.textContent ?? '';
      if (text.trim().length > 0 && node.parentElement) {
        const parent = node.parentElement;
        const range = document.createRange();
        range.selectNodeContents(node);
        const rect = range.getBoundingClientRect();
        if (rect.width >= 1 && rect.height >= 1) {
          const style = getComputedStyle(parent);
          const fontSize = parseFloat(style.fontSize) || 16;
          const weightText = style.fontWeight;
          const fontWeight =
            weightText === 'bold'
              ? 700
              : Number.parseInt(weightText, 10) || 400;
          const target = makeTarget(
            parent,
            rect,
            text,
            style.color,
            fontSize,
            fontWeight,
            Boolean(parent.closest(MEDALLION_SELECTOR)),
          );
          if (target) targets.push(target);
        }
      }
      node = walker.nextNode();
    }

    // Empty search / form fields show placeholder text, which needs the same
    // real-pixel contrast check as regular text.
    for (const field of scope === 'body'
      ? Array.from(
          document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
            'input[placeholder], textarea[placeholder]',
          ),
        )
      : []) {
      if (field.value || field.disabled || field.closest('[inert]')) continue;
      const placeholder = field.placeholder.trim();
      if (!placeholder) continue;
      const rect = field.getBoundingClientRect();
      const style = getComputedStyle(field);
      const placeholderStyle = getComputedStyle(field, '::placeholder');
      const color = placeholderStyle.color || style.color;
      const target = makeTarget(
        field,
        rect,
        placeholder,
        color,
        parseFloat(style.fontSize) || 16,
        Number.parseInt(style.fontWeight, 10) || 400,
        false,
      );
      if (target) targets.push(target);
    }

    return { targets, dpr: window.devicePixelRatio || 1 };
  }, scopeSelector);
}

function parseColor(value: string): [number, number, number, number] | null {
  const raw = value.trim();
  const srgb = raw.match(
    /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/i,
  );
  if (srgb) {
    return [
      Number(srgb[1]) * 255,
      Number(srgb[2]) * 255,
      Number(srgb[3]) * 255,
      srgb[4] ? Number(srgb[4]) : 1,
    ];
  }
  const match = raw.match(/rgba?\(([^)]+)\)/i);
  if (!match) return null;
  const parts = match[1]
    .split(/[,\s/]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length < 3 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }
  return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function luminance(rgb: [number, number, number]): number {
  const channels = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928
      ? value / 12.92
      : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  return (
    0.2126 * channels[0] +
    0.7152 * channels[1] +
    0.0722 * channels[2]
  );
}

function contrastRatio(
  foreground: [number, number, number],
  background: [number, number, number],
): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

async function checkVisibleTextContrast(
  page: Page,
  screen: string,
  scopeSelector = 'body',
): Promise<{ checked: number; failures: ContrastFailure[] }> {
  await page.evaluate(() => document.fonts.ready);
  const { targets, dpr } = await collectTextTargets(page, scopeSelector);
  expect(targets.length, `${screen} should have visible text`).toBeGreaterThan(
    0,
  );

  await page.evaluate(() => {
    const style = document.createElement('style');
    style.id = 't10b-hide-text';
    style.textContent = `
      *, *::before, *::after {
        color: transparent !important;
        -webkit-text-fill-color: transparent !important;
        text-shadow: none !important;
      }
      input::placeholder, textarea::placeholder {
        color: transparent !important;
        -webkit-text-fill-color: transparent !important;
      }
    `;
    document.head.appendChild(style);
  });
  let shot: Buffer;
  try {
    shot = await page.screenshot({ type: 'png' });
  } finally {
    await page.evaluate(() => {
      document.getElementById('t10b-hide-text')?.remove();
    });
  }
  const { data, info } = await sharp(shot)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const channels = info.channels;

  const failures: ContrastFailure[] = [];
  for (const target of targets) {
    const x0 = Math.max(0, Math.floor(target.rect.left * dpr));
    const y0 = Math.max(0, Math.floor(target.rect.top * dpr));
    const x1 = Math.min(info.width - 1, Math.ceil(target.rect.right * dpr) - 1);
    const y1 = Math.min(info.height - 1, Math.ceil(target.rect.bottom * dpr) - 1);
    if (x1 < x0 || y1 < y0) continue;

    const width = x1 - x0 + 1;
    const height = y1 - y0 + 1;
    const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 300)));
    const reds: number[] = [];
    const greens: number[] = [];
    const blues: number[] = [];
    for (let y = y0; y <= y1; y += stride) {
      for (let x = x0; x <= x1; x += stride) {
        const offset = (y * info.width + x) * channels;
        reds.push(data[offset]);
        greens.push(data[offset + 1]);
        blues.push(data[offset + 2]);
      }
    }
    const background: [number, number, number] = [
      median(reds),
      median(greens),
      median(blues),
    ];
    const parsed = parseColor(target.color);
    if (!parsed) continue;
    const [r, g, b, alpha] = parsed;
    const opacity = Math.min(1, Math.max(0, alpha));
    const foreground: [number, number, number] = [
      r * opacity + background[0] * (1 - opacity),
      g * opacity + background[1] * (1 - opacity),
      b * opacity + background[2] * (1 - opacity),
    ];
    const ratio = contrastRatio(foreground, background);
    const required =
      target.large || target.medallion ? MIN_LARGE_RATIO : MIN_NORMAL_RATIO;
    if (ratio + 0.005 < required) {
      failures.push({
        text: target.text,
        label: `${target.label} (${target.fontSize}px/${target.fontWeight})`,
        color: target.color,
        background: `rgb(${background.join(', ')})`,
        ratio: Math.round(ratio * 100) / 100,
        required,
      });
    }
  }
  return { checked: targets.length, failures };
}

async function expectThemeContrast(
  page: Page,
  theme: string,
  screen: string,
  scopeSelector = 'body',
  minChecked = 6,
): Promise<void> {
  const { checked, failures } = await checkVisibleTextContrast(
    page,
    screen,
    scopeSelector,
  );
  expect(checked, `${screen} checked too few text boxes`).toBeGreaterThanOrEqual(
    minChecked,
  );
  expect(
    failures,
    `${screen} low contrast text in ${theme}:\n${failures
      .map(
        (failure) =>
          `- "${failure.text}" ${failure.label} color ${failure.color} on ${failure.background} = ${failure.ratio}:1 (needs ${failure.required}:1)`,
      )
      .join('\n')}`,
  ).toEqual([]);
}

async function checkMainScreenContrast(
  page: Page,
  look: 'day' | 'space',
): Promise<void> {
  const theme = look === 'space' ? 'Space' : 'Day';
  await page.goto('/');
  if (look === 'space') {
    await page.evaluate(() =>
      document.documentElement.setAttribute('data-theme', 'space'),
    );
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
  } else {
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
  }
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  await expect(page.locator('[data-discovery-hero]')).toBeVisible();
  const favCount = page.locator('.shelf__fav-count');
  if ((await favCount.count()) > 0) {
    await expect(favCount.first()).toHaveText('1');
  } else {
    await expect(page.locator('.shelf-head .shelf__fav-filter')).toBeVisible();
  }
  await expectThemeContrast(page, theme, 'Explore');

  // A story, including the active Read Aloud sentence highlight.
  await page.locator('[data-discovery-trigger]').click();
  const reader = page.getByRole('dialog');
  await expect(reader).toBeVisible();
  await expect(page.locator('[data-reader-text]')).toBeVisible();
  await expect(page.locator('[data-reader-text] p').first()).toBeVisible();
  await expectThemeContrast(page, theme, 'Story');

  await page.evaluate(() => {
    const root = document.querySelector('[data-reader-text]');
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node && !(node.textContent ?? '').trim()) node = walker.nextNode();
    if (!node || !node.parentElement) return;
    const span = document.createElement('span');
    span.className = 'reader__sentence reader__sentence--active';
    span.setAttribute('data-reader-sentence-active', 'true');
    node.parentElement.insertBefore(span, node);
    span.appendChild(node);
  });
  const activeSentence = page.locator(
    '[data-reader-sentence-active="true"]',
  );
  await activeSentence.scrollIntoViewIfNeeded();
  await expect(activeSentence).toBeVisible();
  await expectThemeContrast(page, theme, 'Story highlight');

  await page.locator('[data-reader-back]').click();
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();

  // Notebook tools and colors.
  const nav = page.getByRole('navigation', { name: copy.tabs.label });
  await nav.getByRole('button', { name: copy.tabs.notebook.label }).click();
  await expect(page.locator('[data-notebook]')).toBeVisible();
  await expectThemeContrast(page, theme, 'Notebook');
  const brushes = page.locator('[data-notebook-brushes]');
  if (!(await brushes.isVisible().catch(() => false))) {
    await page.locator('[data-notebook-size-toggle]').click();
  }
  await brushes.scrollIntoViewIfNeeded();
  await expect(brushes).toBeVisible();
  await expectThemeContrast(page, theme, 'Notebook tools');
  // On phones the first tap outside only closes the size panel.
  const sizes = page.locator('[data-notebook-size-toggle]');
  if (await sizes.isVisible()) {
    await sizes.click();
    await expect(brushes).toBeHidden();
  }

  // Sound Lab cards and their Play labels.
  await nav.getByRole('button', { name: copy.tabs.sounds.label }).click();
  await expect(page.locator('[data-sound-lab]')).toBeVisible();
  await expect(page.locator('[data-sound-tile]').first()).toBeVisible();
  await expectThemeContrast(page, theme, 'Sound Lab');
  await page.locator('[data-sound-tile]').first().scrollIntoViewIfNeeded();
  await expectThemeContrast(page, theme, 'Sound Lab cards');

  // Top 10 list buttons, ranks and values.
  await nav.getByRole('button', { name: copy.tabs.top10.label }).click();
  await expect(page.locator('[data-top10]')).toBeVisible();
  const topCards = page.locator('[data-top10-card]');
  await expect(topCards).toHaveCount(10);
  await expectThemeContrast(page, theme, 'Top 10');
  await topCards.first().scrollIntoViewIfNeeded();
  await expect(topCards.first()).toBeVisible();
  await expectThemeContrast(page, theme, 'Top 10 cards');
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

/** How far the stamp at the center differs from the paper corner. */
async function stampDifference(page: Page): Promise<number> {
  return page.locator('[data-notebook-canvas]').evaluate((node) => {
    const canvas = node as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const pixel = (nx: number, ny: number) =>
      ctx.getImageData(
        Math.round((canvas.width - 1) * nx),
        Math.round((canvas.height - 1) * ny),
        1,
        1,
      ).data;
    const paper = pixel(0.02, 0.02);
    const stamp = pixel(0.5, 0.5);
    return (
      Math.abs(paper[0] - stamp[0]) +
      Math.abs(paper[1] - stamp[1]) +
      Math.abs(paper[2] - stamp[2])
    );
  });
}

const themeColorMeta = (page: Page) =>
  page.locator('meta[name="theme-color"]').getAttribute('content');

test.describe('WonderBook themes (T10b)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.favorites.v1') !== null) {
        return;
      }
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
  });

  test('Day theme text has real-pixel contrast on all main screens', async ({
    page,
  }) => {
    await checkMainScreenContrast(page, 'day');
  });

  test('Space theme text has real-pixel contrast on all main screens', async ({
    page,
  }) => {
    await checkMainScreenContrast(page, 'space');
  });

  for (const look of ['day', 'space'] as const) {
    test(`${look === 'day' ? 'Day' : 'Space'} My Trophies top words keep real-pixel contrast (T-NEW18a)`, async ({
      page,
    }) => {
      await page.goto('/');
      // The app sets its own look as it starts, so wait for it first.
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
      if (look === 'space') {
        await page.evaluate(() =>
          document.documentElement.setAttribute('data-theme', 'space'),
        );
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          'space',
        );
      } else {
        await expect(page.locator('html')).not.toHaveAttribute(
          'data-theme',
          /.*/,
        );
      }
      await goToTrophies(page);
      const panel = page.locator('[data-trophies-panel]');
      await expect(panel).toBeVisible();
      await expect(panel.locator('[data-level-card]')).toBeVisible();
      await expectThemeContrast(
        page,
        look === 'day' ? 'Day' : 'Space',
        'My Trophies top',
        '[data-level-card]',
        2,
      );
    });
  }

  test('My Trophies top words keep real-pixel contrast at 360x740 with Extra large text (T-NEW18a)', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await page.addInitScript((key) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
    }, SETUP_KEY);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await goToTrophies(page);
    const panel = page.locator('[data-trophies-panel]');
    await expect(panel.locator('[data-level-card]')).toBeVisible();
    await expectThemeContrast(
      page,
      'Day',
      'My Trophies top 360 Extra large',
      '[data-level-card]',
      2,
    );
  });

  for (const look of ['day', 'space'] as const) {
    test(`${look === 'day' ? 'Day' : 'Space'} photo story cards keep real-pixel contrast on light and dark photos`, async ({
      page,
    }) => {
      // Three very light photos and three very dark photos, all real cards.
      const photoIds = LIGHT_DARK_PHOTO_IDS;
      const stories = photoIds.map((id) => {
        const story = FULL_STORIES.find((article) => article.id === id);
        expect(story, id).toBeTruthy();
        return story!;
      });
      const lumas = await Promise.all(
        stories.map(async (article) => {
          const thumb = articlePhotoFile(article).replace(
            /\.webp$/i,
            '-thumb.webp',
          );
          const stats = await sharp(`public/media/articles/${thumb}`).stats();
          return (
            0.2126 * stats.channels[0].mean +
            0.7152 * stats.channels[1].mean +
            0.0722 * stats.channels[2].mean
          );
        }),
      );
      expect(lumas.filter((luma) => luma > 180)).toHaveLength(3);
      expect(lumas.filter((luma) => luma < 60)).toHaveLength(3);

      await seedSeenBadges(page);
      await page.addInitScript((ids) => {
        window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
      }, photoIds);
      await page.goto('/');
      if (look === 'space') {
        await page.evaluate(() =>
          document.documentElement.setAttribute('data-theme', 'space'),
        );
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          'space',
        );
      } else {
        await expect(page.locator('html')).not.toHaveAttribute(
          'data-theme',
          /.*/,
        );
      }

      const theme = look === 'day' ? 'Day' : 'Space';
      const shelf = page.locator('[data-explore-shelf]');
      const search = await searchBox(page);
      await expect(search).toBeVisible();
      for (const article of stories) {
        await search.fill(article.title);
        const card = shelf.locator(`[data-article-card="${article.id}"]`);
        await expect(card).toBeVisible();
        await card.evaluate((node) =>
          node.scrollIntoView({ block: 'center' }),
        );
        const { checked, failures } = await checkVisibleTextContrast(
          page,
          `${theme} card ${article.id}`,
          `[data-article-card="${article.id}"]`,
        );
        expect(
          checked,
          `${theme} card ${article.id} checked too few text boxes`,
        ).toBeGreaterThanOrEqual(2);
        expect(
          failures,
          `${theme} card ${article.id} low contrast text:\n${failures
            .map(
              (failure) =>
                `- "${failure.text}" ${failure.label} color ${failure.color} on ${failure.background} = ${failure.ratio}:1 (needs ${failure.required}:1)`,
            )
            .join('\n')}`,
        ).toEqual([]);
      }
    });

    test(`${look === 'day' ? 'Day' : 'Space'} new badge card words keep real-pixel contrast (T-NEW17a)`, async ({
      page,
    }) => {
      await page.addInitScript((ids) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
      }, [FULL_STORIES[0].id]);
      await page.goto('/');
      if (look === 'space') {
        await page.evaluate(() =>
          document.documentElement.setAttribute('data-theme', 'space'),
        );
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          'space',
        );
      } else {
        await expect(page.locator('html')).not.toHaveAttribute(
          'data-theme',
          /.*/,
        );
      }
      const card = page.locator('[data-badge-celebration="first-story"]');
      await expect(card).toBeVisible();
      const theme = look === 'day' ? 'Day' : 'Space';
      await expectThemeContrast(
        page,
        theme,
        'New badge card',
        '.badge-card',
        4,
      );
    });
  }

  for (const look of ['day', 'space'] as const) {
    test(`${look === 'day' ? 'Day' : 'Space'} search result rows keep real-pixel contrast`, async ({
      page,
    }) => {
      await seedSeenBadges(page);
      await page.goto('/');
      if (look === 'space') {
        await page.evaluate(() =>
          document.documentElement.setAttribute('data-theme', 'space'),
        );
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          'space',
        );
      } else {
        await expect(page.locator('html')).not.toHaveAttribute(
          'data-theme',
          /.*/,
        );
      }

      // Every shelf name ink token clears 4.5:1 on the search page surface.
      const surface = await computedToken(page, '--surface-card');
      for (const shelf of SHELVES) {
        const ink = await computedToken(page, `--${shelf.colorToken}-ink`);
        expect(
          tokenContrast(ink, surface),
          `${look} ${shelf.id} shelf ink`,
        ).toBeGreaterThanOrEqual(4.5);
      }

      const search = await searchBox(page);
      await search.fill('dog');
      const searchPage = page.locator('[data-search-page]');
      await expect(searchPage.locator('[data-search-match]').first()).toBeVisible();
      const { checked, failures } = await checkVisibleTextContrast(
        page,
        `${look === 'day' ? 'Day' : 'Space'} search results`,
        '[data-search-page]',
      );
      expect(checked).toBeGreaterThanOrEqual(4);
      expect(
        failures,
        `${look} search rows low contrast text:\n${failures
          .map(
            (failure) =>
              `- "${failure.text}" ${failure.label} color ${failure.color} on ${failure.background} = ${failure.ratio}:1 (needs ${failure.required}:1)`,
          )
          .join('\n')}`,
      ).toEqual([]);
    });
  }

  test('the Discovery photo stays clear above its words on a light photo', async ({
    page,
  }, testInfo) => {
    const id = LIGHT_DARK_PHOTO_IDS[0];
    const thumb = `public/media/articles/${id}-thumb.webp`;
    const luma = (stats: { channels: { mean: number }[] }) =>
      0.2126 * stats.channels[0].mean +
      0.7152 * stats.channels[1].mean +
      0.0722 * stats.channels[2].mean;
    expect(luma(await sharp(thumb).stats())).toBeGreaterThan(180);
    const day = DISCOVERY_ROTATION.findIndex(
      (_pick, index) =>
        todaysDiscovery(new Date(2026, 0, 1 + index, 12)).id === id,
    );
    expect(day).toBeGreaterThanOrEqual(0);
    await seedSeenBadges(page);
    await page.clock.setFixedTime(new Date(2026, 0, 1 + day, 12).getTime());
    await page.goto('/');
    const photo = page.locator('[data-discovery-photo]');
    await expect
      .poll(() =>
        photo.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    const box = (await page.locator('[data-discovery-hero]').boundingBox())!;
    const phone = testInfo.project.name === 'phone';
    // Phones: the strip under the header. Tablets: the right side.
    const clip = phone
      ? { x: box.x, y: box.y + 12, width: box.width, height: 60 }
      : {
          x: box.x + box.width * 0.8,
          y: box.y + 20,
          width: box.width * 0.18,
          height: 200,
        };
    const shot = await page.screenshot({ clip });
    expect(luma(await sharp(shot).stats())).toBeGreaterThan(110);

    // A tap on the dark part opens the story too, like a tap on the photo.
    await page.mouse.click(box.x + 8, box.y + box.height - 60);
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  for (const look of ['day', 'space'] as const) {
    test(`${look === 'day' ? 'Day' : 'Space'} Discovery hero keeps real-pixel contrast on 6 light and dark photos`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const stories = LIGHT_DARK_PHOTO_IDS.map((id) => {
        const story = FULL_STORIES.find((article) => article.id === id);
        expect(story, id).toBeTruthy();
        return story!;
      });
      const lumas = await Promise.all(
        stories.map(async (article) => {
          const thumb = articlePhotoFile(article).replace(
            /\.webp$/i,
            '-thumb.webp',
          );
          const stats = await sharp(`public/media/articles/${thumb}`).stats();
          return (
            0.2126 * stats.channels[0].mean +
            0.7152 * stats.channels[1].mean +
            0.0722 * stats.channels[2].mean
          );
        }),
      );
      expect(lumas.filter((luma) => luma > 180)).toHaveLength(3);
      expect(lumas.filter((luma) => luma < 60)).toHaveLength(3);

      await seedSeenBadges(page);
      const theme = look === 'day' ? 'Day' : 'Space';
      for (const article of stories) {
        let pickDate: Date | null = null;
        for (let day = 0; day < DISCOVERY_ROTATION.length; day += 1) {
          const date = new Date(2026, 0, 1 + day, 12);
          if (todaysDiscovery(date).id === article.id) {
            pickDate = date;
            break;
          }
        }
        expect(pickDate, article.id).not.toBeNull();
        await page.clock.setFixedTime(pickDate!.getTime());
        await page.goto('/');
        if (look === 'space') {
          await page.evaluate(() =>
            document.documentElement.setAttribute('data-theme', 'space'),
          );
          await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'space',
          );
        } else {
          await expect(page.locator('html')).not.toHaveAttribute(
            'data-theme',
            /.*/,
          );
        }

        const hero = page.locator('[data-discovery-hero]');
        await expect(hero).toBeVisible();
        const searchButton = page.locator('[data-search-open]');
        await expect(searchButton).toBeVisible();
        const searchInHero = (await hero.locator('[data-search-open]').count()) > 0;
        const heroBox = (await hero.boundingBox())!;
        const buttonBox = (await searchButton.boundingBox())!;
        const viewport = page.viewportSize()!;
        expect(buttonBox.width).toBeGreaterThanOrEqual(56);
        expect(buttonBox.height).toBeGreaterThanOrEqual(56);
        if (searchInHero) {
          expect(buttonBox.x).toBeGreaterThanOrEqual(heroBox.x);
          expect(buttonBox.y).toBeGreaterThanOrEqual(heroBox.y);
          expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(
            heroBox.x + heroBox.width,
          );
          expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(
            heroBox.y + heroBox.height,
          );
        }
        expect(buttonBox.x).toBeGreaterThanOrEqual(0);
        expect(buttonBox.y).toBeGreaterThanOrEqual(0);
        expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(
          viewport.width,
        );
        expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(
          viewport.height,
        );
        // Nothing covers any part of the button on light or dark photos.
        expect(
          await searchButton.evaluate((node) => {
            const box = node.getBoundingClientRect();
            const cx = box.left + box.width / 2;
            const cy = box.top + box.height / 2;
            const radius = Math.min(box.width, box.height) / 2;
            const reach = radius * 0.55;
            const points = [
              [cx, cy],
              [cx - reach, cy],
              [cx + reach, cy],
              [cx, cy - reach],
              [cx, cy + reach],
              [cx - reach * 0.7, cy - reach * 0.7],
              [cx + reach * 0.7, cy - reach * 0.7],
              [cx - reach * 0.7, cy + reach * 0.7],
              [cx + reach * 0.7, cy + reach * 0.7],
            ];
            return points.every(([x, y]) => {
              const hit = document.elementFromPoint(x, y);
              return hit !== null && (hit === node || node.contains(hit));
            });
          }),
        ).toBe(true);
        await expect(hero.locator('[data-discovery-title]')).toHaveText(
          article.title,
        );
        await expect(hero.locator('[data-discovery-hook]')).toHaveText(
          article.hook,
        );
        const photo = hero.locator('[data-discovery-photo]');
        await expect(photo).toHaveAttribute('src', articlePhotoSrc(article));
        await expect
          .poll(() =>
            photo.evaluate((node) => {
              const img = node as HTMLImageElement;
              return img.complete && img.naturalWidth > 0;
            }),
          )
          .toBe(true);

        const { checked, failures } = await checkVisibleTextContrast(
          page,
          `${theme} Discovery hero ${article.id}`,
          '[data-discovery-hero]',
        );
        expect(
          checked,
          `${theme} Discovery hero ${article.id} checked too few text boxes`,
        ).toBeGreaterThanOrEqual(3);
        expect(
          failures,
          `${theme} Discovery hero ${article.id} low contrast text:\n${failures
            .map(
              (failure) =>
                `- "${failure.text}" ${failure.label} color ${failure.color} on ${failure.background} = ${failure.ratio}:1 (needs ${failure.required}:1)`,
            )
            .join('\n')}`,
        ).toEqual([]);
      }
    });
  }

  test('Pick a look switches the app at once, saves, and keeps Space after reload and text size change', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
    expect(await themeColorMeta(page)).toBe(DAY.hex);

    await goToTrophies(page);
    const panel = page.locator('[data-trophies-panel]');
    await expect(panel).toBeVisible();
    const picker = panel.locator('[data-theme-picker]');
    await expect(picker).toBeVisible();
    await expect(picker).toContainText(copy.themes.pick);
    const stats = panel.locator('.trophies__stats');
    const statsBox = await stats.boundingBox();
    const pickerBox = await picker.boundingBox();
    expect(statsBox).not.toBeNull();
    expect(pickerBox).not.toBeNull();
    expect(statsBox!.y + statsBox!.height).toBeLessThanOrEqual(
      pickerBox!.y + 1,
    );
    const storybook = picker.locator('[data-theme-option="storybook"]');
    const space = picker.locator('[data-theme-option="space"]');
    await expect(storybook).toContainText(copy.themes.storybook);
    await expect(space).toContainText(copy.themes.space);
    for (const option of [storybook, space]) {
      const box = await option.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
      expect(box!.width).toBeGreaterThanOrEqual(56);
      await expect(option.locator('[data-theme-preview]')).toBeVisible();
    }
    await expect(storybook).toHaveAttribute('aria-pressed', 'true');
    await expect(space).toHaveAttribute('aria-pressed', 'false');
    await expect(storybook.locator('[data-theme-check]')).toBeVisible();
    await expect(space.locator('[data-theme-check]')).toHaveCount(0);

    // Each preview shows its own colors, never the active theme's.
    const previewColors = () =>
      picker
        .locator('[data-theme-preview]')
        .evaluateAll((nodes) =>
          nodes.map((node) => getComputedStyle(node).backgroundColor),
        );
    expect(await previewColors()).toEqual([
      await computedToken(page, '--look-storybook-canvas'),
      await computedToken(page, '--look-space-canvas'),
    ]);
    await expectThemeContrast(page, 'Day', 'My Trophies');

    await space.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    await expect(space).toHaveAttribute('aria-pressed', 'true');
    await expect(storybook).toHaveAttribute('aria-pressed', 'false');
    await expect(space.locator('[data-theme-check]')).toBeVisible();
    await expect(storybook.locator('[data-theme-check]')).toHaveCount(0);
    expect(await themeColorMeta(page)).toBe(SPACE.hex);
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      SPACE.rgb,
    );
    expect(await previewColors()).toEqual([
      await computedToken(page, '--look-storybook-canvas'),
      await computedToken(page, '--look-space-canvas'),
    ]);
    await expectThemeContrast(page, 'Space', 'My Trophies');

    const savedAfterPick = await page.evaluate(
      (key) => JSON.parse(window.localStorage.getItem(key) ?? '{}'),
      SETUP_KEY,
    );
    expect(savedAfterPick).toMatchObject({
      readingLevel: 'explorer',
      setupComplete: true,
      theme: 'space',
    });

    // Back closes My Trophies without undoing the picked look.
    await page.goBack();
    await expect(panel).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');

    // A cold start keeps Space with no flash of the default theme.
    await reloadSettled(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    expect(await themeColorMeta(page)).toBe(SPACE.hex);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // Changing text size in Parents' Corner keeps Space.
    const dialog = await unlockParents(page);
    const textRow = await openParentsRow(page, 'text');
    await textRow
      .locator('[data-parents-prefs]')
      .locator('.setup__size[data-size="large"]')
      .click();
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    await page.goBack();
    await expect(textRow).toBeHidden();
    await dialog.locator('[data-parents-back]').click();
    await expect(dialog).toBeHidden();
    await closeTrophies(page);
    const savedAfterText = await page.evaluate(
      (key) => JSON.parse(window.localStorage.getItem(key) ?? '{}'),
      SETUP_KEY,
    );
    expect(savedAfterText).toMatchObject({
      textSize: 'large',
      theme: 'space',
    });
    await reloadSettled(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
  });

  test('old preferences without a theme open as Storybook with nothing lost', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    const oldPreferences = JSON.stringify({
      readingLevel: 'scholar',
      textSize: 'large',
      setupComplete: true,
    });
    await page.addInitScript(
      ({ key, prefs }) => {
        window.localStorage.setItem(key, prefs);
        window.localStorage.setItem(
          'wonderbook.favorites.v1',
          JSON.stringify(['blue-whale']),
        );
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(['blue-whale']),
        );
      },
      { key: SETUP_KEY, prefs: oldPreferences },
    );
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
    expect(await themeColorMeta(page)).toBe(DAY.hex);
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
    const favCount = page.locator('.shelf__fav-count');
  if ((await favCount.count()) > 0) {
    await expect(favCount.first()).toHaveText('1');
  } else {
    await expect(page.locator('.shelf-head .shelf__fav-filter')).toBeVisible();
  }

    await goToTrophies(page);
    const panel = page.locator('[data-trophies-panel]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-trophies-stamps-count]')).toHaveText(
      /^1 of \d+ stamps$/,
    );
    const picker = panel.locator('[data-theme-picker]');
    await expect(
      picker.locator('[data-theme-option="storybook"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      picker.locator('[data-theme-option="space"]'),
    ).toHaveAttribute('aria-pressed', 'false');
    await page.goBack();
    await expect(panel).toBeHidden();

    // Saved choices and progress are still there, and opening the app did
    // not rewrite the old preferences record.
    const dialog = await unlockParents(page);
    await expect(
      dialog.locator('.setup__level[data-level="scholar"]'),
    ).toHaveAttribute('data-selected', 'true');
    const textRow = await openParentsRow(page, 'text');
    const prefs = textRow.locator('[data-parents-prefs]');
    await expect(prefs.locator('.setup__size[data-size="large"]')).toHaveAttribute(
      'data-selected',
      'true',
    );
    await page.goBack();
    await expect(textRow).toBeHidden();
    await dialog.locator('[data-parents-back]').click();
    await expect(dialog).toBeHidden();
    await closeTrophies(page);
    const stored = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      SETUP_KEY,
    );
    expect(JSON.parse(stored ?? '{}')).toEqual({
      readingLevel: 'scholar',
      textSize: 'large',
      setupComplete: true,
    });
  });

  test('Pick a look switches both ways, keeps scroll and has a clear picked edge', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    await goToTrophies(page);
    const panel = page.locator('[data-trophies-panel]');
    await expect(panel).toBeVisible();
    const picker = panel.locator('[data-theme-picker]');
    const storybook = picker.locator('[data-theme-option="storybook"]');
    const space = picker.locator('[data-theme-option="space"]');
    const scroller = page.locator('.trophies-page > .modal__body');
    await picker.scrollIntoViewIfNeeded();
    const startScroll = await scroller.evaluate((node) => {
      node.scrollTop = 80;
      return node.scrollTop;
    });
    expect(startScroll).toBeGreaterThan(0);

    const pickedContrast = async () => {
      const option = picker.locator('[aria-pressed="true"]');
      const style = await option.evaluate((node) => {
        const view = getComputedStyle(node);
        return { shadow: view.boxShadow, background: view.backgroundColor };
      });
      return tokenContrast(style.shadow, style.background);
    };

    await expect(storybook).toHaveAttribute('aria-pressed', 'true');
    expect(await pickedContrast()).toBeGreaterThanOrEqual(3);
    await space.click();
    await expect(space).toHaveAttribute('aria-pressed', 'true');
    await expect(storybook).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    expect(await pickedContrast()).toBeGreaterThanOrEqual(3);
    expect(await scroller.evaluate((node) => node.scrollTop)).toBe(startScroll);
    await storybook.click();
    await expect(storybook).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
    expect(await pickedContrast()).toBeGreaterThanOrEqual(3);
    expect(await scroller.evaluate((node) => node.scrollTop)).toBe(startScroll);
    await page.goBack();
    await expect(panel).toBeHidden();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
  });

  test('Pick a look row fits at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    await page.addInitScript((key) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
    }, SETUP_KEY);
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
    }
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'xlarge');
    await goToTrophies(page);
    const panel = page.locator('[data-trophies-panel]');
    await expect(panel).toBeVisible();
    const picker = panel.locator('[data-theme-picker]');
    await expect(picker).toBeVisible();
    await picker.scrollIntoViewIfNeeded();
    const metrics = await picker.evaluate((node) => {
      const panelEl = node.closest('[data-trophies-panel]');
      const rectOf = (el: Element | null) =>
        el ? el.getBoundingClientRect() : null;
      const pickerRect = node.getBoundingClientRect();
      const label = node.querySelector('.trophies__look-title');
      const labelRect = rectOf(label);
      return {
        pickerLeft: pickerRect.left,
        pickerRight: pickerRect.right,
        pickerScrollWidth: node.scrollWidth,
        pickerClientWidth: node.clientWidth,
        panelScrollWidth: panelEl?.scrollWidth ?? 0,
        panelClientWidth: panelEl?.clientWidth ?? 0,
        labelScrollWidth: label?.scrollWidth ?? 0,
        labelClientWidth: label?.clientWidth ?? 0,
        labelLeft: labelRect?.left ?? 0,
        labelRight: labelRect?.right ?? 0,
        options: Array.from(
          node.querySelectorAll('[data-theme-option]'),
        ).map((option) => {
          const rect = option.getBoundingClientRect();
          const name = option.querySelector('.trophies__look-name');
          const preview = option.querySelector('[data-theme-preview]');
          const previewRect = rectOf(preview);
          return {
            left: rect.left,
            right: rect.right,
            width: rect.width,
            height: rect.height,
            nameScrollWidth: name?.scrollWidth ?? 0,
            nameClientWidth: name?.clientWidth ?? 0,
            previewWidth: previewRect?.width ?? 0,
            previewInside:
              Boolean(previewRect) &&
              previewRect!.left >= rect.left - 1 &&
              previewRect!.right <= rect.right + 1,
          };
        }),
      };
    });
    expect(metrics.pickerScrollWidth).toBeLessThanOrEqual(
      metrics.pickerClientWidth + 1,
    );
    expect(metrics.panelScrollWidth).toBeLessThanOrEqual(
      metrics.panelClientWidth + 1,
    );
    expect(metrics.labelScrollWidth).toBeLessThanOrEqual(
      metrics.labelClientWidth + 1,
    );
    expect(metrics.labelLeft).toBeGreaterThanOrEqual(metrics.pickerLeft - 1);
    expect(metrics.labelRight).toBeLessThanOrEqual(metrics.pickerRight + 1);
    expect(metrics.options).toHaveLength(2);
    for (const option of metrics.options) {
      expect(option.width).toBeGreaterThanOrEqual(56);
      expect(option.height).toBeGreaterThanOrEqual(56);
      expect(option.left).toBeGreaterThanOrEqual(metrics.pickerLeft - 1);
      expect(option.right).toBeLessThanOrEqual(metrics.pickerRight + 1);
      expect(option.nameScrollWidth).toBeLessThanOrEqual(
        option.nameClientWidth + 1,
      );
      expect(option.previewWidth).toBeGreaterThan(0);
      expect(option.previewInside).toBe(true);
    }
    expect(metrics.options[1].left).toBeGreaterThanOrEqual(
      metrics.options[0].right - 1,
    );
  });

  test('a stamp drawn in Space keeps the same ring colors as in Storybook', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: {},
          celebrated: ['first-drawing', 'first-card'],
        }),
      );
    });
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav.getByRole('button', { name: copy.tabs.notebook.label }).click();
    await expect(page.locator('[data-notebook]')).toBeVisible();

    const stampButton = page.locator('[data-notebook-stamps]');
    if (await stampButton.isVisible().catch(() => false)) {
      await stampButton.click();
    } else {
      await page.locator('[data-notebook-tool="stamp"]').click();
      if (!(await page.locator('[data-notebook-stamps-panel]').isVisible())) {
        await stampButton.click();
      }
    }
    const stampPicker = page.locator('[data-notebook-stamps-panel]');
    await expect(stampPicker).toBeVisible();
    await page.locator('[data-notebook-stamp-pick="blue-whale"]').click();
    await expect(stampPicker).toBeHidden();
    const canvas = page.locator('[data-notebook-canvas]');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(
      box!.x + box!.width * 0.5,
      box!.y + box!.height * 0.5,
    );
    await expect(page.locator('[data-notebook-status]')).toHaveAttribute(
      'data-notebook-status',
      'saved',
    );
    await expect.poll(() => stampDifference(page)).toBeGreaterThan(12);
    const storybookPaint = await canvasSignature(page);

    // Switch to Space, leave My Trophies with Back, then reload and redraw.
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await trophies.locator('[data-theme-option="space"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    await page.goBack();
    await expect(trophies).toBeHidden();
    await reloadSettled(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');

    await nav.getByRole('button', { name: copy.tabs.notebook.label }).click();
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '1',
    );
    await expect.poll(() => stampDifference(page)).toBeGreaterThan(12);
    expect(await canvasSignature(page)).toBe(storybookPaint);
  });

  test('Android system bar icons match Day and Space looks', async ({
    page,
  }) => {
    await seedSafeTop(page, 36);
    await page.addInitScript(() => {
      type NativeCall = {
        plugin: string;
        method: string;
        options: unknown;
      };
      const calls: NativeCall[] = [];
      (
        window as unknown as { __systemBarCalls: NativeCall[] }
      ).__systemBarCalls = calls;
      (
        window as unknown as { androidBridge: { postMessage: () => void } }
      ).androidBridge = { postMessage() {} };
      (window as unknown as { Capacitor: unknown }).Capacitor = {
        PluginHeaders: [
          {
            name: 'SystemBars',
            methods: [{ name: 'setStyle', rtype: 'promise' }],
          },
          { name: 'App', methods: [{ name: 'addListener', rtype: 'promise' }] },
        ],
        nativePromise: (plugin: string, method: string, options: unknown) => {
          calls.push({ plugin, method, options });
          return Promise.resolve('callback-id');
        },
      };
    });

    const styles = () =>
      page.evaluate(() =>
        (
          window as unknown as {
            __systemBarCalls: Array<{ plugin: string; options: unknown }>;
          }
        ).__systemBarCalls
          .filter((call) => call.plugin === 'SystemBars')
          .map((call) => call.options),
      );
    const clearCalls = () =>
      page.evaluate(() => {
        (
          window as unknown as { __systemBarCalls: Array<unknown> }
        ).__systemBarCalls.length = 0;
      });
    const dayStyles = [
      { bar: 'StatusBar', style: 'DARK' },
      { bar: 'NavigationBar', style: 'LIGHT' },
    ];
    const spaceStyles = [
      { bar: 'StatusBar', style: 'DARK' },
      { bar: 'NavigationBar', style: 'DARK' },
    ];

    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect
      .poll(async () => (await styles()).length)
      .toBeGreaterThanOrEqual(2);
    expect((await styles()).slice(0, 2)).toEqual(dayStyles);

    // Picking Space turns the navigation bar icons light with the bottom bar.
    await goToTrophies(page);
    const panel = page.locator('[data-trophies-panel]');
    await expect(panel).toBeVisible();
    await clearCalls();
    await panel.locator('[data-theme-option="space"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    await expect.poll(async () => (await styles()).length).toBe(2);
    expect(await styles()).toEqual(spaceStyles);

    // Coming back to the screen re-applies the current look.
    await clearCalls();
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(async () => (await styles()).length).toBe(2);
    expect(await styles()).toEqual(spaceStyles);

    // A cold start in Space sets the same two styles from the boot call.
    await page.goBack();
    await expect(panel).toBeHidden();
    await reloadSettled(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    await expect
      .poll(async () => (await styles()).length)
      .toBeGreaterThanOrEqual(2);
    expect((await styles()).slice(0, 2)).toEqual(spaceStyles);
  });

  /** Android writes the safe area onto <html>; 0 means it paints the bars. */
  async function seedSafeTop(page: Page, top: number): Promise<void> {
    await page.addInitScript((inset) => {
      const write = () => {
        if (!document.documentElement) return false;
        document.documentElement.style.setProperty(
          '--safe-area-inset-top',
          `${inset}px`,
        );
        return true;
      };
      if (write()) return;
      const observer = new MutationObserver(() => {
        if (write()) observer.disconnect();
      });
      observer.observe(document, { childList: true });
    }, top);
  }

  /** Records every icon style sent to Android, by bar. */
  async function recordBarStyles(page: Page): Promise<void> {
    await page.addInitScript(() => {
      const sent: Record<string, string> = {};
      Object.assign(window, {
        __barStyles: sent,
        androidBridge: { postMessage() {} },
        Capacitor: {
          PluginHeaders: [
            {
              name: 'SystemBars',
              methods: [{ name: 'setStyle', rtype: 'promise' }],
            },
            { name: 'App', methods: [{ name: 'addListener', rtype: 'promise' }] },
          ],
          nativePromise: (
            _plugin: string,
            _method: string,
            options: { bar?: string; style?: string },
          ) => {
            if (options?.bar) sent[options.bar] = options.style ?? '';
            return Promise.resolve('callback-id');
          },
        },
      });
    });
  }

  const barStyle = (page: Page, bar: 'StatusBar' | 'NavigationBar') =>
    page.evaluate(
      (name) =>
        (window as unknown as { __barStyles: Record<string, string> })
          .__barStyles[name],
      bar,
    );

  test('Android icons stay light when Android paints its own black bars', async ({
    page,
  }) => {
    await seedSafeTop(page, 0);
    await recordBarStyles(page);
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect.poll(() => barStyle(page, 'NavigationBar')).toBe('DARK');
    await goToTrophies(page);
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await barStyle(page, 'StatusBar')).toBe('DARK');

    // The safe area can arrive late, and then the icons follow our page:
    // white clock icons on the Notebook-dark top and dark nav icons on the
    // white sheet in Day (T-NEW18a).
    await page.evaluate(() =>
      document.documentElement.style.setProperty('--safe-area-inset-top', '36px'),
    );
    await expect.poll(() => barStyle(page, 'StatusBar')).toBe('DARK');
    await expect.poll(() => barStyle(page, 'NavigationBar')).toBe('LIGHT');
  });

  test('Android clock icons can be read on setup and right after it', async ({
    page,
  }, testInfo) => {
    await seedSafeTop(page, 36);
    await recordBarStyles(page);
    await page.addInitScript(() =>
      window.localStorage.removeItem('wonderbook.preferences.v1'),
    );
    await page.goto('/');
    await expect(page.locator('.setup')).toBeVisible();
    await expect.poll(() => barStyle(page, 'StatusBar')).toBe('LIGHT');
    await finishSetup(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect
      .poll(() => barStyle(page, 'StatusBar'))
      .toBe(testInfo.project.name === 'phone' ? 'DARK' : 'LIGHT');
  });

  test('Android clock icons are white on the blue new-level page', async ({
    page,
  }) => {
    await seedSafeTop(page, 36);
    await recordBarStyles(page);
    await page.addInitScript(() => {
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
          earned: { 'first-story': '2026-12-20' },
          celebrated: ['first-story'],
        }),
      );
    });
    await page.goto('/');
    await expect(page.locator('[data-level-celebration="2"]')).toBeVisible();
    await expect.poll(() => barStyle(page, 'StatusBar')).toBe('DARK');
  });

  test('colored page tops reach over the rail and get white clock icons', async ({
    page,
  }, testInfo) => {
    await seedSafeTop(page, 36);
    await recordBarStyles(page);
    const tablet = testInfo.project.name === 'tablet';
    const expectIcons = (style: 'LIGHT' | 'DARK') =>
      expect.poll(() => barStyle(page, 'StatusBar')).toBe(style);
    await page.goto('/');
    await openAllStories(page);
    const strip = page.locator('.phone-top-strip');
    if (tablet) {
      await expect(strip).toHaveAttribute('data-tone', 'shelf');
      const box = (await strip.boundingBox())!;
      expect(box.x).toBeLessThanOrEqual(0);
      expect(box.width).toBe(await page.evaluate(() => window.innerWidth));
      expect(box.height).toBeCloseTo(36, 0);
    } else {
      await expect(strip).toHaveCount(0);
    }
    await expectIcons('DARK');

    // A story covers the strip on tablets, and Back brings it back.
    await page.locator('[data-article-open]').first().click();
    await expect(page.locator('[data-reader-photo-open], .reader__hero').first())
      .toBeVisible();
    if (tablet) {
      await expect(strip).toBeHidden();
      await expectIcons('LIGHT');
    }
    await page.goBack();
    if (tablet) await expect(strip).toBeVisible();
    await expectIcons('DARK');

    await page
      .locator('.tabbar')
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('.phone-top-strip[data-tone="sounds"]')).toBeVisible();
    await expectIcons('DARK');
  });

  test('Android clock icons stay readable on full pages in both looks', async ({
    page,
  }, testInfo) => {
    await seedSafeTop(page, 36);
    await recordBarStyles(page);
    const expectIcons = (style: 'LIGHT' | 'DARK') =>
      expect.poll(() => barStyle(page, 'StatusBar')).toBe(style);
    // T-NEW21c: Explore on a tablet starts on the pale rail in Day, while a
    // phone starts on the dark Discovery photo.
    const homeIcons = testInfo.project.name === 'phone' ? 'DARK' : 'LIGHT';
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expectIcons(homeIcons);

    // DARK means white clock icons: My Trophies opens on the Notebook-dark
    // top in both looks (T-NEW18a).
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await expectIcons('DARK');
    await trophies.locator('[data-theme-option="space"]').click();
    await expectIcons('DARK');
    await trophies.locator('[data-theme-option="storybook"]').click();
    await expectIcons('DARK');
    await page.goBack();
    await expect(trophies).toBeHidden();
    await expectIcons(homeIcons);

    // Parents' Corner starts as a small dialog and grows into a full page.
    const parents = await unlockParents(page);
    await expectIcons('LIGHT');
    await page.goBack();
    await expect(parents).toBeHidden();
    await expectIcons('DARK');
    // T-NEW21c: the lock lives in My Trophies on every viewport, so close it
    // before opening a story from Explore.
    await expect(trophies).toBeVisible();
    await page.goBack();
    await expect(trophies).toBeHidden();
    await expectIcons(homeIcons);

    // A story starts at the top with no header, and the photo viewer is dark.
    await openAllStories(page);
    await page.locator('[data-article-open]').first().click();
    await page.locator('[data-reader-photo-open], .reader__hero button').first().click();
    await expect(page.locator('[data-photo-lightbox]')).toBeVisible();
    await expectIcons('DARK');
    // Neither side of the bar redraw may paint the see-through bar.
    for (const side of ['a', 'b']) {
      expect(
        await page.locator('.lightbox__bar').evaluate((bar, value) => {
          bar.setAttribute('data-repaint', value);
          return getComputedStyle(bar).backgroundColor;
        }, side),
      ).toBe('rgba(0, 0, 0, 0)');
    }
  });

  test('a full page ends above the Android buttons', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() =>
      document.documentElement.style.setProperty('--safe-area-inset-bottom', '48px'),
    );
    await goToTrophies(page);
    const body = page.locator('.overlay__panel--fullscreen .modal__body');
    await expect(body).toBeVisible();
    const gap = await body.evaluate(
      (node) => window.innerHeight - node.getBoundingClientRect().bottom,
    );
    expect(gap).toBeGreaterThanOrEqual(48);
    expect(gap).toBeLessThan(52);
  });

  test('web sends no Android system bar styles', async ({ page }) => {
    await page.addInitScript(() => {
      const calls: unknown[] = [];
      (
        window as unknown as { __systemBarCalls: unknown[] }
      ).__systemBarCalls = calls;
      (window as unknown as { Capacitor: unknown }).Capacitor = {
        PluginHeaders: [
          {
            name: 'SystemBars',
            methods: [{ name: 'setStyle', rtype: 'promise' }],
          },
        ],
        nativePromise: (plugin: string, method: string, options: unknown) => {
          calls.push({ plugin, method, options });
          return Promise.resolve();
        },
      };
    });

    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await page.evaluate(async (modulePath) => {
      const mod = await import(modulePath);
      await mod.matchSystemBars('storybook');
      await mod.matchSystemBars('space');
    }, '/src/platform/systemBars.ts');
    expect(
      await page.evaluate(
        () =>
          (
            window as unknown as { __systemBarCalls: unknown[] }
          ).__systemBarCalls,
      ),
    ).toEqual([]);
  });

  test('Android system bar errors never break boot or a theme change', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const calls: unknown[] = [];
      (
        window as unknown as { __systemBarCalls: unknown[] }
      ).__systemBarCalls = calls;
      (
        window as unknown as { androidBridge: { postMessage: () => void } }
      ).androidBridge = { postMessage() {} };
      (window as unknown as { Capacitor: unknown }).Capacitor = {
        PluginHeaders: [
          {
            name: 'SystemBars',
            methods: [{ name: 'setStyle', rtype: 'promise' }],
          },
          { name: 'App', methods: [{ name: 'addListener', rtype: 'promise' }] },
        ],
        nativePromise: (plugin: string, method: string, options: unknown) => {
          calls.push({ plugin, method, options });
          return Promise.reject(new Error('system bars unavailable'));
        },
      };
    });

    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    const resolved = await page.evaluate(async (modulePath) => {
      const mod = await import(modulePath);
      await mod.matchSystemBars('space');
      return true;
    }, '/src/platform/systemBars.ts');
    expect(resolved).toBe(true);
  });
});
