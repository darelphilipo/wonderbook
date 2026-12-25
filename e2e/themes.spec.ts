import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { copy, seedKidMode } from './helpers';

/**
 * T10b-1: real-pixel contrast check for the Space theme.
 *
 * axe skips text drawn on gradients and color-mix() tints, so this check
 * samples the actual pixels behind each visible text box. Text is made
 * transparent, a screenshot is taken, and every text box compares its CSS
 * color with the median pixel color of that same box.
 */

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

async function collectTextTargets(page: Page): Promise<Collected> {
  return page.evaluate(() => {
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

    const blockedByBar = (element: Element, rect: DOMRect): boolean => {
      const cx = Math.min(
        viewportWidth - 1,
        Math.max(0, (rect.left + rect.right) / 2),
      );
      const cy = Math.min(
        viewportHeight - 1,
        Math.max(0, (rect.top + rect.bottom) / 2),
      );
      return obstacles.some((bar) => {
        if (bar === element || bar.contains(element) || element.contains(bar)) {
          return false;
        }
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
      document.body,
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
    for (const field of Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        'input[placeholder], textarea[placeholder]',
      ),
    )) {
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
  });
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
): Promise<{ checked: number; failures: ContrastFailure[] }> {
  await page.evaluate(() => document.fonts.ready);
  const { targets, dpr } = await collectTextTargets(page);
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

async function expectSpaceContrast(page: Page, screen: string): Promise<void> {
  const { checked, failures } = await checkVisibleTextContrast(page, screen);
  expect(checked, `${screen} checked too few text boxes`).toBeGreaterThan(5);
  expect(
    failures,
    `${screen} low contrast text in Space:\n${failures
      .map(
        (failure) =>
          `- "${failure.text}" ${failure.label} color ${failure.color} on ${failure.background} = ${failure.ratio}:1 (needs ${failure.required}:1)`,
      )
      .join('\n')}`,
  ).toEqual([]);
}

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

  test('Space theme text has real-pixel contrast on all main screens', async ({
    page,
  }) => {
    await page.goto('/');
    await page.evaluate(() =>
      document.documentElement.setAttribute('data-theme', 'space'),
    );
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-discovery-hero]')).toBeVisible();
    await expect(page.locator('.shelf__fav-count').first()).toHaveText('1');
    await expectSpaceContrast(page, 'Explore');

    // A story, including the active Read Aloud sentence highlight.
    await page.locator('[data-discovery-trigger]').click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    await expect(page.locator('[data-reader-text]')).toBeVisible();
    await expect(page.locator('[data-reader-text] p').first()).toBeVisible();
    await expectSpaceContrast(page, 'Story');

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
    await expectSpaceContrast(page, 'Story highlight');

    await page.locator('[data-reader-back]').click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // Notebook tools and colors.
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav.getByRole('button', { name: copy.tabs.notebook.label }).click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expectSpaceContrast(page, 'Notebook');
    await page.locator('[data-notebook-brushes]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-notebook-brushes]')).toBeVisible();
    await expectSpaceContrast(page, 'Notebook tools');

    // Sound Lab cards and their Play labels.
    await nav.getByRole('button', { name: copy.tabs.sounds.label }).click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await expect(page.locator('[data-sound-tile]').first()).toBeVisible();
    await expectSpaceContrast(page, 'Sound Lab');
    await page.locator('[data-sound-tile]').first().scrollIntoViewIfNeeded();
    await expectSpaceContrast(page, 'Sound Lab cards');

    // Top 10 list buttons, ranks and values.
    await nav.getByRole('button', { name: copy.tabs.top10.label }).click();
    await expect(page.locator('[data-top10]')).toBeVisible();
    const topCards = page.locator('[data-top10-card]');
    await expect(topCards).toHaveCount(10);
    await expectSpaceContrast(page, 'Top 10');
    await topCards.first().scrollIntoViewIfNeeded();
    await expect(topCards.first()).toBeVisible();
    await expectSpaceContrast(page, 'Top 10 cards');
  });
});
