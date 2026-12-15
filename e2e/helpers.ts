import type { Page } from '@playwright/test';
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
