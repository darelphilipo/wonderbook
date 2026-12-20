import { expect, type Locator, type Page } from '@playwright/test';
import en from '../src/i18n/en.json' with { type: 'json' };
import type { Copy } from '../src/i18n';

export const copy: Copy = en;
export const PHONE = { width: 390, height: 844 };
export const TABLET = { width: 1024, height: 768 };
export const SETUP_KEY = 'wonderbook.preferences.v1';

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
  const hex = value.trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1];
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
  return value.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [0, 0, 0];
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
    await page.getByRole('button', { name: copy.parents.open }).click();
  }
  await expect(dialog).toBeVisible();
  const input = dialog.getByRole('textbox');
  const question = await dialog.locator('label').innerText();
  const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
  expect(numbers).not.toBeNull();
  await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
  await dialog.getByRole('button', { name: copy.parents.submit }).click();
  await expect(page.locator('[data-parents-prefs]')).toBeVisible();
  return dialog;
}
