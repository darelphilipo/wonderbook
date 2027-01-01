import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  computedToken,
  copy,
  normalizeCssColor,
  reloadSettled,
  seedKidMode,
  showAllCards,
  unlockParents,
  openParentsRow,
  trophiesButton,
  goToTrophies,
  openParentsGate,
  pickShelf,
  openAllStories,
  openQuiz,
  closeLevelPage,
  searchBox,
  searchFor,
} from './helpers';

/**
 * Design rules from DESIGN_SYSTEM.md sections 5 to 8, checked on the main Kid
 * Mode screens. Runs on the phone and tablet projects. If a rule changes,
 * update DESIGN_SYSTEM.md and this spec together.
 */

const MIN_TEXT_PX = 14;
const MIN_TARGET_PX = 56;
const MAX_PROSE_PX = 680;

/** Parent-facing claims that never belong on a kid screen (section 1). */
const PARENT_COPY =
  /on this device|no ads|no accounts|no tracking|100% offline|nothing is saved|leaving clears it/i;

/** Desktop words that make no sense on an Android touch screen (section 5). */
const DESKTOP_WORDS = /\b(mouse|keyboard|click)\b/i;

/** Every exit control a full-screen view could show (section 7). */
const EXIT_SELECTOR = [
  '[data-overlay-close]',
  '[data-reader-back]',
  '[data-days-old-back]',
  '[data-days-old-close]',
  '[data-trophies-back]',
  '[data-notebook-entries-back]',
  '[data-story-stamps-back]',
  '[data-notebook-stamps-back]',
  '[data-notebook-more-colors-back]',
  '[data-notebook-clear-keep]',
  '[data-notebook-drawing-back]',
  '[data-guess-back]',
  '[data-parents-back]',
  '[data-parents-row-back]',
  '[data-orrery-back]',
  '[data-orrery-card-back]',
  '[data-shelf-back]',
  '[data-error-action="app"]',
].join(', ');

/** Every tappable control the tap-guard check watches. */
const TAP_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'select',
  'textarea',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="menuitem"]',
].join(', ');

/** Visible controls and form labels the close X must never cover. */
const NEARBY_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'select',
  'textarea',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="button"]',
  'label',
  'legend',
  '.notebook__field-label',
  '.setup__legend',
].join(', ');

/** Button labels that also act as an exit, read from en.json. */
function exitLabels(): string[] {
  const labels = new Set<string>();
  const walk = (node: unknown, key = '') => {
    if (typeof node === 'string') {
      if (/^(close|readerClose)$/.test(key)) labels.add(node.trim());
    } else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) walk(v, k);
    }
  };
  walk(copy);
  return [...labels];
}

type Scan = {
  smallText: string[];
  smallTargets: string[];
  exits: string[];
  disabledLooks: string[];
  text: string;
};

/**
 * Looks at every visible element inside `rootSelector` (scrolled or not), and
 * skips anything under an inert background.
 */
async function scan(page: Page, rootSelector: string): Promise<Scan> {
  return page.evaluate(
    ({ rootSelector, exitSelector, labels, minText, minTarget }) => {
      const root = document.querySelector(rootSelector);
      if (!root) throw new Error(`No element for ${rootSelector}`);
      const shown = (el: Element) => {
        if (el.closest('[inert], [aria-hidden="true"]')) return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 2 || r.height <= 2) return false;
        // Skip links and similar helpers parked off the page until focused.
        if (r.bottom + scrollY <= 0 || r.right + scrollX <= 0) return false;
        return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      };
      const label = (el: Element) =>
        (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);

      const smallText = new Set<string>();
      for (const el of root.querySelectorAll('*')) {
        const ownText = [...el.childNodes].some(
          (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
        );
        if (!ownText || !shown(el)) continue;
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < minText) smallText.add(`${size}px "${label(el)}"`);
      }

      const smallTargets = new Set<string>();
      const controls = root.querySelectorAll(
        'button, a[href], [role="button"], [role="tab"], select, input:not([type="radio"]):not([type="checkbox"])',
      );
      for (const el of controls) {
        if (!shown(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width < minTarget || r.height < minTarget) {
          smallTargets.add(`${Math.round(r.width)}x${Math.round(r.height)} "${label(el)}"`);
        }
      }

      const exits = [...root.querySelectorAll('button, a[href]')]
        .filter(shown)
        .filter((el) => el.matches(exitSelector) || labels.includes((el.textContent || '').trim()))
        .map(label);

      // T-QA2: disabled .wb-btn controls must look off and flat, never
      // tappable with a press shadow.
      const disabledLooks = new Set<string>();
      const probe = document.createElement('span');
      probe.style.color = 'var(--surface-sunk)';
      root.append(probe);
      const offGrey = getComputedStyle(probe).color;
      probe.remove();
      for (const el of root.querySelectorAll(
        '.wb-btn:disabled, .wb-btn[aria-disabled="true"]',
      )) {
        if (!shown(el)) continue;
        const style = getComputedStyle(el);
        const opacity = parseFloat(style.opacity);
        // A gold button turns flat grey with solid words instead of fading.
        const grey =
          style.backgroundImage === 'none' && style.backgroundColor === offGrey;
        if (!(opacity <= 0.6 || grey) || style.boxShadow !== 'none') {
          disabledLooks.add(
            `${label(el)} opacity ${opacity} shadow ${style.boxShadow}`,
          );
        }
      }

      return {
        smallText: [...smallText],
        smallTargets: [...smallTargets],
        exits,
        disabledLooks: [...disabledLooks],
        text: (root as HTMLElement).innerText,
      };
    },
    {
      rootSelector,
      exitSelector: EXIT_SELECTOR,
      labels: exitLabels(),
      minText: MIN_TEXT_PX,
      minTarget: MIN_TARGET_PX,
    },
  );
}

/**
 * T-QA2 tap guard: every visible control on the screen must be the top element
 * at its own center, so no floating card, bar or layer silently eats a tap.
 */
async function expectTapsClear(page: Page, screen: string): Promise<void> {
  const blocked = await page.evaluate((controlSelector) => {
    const clipRect = (el: Element): DOMRect | null => {
      const r = el.getBoundingClientRect();
      let left = Math.max(r.left, 0);
      let top = Math.max(r.top, 0);
      let right = Math.min(r.right, window.innerWidth);
      let bottom = Math.min(r.bottom, window.innerHeight);
      for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node);
        const clipX = style.overflowX !== 'visible';
        const clipY = style.overflowY !== 'visible';
        if (!clipX && !clipY) continue;
        const nr = node.getBoundingClientRect();
        if (clipX) {
          left = Math.max(left, nr.left);
          right = Math.min(right, nr.right);
        }
        if (clipY) {
          top = Math.max(top, nr.top);
          bottom = Math.min(bottom, nr.bottom);
        }
      }
      if (right - left <= 1 || bottom - top <= 1) return null;
      return new DOMRect(left, top, right - left, bottom - top);
    };
    const label = (el: Element) =>
      (el.getAttribute('aria-label') || el.textContent || el.tagName)
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40);
    const blocked = new Set<string>();
    for (const el of document.querySelectorAll(controlSelector)) {
      if (el.closest('[inert], [aria-hidden="true"]')) continue;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const box = el.getBoundingClientRect();
      if (box.width <= 2 || box.height <= 2) continue;
      const visible = clipRect(el);
      // A pinned page bar never scrolls, so a button cut off there stays cut
      // off (the Back button of My Trophies was, and nothing noticed).
      if (
        el.closest('[data-modal-bar]') &&
        (!visible ||
          visible.width < box.width - 1 ||
          visible.height < box.height - 1)
      ) {
        blocked.add(`"${label(el)}" is cut off in the top bar`);
        continue;
      }
      if (!visible) continue;
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      if (cx < visible.left || cx > visible.right || cy < visible.top || cy > visible.bottom) {
        continue;
      }
      const hit = document.elementFromPoint(cx, cy);
      if (hit && (hit === el || el.contains(hit))) continue;
      // Content can sit under pinned app chrome (for example the bottom tab
      // bar) until the page scrolls. Skip only when the covering layer is
      // fixed/sticky chrome and the control can still be scrolled into view.
      let cover: Element | null = null;
      if (hit) {
        for (let node: Element | null = hit; node && node !== document.body; node = node.parentElement) {
          const pos = getComputedStyle(node).position;
          if ((pos === 'fixed' || pos === 'sticky') && !node.contains(el)) {
            cover = node;
            break;
          }
        }
      }
      let canScroll = document.scrollingElement
        ? document.scrollingElement.scrollHeight > window.innerHeight + 1
        : false;
      if (cover && !canScroll) {
        for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (
            /(auto|scroll)/.test(style.overflowY) &&
            node.scrollHeight > node.clientHeight + 1
          ) {
            canScroll = true;
            break;
          }
        }
      }
      if (cover && canScroll) continue;
      blocked.add(`"${label(el)}" hit ${hit ? `"${label(hit)}"` : 'nothing'}`);
    }
    return [...blocked];
  }, TAP_SELECTOR);
  expect.soft(blocked, `Controls covered on ${screen}`).toEqual([]);
}

/**
 * T-QA2 close-X guard: in a sheet or story, after scrolling to the top, middle
 * and bottom, the pinned exit control never overlaps another tappable control
 * or form label.
 */
async function expectExitClear(
  page: Page,
  screen: string,
  exitSelector: string,
  scrollSelector: string,
): Promise<void> {
  const overlaps = await page.evaluate(
    ({ exitSelector, scrollSelector, nearbySelector }) => {
      const exit = document.querySelector(exitSelector);
      let scroller = document.querySelector(scrollSelector);
      const sheetScroller = document.querySelector(
        '[role="dialog"] .reader__sheet',
      );
      if (sheetScroller) {
        const sheetStyle = getComputedStyle(sheetScroller);
        if (
          /(auto|scroll)/.test(sheetStyle.overflowY) &&
          sheetScroller.scrollHeight > sheetScroller.clientHeight + 1
        ) {
          scroller = sheetScroller;
        }
      }
      if (!exit) return [`missing exit ${exitSelector}`];
      if (!scroller) return [`missing scroller ${scrollSelector}`];
      const dialog = exit.closest('[role="dialog"]');
      const label = (el: Element) =>
        (el.getAttribute('aria-label') || el.textContent || el.tagName)
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 32);
      const clipRect = (el: Element): DOMRect | null => {
        const r = el.getBoundingClientRect();
        let left = Math.max(r.left, 0);
        let top = Math.max(r.top, 0);
        let right = Math.min(r.right, window.innerWidth);
        let bottom = Math.min(r.bottom, window.innerHeight);
        for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
          const style = getComputedStyle(node);
          const clipX = style.overflowX !== 'visible';
          const clipY = style.overflowY !== 'visible';
          if (!clipX && !clipY) continue;
          const nr = node.getBoundingClientRect();
          if (clipX) {
            left = Math.max(left, nr.left);
            right = Math.min(right, nr.right);
          }
          if (clipY) {
            top = Math.max(top, nr.top);
            bottom = Math.min(bottom, nr.bottom);
          }
        }
        if (right - left <= 1 || bottom - top <= 1) return null;
        return new DOMRect(left, top, right - left, bottom - top);
      };
      const max = Math.max(
        0,
        scroller.scrollHeight - (scroller as HTMLElement).clientHeight,
      );
      const overlaps = new Set<string>();
      for (const top of [0, Math.round(max / 2), max]) {
        (scroller as HTMLElement).scrollTop = top;
        const exitBox = clipRect(exit);
        if (!exitBox) continue;
        for (const el of document.querySelectorAll(nearbySelector)) {
          if (el === exit || exit.contains(el) || el.contains(exit)) continue;
          if (el.closest('[inert], [aria-hidden="true"]')) continue;
          if (dialog && !dialog.contains(el)) continue;
          if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          const box = clipRect(el);
          if (!box) continue;
          const w =
            Math.min(exitBox.right, box.right) - Math.max(exitBox.left, box.left);
          const h =
            Math.min(exitBox.bottom, box.bottom) - Math.max(exitBox.top, box.top);
          if (w > 1 && h > 1) {
            overlaps.add(`${label(el)} overlaps at scroll ${top}`);
          }
        }
      }
      (scroller as HTMLElement).scrollTop = 0;
      return [...overlaps];
    },
    { exitSelector, scrollSelector, nearbySelector: NEARBY_SELECTOR },
  );
  expect.soft(overlaps, `Close X overlap in ${screen}`).toEqual([]);
}

function expectCleanScreen(result: Scan) {
  expect.soft(result.smallText, `Kid text under ${MIN_TEXT_PX}px`).toEqual([]);
  expect.soft(result.smallTargets, `Kid controls under ${MIN_TARGET_PX}px`).toEqual([]);
  expect.soft(result.disabledLooks, 'Disabled buttons look tappable').toEqual([]);
  expect.soft(result.text, 'Em dash in Kid Mode').not.toContain('—');
  expect.soft(result.text, 'Parent copy in Kid Mode').not.toMatch(PARENT_COPY);
  expect.soft(result.text, 'Desktop words in Kid Mode').not.toMatch(DESKTOP_WORDS);
}

const PINNED_THUMB =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** Seed one saved drawing page in IndexedDB before opening My saves. */
async function seedSavedDrawing(page: Page): Promise<void> {
  await page.evaluate(async (thumbnail) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('wonderbook-notebook', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('pages')) {
          const store = db.createObjectStore('pages', { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt');
        }
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('pages', 'readwrite');
        tx.objectStore('pages').put({
          id: 'page-qa2',
          createdAt: 3000,
          thumbnail,
          paper: '#fffdf7',
          strokes: [],
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
  }, PINNED_THUMB);
}


/** Mark notebook First Drawing / First Fact Card cards as already seen. */
async function markBadgesSeen(page: Page, ids: string[]): Promise<void> {
  await page.evaluate((badgeIds) => {
    const key = 'wonderbook.badges.v1';
    const raw = window.localStorage.getItem(key);
    let state: { version: number; earned: Record<string, string>; celebrated: string[] } = {
      version: 1,
      earned: {},
      celebrated: [],
    };
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<typeof state>;
        state = {
          version: 1,
          earned: parsed.earned ?? {},
          celebrated: Array.isArray(parsed.celebrated)
            ? parsed.celebrated
            : [],
        };
      } catch {
        // Ignore broken saved data and use a clean store.
      }
    }
    for (const id of badgeIds) {
      if (!state.celebrated.includes(id)) state.celebrated.push(id);
    }
    window.localStorage.setItem(key, JSON.stringify(state));
  }, ids);
}

/**
 * Seeds one saved Fact Card so My saves has a real entry to check.
 */
async function seedSavedCard(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.localStorage.setItem(
      'wonderbook.cards.v1',
      JSON.stringify({
        version: 1,
        cards: [
          {
            id: 'card-qa2',
            title: 'Snow Leopard',
            size: 2,
            habitat: 'High mountains',
            funFact: 'It can leap far across the rocks.',
            createdAt: 1000,
          },
        ],
      }),
    );
  });
}

/** Shared main-screen checks, reused at 390x844, 360x740 and 1024x768. */
async function checkExploreRules(
  page: Page,
  screen = 'Explore',
): Promise<Scan> {
  const result = await scan(page, '.app-shell');
  expectCleanScreen(result);
  await expectTapsClear(page, screen);
  return result;
}

async function checkReaderSwitcherRules(page: Page): Promise<Scan> {
  // The reader picker opens from My Trophies on every screen size.
  await goToTrophies(page);
  await page.locator('[data-reader-switch]').click();
  await expect(page.locator('[data-reader-switcher]')).toBeVisible();
  await expect(page.locator('[data-reader-tile]')).toHaveCount(2);
  const result = await scan(
    page,
    '[role="dialog"]:has([data-reader-switcher])',
  );
  expectCleanScreen(result);
  expect
    .soft(result.exits, 'Exactly one exit in Who is reading?')
    .toHaveLength(1);
  await expectTapsClear(page, 'Who is reading?');
  return result;
}

/** Seed a waiting Level 2 page with no badge card in front of it. */
async function seedLevelPage(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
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
  await reloadSettled(page);
  await expect(page.locator('[data-level-celebration="2"]')).toBeVisible();
}

/** T-NEW17b: the new-level full page has one Got it button and clear taps. */
async function checkLevelPageRules(page: Page, screen: string): Promise<Scan> {
  const levelPage = page.locator('[data-level-celebration="2"]');
  await expect(levelPage).toBeVisible();
  const dialog = page.locator('[role="dialog"][aria-modal="true"]');
  await expect(dialog.locator('[data-overlay-close]')).toHaveCount(0);
  const result = await scan(page, '[role="dialog"][aria-modal="true"]');
  expectCleanScreen(result);
  const buttons = dialog.locator('button');
  await expect(buttons).toHaveCount(1);
  await expect(buttons).toHaveText(copy.progress.celebration.dismiss);
  const box = (await buttons.boundingBox())!;
  const viewportHeight = await dialog.evaluate(() => window.innerHeight);
  expect(box.height, screen).toBeGreaterThanOrEqual(64);
  expect(box.y + box.height, screen).toBeLessThanOrEqual(viewportHeight);
  await expect(buttons).toBeInViewport();
  await expectTapsClear(page, screen);
  return result;
}

async function checkTrophiesRules(page: Page): Promise<Scan> {
  await goToTrophies(page);
  const panel = page.locator('[data-trophies-panel]');
  await expect(panel).toBeVisible();
  await expect(panel.locator('[data-level-card]')).toBeVisible();
  await expect(panel.locator('[data-level-medallion]')).toBeVisible();
  await expect(panel.locator('[data-level-number]')).not.toBeEmpty();
  await expect(panel.locator('[data-level-title]')).not.toBeEmpty();
  await expect(panel.locator('[data-level-bar]')).toHaveCount(1);
  await expect(panel.locator('[data-level-next]')).not.toBeEmpty();
  await expect(page.locator('[data-trophy-badge]').first()).toBeVisible();
  const result = await scan(page, '[role="dialog"]');
  expectCleanScreen(result);
  expect.soft(result.exits, 'Exactly one exit in My Trophies').toHaveLength(1);
  await expectTapsClear(page, 'My Trophies');
  return result;
}

async function openNotebookStamps(page: Page): Promise<void> {
  const change = page.locator('[data-notebook-stamps]');
  if (await change.isVisible().catch(() => false)) {
    await change.click();
    return;
  }
  await page.locator('[data-notebook-tool="stamp"]').click();
  const picker = page.locator('[data-notebook-stamps-panel]');
  if (!(await picker.isVisible().catch(() => false))) {
    await change.click();
  }
  await expect(picker).toBeVisible();
}

async function checkNotebookRules(page: Page): Promise<Scan> {
  await page.locator('[data-tab="notebook"]').first().click();
  await expect(page.locator('[data-notebook]')).toBeVisible();
  const result = await scan(page, '.app-shell');
  expectCleanScreen(result);
  await expectTapsClear(page, 'Field Notebook');
  return result;
}

async function checkStoryRules(page: Page) {
  await openAllStories(page);
  await page.locator('[data-article-open]').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expectTapsClear(page, 'story reader');
  await expectExitClear(
    page,
    'story reader',
    '[data-reader-back]',
    '[role="dialog"] .modal__body',
  );
  const result = await scan(page, '[role="dialog"]');
  expectCleanScreen(result);
  expect.soft(result.exits, 'Exactly one exit in the reader').toHaveLength(1);
  return dialog;
}

async function checkMySavesRules(page: Page): Promise<Locator> {
  const entries = page.locator('[data-notebook-entries-panel]');
  await expect(entries).toBeVisible();
  await expect(entries.locator('.entries__card').first()).toBeVisible();
  const result = await scan(page, '[role="dialog"][aria-modal="true"]');
  expectCleanScreen(result);
  expect.soft(result.exits, 'Exactly one exit in My saves').toHaveLength(1);
  await expectTapsClear(page, 'My saves');
  return entries;
}

/** Grids from DESIGN_SYSTEM section 8: badges, notebook colors and paper. */
const BALANCED_GRID_SELECTORS = [
  '.trophies__grid',
  '.readers__grid',
  '[data-notebook-colors]',
  '[data-notebook-papers]',
];

/**
 * T-QA4 / T-KID2: a tabular grid's lone last item may keep its normal width
 * only when it is centered in its row; left-aligned alone still fails.
 */
async function expectBalancedGrids(page: Page, screen: string): Promise<void> {
  const issues = await page.evaluate((selectors) => {
    const found = new Set<string>();
    const shown = (el: Element) => {
      if (el.closest('[inert], [aria-hidden="true"]')) return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) return false;
      return el.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      });
    };
    const label = (el: Element) =>
      (el.getAttribute('aria-label') || el.textContent || el.tagName)
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40);
    for (const selector of selectors) {
      for (const grid of document.querySelectorAll(selector)) {
        if (!shown(grid)) continue;
        const items = [...grid.children].filter(shown);
        if (items.length <= 1) continue;
        const tops = items.map((el) => ({
          el,
          top: Math.round(el.getBoundingClientRect().top),
        }));
        const maxTop = Math.max(...tops.map((item) => item.top));
        const lastRow = tops
          .filter((item) => Math.abs(item.top - maxTop) <= 2)
          .map((item) => item.el);
        if (lastRow.length !== 1) continue;
        const gridBox = grid.getBoundingClientRect();
        const itemBox = lastRow[0].getBoundingClientRect();
        const leftGap = itemBox.left - gridBox.left;
        const rightGap = gridBox.right - itemBox.right;
        if (Math.abs(leftGap - rightGap) > 4) {
          found.add(
            `${selector} leaves "${label(lastRow[0])}" alone off-center (${Math.round(
              leftGap,
            )}px left, ${Math.round(rightGap)}px right)`,
          );
        }
      }
    }
    return [...found];
  }, BALANCED_GRID_SELECTORS);
  expect.soft(issues, `Narrow item alone on the last row (${screen})`).toEqual([]);
}

/**
 * T-QA4: no button label, title or search hint is cut off by a tiny box.
 * Horizontally scrolling chip rows are allowed to run past the screen edge.
 */
async function expectLabelsFit(page: Page, screen: string): Promise<void> {
  const issues = await page.evaluate(() => {
    const found = new Set<string>();
    const shown = (el: Element) => {
      if (el.closest('[inert], [aria-hidden="true"]')) return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) return false;
      return el.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      });
    };
    const label = (el: Element) =>
      (el.getAttribute('aria-label') || el.textContent || el.tagName)
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 50);
    const inHorizontalScroller = (el: Element) => {
      for (
        let node = el.parentElement;
        node && node !== document.body;
        node = node.parentElement
      ) {
        const style = getComputedStyle(node);
        if (
          /(auto|scroll)/.test(style.overflowX) &&
          node.scrollWidth > node.clientWidth + 1
        ) {
          return true;
        }
      }
      return false;
    };
    const selectors = [
      'button',
      'a[href]',
      '[role="button"]',
      '[role="tab"]',
      'h1',
      'h2',
      'h3',
      'h4',
      'legend',
      'label',
      '[class*="title"]',
      '[class*="__name"]',
      '.shelf-cat__label',
      '.notebook__label',
    ].join(', ');
    for (const el of document.querySelectorAll(selectors)) {
      if (!shown(el)) continue;
      if (!(el.textContent ?? '').trim() && !el.matches('input')) continue;
      const style = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      // The level number sits on the edge of the picture button on purpose, so
      // there the number itself has to fit inside its yellow pill.
      const fits = el.querySelector('[data-header-level]') ?? el;
      if (fits.scrollWidth > fits.clientWidth + 1) {
        found.add(
          `"${label(el)}" is clipped sideways (${
            fits.scrollWidth
          }px in ${fits.clientWidth}px)`,
        );
      }
      if (
        /(hidden|clip)/.test(style.overflowY) &&
        el.scrollHeight > el.clientHeight + 1 &&
        el.matches('button, a[href], [role="button"], [role="tab"]')
      ) {
        found.add(
          `"${label(el)}" is clipped vertically (${
            el.scrollHeight
          }px in ${el.clientHeight}px)`,
        );
      }
      if (
        !inHorizontalScroller(el) &&
        (box.left < -1 || box.right > window.innerWidth + 1)
      ) {
        found.add(`"${label(el)}" sits past the screen edge`);
      }
    }
    for (const input of document.querySelectorAll<HTMLInputElement>(
      'input[placeholder]',
    )) {
      if (!shown(input)) continue;
      const style = getComputedStyle(input);
      const probe = document.createElement('span');
      probe.textContent = input.placeholder;
      probe.style.position = 'absolute';
      probe.style.visibility = 'hidden';
      probe.style.whiteSpace = 'nowrap';
      probe.style.fontFamily = style.fontFamily;
      probe.style.fontSize = style.fontSize;
      probe.style.fontWeight = style.fontWeight;
      probe.style.letterSpacing = style.letterSpacing;
      document.body.append(probe);
      const needed = probe.getBoundingClientRect().width;
      probe.remove();
      const contentWidth =
        input.getBoundingClientRect().width -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      if (needed > contentWidth + 0.5) {
        found.add(
          `Search hint "${input.placeholder}" needs ${Math.round(
            needed,
          )}px but has ${Math.round(contentWidth)}px`,
        );
      }
    }
    return [...found];
  });
  expect.soft(issues, `Cut-off labels (${screen})`).toEqual([]);
}

const CUT_CHECK_SIZES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
];

/** Visit Explore, Sound Lab, a story, Notebook, My Trophies and My saves for T-QA4. */
async function visitMainScreens(
  page: Page,
  size: { width: number; height: number },
  visit: (screen: string) => Promise<void>,
): Promise<void> {
  await markBadgesSeen(page, ['first-drawing', 'first-card']);
  // Two readers so the picker button and "Who is reading?" are in the list.
  const readerCount = await page.evaluate(async () => {
    const path = '/src/storage/profiles.ts';
    const api = (await import(/* @vite-ignore */ path)) as typeof import('../src/storage/profiles');
    if (api.loadProfiles().profiles.length >= 2) return api.loadProfiles().profiles.length;
    return api.addProfile('Mia', 'fish', 'explorer') ? 2 : api.loadProfiles().profiles.length;
  });
  expect(readerCount).toBeGreaterThanOrEqual(2);
  await page.setViewportSize(size);
  await page.goto('/');
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  const tag = `${size.width}x${size.height}`;
  await visit(`Explore ${tag}`);

  await checkReaderSwitcherRules(page);
  await visit(`Who is reading? ${tag}`);
  await page.goBack();
  await expect(page.locator('[data-reader-switcher]')).toBeHidden();
  await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-trophies-panel]')).toBeHidden();
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();

  await page.locator('[data-tab="sounds"]').first().click();
  await expect(page.locator('[data-sound-lab]')).toBeVisible();
  await visit(`Sound Lab ${tag}`);
  await page.locator('[data-sound-game-open]').click();
  await expect(page.locator('[data-guess-sound]')).toBeVisible();
  await visit(`Guess the Sound ${tag}`);
  await page.goBack();
  await expect(page.locator('[data-guess-sound]')).toBeHidden();
  await page.locator('[data-tab="explore"]').first().click();
  await expect(page.locator('[data-explore-shelf]')).toBeVisible();

  const dialog = page.getByRole('dialog');
  await openAllStories(page);
  await page.locator('[data-article-open]').first().click();
  await expect(dialog).toBeVisible();
  await visit(`story ${tag}`);
  await openQuiz(page);
  await expect(page.locator('[data-quiz-page]')).toBeVisible();
  await visit(`quiz ${tag}`);
  await page.goBack();
  await expect(page.locator('[data-quiz-page]')).toBeHidden();
  await expect(dialog).toBeVisible();
  await page.goBack();
  await expect(dialog).toBeHidden();

  await page.locator('[data-tab="top10"]').first().click();
  await expect(page.locator('[data-top10-card]')).toHaveCount(10);
  await visit(`Top 10 ${tag}`);

  await page.locator('[data-tab="notebook"]').first().click();
  await expect(page.locator('[data-notebook]')).toBeVisible();
  await expect(page.locator('[data-notebook]')).toHaveAttribute(
    'data-notebook-migrated',
    'true',
  );
  await visit(`Notebook ${tag}`);

  await openNotebookStamps(page);
  await expect(page.locator('[data-notebook-stamps-panel]')).toBeVisible();
  await visit(`Notebook stamps ${tag}`);
  await page.goBack();
  await expect(page.locator('[data-notebook-stamps-panel]')).toBeHidden();

  const brush = page.locator('[data-notebook-tool="brush"]');
  if (await brush.isVisible()) await brush.click();
  await page.locator('[data-notebook-more-colors]').click();
  await expect(page.locator('[data-notebook-more-colors-panel]')).toBeVisible();
  await visit(`Notebook more colors ${tag}`);
  await page.goBack();
  await expect(page.locator('[data-notebook-more-colors-panel]')).toBeHidden();

  await goToTrophies(page);
  await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  await expect(page.locator('[data-trophy-badge]').first()).toBeVisible();
  await visit(`My Trophies ${tag}`);
  await page.goBack();
  await expect(page.locator('[data-trophies-panel]')).toBeHidden();

  await seedSavedCard(page);
  await seedSavedDrawing(page);
  // Phones open My Trophies from Explore, so go back to the Notebook.
  await page.locator('[data-tab="notebook"]').first().click();
  await page.locator('[data-notebook-entries]').click();
  await expect(page.locator('[data-notebook-entries-panel]')).toBeVisible();
  await visit(`My saves ${tag}`);
}

test.describe('WonderBook design rules (DESIGN_SYSTEM.md 5 to 8)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('there is no header on either viewport and the tablet rail leads with the reader picture', async ({
    page,
  }, testInfo) => {
    // T-NEW21c: the header is gone everywhere.
    await expect(page.locator('.app-shell > header')).toHaveCount(0);
    const trigger = trophiesButton(page);
    const triggerBox = (await trigger.boundingBox())!;
    expect(Math.round(triggerBox.width)).toBe(64);
    expect(Math.round(triggerBox.height)).toBe(64);
    if (testInfo.project.name === 'tablet') {
      const nav = page.getByRole('navigation', { name: copy.tabs.label });
      const navBox = (await nav.boundingBox())!;
      expect(navBox.y).toBeLessThanOrEqual(1);
      expect(triggerBox.y).toBeGreaterThanOrEqual(navBox.y);
      expect(triggerBox.y + triggerBox.height).toBeLessThanOrEqual(navBox.y + 96);
      const firstTab = (await nav
        .locator('.tabbar__button')
        .first()
        .boundingBox())!;
      expect(firstTab.y).toBeGreaterThanOrEqual(triggerBox.y + triggerBox.height);
    } else {
      const heroBox = (await page.locator('[data-discovery-hero]').boundingBox())!;
      expect(triggerBox.x).toBeGreaterThanOrEqual(heroBox.x);
      expect(triggerBox.y).toBeGreaterThanOrEqual(heroBox.y);
    }
  });

  test('Explore Discovery and controls start on the first phone screen at 390 and 360 (T-NEW6)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    const shelf = page.locator('[data-explore-shelf]');
    await expect(page.locator('[data-search-open]')).toBeVisible();
    await expect(shelf.locator('.shelf__search')).toHaveCount(0);
    await expect(shelf.locator('[data-shelf-results]')).toBeHidden();
    await page.evaluate(() => document.fonts?.ready);

    const waitFrames = () =>
      page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );

    const measure = async () =>
      page.evaluate(() => {
        const rect = (selector: string) => {
          const el = document.querySelector(selector);
          if (!el) return null;
          const box = el.getBoundingClientRect();
          return {
            left: box.left,
            top: box.top,
            right: box.right,
            bottom: box.bottom,
            width: box.width,
            height: box.height,
          };
        };
        const card = document.querySelector('[data-article-card]');
        const photo = card?.querySelector('[data-article-photo]');
        const title = card?.querySelector('.shelf-card__title');
        const boxOf = (el?: Element | null) => {
          if (!el) return null;
          const box = el.getBoundingClientRect();
          return {
            left: box.left,
            top: box.top,
            right: box.right,
            bottom: box.bottom,
            width: box.width,
            height: box.height,
          };
        };
        const headerGone = !document.querySelector('.app-shell > header');
        const photoBox = boxOf(photo);
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          hero: rect('[data-discovery-hero]'),
          sheet: rect('[data-explore-shelf]'),
          cta: rect('.discovery-hero__cta'),
          searchButton: rect('[data-search-open]'),
          card: boxOf(card),
          photo: photoBox,
          title: boxOf(title),
          photoRatio: photoBox ? photoBox.width / photoBox.height : 0,
          tabbar: rect('.tabbar'),
          resultsHidden: (() => {
            const results = document.querySelector('[data-shelf-results]');
            return !results || results.hasAttribute('hidden');
          })(),
          surprise: rect('[data-surprise-me]'),
          surpriseCard: rect('[data-surprise-card]'),
          favRow: rect('.shelf-rows .shelf__fav-filter'),
          allRow: rect('.shelf-rows [data-category="all"]'),
          animalsChip: rect('.shelf-tiles [data-category="animals"]'),
          spaceChip: rect('.shelf-tiles [data-category="space"]'),
          tileColumns: getComputedStyle(
            document.querySelector('.shelf-tiles')!,
          ).gridTemplateColumns
            .split(' ')
            .filter(Boolean).length,
          headerGone,
        };
      });

    const expectHeaderFits = async () => {
      const view = await measure();
      expect(view.overflow).toBeLessThanOrEqual(1);
      expect(view.headerGone).toBe(true);
      return view;
    };

    // 390x844: Today's Discovery shows Read story and the search row above
    // the bottom bar on the white sheet.
    await page.setViewportSize({ width: 390, height: 844 });
    await waitFrames();
    const regular = await expectHeaderFits();
    expect(regular.resultsHidden).toBe(true);
    expect(regular.hero).not.toBeNull();
    expect(regular.sheet).not.toBeNull();
    expect(regular.cta).not.toBeNull();
    expect(regular.searchButton).not.toBeNull();
    expect(regular.card).toBeNull();
    expect(regular.tabbar).not.toBeNull();
    expect(regular.hero!.width).toBeCloseTo(390, 0);
    expect(regular.sheet!.top).toBeCloseTo(
      regular.hero!.bottom - 32,
      0,
    );
    expect(regular.cta!.bottom).toBeLessThanOrEqual(regular.tabbar!.top);
    expect(regular.searchButton!.bottom).toBeLessThanOrEqual(
      regular.tabbar!.top,
    );

    // Phone controls: round Search stories sits top right on the Discovery
    // photo, Surprise me lives in the yellow card, the shelf tiles sit two
    // across below, and My favorites and All stories sit in their own rows.
    expect(regular.searchButton!.width).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(regular.searchButton!.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(regular.surprise).not.toBeNull();
    expect(regular.surprise!.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(regular.surpriseCard).not.toBeNull();
    expect(regular.surprise!.top).toBeGreaterThanOrEqual(
      regular.surpriseCard!.top,
    );
    expect(regular.surprise!.bottom).toBeLessThanOrEqual(
      regular.surpriseCard!.bottom + 0.5,
    );
    expect(regular.favRow).not.toBeNull();
    expect(regular.allRow).not.toBeNull();
    expect(regular.animalsChip).not.toBeNull();
    expect(regular.spaceChip).not.toBeNull();
    expect(regular.tileColumns).toBe(2);
    expect(regular.favRow!.height).toBeGreaterThanOrEqual(72);
    expect(regular.allRow!.height).toBeGreaterThanOrEqual(72);
    expect(regular.allRow!.top).toBeGreaterThanOrEqual(regular.favRow!.bottom - 0.5);
    expect(Math.abs(regular.animalsChip!.top - regular.spaceChip!.top)).toBeLessThan(1);
    expect(regular.animalsChip!.right).toBeLessThanOrEqual(regular.spaceChip!.left);

    // 360x740: Read story and the search row still clear the bottom bar,
    // the search hint shows in full, and the WonderBook name is not cut off.
    await page.setViewportSize({ width: 360, height: 740 });
    await waitFrames();
    const narrow = await expectHeaderFits();
    expect(narrow.hero).not.toBeNull();
    expect(narrow.cta).not.toBeNull();
    expect(narrow.searchButton).not.toBeNull();
    expect(narrow.tabbar).not.toBeNull();
    expect(narrow.hero!.width).toBeCloseTo(360, 0);
    expect(narrow.cta!.bottom).toBeLessThanOrEqual(narrow.tabbar!.top);
    expect(narrow.searchButton!.bottom).toBeLessThanOrEqual(narrow.tabbar!.top);

  });

  test('Explore fits small phones and keeps both words from 360 up (T-POLISH20a)', async ({
    page,
  }, testInfo) => {
    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);
    await expect(search).toHaveValue('');
    if (testInfo.project.name === 'phone') {
      await expect(shelf.locator('[data-shelf-results]')).toBeHidden();
    }
    await page.evaluate(() => document.fonts?.ready);

    const waitFrames = () =>
      page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );

    const measure = async () =>
      (await searchBox(page)).evaluate((inputNode) => {
        const input = inputNode as HTMLInputElement;
        const rect = (el: Element | null) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
          };
        };
        const inputStyle = getComputedStyle(input);
        const probe = document.createElement('span');
        probe.textContent = input.placeholder;
        probe.style.position = 'absolute';
        probe.style.visibility = 'hidden';
        probe.style.whiteSpace = 'nowrap';
        probe.style.fontFamily = inputStyle.fontFamily;
        probe.style.fontSize = inputStyle.fontSize;
        probe.style.fontWeight = inputStyle.fontWeight;
        probe.style.letterSpacing = inputStyle.letterSpacing;
        document.body.append(probe);
        const placeholderWidth = probe.getBoundingClientRect().width;
        probe.remove();
        const inputContentWidth =
          input.getBoundingClientRect().width -
          parseFloat(inputStyle.borderLeftWidth) -
          parseFloat(inputStyle.borderRightWidth) -
          parseFloat(inputStyle.paddingLeft) -
          parseFloat(inputStyle.paddingRight);
        const surprise = document.querySelector('[data-surprise-me]')!;
        const surpriseLabel = surprise.querySelector('span')!;
        const surpriseStyle = getComputedStyle(surpriseLabel);
        const surpriseBox = surprise.getBoundingClientRect();
        const icon = surprise.querySelector('svg')!.getBoundingClientRect();
        const card = surprise.closest('[data-surprise-card]') as HTMLElement;
        const cardBox = card.getBoundingClientRect();
        const title = card.querySelector('.surprise-card__title')!;
        const rex = card.querySelector('[data-rex-pose="peeking"]')!;
        const rexBox = rex.getBoundingClientRect();
        const titleBox = title.getBoundingClientRect();
        const cardOverflow = getComputedStyle(card).overflow;
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          card: {
            left: cardBox.left,
            right: cardBox.right,
            top: cardBox.top,
            width: cardBox.width,
            height: cardBox.height,
            overflow: cardOverflow,
          },
          surprise: {
            left: surpriseBox.left,
            right: surpriseBox.right,
            top: surpriseBox.top,
            width: surpriseBox.width,
            height: surpriseBox.height,
          },
          surpriseLabelVisible:
            surpriseStyle.display !== 'none' &&
            surpriseLabel.getBoundingClientRect().width > 0,
          surpriseText: surpriseLabel.textContent?.trim() ?? '',
          surpriseAria: surprise.getAttribute('aria-label'),
          icon: { width: icon.width, height: icon.height },
          rexOverlapsTitle:
            rexBox.left < titleBox.right - 0.5 &&
            rexBox.right > titleBox.left + 0.5 &&
            rexBox.top < titleBox.bottom - 0.5 &&
            rexBox.bottom > titleBox.top + 0.5,
          rexOverlapsButton:
            rexBox.left < surpriseBox.right - 0.5 &&
            rexBox.right > surpriseBox.left + 0.5 &&
            rexBox.top < surpriseBox.bottom - 0.5 &&
            rexBox.bottom > surpriseBox.top + 0.5,
          search: rect(document.querySelector('.shelf__search')!),
          placeholderWidth,
          inputContentWidth,
        };
      });

    const phone = testInfo.project.name === 'phone';
    const sizes = phone
      ? [
          { width: 390, height: 844 },
          { width: 360, height: 740 },
          { width: 345, height: 740 },
        ]
      : [{ width: 1024, height: 768 }];

    for (const size of sizes) {
      await page.setViewportSize(size);
      await waitFrames();
      const view = await measure();
      const label = `${size.width}x${size.height}`;
      expect(view.overflow, label).toBeLessThanOrEqual(1);
      expect(view.placeholderWidth, label).toBeLessThanOrEqual(
        view.inputContentWidth + 0.5,
      );
      expect(await page.locator('.app-shell > header').count(), label).toBe(0);
      // The search box fits its hint and the yellow card holds Surprise me
      // without Rex covering its words, even on small phones.
      expect(view.search!.width, label).toBeGreaterThanOrEqual(200);
      expect(view.card.left, label).toBeGreaterThanOrEqual(0);
      expect(view.card.right, label).toBeLessThanOrEqual(size.width);
      expect(view.surprise.height, label).toBeGreaterThanOrEqual(56);
      expect(view.surprise.width, label).toBeGreaterThanOrEqual(56);
      expect(view.surprise.right, label).toBeLessThanOrEqual(size.width);
      expect(view.rexOverlapsTitle, label).toBe(false);
      expect(view.rexOverlapsButton, label).toBe(false);
      expect(view.surpriseAria, label).toBe(copy.explore.surpriseMe);
      expect(view.surpriseText, label).toBe(copy.explore.surpriseMe);
      expect(view.surpriseLabelVisible, label).toBe(true);
      expect(view.icon.width, label).toBeGreaterThanOrEqual(20);
      expect(view.icon.height, label).toBeGreaterThanOrEqual(20);
    }
  });

  test('Search hint fits its box at 360 and 390 in every text size (T-POLISH21)', async ({
    page,
  }, testInfo) => {
    const sizes =
      testInfo.project.name === 'phone'
        ? [
            { width: 390, height: 844 },
            { width: 360, height: 740 },
          ]
        : [{ width: 1024, height: 768 }];
    for (const textSize of ['regular', 'large', 'xlarge'] as const) {
      await page.evaluate((size) => {
        window.localStorage.setItem(
          'wonderbook.preferences.v1',
          JSON.stringify({
            readingLevel: 'explorer',
            textSize: size,
            setupComplete: true,
          }),
        );
      }, textSize);
      await page.reload();
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute(
        'data-text-size',
        textSize,
      );
      const search = await searchBox(page);
      await expect(search).toHaveAttribute(
        'placeholder',
        copy.explore.searchPlaceholder,
      );

      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.evaluate(() => document.fonts?.ready);
        const measure = await (await searchBox(page)).evaluate((node) => {
            const input = node as HTMLInputElement;
            const style = getComputedStyle(input);
            const probe = document.createElement('span');
            probe.textContent = input.placeholder;
            probe.style.position = 'absolute';
            probe.style.visibility = 'hidden';
            probe.style.whiteSpace = 'nowrap';
            probe.style.fontFamily = style.fontFamily;
            probe.style.fontSize = style.fontSize;
            probe.style.fontWeight = style.fontWeight;
            probe.style.letterSpacing = style.letterSpacing;
            document.body.append(probe);
            const needed = probe.getBoundingClientRect().width;
            probe.remove();
            const contentWidth =
              input.getBoundingClientRect().width -
              parseFloat(style.borderLeftWidth) -
              parseFloat(style.borderRightWidth) -
              parseFloat(style.paddingLeft) -
              parseFloat(style.paddingRight);
            return { needed, contentWidth, placeholder: input.placeholder };
          });
        const label = `${textSize} ${size.width}x${size.height}`;
        expect(measure.placeholder, label).toBe(copy.explore.searchPlaceholder);
        expect(measure.needed, label).toBeLessThanOrEqual(
          measure.contentWidth + 0.5,
        );
      }
    }
  });

  test('Explore shelf and empty search follow the rules', async ({ page }) => {
    await checkExploreRules(page);

    // T-ARCH6: the tablet shelf grid rules moved to explore.css unchanged.
    const tablet = (page.viewportSize()?.width ?? 0) >= 900;
    const tilesLook = await page
      .locator('[data-explore-shelf] .shelf-tiles')
      .evaluate((node) => ({
        display: getComputedStyle(node).display,
        columns: getComputedStyle(node).gridTemplateColumns
          .split(' ')
          .filter(Boolean).length,
      }));
    // T-NEW11: two tiles across beside the tall tablet photo, two on phones.
    expect(tilesLook).toEqual({ display: 'grid', columns: 2 });
    await searchFor(page, 'whale');
    const shelfLook = await page.locator('[data-explore-shelf]').evaluate(
      (node) => {
        const grid = node.querySelector('.search-results')!;
        const body = node.querySelector('.search-page__body')!;
        const row = node.querySelector<HTMLElement>('.search-row__open')!;
        return {
          gap: getComputedStyle(body).gap,
          gridGap: getComputedStyle(grid).gap,
          gridColumns: getComputedStyle(grid).gridTemplateColumns
            .split(' ')
            .filter(Boolean).length,
          rowHeight: row.getBoundingClientRect().height,
        };
      },
    );
    expect(shelfLook.gap).toBe(tablet ? '16px' : '12px');
    expect(shelfLook.gridGap).toBe(tablet ? '16px' : '12px');
    expect(shelfLook.gridColumns).toBe(tablet ? 2 : 1);
    expect(shelfLook.rowHeight).toBeGreaterThanOrEqual(104);

    await searchFor(page, 'xyzzy');
    await expect(page.locator('[data-shelf-empty]')).toBeVisible();
    await checkExploreRules(page, 'empty search');

    // A shelf page has one Back exit and keeps the same clean kid rules.
    await searchFor(page, '');
    await pickShelf(page, 'space');
    const shelfPage = await scan(page, '.app-shell');
    expectCleanScreen(shelfPage);
    expect
      .soft(shelfPage.exits, 'Exactly one exit on a shelf page')
      .toHaveLength(1);
    await expectTapsClear(page, 'Space shelf page');
  });

  test('same slot keeps the same icon, button and label look (T-STYLE1a)', async ({
    page,
  }) => {
    await markBadgesSeen(page, ['first-drawing', 'first-card']);
    const styles = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((node) => {
          const style = getComputedStyle(node);
          const svg = node.querySelector('svg');
          return {
            fontSize: parseFloat(style.fontSize),
            radius: style.borderRadius,
            color: style.color,
            background: style.backgroundColor,
            transform: style.textTransform,
            svgWidth: svg
              ? Math.round(svg.getBoundingClientRect().width)
              : 0,
            svgHeight: svg
              ? Math.round(svg.getBoundingClientRect().height)
              : 0,
          };
        });
    const svgSize = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((node) => {
          const box = node.getBoundingClientRect();
          return { width: Math.round(box.width), height: Math.round(box.height) };
        });

    // The reader's picture button keeps a 26px icon inside its level ring.
    expect(await svgSize('.trophies-trigger__picture svg')).toEqual({
      width: 26,
      height: 26,
    });
    // The My Trophies sound and lock buttons share the same 26px icon on
    // their calm jewel circles.
    await goToTrophies(page);
    for (const selector of [
      '.trophies__top-bar [data-sound-toggle] svg',
      '.trophies__top-bar [data-parents-trigger] svg',
    ]) {
      expect(await svgSize(selector), selector).toEqual({ width: 26, height: 26 });
    }
    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();

    // Read story is 16px with a 22px icon on phone and tablet.
    const heroCta = await styles('.discovery-hero__cta');
    expect(heroCta.fontSize).toBe(16);
    expect(heroCta.svgWidth).toBe(22);

    // Card heart and reader heart are the same 22px circle.
    const cardHeart = await styles('.shelf-card__fav');
    expect(cardHeart.svgWidth).toBe(22);
    expect(cardHeart.radius).toBe('50%');

    await openAllStories(page);
    await page.locator('[data-article-open]').first().click();
    const reader = page.getByRole('dialog').first();
    await expect(reader).toBeVisible();
    const readerHeart = await styles('[data-reader-favorite]');
    expect(readerHeart.svgWidth).toBe(cardHeart.svgWidth);
    expect(readerHeart.radius).toBe(cardHeart.radius);

    // Story buttons (I read it! and the bar's Card job) share the new look:
    // 16px text on I read it!, 26px icon and 14px+ label on the story bar.
    const readItButton = await styles('.reader__read-it-btn');
    expect(readItButton.fontSize).toBe(16);
    expect(readItButton.svgWidth).toBe(22);
    const barCard = await styles('.story-bar [data-make-fact-card]');
    expect(barCard.fontSize).toBeGreaterThanOrEqual(14);
    expect(barCard.svgWidth).toBe(26);

    // Back is a pill on phones and a round white circle on tablets (T-NEW16);
    // the fact card sheet keeps its round single exit.
    const readerBack = await styles('[data-reader-back]');
    const readerPhone = (page.viewportSize()?.width ?? 0) < 900;
    if (readerPhone) {
      expect(parseFloat(readerBack.radius)).toBeGreaterThanOrEqual(999);
    } else {
      expect(readerBack.radius).toBe('50%');
    }
    await page.locator('[data-make-fact-card]').click();
    const sheet = page.locator('.overlay__panel--sheet');
    await expect(sheet).toBeVisible();
    const sheetExit = await styles('.overlay__panel--sheet [data-overlay-close]');
    expect(sheetExit.radius).toBe('50%');
    await page.goBack();
    await expect(sheet).toBeHidden();
    await page.goBack();
    await expect(reader).toBeHidden();

    // My Trophies Back is a round white button on the dark top (T-NEW18a).
    await goToTrophies(page);
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    const trophiesBack = await styles('[data-trophies-back]');
    expect(trophiesBack.radius).toBe('50%');
    expect(trophiesBack.svgWidth).toBeGreaterThanOrEqual(20);
    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();

    // Notebook group labels sit in white on the tablet's dark tool panel.
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({
          version: 1,
          cards: [
            {
              id: 'style-card',
              title: 'Snow Leopard',
              size: 2,
              habitat: 'High mountains',
              funFact: 'It can leap far across the rocks.',
              createdAt: 1000,
            },
          ],
        }),
      );
    });
    await page.locator('[data-tab="notebook"]').first().click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    const phoneLabel = (page.viewportSize()?.width ?? 0) < 900;
    if (phoneLabel) {
      // T-NEW25b: phone tools show one row of round tool tabs, with the
      // picked one in the yellow accent instead of group labels.
      await expect(page.locator('.notebook__label')).toHaveCount(0);
      const pickedTab = await styles(
        '.notebook__tab[aria-pressed="true"]',
      );
      expect(normalizeCssColor(pickedTab.background)).toBe(
        normalizeCssColor(await computedToken(page, '--accent-gold')),
      );
      expect(parseFloat(pickedTab.radius)).toBeGreaterThanOrEqual(16);
    } else {
      const labels = await page
        .locator('.notebook__label')
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const style = getComputedStyle(node);
            return { color: style.color, transform: style.textTransform };
          }),
        );
      expect(labels).toHaveLength(5);
      const labelInk = await computedToken(page, '--ink-on-jewel');
      for (const label of labels) {
        expect(normalizeCssColor(label.color)).toBe(
          normalizeCssColor(labelInk),
        );
        expect(label.transform).toBe('uppercase');
      }
      const panel = await styles('[data-notebook-tools]');
      expect(normalizeCssColor(panel.background)).toBe(
        normalizeCssColor(await computedToken(page, '--brand-lip')),
      );
      expect(parseFloat(panel.radius)).toBeGreaterThanOrEqual(20);
    }

    // Labels inside fact cards in My saves share one casing (uppercase).
    await page.locator('[data-notebook-entries]').click();
    const entries = page.locator('[data-notebook-entries-panel]');
    await expect(entries).toBeVisible();
    expect(
      parseFloat((await styles('[data-notebook-entries-back]')).radius),
    ).toBeGreaterThanOrEqual(999);
    for (const selector of ['.entries__stat-label', '.entries__line-label']) {
      const label = await styles(selector);
      expect(label.transform, selector).toBe('uppercase');
    }
    await page.goBack();
    await expect(entries).toBeHidden();
  });

  test('Solar System Orrery follows the rules with one exit and a centered planet card', async ({
    page,
  }) => {
    await pickShelf(page, 'space');
    const entry = page.locator('[data-orrery-entry]');
    await expect(entry).toBeVisible();
    const entryScan = await scan(page, '.app-shell');
    expectCleanScreen(entryScan);
    await expectTapsClear(page, 'Space shelf doorway');

    await page.locator('[data-orrery-open]').click();
    const orrery = page.locator('[data-orrery]');
    await expect(orrery).toBeVisible();
    await expect(page.locator('[data-orrery-planet]')).toHaveCount(11);
    const orreryScan = await scan(
      page,
      '[role="dialog"][aria-labelledby="orrery-title"]',
    );
    expectCleanScreen(orreryScan);
    expect
      .soft(orreryScan.exits, 'Exactly one exit in the orrery')
      .toHaveLength(1);
    await expectTapsClear(page, 'Solar System Orrery');
    await expectExitClear(
      page,
      'Solar System Orrery',
      '[data-orrery-back]',
      '[role="dialog"][aria-labelledby="orrery-title"] .modal__body',
    );

    // Open Eris, a dwarf planet past Neptune, and check its card.
    await page.locator('[data-orrery-planet="eris"]').click();
    const card = page.locator('[data-orrery-card="eris"]');
    await expect(card).toBeVisible();
    const cardScan = await scan(
      page,
      '[role="dialog"][aria-labelledby="orrery-planet-title"]',
    );
    expectCleanScreen(cardScan);
    expect
      .soft(cardScan.exits, 'Exactly one exit in the planet card')
      .toHaveLength(1);
    await expectTapsClear(page, 'planet card');
    await expectExitClear(
      page,
      'planet card',
      '[data-orrery-card-back]',
      '[role="dialog"][aria-labelledby="orrery-planet-title"] .modal__body',
    );
    const proseWidth = await card
      .locator('.reader__text')
      .evaluate((node) => node.getBoundingClientRect().width);
    expect(proseWidth).toBeLessThanOrEqual(MAX_PROSE_PX);

    await page.goBack();
    await expect(card).toHaveCount(0);
    await expect(orrery).toBeVisible();
    await page.goBack();
    await expect(orrery).toHaveCount(0);
    await expect(entry).toBeVisible();
  });

  test('story reader follows the rules, with one exit and a short line length', async ({
    page,
  }) => {
    const dialog = await checkStoryRules(page);

    // T-QA2: story photo zoom has one exit and every control is tappable.
    await page.locator('[data-reader-photo-open]').click();
    const lightbox = page.locator('[data-photo-lightbox]');
    await expect(lightbox).toBeVisible();

    // T-ARCH6: the lightbox rules moved to lightbox.css unchanged.
    const lightboxLook = await page
      .locator('.overlay__panel--lightbox')
      .evaluate((panel) => {
        const panelStyle = getComputedStyle(panel);
        const stageStyle = getComputedStyle(
          panel.querySelector('.lightbox__stage')!,
        );
        return {
          background: panelStyle.backgroundColor,
          radius: panelStyle.borderRadius,
          stageBackground: stageStyle.backgroundColor,
          stageDisplay: stageStyle.display,
        };
      });
    expect(lightboxLook).toEqual({
      background: 'rgb(0, 0, 0)',
      radius: '0px',
      stageBackground: 'rgb(0, 0, 0)',
      stageDisplay: 'grid',
    });

    const zoomResult = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(zoomResult);
    expect
      .soft(zoomResult.exits, 'Exactly one exit in photo zoom')
      .toHaveLength(1);
    await expectTapsClear(page, 'story photo zoom');
    await page.goBack();
    await expect(lightbox).toBeHidden();
    await expect(dialog).toBeVisible();

    // T-NEW15a: the quiz opens as its own full page with one exit.
    const quiz = await openQuiz(page);
    const quizDialog = page.locator('[role="dialog"][aria-modal="true"]');
    const choice = quiz.locator('[data-quiz-choice]').first();
    await choice.scrollIntoViewIfNeeded();
    await choice.click();

    // T-NEW15b: the quiz page is flat on the shelf dark with stacked answers.
    const quizLook = await quiz.evaluate((node) => {
      const choices = node.querySelector('.reader__quiz-choices')!;
      const sheet = document.querySelector('[data-quiz-sheet]')!;
      return {
        padding: getComputedStyle(node).paddingTop,
        columns: getComputedStyle(choices).gridTemplateColumns
          .split(' ')
          .filter(Boolean).length,
        gap: getComputedStyle(choices).gap,
        sheetRadius: getComputedStyle(sheet).borderTopLeftRadius,
      };
    });
    expect(quizLook).toEqual({
      padding: '0px',
      columns: 1,
      gap: '12px',
      sheetRadius: '32px',
    });
    const quizResult = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(quizResult);
    expect
      .soft(quizResult.exits, 'Exactly one exit on the quiz page')
      .toHaveLength(1);
    await expectTapsClear(page, 'quiz page');
    await expectExitClear(
      page,
      'quiz page',
      '[role="dialog"][aria-modal="true"] [data-overlay-close]',
      '[role="dialog"][aria-modal="true"] .modal__body',
    );
    await page.goBack();
    await expect(quizDialog).toBeHidden();
    await expect(dialog).toBeVisible();

    const result = await scan(page, '[role="dialog"]');
    expectCleanScreen(result);
    expect.soft(result.exits, 'Exactly one exit in the reader').toHaveLength(1);

    for (const selector of ['[data-reader-text]', '[data-reader-facts]', '[data-reader-glossary]']) {
      const box = dialog.locator(selector).first();
      if (!(await box.count())) continue;
      const width = await box.evaluate((el) => el.getBoundingClientRect().width);
      expect.soft(width, `${selector} line length`).toBeLessThanOrEqual(MAX_PROSE_PX);
    }

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Top 10 follows the rules with one row of lists, a tall rank 1 photo on tablets and one exit in its story', async ({
    page,
  }, testInfo) => {
    await page.locator('[data-tab="top10"]').first().click();
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);

    const listResult = await scan(page, '.app-shell');
    expectCleanScreen(listResult);
    await expectTapsClear(page, 'Top 10');
    const layout = await page.evaluate(() => {
      const picks = [...document.querySelectorAll<HTMLElement>('[data-top10-pick]')];
      const cards = [...document.querySelectorAll<HTMLElement>('[data-top10-card]')];
      return {
        pickTops: picks.map((node) => node.getBoundingClientRect().top),
        firstCard: cards[0].getBoundingClientRect().toJSON(),
        secondCard: cards[1].getBoundingClientRect().toJSON(),
      };
    });
    for (const top of layout.pickTops) {
      expect(Math.abs(top - layout.pickTops[0])).toBeLessThanOrEqual(2);
    }
    if (testInfo.project.name === 'phone') {
      expect(layout.secondCard.top).toBeGreaterThan(layout.firstCard.top + 20);
      expect(layout.secondCard.left).toBeGreaterThan(layout.firstCard.left + 10);
    } else {
      expect(layout.secondCard.left).toBeGreaterThanOrEqual(
        layout.firstCard.x + layout.firstCard.width - 1,
      );
      expect(layout.secondCard.top).toBeGreaterThan(layout.firstCard.top + 20);
    }

    await page
      .locator('[data-top10-card] [data-top10-open]')
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const readerResult = await scan(page, '[role="dialog"]');
    expectCleanScreen(readerResult);
    expect
      .soft(readerResult.exits, 'Exactly one exit in the Top 10 story')
      .toHaveLength(1);
    await expectTapsClear(page, 'Top 10 story');
    await expectExitClear(
      page,
      'Top 10 story',
      '[data-reader-back]',
      '[role="dialog"] .modal__body',
    );

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-top10]')).toBeVisible();
  });

  test('Days Old activity follows the rules with one exit', async ({ page }) => {
    await goToTrophies(page);
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await page.locator('[data-trophies-panel] [data-days-old-open]').click();
    await expect(page.locator('[data-days-old]')).toBeVisible();

    const result = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(result);
    expect.soft(result.exits, 'Exactly one exit in Days Old').toHaveLength(1);
    await expectTapsClear(page, 'Days Old');

    await page.goBack();
    await expect(page.locator('[data-days-old]')).toBeHidden();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  });

  test('Guess the Sound game follows the rules with one exit', async ({
    page,
  }) => {
    await page.locator('[data-tab="sounds"]').first().click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await page.locator('[data-sound-game-open]').click();
    const game = page.locator('[data-guess-sound]');
    await expect(game).toBeVisible();

    const result = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(result);
    expect
      .soft(result.exits, 'Exactly one exit in Guess the Sound')
      .toHaveLength(1);
    await expectTapsClear(page, 'Guess the Sound');
    await expectExitClear(
      page,
      'Guess the Sound',
      '[data-guess-back]',
      '[role="dialog"] .modal__body',
    );

    await page.goBack();
    await expect(game).toBeHidden();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
  });

  test('app crash shows a calm card and Back to Explore keeps saved progress', async ({
    page,
  }) => {
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.reload();

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    await openAllStories(page);
    await showAllCards(page.locator('[data-shelf-page]'));
    const card = page.locator('[data-article-card="blue-whale"]');
    await expect(card.locator('[data-favorite-toggle]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(card.locator('[data-read-stamp]').first()).toBeVisible();

    await page.evaluate(() => {
      window.__wbTestCrash = 'app';
    });
    await page
      .locator('.tabbar')
      .getByRole('button', { name: copy.tabs.explore.label })
      .click();

    const errorScreen = page.locator('[data-error-screen="app"]');
    await expect(errorScreen).toBeVisible();
    await expect(errorScreen).toContainText(copy.error.appMessage);
    await expect(errorScreen.locator('.rex')).toBeVisible();

    const result = await scan(page, '[data-error-screen="app"]');
    expectCleanScreen(result);
    expect
      .soft(result.exits, 'Exactly one exit on the app error card')
      .toHaveLength(1);

    const button = errorScreen.locator('[data-error-action="app"]');
    await expect(button).toHaveText(copy.error.appAction);
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);

    await button.click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await openAllStories(page);
    await showAllCards(page.locator('[data-shelf-page]'));
    await expect(
      page.locator('[data-article-card="blue-whale"] [data-favorite-toggle]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.locator('[data-article-card="blue-whale"] [data-read-stamp]').first(),
    ).toBeVisible();
  });

  test('story crash leaves the shell and tabs working and Back closes it', async ({
    page,
  }) => {
    const shelf = page.locator('[data-explore-shelf]');
    await openAllStories(page);
    await page.evaluate(() => {
      window.__wbTestCrash = 'story';
    });
    await shelf.locator('[data-article-open]').first().click();

    const errorScreen = page.locator('[data-error-screen="story"]');
    await expect(errorScreen).toBeVisible();
    await expect(errorScreen).toContainText(copy.error.storyMessage);
    await expect(errorScreen.locator('.rex')).toBeVisible();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const result = await scan(page, '[role="dialog"]');
    expectCleanScreen(result);
    expect
      .soft(result.exits, 'Exactly one exit on the story error card')
      .toHaveLength(1);

    const back = dialog.locator('[data-reader-back]');
    await expect(back).toHaveText(copy.explore.readerBack);
    const backBox = (await back.boundingBox())!;
    expect(backBox.width).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(backBox.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);

    // T-NEW21c: no header on any viewport, so the tabs stay the live shell.
    await expect(page.locator('.app-shell > header')).toHaveCount(0);

    await page.goBack();
    await expect(errorScreen).toBeHidden();
    await expect(shelf).toBeVisible();

    // Tabs stay live while a story error is open.
    await shelf.locator('[data-article-open]').first().click();
    await expect(errorScreen).toBeVisible();
    await page
      .locator('.tabbar')
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(errorScreen).toBeHidden();
  });

  test('My Trophies follows the rules with one exit', async ({ page }) => {
    await checkTrophiesRules(page);

    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();
  });

  test('new-level page follows the rules with one Got it button and Back', async ({
    page,
  }, testInfo) => {
    await seedLevelPage(page);
    await checkLevelPageRules(page, 'new-level page');
    await page.goBack();
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // Re-open the level page at the second size by un-marking it as seen.
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.level.v1',
        JSON.stringify({ version: 2, highest: 2, celebrated: 1 }),
      );
    });
    if (testInfo.project.name === 'phone') {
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
      await page.setViewportSize({ width: 360, height: 740 });
      await page.reload();
      await expect(page.locator('[data-level-celebration="2"]')).toBeVisible();
      await checkLevelPageRules(page, 'new-level page 360x740 xlarge');
      await page.goBack();
      await expect(page.locator('[data-level-celebration]')).toHaveCount(0);
    } else {
      await page.setViewportSize({ width: 1200, height: 640 });
      await page.reload();
      await expect(page.locator('[data-level-celebration="2"]')).toBeVisible();
      await checkLevelPageRules(page, 'new-level page 1200x640');
      await page.goBack();
      await expect(page.locator('[data-level-celebration]')).toHaveCount(0);
    }
  });

  test('Field Notebook follows the rules', async ({ page }) => {
    await checkNotebookRules(page);
  });

  test('More colors and Clear drawing follow the rules with one exit', async ({
    page,
  }) => {
    await markBadgesSeen(page, ['first-drawing']);
    await reloadSettled(page);
    await page.locator('[data-tab="notebook"]').first().click();
    const paper = page.locator('[data-notebook-canvas]');
    await expect(paper).toBeVisible();

    await page.locator('[data-notebook-more-colors]').click();
    await expect(page.locator('[data-notebook-more-colors-panel]')).toBeVisible();
    const colors = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(colors);
    expect.soft(colors.exits, 'Exactly one exit in More colors').toHaveLength(1);
    await expectTapsClear(page, 'More colors');
    await page.goBack();
    await expect(page.locator('[data-notebook-more-colors-panel]')).toBeHidden();

    await paper.click();
    const clear = page.locator('[data-notebook-clear]');
    if (!(await clear.isVisible())) {
      await page.locator('[data-notebook-brush="eraser"]').click();
    }
    await clear.click();
    const dialog = page.locator('[data-notebook-clear-dialog]');
    await expect(dialog).toBeVisible();
    const ask = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(ask);
    expect.soft(ask.exits, 'Exactly one exit in Clear drawing').toHaveLength(1);
    await expectTapsClear(page, 'Clear drawing');
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(paper).toBeVisible();
  });

  test('Notebook stamp picker follows the rules with one exit', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['cheetah', 'blue-whale']),
      );
    });
    await markBadgesSeen(page, ['first-story', 'first-drawing', 'first-card']);
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    // Two stories always reach Level 2. The page can come a moment late.
    await closeLevelPage(page);

    await checkNotebookRules(page);
    await openNotebookStamps(page);
    const panel = page.locator('[data-notebook-stamps-panel]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-notebook-stamp-pick]').first()).toBeVisible();

    const result = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(result);
    expect
      .soft(result.exits, 'Exactly one exit in the Notebook stamp picker')
      .toHaveLength(1);
    await expectTapsClear(page, 'Notebook stamp picker');
    await expectExitClear(
      page,
      'Notebook stamp picker',
      '[data-notebook-stamps-back]',
      '[role="dialog"][aria-modal="true"] .modal__body',
    );

    await page.goBack();
    await expect(panel).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
  });

  test('main screens keep the rules on a small phone at 360x740 (T-QA4)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    await markBadgesSeen(page, ['first-drawing', 'first-card']);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    await checkExploreRules(page, 'Explore 360x740');

    const dialog = await checkStoryRules(page);
    await page.goBack();
    await expect(dialog).toBeHidden();

    await checkTrophiesRules(page);
    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();

    await checkNotebookRules(page);
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await seedSavedCard(page);
    await seedSavedDrawing(page);
    await page.locator('[data-notebook-entries]').click();
    await checkMySavesRules(page);
    await page.goBack();
    await expect(page.locator('[data-notebook-entries-panel]')).toBeHidden();
  });

  test('badges, colors and paper keep balanced rows (T-QA4)', async ({
    page,
  }, testInfo) => {
    const sizes =
      testInfo.project.name === 'phone'
        ? CUT_CHECK_SIZES
        : [{ width: 1024, height: 768 }];
    for (const size of sizes) {
      await visitMainScreens(page, size, (screen) =>
        expectBalancedGrids(page, screen),
      );
    }
  });

  test('button labels, titles and search hints are never cut off (T-QA4)', async ({
    page,
  }, testInfo) => {
    const sizes =
      testInfo.project.name === 'phone'
        ? CUT_CHECK_SIZES
        : [{ width: 1024, height: 768 }];
    for (const size of sizes) {
      await visitMainScreens(page, size, (screen) =>
        expectLabelsFit(page, screen),
      );
    }
  });

  test('both fact card sheets keep exactly one exit', async ({ page }) => {
    // Story sheet, opened from the end of a story.
    await openAllStories(page);
    await page.locator('[data-article-open]').first().click();
    const reader = page.getByRole('dialog').first();
    await expect(reader).toBeVisible();
    await page.locator('[data-make-fact-card]').click();
    const sheet = page.locator('.overlay__panel--sheet');
    await expect(sheet).toBeVisible();

    // Clear the name so the disabled Save look is checked too.
    const storySave = sheet.locator('[data-story-fact-card-save]');
    await sheet.locator('[data-story-fact-card-name]').fill('');
    await expect(storySave).toBeDisabled();
    await expect(storySave).toHaveCSS('box-shadow', 'none');

    const storyResult = await scan(page, '.overlay__panel--sheet');
    expectCleanScreen(storyResult);
    expect
      .soft(storyResult.exits, 'Exactly one exit in the story fact card')
      .toHaveLength(1);
    await expectTapsClear(page, 'story fact card sheet');
    await expectExitClear(
      page,
      'story fact card sheet',
      '.overlay__panel--sheet [data-overlay-close]',
      '.overlay__sheet-body',
    );

    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();

    // Notebook sheet, opened from the Field Notebook.
    await page.locator('[data-tab="notebook"]').first().click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.locator('[data-notebook-card-open]').click();
    const cardForm = page.locator('[data-notebook-card-form]');
    await expect(cardForm).toBeVisible();

    const notebookResult = await scan(page, '.overlay__panel--sheet');
    expectCleanScreen(notebookResult);
    expect
      .soft(notebookResult.exits, 'Exactly one exit in the notebook fact card')
      .toHaveLength(1);
    await expectTapsClear(page, 'notebook fact card sheet');
    await expectExitClear(
      page,
      'notebook fact card sheet',
      '.overlay__panel--sheet [data-overlay-close]',
      '.overlay__sheet-body',
    );

    await page.goBack();
    await expect(cardForm).toBeHidden();
  });

  test('Explore, reader, Days Old, My Trophies and Notebook clear the gesture bar', async ({
    page,
  }) => {
    const SAFE_TOP = 32;
    const SAFE_BOTTOM = 48;
    const limit =
      (await page.evaluate(() => window.innerHeight)) - SAFE_BOTTOM;

    // Pretend Android 16 edge-to-edge draws a status bar and a 48px gesture bar.
    await page.addStyleTag({
      content: `:root {
        --safe-area-inset-top: ${SAFE_TOP}px;
        --safe-area-inset-bottom: ${SAFE_BOTTOM}px;
      }`,
    });

    const lowestAtEnd = (rootSelector: string) =>
      page.evaluate((selector) => {
        const root = document.querySelector<HTMLElement>(selector);
        if (!root) return Number.NaN;
        window.scrollTo(0, document.documentElement.scrollHeight);
        for (
          let node = root as HTMLElement | null;
          node;
          node = node.parentElement
        ) {
          node.scrollTop = node.scrollHeight;
        }
        let lowest = Number.NEGATIVE_INFINITY;
        for (const el of root.querySelectorAll('*')) {
          const box = el.getBoundingClientRect();
          if (box.width < 2 || box.height < 2) continue;
          if (
            el.checkVisibility &&
            !el.checkVisibility({
              opacityProperty: false,
              visibilityProperty: true,
            })
          ) {
            continue;
          }
          lowest = Math.max(lowest, box.bottom);
        }
        return lowest;
      }, rootSelector);

    // Explore: the last row of story cards stays above the gesture bar. The
    // white sheet itself runs to the bottom edge, so measure what is on it.
    expect(await lowestAtEnd('[data-explore-shelf]')).toBeLessThan(limit);

    // A shelf page: the same, inside its own sheet.
    await pickShelf(page, 'space');
    expect(await lowestAtEnd('.shelf-page__sheet')).toBeLessThan(limit);
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toBeHidden();

    // Reader: scroll the full-page story to the end.
    await openAllStories(page);
    await page.locator('[data-article-open]').first().click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    const readerRoot =
      (await page.evaluate(() => window.innerWidth)) < 900
        ? '[role="dialog"] .modal__body'
        : '[role="dialog"] .reader__sheet';
    expect(await lowestAtEnd(readerRoot)).toBeLessThan(limit);
    await openQuiz(page);
    expect(await lowestAtEnd('[data-quiz-page]')).toBeLessThan(limit);
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();

    // My Trophies full-screen page.
    await goToTrophies(page);
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await expect(page.locator('[data-trophy-badge]').first()).toBeVisible();
    expect(await lowestAtEnd('[data-trophies-panel]')).toBeLessThan(limit);

    // Days Old full-screen activity opens from the All about me card.
    await page.locator('[data-trophies-panel] [data-days-old-open]').click();
    await expect(page.locator('[data-days-old]')).toBeVisible();
    expect(await lowestAtEnd('[data-days-old]')).toBeLessThan(limit);
    await page.goBack();
    await expect(page.locator('[data-days-old]')).toBeHidden();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();

    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();

    // Field Notebook tab inside the shell.
    await page.locator('[data-tab="notebook"]').first().click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    expect(await lowestAtEnd('.content')).toBeLessThan(limit);
  });

  test('a new badge card over an open story stays tappable with one exit', async ({
    page,
  }) => {
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.reload();
    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();

    await openAllStories(page);
    await page.locator('[data-article-open]').first().click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    await expect(badge).toBeVisible();
    await expectTapsClear(page, 'open story with a new badge card');

    const result = await scan(page, '[role="dialog"]');
    expect
      .soft(result.exits, 'Exactly one exit with a badge card over a story')
      .toHaveLength(1);

    // A real tap closes the floating badge card while the story stays open.
    await badge.locator('[data-badge-dismiss]').click();
    await expect(badge).toBeHidden();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('quiz page keeps one exit and Back walks out past a waiting new badge card', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open]').first().click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    await openQuiz(page);
    const quizPage = page.locator('[data-quiz-page]');
    const quiz = quizPage.locator('[data-reader-quiz]');
    const badge = page.locator('[data-badge-celebration="first-star"]');
    await expect(quizPage).toBeVisible();
    await expect(badge).toHaveCount(0);

    const quizResult = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(quizResult);
    expect
      .soft(quizResult.exits, 'Exactly one exit on the quiz page')
      .toHaveLength(1);
    await expectTapsClear(page, 'quiz page');
    await expectExitClear(
      page,
      'quiz page',
      '[role="dialog"][aria-modal="true"] [data-overlay-close]',
      '[role="dialog"][aria-modal="true"] .modal__body',
    );

    // Finish the quiz. The new badge is earned on the last answer and waits
    // while the full-page quiz is open (T-FIX38c), so it never covers a tap.
    while ((await quiz.locator('[data-quiz-done]').count()) === 0) {
      await quiz.locator('[data-quiz-choice]').first().click();
      const next = quiz.locator('[data-quiz-next]');
      if (await next.count()) await next.click();
    }
    await expect(quiz.locator('[data-quiz-done]')).toBeVisible();
    await expect(badge).toHaveCount(0);
    await expectTapsClear(page, 'quiz page after the last answer');

    // Back closes only the quiz page; the waiting badge shows over the story.
    await page.goBack();
    await expect(quizPage).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(badge).toBeVisible();
    await expectTapsClear(page, 'story with the waiting badge card');

    // The next Back closes only the badge card, then the last closes the story.
    await page.goBack();
    await expect(badge).toHaveCount(0);
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('My stamps, My saves and the drawing preview follow the rules', async ({
    page,
  }) => {
    await seedSavedCard(page);

    // My stamps now opens from My Trophies: one Back exit and every visible
    // control is tappable. Back closes one layer at a time.
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await page.locator('[data-trophies-stamps-see-all]').click();
    const stamps = page.locator('[data-story-stamps-panel]');
    await expect(stamps).toBeVisible();
    const stampsResult = await scan(
      page,
      '[role="dialog"][aria-modal="true"]',
    );
    expectCleanScreen(stampsResult);
    expect
      .soft(stampsResult.exits, 'Exactly one exit in My stamps')
      .toHaveLength(1);
    await expectTapsClear(page, 'My stamps');
    await page.goBack();
    await expect(stamps).toBeHidden();
    await expect(trophies).toBeVisible();
    await page.goBack();
    await expect(trophies).toBeHidden();

    // Closing My Trophies runs the progress check, so the first Fact Card
    // celebration shows now; close it before the Notebook checks.
    const badge = page.locator('[data-badge-celebration="first-card"]');
    await expect(badge).toBeVisible();
    await badge.locator('[data-badge-dismiss]').click();
    await expect(badge).toBeHidden();

    await page.locator('[data-tab="notebook"]').first().click();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await markBadgesSeen(page, ['first-drawing']);
    await seedSavedDrawing(page);

    // My saves: saved card and drawing, one Back exit, every control tappable.
    await page.locator('[data-notebook-entries]').click();
    const entries = await checkMySavesRules(page);
    await expect(page.locator('[data-entry-card="card-qa2"]')).toBeVisible();

    // Saved drawing preview: one Back exit and every control is tappable.
    await page.locator('[data-entry-drawing-open="page-qa2"]').click();
    const viewer = page.locator('[data-notebook-drawing-viewer]');
    await expect(viewer).toBeVisible();
    const viewerResult = await scan(
      page,
      '[role="dialog"][aria-modal="true"]',
    );
    expectCleanScreen(viewerResult);
    expect
      .soft(viewerResult.exits, 'Exactly one exit in the drawing preview')
      .toHaveLength(1);
    await expectTapsClear(page, 'saved drawing preview');
    await page.goBack();
    await expect(viewer).toBeHidden();
    await expect(entries).toBeVisible();
    await page.goBack();
    await expect(entries).toBeHidden();
  });

  test('the hand-over card has one exit and clear taps after Hand to Kid (T-SETUP3)', async ({
    page,
  }) => {
    await page.evaluate(() => window.localStorage.clear());
    await page.goto('/?setup=1');
    await page.locator('.setup__level[data-level="explorer"]').click();
    await page.getByRole('button', { name: copy.setup.cta }).click();
    const dialog = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(dialog.locator('[data-setup-handoff]')).toBeVisible();

    const result = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(result);
    expect
      .soft(result.exits, 'Exactly one exit in the hand-over card')
      .toHaveLength(1);
    await expectTapsClear(page, 'hand-over card');

    await page.goBack();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-parent-setup]')).toBeVisible();
    await expect(
      page.locator('.setup__level[data-level="explorer"]'),
    ).toHaveAttribute('data-selected', 'true');
  });

  test("Parents' Corner gate has one exit and every control is tappable", async ({
    page,
  }) => {
    await openParentsGate(page);
    const dialog = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-gate-locked]')).toBeVisible();

    const result = await scan(page, '[role="dialog"][aria-modal="true"]');
    expectCleanScreen(result);
    expect
      .soft(result.exits, "Exactly one exit in the Parents' Corner gate")
      .toHaveLength(1);
    await expectTapsClear(page, "Parents' Corner gate");

    await page.goBack();
    await expect(page.locator('form.gate')).toBeHidden();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  });

  test("Parents' Corner row pages have one exit and every control is tappable (T-NEW27b)", async ({
    page,
  }) => {
    const parents = await unlockParents(page);
    for (const row of ['readers', 'text', 'pin', 'log', 'privacy', 'reset'] as const) {
      const rowPage = await openParentsRow(page, row);
      const result = await scan(page, '[role="dialog"][aria-modal="true"]');
      expect
        .soft(result.smallText, `Small text in ${row} row page`)
        .toEqual([]);
      expect
        .soft(result.smallTargets, `Small targets in ${row} row page`)
        .toEqual([]);
      expect
        .soft(result.disabledLooks, `Disabled look in ${row} row page`)
        .toEqual([]);
      expect.soft(result.text, `Em dash in ${row} row page`).not.toContain('—');
      expect
        .soft(result.text, `Desktop words in ${row} row page`)
        .not.toMatch(DESKTOP_WORDS);
      expect
        .soft(result.exits, `Exactly one exit in the ${row} row page`)
        .toHaveLength(1);
      await expectTapsClear(page, `Parents' Corner ${row} row`);

      await page.goBack();
      await expect(rowPage).toBeHidden();
      await expect(parents).toBeVisible();
    }

    await page.goBack();
    await expect(parents).toBeHidden();
  });

  test('Read story labels keep plain casing on Explore and Keep exploring (T-POLISH22)', async ({
    page,
  }) => {
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.favorites.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await reloadSettled(page);
    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf.locator('[data-picked-for-you]')).toBeVisible();

    const heroStyles = await page
      .locator('.discovery-hero__cta')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const style = getComputedStyle(node);
          return {
            text: (node.textContent ?? '').trim().replace(/\s+/g, ' '),
            transform: style.textTransform,
            spacing: style.letterSpacing,
          };
        }),
      );
    expect(heroStyles.length).toBeGreaterThanOrEqual(1);
    for (const style of heroStyles) {
      expect(style.text).toBe(copy.explore.openStory);
      expect(style.transform).toBe('none');
    }
    // T-NEW5: story cards no longer carry a Read story text link; the whole
    // photo card is the open button.
    await expect(
      shelf.locator(
        '[data-article-card] [class$="__more"], [data-trail-card] [class$="__more"]',
      ),
    ).toHaveCount(0);
    await openAllStories(page);
    const cardOpen = shelf
      .locator('[data-article-card] [data-article-open]')
      .first();
    await expect(cardOpen.getByText(copy.explore.openStory)).toHaveCount(0);
    expect(await cardOpen.getAttribute('aria-label')).toBeNull();

    await shelf.locator('[data-article-open]').first().click();
    const reader = page.getByRole('dialog').last();
    await expect(reader).toBeVisible();
    // T-NEW14c: Keep exploring photo cards have no Read story link either.
    await expect(
      reader.locator(
        '[data-reader-next] [class$="__more"], [data-reader-next] [class*="next-hook"]',
      ),
    ).toHaveCount(0);
    const nextCards = reader.locator('[data-reader-next-story]');
    await expect(nextCards.first()).toBeVisible();
    for (const card of await nextCards.all()) {
      expect(await card.getAttribute('aria-label')).toBeNull();
      await expect(card.locator('.shelf-card__title')).toBeVisible();
      await expect(card.locator('[data-reader-next-reason]')).toBeVisible();
    }
    const nextLabel = reader.locator('[data-reader-next-label]');
    expect(
      (await nextLabel.innerText()).trim(),
    ).toBe(copy.explore.keepExploring);
    expect(
      await nextLabel.evaluate((node) => getComputedStyle(node).textTransform),
    ).toBe('none');
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test("Parents' Corner attribution and privacy pop-ups keep one pinned exit (T-POLISH22)", async ({
    page,
  }) => {
    const parents = await unlockParents(page);
    await expect(parents.locator('[data-parents-rows]')).toBeVisible();
    const privacyRow = await openParentsRow(page, 'privacy');

    for (const kind of ['attribution', 'privacy'] as const) {
      const title =
        kind === 'attribution'
          ? copy.parents.attributionTitle
          : copy.parents.privacyTitle;
      const section = privacyRow.locator(`[data-parents-${kind}]`);
      await section.locator(`[data-parents-${kind}-button]`).click();
      const popup = page.getByRole('dialog', { name: title });
      await expect(popup).toBeVisible();
      // Attribution also has the button that opens the full license texts.
      await expect(popup.locator('button')).toHaveCount(
        kind === 'attribution' ? 2 : 1,
      );
      await expect(popup).not.toContainText("Back to Parents' Corner");

      const result = await scan(page, '[role="dialog"][aria-modal="true"]');
      expect.soft(result.smallText, `Small text in ${kind}`).toEqual([]);
      expect.soft(result.smallTargets, `Small targets in ${kind}`).toEqual([]);
      expect
        .soft(result.disabledLooks, `Disabled look in ${kind}`)
        .toEqual([]);
      expect.soft(result.text, `Em dash in ${kind}`).not.toContain('—');
      expect
        .soft(result.exits, `Exactly one exit in ${kind}`)
        .toHaveLength(1);
      await expectTapsClear(page, `Parents' Corner ${kind}`);

      const close = popup.locator('[data-overlay-close]');
      const closeBox = await close.boundingBox();
      expect(closeBox).not.toBeNull();
      expect(closeBox!.height).toBeGreaterThanOrEqual(56);
      expect(
        await close.evaluate((node) => getComputedStyle(node).position),
      ).toBe('sticky');
      const scrollable = await popup.evaluate((node) => {
        const canScroll = node.scrollHeight > node.clientHeight;
        node.scrollTop = node.scrollHeight;
        return canScroll;
      });
      if (scrollable) await expect(close).toBeInViewport();

      await page.goBack();
      await expect(popup).toHaveCount(0);
      await expect(privacyRow).toBeVisible();
    }

    await page.goBack();
    await expect(privacyRow).toBeHidden();
    await expect(parents).toBeVisible();
    await page.goBack();
    await expect(parents).toBeHidden();
  });

  test('My saves uses one column on phones and two equal columns on tablets (T-POLISH22)', async ({
    page,
  }, testInfo) => {
    const twoCards = [
      {
        id: 'card-p22-a',
        title: 'Snow Leopard',
        size: 2,
        habitat: 'High mountains',
        funFact: 'It can leap far across the rocks.',
        createdAt: 1000,
      },
      {
        id: 'card-p22-b',
        title: 'Blue Whale',
        size: 5,
        habitat: 'Open ocean',
        funFact: 'It is the biggest animal on Earth.',
        photo: 'blue-whale.webp',
        createdAt: 2000,
      },
    ];
    await page.evaluate((cards) => {
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({ version: 1, cards }),
      );
    }, twoCards);
    await markBadgesSeen(page, ['first-card']);
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.locator('[data-notebook-entries]').click();
    const entries = page.locator('[data-notebook-entries-panel]');
    await expect(entries).toBeVisible();
    const boxes = await entries.locator('.entries__list > .entries__card').evaluateAll(
      (nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return { x: box.x, y: box.y, width: box.width };
        }),
    );
    expect(boxes).toHaveLength(2);
    expect(Math.abs(boxes[0].width - boxes[1].width)).toBeLessThanOrEqual(1);
    if (testInfo.project.name === 'phone') {
      expect(Math.abs(boxes[0].x - boxes[1].x)).toBeLessThanOrEqual(1);
      expect(boxes[1].y).toBeGreaterThan(boxes[0].y + 10);
    } else {
      expect(Math.abs(boxes[0].y - boxes[1].y)).toBeLessThanOrEqual(1);
      expect(boxes[1].x).toBeGreaterThan(boxes[0].x + 5);
    }
    const twoColumnWidth = boxes[0].width;
    await page.goBack();
    await expect(entries).toBeHidden();

    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.cards.v1',
        JSON.stringify({
          version: 1,
          cards: [
            {
              id: 'card-p22-b',
              title: 'Blue Whale',
              size: 5,
              habitat: 'Open ocean',
              funFact: 'It is the biggest animal on Earth.',
              photo: 'blue-whale.webp',
              createdAt: 2000,
            },
          ],
        }),
      );
    });
    await page.locator('[data-notebook-entries]').click();
    await expect(entries).toBeVisible();
    const listBox = await page.locator('.entries__list').boundingBox();
    const singleCard = entries.locator('.entries__list > .entries__card');
    await expect(singleCard).toHaveCount(1);
    const singleBox = await singleCard.boundingBox();
    expect(listBox).not.toBeNull();
    expect(singleBox).not.toBeNull();
    expect(Math.abs(singleBox!.width - twoColumnWidth)).toBeLessThanOrEqual(1.5);
    if (testInfo.project.name === 'phone') {
      expect(Math.abs(singleBox!.width - listBox!.width)).toBeLessThanOrEqual(1.5);
    } else {
      expect(singleBox!.width).toBeLessThanOrEqual(listBox!.width / 2 + 1);
    }
    const pictureBox = await entries
      .locator('[data-entry-card-picture]')
      .boundingBox();
    expect(pictureBox).not.toBeNull();
    expect(pictureBox!.height).toBeLessThan(400);
    await page.goBack();
    await expect(entries).toBeHidden();
  });

  test('Days Old uses one value size that fits September at 360 (T-POLISH22)', async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
    }
    await goToTrophies(page);
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await page.locator('[data-trophies-panel] [data-days-old-open]').click();
    const days = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(days).toBeVisible();
    for (let i = 0; i < 8; i += 1) {
      await days.locator('[data-days-step="month-after"]').click();
    }
    await expect(days.locator('[data-days-value="month"]')).toHaveText(
      copy.daysOld.months[8],
    );
    expect(copy.daysOld.months[8]).toBe('September');

    const metrics = await days
      .locator('[data-days-value]')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return {
            unit: node.getAttribute('data-days-value'),
            fontSize: parseFloat(getComputedStyle(node).fontSize),
            scrollWidth: node.scrollWidth,
            clientWidth: node.clientWidth,
            left: box.left,
            right: box.right,
          };
        }),
      );
    expect(new Set(metrics.map((metric) => metric.fontSize)).size).toBe(1);
    const viewportWidth = testInfo.project.name === 'phone' ? 360 : 1024;
    for (const metric of metrics) {
      expect(metric.scrollWidth, String(metric.unit)).toBeLessThanOrEqual(
        metric.clientWidth + 1,
      );
      expect(metric.left, String(metric.unit)).toBeGreaterThanOrEqual(0);
      expect(metric.right, String(metric.unit)).toBeLessThanOrEqual(
        viewportWidth,
      );
    }
    await page.goBack();
    await expect(days).toBeHidden();
  });

  test('Parents Corner and setup use the shared text scale tokens (T-STYLE1b)', async () => {
    for (const file of ['parents.css', 'setup.css']) {
      const css = readFileSync(
        new URL(`../src/styles/${file}`, import.meta.url),
        'utf8',
      );
      const sizes = [...css.matchAll(/font-size\s*:\s*([^;]+);/g)].map(
        (match) => match[1].trim(),
      );
      expect(sizes.length, `${file} has font-size rules`).toBeGreaterThan(0);
      for (const value of sizes) {
        expect(value, `${file}: ${value}`).not.toMatch(
          /\d+(?:\.\d+)?(?:rem|px|em)\b/,
        );
        expect(value, `${file}: ${value}`).toContain('var(--text-');
      }
    }
  });
});
