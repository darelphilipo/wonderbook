import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { todaysDiscovery } from '../src/content/explore';
import { factsWithoutSizeRepeats } from '../src/content/articleText';
import { TAB_IDS, VISIBLE_TAB_IDS, isTabReady } from '../src/tabs';
import {
  FULL_STORIES,
  computedToken,
  contrastRatio,
  copy,
  relativeLuminance,
  seedKidMode,
  barsAreQuiet,
  soundButton,
  openAllStories,
} from './helpers';

test.describe('WonderBook app shell', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('shows only the kid tabs that have real content', async ({ page }) => {
    await page.goto('/');

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await expect(nav).toBeVisible();
    await expect(nav).toHaveAttribute(
      'data-tab-count',
      String(VISIBLE_TAB_IDS.length),
    );

    for (const tabId of VISIBLE_TAB_IDS) {
      await expect(
        nav.getByRole('button', { name: copy.tabs[tabId].label }),
      ).toBeVisible();
    }

    // No Empty Rooms gate: a room stays hidden until its tab flag flips.
    for (const tabId of TAB_IDS.filter((id) => !isTabReady(id))) {
      const placeholder = copy.tabs[tabId] as {
        card?: { badge?: string; note?: string };
      };
      await expect(
        nav.getByRole('button', { name: copy.tabs[tabId].label }),
      ).toHaveCount(0);
      if (placeholder.card?.badge) {
        await expect(page.getByText(placeholder.card.badge)).toHaveCount(0);
      }
      if (placeholder.card?.note) {
        await expect(page.getByText(placeholder.card.note)).toHaveCount(0);
      }
    }

    await expect(
      page.getByRole('heading', { level: 2, name: todaysDiscovery().title }),
    ).toBeVisible();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // The tab bar keeps the same 56px minimum target on phone and tablet.
    for (const button of await nav.locator('.tabbar__button').all()) {
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
  });

  test('keeps only the ready tab highlighted', async ({ page }) => {
    await page.goto('/');

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const active = page.locator('.tabbar__button.is-active');

    await expect(active).toHaveCount(1);
    await expect(active).toHaveAttribute('data-tab', 'explore');
    await expect(
      nav.getByRole('button', { name: copy.tabs.explore.label }),
    ).toHaveAttribute('aria-current', 'page');

    // The picked tab shows a real yellow pill with dark blue ink.
    const activePill = active.locator('.tabbar__pill');
    await expect(activePill).toHaveAttribute('data-weight', 'fill');
    const style = await activePill.evaluate((pill) => {
      const css = getComputedStyle(pill);
      return { background: css.backgroundColor, color: css.color };
    });
    expect(style.background).toBe(await computedToken(page, '--accent-gold'));
    expect(style.color).toBe(await computedToken(page, '--ink-on-gold'));
    for (const other of await page
      .locator('.tabbar__button:not(.is-active) .tabbar__pill')
      .all()) {
      await expect(other).toHaveAttribute('data-weight', 'bold');
      const background = await other.evaluate(
        (pill) => getComputedStyle(pill).backgroundColor,
      );
      expect(background).toBe('rgba(0, 0, 0, 0)');
    }

    // Tapping it again keeps the same single highlight and adds no history
    // entry, so Android Back still leaves the app in one press pair.
    await nav.getByRole('button', { name: copy.tabs.explore.label }).click();
    await expect(active).toHaveCount(1);
    await expect(active).toHaveAttribute('data-tab', 'explore');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    await page.goBack();
    await expect(page.locator('[data-back-hint]')).toBeVisible();
  });

  test('repaints both bars after each tab switch without moving layout, focus or scroll', async ({
    page,
  }) => {
    await page.goto('/');

    const topbar = page.locator('.topbar');
    const tabbar = page.locator('.tabbar');
    const notebookTab = tabbar.locator('[data-tab="notebook"]');
    const exploreTab = tabbar.locator('[data-tab="explore"]');

    await expect(topbar).toHaveAttribute('data-repaint', 'a');
    await expect(tabbar).toHaveAttribute('data-repaint', 'a');

    const boxOf = async (locator: Locator) => {
      const box = await locator.boundingBox();
      expect(box).not.toBeNull();
      return { width: box!.width, height: box!.height };
    };
    const topbarSize = await boxOf(topbar);
    const tabbarSize = await boxOf(tabbar);
    const notebookSize = await boxOf(notebookTab);
    const exploreSize = await boxOf(exploreTab);

    // Open All stories and scroll it down so the switch has a real place.
    await openAllStories(page);
    const scrolledTo = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      return window.scrollY;
    });
    expect(scrolledTo).toBeGreaterThan(0);

    // Watch both bars so a quick first flip plus the 250ms flip are both seen.
    await page.evaluate(() => {
      type BarRecord = {
        topbar: string[];
        tabbar: string[];
        backgrounds: string[];
      };
      const record: BarRecord = {
        topbar: [],
        tabbar: [],
        backgrounds: [],
      };
      (
        window as unknown as { __repaintRecord?: BarRecord }
      ).__repaintRecord = record;
      const remember = (node: Element, bar: 'topbar' | 'tabbar') => {
        const value = node.getAttribute('data-repaint') ?? '';
        if (record[bar][record[bar].length - 1] !== value) {
          record[bar].push(value);
        }
        const style = getComputedStyle(node);
        const background =
          bar === 'topbar'
            ? style.backgroundImage
            : style.backgroundColor;
        const tag = `${bar}:${value}:${background}`;
        if (!record.backgrounds.includes(tag)) {
          record.backgrounds.push(tag);
        }
      };
      const top = document.querySelector('.topbar');
      const tab = document.querySelector('.tabbar');
      if (top) remember(top, 'topbar');
      if (tab) remember(tab, 'tabbar');
      const observer = new MutationObserver(() => {
        if (top) remember(top, 'topbar');
        if (tab) remember(tab, 'tabbar');
      });
      if (top) {
        observer.observe(top, {
          attributes: true,
          attributeFilter: ['data-repaint'],
        });
      }
      if (tab) {
        observer.observe(tab, {
          attributes: true,
          attributeFilter: ['data-repaint'],
        });
      }
    });

    const resetRecord = async () => {
      await barsAreQuiet(page);
      await page.evaluate(() => {
        const record = (
          window as unknown as {
            __repaintRecord?: {
              topbar: string[];
              tabbar: string[];
              backgrounds: string[];
            };
          }
        ).__repaintRecord;
        if (!record) return;
        record.topbar = [];
        record.tabbar = [];
        record.backgrounds = [];
      });
    };

    const readRecord = () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __repaintRecord?: {
                topbar: string[];
                tabbar: string[];
                backgrounds: string[];
              };
            }
          ).__repaintRecord,
      );

    const expectRepaintFlip = async () => {
      await expect
        .poll(async () => {
          const record = await readRecord();
          const top = record?.topbar ?? [];
          const tab = record?.tabbar ?? [];
          const isPair = (seq: string[]) =>
            seq.length >= 2 &&
            seq.length % 2 === 0 &&
            seq.every((value, index) => value === (index % 2 === 0 ? 'b' : 'a'));
          return isPair(top) && isPair(tab) && top.length === tab.length;
        })
        .toBe(true);
    };

    // Explore -> Notebook: both bars repaint, focus stays on the tapped tab.
    await resetRecord();
    await notebookTab.click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(notebookTab).toBeFocused();
    await expectRepaintFlip();
    expect(await boxOf(topbar)).toEqual(topbarSize);
    expect(await boxOf(tabbar)).toEqual(tabbarSize);
    expect(await boxOf(notebookTab)).toEqual(notebookSize);
    expect(await boxOf(exploreTab)).toEqual(exploreSize);

    const backgrounds = (await readRecord())?.backgrounds ?? [];
    const backgroundOf = (prefix: string) =>
      backgrounds.find((tag) => tag.startsWith(prefix));
    const topA = backgroundOf('topbar:a:');
    const topB = backgroundOf('topbar:b:');
    const tabA = backgroundOf('tabbar:a:');
    const tabB = backgroundOf('tabbar:b:');
    expect(topA && topB && tabA && tabB).toBeTruthy();
    expect(topA).not.toBe(topB);
    expect(tabA).not.toBe(tabB);

    // Notebook -> Explore: repaint again, scroll place and focus are kept.
    await resetRecord();
    await exploreTab.click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(exploreTab).toBeFocused();
    await expectRepaintFlip();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(scrolledTo);
    expect(await boxOf(topbar)).toEqual(topbarSize);
    expect(await boxOf(tabbar)).toEqual(tabbarSize);
    expect(await boxOf(exploreTab)).toEqual(exploreSize);

    // Coming back to the screen repaints both bars the same way.
    await resetRecord();
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expectRepaintFlip();
  });

  test('repaints both bars after a slow lazy Notebook appears and a story closes', async ({
    page,
  }) => {
    await page.route('**/src/components/FieldNotebook.tsx*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 900));
      await route.continue();
    });
    await page.goto('/');

    const tabbar = page.locator('.tabbar');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    await page.evaluate(() => {
      type LazyRecord = { seen: boolean; initial: string; after: string[] };
      const record: LazyRecord = { seen: false, initial: '', after: [] };
      (window as unknown as { __afterNotebook?: LazyRecord }).__afterNotebook =
        record;
      const top = document.querySelector('.topbar');
      const tab = document.querySelector('.tabbar');
      const read = () => {
        if (!top || !tab) return;
        if (!record.seen) {
          if (!document.querySelector('[data-notebook]')) return;
          record.seen = true;
          record.initial = `${top.getAttribute('data-repaint') ?? ''}:${
            tab.getAttribute('data-repaint') ?? ''
          }`;
          return;
        }
        const value = `${top.getAttribute('data-repaint') ?? ''}:${
          tab.getAttribute('data-repaint') ?? ''
        }`;
        if (record.after[record.after.length - 1] !== value) {
          record.after.push(value);
        }
      };
      const observer = new MutationObserver(read);
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-repaint'],
      });
    });

    await tabbar.locator('[data-tab="notebook"]').click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect
      .poll(async () => {
        const state = await page.evaluate(
          () =>
            (
              window as unknown as {
                __afterNotebook?: {
                  seen: boolean;
                  initial: string;
                  after: string[];
                };
              }
            ).__afterNotebook,
        );
        if (!state?.seen || state.after.length < 2) return false;
        const last = state.after[state.after.length - 1];
        return last === state.initial && state.after[0] !== state.initial;
      })
      .toBe(true);

    // Closing a full-page story repaints both bars as well.
    await tabbar.locator('[data-tab="explore"]').click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    const dialog = page.getByRole('dialog', {
      name: todaysDiscovery().title,
    });
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    await expect(dialog).toBeVisible();
    await page.evaluate(() => {
      type StoryRecord = { values: string[] };
      const record: StoryRecord = { values: [] };
      (window as unknown as { __afterStory?: StoryRecord }).__afterStory = record;
      const top = document.querySelector('.topbar');
      const tab = document.querySelector('.tabbar');
      if (!top || !tab) return;
      const read = () => {
        const value = `${top.getAttribute('data-repaint') ?? ''}:${
          tab.getAttribute('data-repaint') ?? ''
        }`;
        if (record.values[record.values.length - 1] !== value) {
          record.values.push(value);
        }
      };
      const observer = new MutationObserver(read);
      observer.observe(top, {
        attributes: true,
        attributeFilter: ['data-repaint'],
      });
      observer.observe(tab, {
        attributes: true,
        attributeFilter: ['data-repaint'],
      });
    });
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect
      .poll(async () => {
        const record = await page.evaluate(
          () =>
            (window as unknown as { __afterStory?: { values: string[] } })
              .__afterStory,
        );
        const values = record?.values ?? [];
        return values.includes('a:a') && values.includes('b:b');
      })
      .toBe(true);
  });

  test('fixed phone header keeps its place and content starts at 390, 383 and 360 widths', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    const viewports = [
      { width: 390, height: 844 },
      { width: 383, height: 716 },
      { width: 360, height: 740 },
    ];
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await openAllStories(page);
      const topbar = page.locator('.topbar');
      const tabbar = page.locator('.tabbar');
      const firstCard = page.locator('[data-article-card]').first();
      await expect(firstCard).toBeVisible();

      const topbarBox = await topbar.boundingBox();
      expect(topbarBox).not.toBeNull();
      expect(Math.abs(topbarBox!.y)).toBeLessThanOrEqual(0.5);
      expect(
        await topbar.evaluate((node) => getComputedStyle(node).position),
      ).toBe('fixed');
      const firstCardTop = await firstCard.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return rect.top + window.scrollY;
      });
      expect(firstCardTop).toBeGreaterThanOrEqual(topbarBox!.height - 1);

      const scrolled = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        return window.scrollY;
      });
      expect(scrolled).toBeGreaterThan(100);
      const scrolledTopbarBox = await topbar.boundingBox();
      expect(Math.abs(scrolledTopbarBox!.y)).toBeLessThanOrEqual(0.5);

      await tabbar.locator('[data-tab="notebook"]').click();
      await expect(page.locator('[data-notebook]')).toBeVisible();
      const notebookTopbarBox = await topbar.boundingBox();
      expect(Math.abs(notebookTopbarBox!.y)).toBeLessThanOrEqual(0.5);
      const undoRow = page.locator('[data-notebook-undo]');
      const undoTop = await undoRow.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return rect.top + window.scrollY;
      });
      expect(undoTop).toBeGreaterThanOrEqual(topbarBox!.height - 1);

      // Switching back keeps the Explore scroll place and both starting rows.
      await tabbar.locator('[data-tab="explore"]').click();
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
      const exploreBackBox = await topbar.boundingBox();
      expect(Math.abs(exploreBackBox!.y)).toBeLessThanOrEqual(0.5);
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBe(scrolled);
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(
        await firstCard.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return rect.top + window.scrollY;
        }),
      ).toBeCloseTo(firstCardTop, 0);

      await tabbar.locator('[data-tab="notebook"]').click();
      await expect(page.locator('[data-notebook]')).toBeVisible();
      expect(
        await undoRow.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return rect.top + window.scrollY;
        }),
      ).toBeCloseTo(undoTop, 0);
    }
  });

  test('sound-on button uses a dark speaker icon on calmer brass', async ({
    page,
  }) => {
    await page.goto('/');

    const mute = soundButton(page);
    await expect(mute).toHaveAttribute('data-sound-state', 'on');

    const fill = await mute.evaluate(
      (button) => getComputedStyle(button).backgroundImage,
    );
    // Softened brass fill, not the old bright yellow-gold wash.
    const softBrass = await computedToken(page, '--sound-brass-light');
    const softBrassDeep = await computedToken(page, '--sound-brass-dark');
    expect(fill).toContain(softBrass);
    expect(fill).toContain(softBrassDeep);
    expect(fill).not.toContain(await computedToken(page, '--gold-btn-light'));

    const iconColor = await mute.evaluate(
      (button) => getComputedStyle(button).color,
    );
    // Dark ink instead of light brass on gold.
    expect(iconColor).toBe(await computedToken(page, '--ink-on-gold'));
    expect(contrastRatio(iconColor, softBrass)).toBeGreaterThanOrEqual(7);
    expect(
      contrastRatio(iconColor, softBrassDeep),
    ).toBeGreaterThanOrEqual(4.5);

    // Muting keeps a light icon so the off state still reads on the header.
    await mute.click();
    await expect(mute).toHaveAttribute('data-sound-state', 'muted');
    const mutedColor = await mute.evaluate(
      (button) => getComputedStyle(button).color,
    );
    const mutedInk = await computedToken(page, '--ink-on-jewel');
    expect(mutedColor).toContain(mutedInk.replace(/^rgb\(|\)$/g, ''));
  });

  test('primary gold button stays brighter than the calm header sound switch', async ({
    page,
  }) => {
    await page.goto('/');

    const cta = page.getByRole('button', { name: copy.discovery.cta });
    const ctaStyle = await cta.evaluate((node) => {
      const style = getComputedStyle(node);
      return { color: style.color, background: style.backgroundImage };
    });
    // Dark ink on bright gold stops clears 7:1 across the whole fill.
    expect(ctaStyle.color).toBe(await computedToken(page, '--ink-on-gold'));
    const stops = ctaStyle.background.match(/rgb\([^)]+\)/g) ?? [];
    expect(stops).toHaveLength(2);
    for (const stop of stops) {
      expect(contrastRatio(ctaStyle.color, stop)).toBeGreaterThanOrEqual(7);
    }

    // Header brass stays calmer than the primary gold button's lightest stop.
    const soundBrass = await computedToken(page, '--sound-brass-light');
    const goldLight = await computedToken(page, '--gold-btn-light');
    expect(relativeLuminance(soundBrass)).toBeLessThan(
      relativeLuminance(goldLight),
    );
  });

  test('reads the discovery story and closes it with Android Back', async ({
    page,
  }) => {
    await page.goto('/');

    const dialog = page.getByRole('dialog', {
      name: todaysDiscovery().title,
    });
    const trigger = page.getByRole('button', { name: copy.discovery.cta });

    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('data-modal-variant', 'page');
    const discoveryBackdrop = await dialog.evaluate((panel) => {
      const style = getComputedStyle(panel.parentElement!);
      return {
        background: style.backgroundColor,
        backdropFilter: style.backdropFilter,
      };
    });
    expect(discoveryBackdrop.background).toBe('rgba(0, 0, 0, 0)');
    expect(discoveryBackdrop.backdropFilter).toBe('none');
    const discoveryArticle = FULL_STORIES.find(
      (article) => article.id === todaysDiscovery().id,
    )!;
    await expect(
      dialog
        .locator('.story__facts')
        .getByText(factsWithoutSizeRepeats(discoveryArticle)[0], {
          exact: true,
        }),
    ).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 2, name: todaysDiscovery().title }),
    ).toBeVisible();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-overlay-close]')).toHaveCount(0);
    await dialog.locator('[data-reader-back]').click();
    await expect(dialog).toBeHidden();
  });

  test('every dialog opens at the top with its panel focused', async ({
    page,
  }) => {
    await page.goto('/');

    // Real-device bug: focusing the bottom close button scrolled the dialog
    // down so its title was clipped. Every overlay must open at scrollTop 0
    // with the panel itself focused, on both phone and tablet.
    const expectOpensAtTop = async (dialog: Locator) => {
      await expect(dialog).toBeVisible();
      await expect(dialog).toBeFocused();
      expect(await dialog.evaluate((panel) => panel.scrollTop)).toBe(0);

      const panelBox = await dialog.boundingBox();
      const titleBox = await dialog
        .getByRole('heading', { level: 2 })
        .first()
        .boundingBox();
      expect(panelBox).not.toBeNull();
      expect(titleBox).not.toBeNull();
      expect(panelBox!.y).toBeGreaterThanOrEqual(0);
      expect(titleBox!.y).toBeGreaterThanOrEqual(panelBox!.y);
    };

    // Today's Discovery story.
    const storyTrigger = page.getByRole('button', { name: copy.discovery.cta });
    await storyTrigger.click();
    const story = page.getByRole('dialog', { name: todaysDiscovery().title });
    await expectOpensAtTop(story);
    await expect(story.locator('[data-overlay-close]')).toHaveCount(0);
    await story.locator('[data-reader-back]').click();
    await expect(story).toBeHidden();

    // Explore story reader.
    const article = FULL_STORIES[0];
    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expectOpensAtTop(reader);
    await page.goBack();
    await expect(reader).toBeHidden();

    // Parents' Corner gate.
    await page.getByRole('button', { name: copy.parents.open }).click();
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expectOpensAtTop(gate);
    await expect(
      gate.getByRole('button', { name: copy.parents.close }),
    ).toHaveCount(0);
    await gate.locator('[data-overlay-close]').click();
    await expect(gate).toBeHidden();
  });

  test('keeps kid controls at least 56px', async ({ page }) => {
    await page.goto('/');
    const controls = [
      ...VISIBLE_TAB_IDS.map((tabId) =>
        page.getByRole('button', { name: copy.tabs[tabId].label }),
      ),
      page.getByRole('button', { name: copy.parents.open }),
    ];

    for (const control of controls) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
  });

  test('parents corner is gated and closes with Android Back', async ({
    page,
  }) => {
    await page.goto('/');

    const trigger = page.getByRole('button', { name: copy.parents.open });
    const dialog = page.getByRole('dialog', { name: copy.parents.title });

    await trigger.click();
    await expect(dialog).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 2, name: todaysDiscovery().title }),
    ).toBeVisible();

    await trigger.click();
    await expect(dialog).toBeVisible();

    // A wrong answer stays locked.
    const input = dialog.getByRole('textbox');
    await input.fill('0');
    await dialog
      .getByRole('button', { name: copy.parents.submit })
      .click();
    await expect(dialog.getByRole('alert')).toBeVisible();

    // Solving the fresh product unlocks the grown-ups area.
    const question = await dialog.locator('label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
    expect(numbers).not.toBeNull();
    // Two-digit x single-digit: easy in a grown-up's head, hard for young kids.
    expect(Number(numbers![1])).toBeGreaterThanOrEqual(13);
    expect(Number(numbers![1])).toBeLessThanOrEqual(19);
    expect(Number(numbers![2])).toBeGreaterThanOrEqual(6);
    expect(Number(numbers![2])).toBeLessThanOrEqual(9);
    await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
    await dialog
      .getByRole('button', { name: copy.parents.submit })
      .click();

    await expect(dialog.getByText(copy.parents.welcomeTitle)).toBeVisible();
    await expect(dialog.locator('[data-overlay-close]')).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: copy.parents.close }),
    ).toHaveCount(0);

    await dialog.locator('[data-parents-back]').click();
    await expect(dialog).toBeHidden();
  });

  test('mute switch flips with one tap and Back asks once before leaving', async ({
    page,
  }) => {
    await page.goto('/');

    const mute = soundButton(page);
    const parentsLock = page.getByRole('button', { name: copy.parents.open });
    await expect(mute).toBeVisible();
    await expect(mute).toHaveAttribute('aria-label', copy.sound.label);
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');

    // Both topbar controls stay chunky 56px targets and share one row.
    const muteBox = await mute.boundingBox();
    const lockBox = await parentsLock.boundingBox();
    expect(muteBox).not.toBeNull();
    expect(lockBox).not.toBeNull();
    expect(muteBox!.width).toBeGreaterThanOrEqual(56);
    expect(muteBox!.height).toBeGreaterThanOrEqual(56);
    expect(Math.abs(lockBox!.y - muteBox!.y)).toBeLessThan(4);
    expect(muteBox!.x + muteBox!.width).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );

    // One tap mutes the whole app; the label stays static and pressed flips.
    await mute.click();
    await expect(mute).toHaveAttribute('aria-pressed', 'false');
    await expect(mute).toHaveAttribute('aria-label', copy.sound.label);
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'off');

    // Mute is saved locally so the next cold start keeps it.
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.sound.v1'),
      ),
    ).toBe('off');

    // Root Back asks once instead of dropping a kid out of the app.
    const hint = page.locator('[data-back-hint]');
    const shell = page.locator('.app-shell');
    const html = page.locator('html');
    const heading = page.getByRole('heading', {
      level: 2,
      name: todaysDiscovery().title,
    });

    // Closing a story with its own button must not disarm the guard: only a
    // kid pressing Back may trigger the hint.
    const article = FULL_STORIES[0];
    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-overlay-close]')).toHaveCount(0);
    await expect(
      reader.getByRole('button', { name: copy.explore.readerClose }),
    ).toHaveCount(0);
    await reader.locator('[data-reader-back]').click();
    await expect(reader).toBeHidden();
    await expect(hint).toHaveCount(0);

    await expect(html).not.toHaveAttribute('data-exit-requested', 'true');
    // One Back leaves All stories for the Explore home part.
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(hint).toHaveCount(0);
    // The next Back reaches the root and asks before leaving.
    await page.goBack();
    await expect(hint).toHaveText(copy.app.backHint);
    await expect(shell).toBeVisible();
    // One Back only asks; it never requests an app exit yet.
    await expect(html).not.toHaveAttribute('data-exit-requested', 'true');

    // A quick second Back requests exit immediately (not a third press) and
    // hides the hint without nagging twice.
    await page.goBack();
    await expect(hint).toHaveCount(0);
    await expect(shell).toBeVisible();
    await expect(heading).toBeVisible();
    await expect(html).toHaveAttribute('data-exit-requested', 'true');
  });

  test('rapid overlay close and reopen keeps Back navigation balanced', async ({
    page,
  }) => {
    await page.goto('/');
    const first = FULL_STORIES[0];
    const second = FULL_STORIES[1];
    const firstReader = page.getByRole('dialog', { name: first.title });
    const secondReader = page.getByRole('dialog', { name: second.title });

    await openAllStories(page);
    await page.locator(`[data-article-open="${first.id}"]`).click();
    await expect(firstReader).toBeVisible();

    // Close the story and open another in the same task, before the pending
    // programmatic Back finishes, to exercise rapid open/close history repair.
    await page.evaluate((nextId) => {
      (
        document.querySelector('[data-reader-back]') as HTMLElement | null
      )?.click();
      (
        document.querySelector(
          `[data-article-open="${nextId}"]`,
        ) as HTMLElement | null
      )?.click();
    }, second.id);

    await expect(secondReader).toBeVisible();
    await expect(firstReader).toBeHidden();
    // The delayed trim Back must not close the new story.
    await page.waitForTimeout(150);
    await expect(secondReader).toBeVisible();

    // A normal Back now closes the reopened story, and the root guard still
    // asks once before requesting an actual app exit.
    await page.goBack();
    await expect(secondReader).toBeHidden();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
    // Leave All stories before the root guard can ask.
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(page.locator('[data-back-hint]')).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('[data-back-hint]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('native Back handler steps history or guards app exit', async ({
    page,
  }) => {
    await page.goto('/');
    const calls = await page.evaluate(async (modulePath) => {
      const mod = await import(modulePath);
      const events: string[] = [];
      let now = 10_000;
      const handle = mod.createNativeBackHandler(
        {
          onFirstBack: () => events.push('hint'),
          onExit: () => events.push('exit'),
        },
        {
          now: () => now,
          historyBack: () => events.push('history-back'),
        },
      );
      handle({ canGoBack: true });
      now = 20_000;
      handle({ canGoBack: false });
      now = 21_000;
      handle({ canGoBack: false });
      now = 30_000;
      handle({ canGoBack: false });
      return events;
    }, '/src/platform/appExit.ts');

    expect(calls).toEqual(['history-back', 'hint', 'exit', 'hint']);
  });

  test('web build registers no native Back listener', async ({ page }) => {
    const nativePluginRequests: string[] = [];
    page.on('request', (request) => {
      if (/capacitor[_-]?app/i.test(request.url())) {
        nativePluginRequests.push(request.url());
      }
    });
    await page.goto('/');
    const result = await page.evaluate(async (modulePath) => {
      const mod = await import(modulePath);
      let first = 0;
      let exit = 0;
      const cleanup = mod.installNativeBackButton({
        onFirstBack: () => {
          first += 1;
        },
        onExit: () => {
          exit += 1;
        },
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
      cleanup();
      return { cleanupType: typeof cleanup, first, exit };
    }, '/src/platform/appExit.ts');

    expect(result).toEqual({ cleanupType: 'function', first: 0, exit: 0 });
    expect(nativePluginRequests).toEqual([]);
  });

  test('draws every 0 with the plain zero font', async ({ page }) => {
    await page.goto('/');
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      const loaded = [400, 700].map(async (weight) => {
        const faces = await document.fonts.load(
          `${weight} 16px 'WonderBook Zero'`,
          '0',
        );
        return faces.length;
      });
      return {
        loaded: await Promise.all(loaded),
        first: getComputedStyle(document.body).fontFamily.split(',')[0],
      };
    });
    expect(fonts.loaded).toEqual([1, 1]);
    expect(fonts.first).toContain('WonderBook Zero');
  });

  test('passes WCAG 2.x AA accessibility checks', async ({ page }) => {
    const wcagTags = [
      'wcag2a',
      'wcag2aa',
      'wcag21a',
      'wcag21aa',
      'wcag22a',
      'wcag22aa',
      'best-practice',
    ];
    const expectNoViolations = async (label: string) => {
      const { violations } = await new AxeBuilder({ page })
        .withTags(wcagTags)
        .analyze();
      const summary = violations
        .map((violation) => `${violation.id} x${violation.nodes.length}`)
        .join(', ');
      expect(violations, `${label}: ${summary}`).toEqual([]);
    };

    // First-launch grown-up setup uses its own screen with no Kid Mode chrome.
    await page.goto('/?setup=1');
    await expect(page.locator('[data-parent-setup]')).toBeVisible();
    await expectNoViolations('first-launch setup');

    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expectNoViolations('explore shelf');

    const discovery = todaysDiscovery();
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    const story = page.getByRole('dialog', { name: discovery.title });
    await expect(story).toBeVisible();
    await expectNoViolations('discovery story');
    await page.goBack();
    await expect(story).toBeHidden();

    const article = FULL_STORIES[0];
    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await expectNoViolations('story reader');
    await page.goBack();
    await expect(reader).toBeHidden();

    await page.getByRole('button', { name: copy.parents.open }).click();
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();
    await expectNoViolations('parents gate');

    const input = gate.getByRole('textbox');
    const question = await gate.locator('label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
    expect(numbers).not.toBeNull();
    await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
    await gate.getByRole('button', { name: copy.parents.submit }).click();
    await expect(page.locator('[data-parents-prefs]')).toBeVisible();
    await expectNoViolations('parents corner');
  });

  test('loads with zero third-party network requests', async ({ page }) => {
    const externalRequests: string[] = [];
    const sqliteRequests: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
        externalRequests.push(request.url());
      }
      // The SQLite plugin and its SQLCipher / jeep-sqlite payload must never be
      // fetched in the browser (our own sqliteBridge.ts module is expected).
      if (
        /jeep-sqlite|sqlcipher|capacitor-community.sqlite/i.test(
          request.url(),
        )
      ) {
        sqliteRequests.push(request.url());
      }
    });

    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 2, name: todaysDiscovery().title }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    expect(externalRequests).toEqual([]);

    // Web has no native SQLite bridge, so the app stays on the fallback store
    // and never loads the web database shim.
    await expect(page.locator('.app-shell')).toHaveAttribute(
      'data-storage-mode',
      'web',
    );
    await expect(page.locator('jeep-sqlite')).toHaveCount(0);
    expect(sqliteRequests).toEqual([]);
  });

  test('keeps source files small and components offline', () => {
    const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
    const offenders: string[] = [];
    const walk = (dir: string): string[] => {
      const files: string[] = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) files.push(...walk(full));
        else files.push(full);
      }
      return files;
    };
    const check = (dir: string, maxLines: number, offline: boolean) => {
      for (const file of walk(join(srcDir, dir))) {
        const source = readFileSync(file, 'utf8');
        const relative = file.slice(srcDir.length + 1).replaceAll('\\', '/');
        const lines = source.trimEnd().split('\n').length;
        if (lines > maxLines) {
          offenders.push(`${relative}: ${lines} lines (max ${maxLines})`);
        }
        if (offline && /\bfetch\s*\(/.test(source)) {
          offenders.push(`${relative}: calls fetch(`);
        }
      }
    };

    check('components', 1000, true);
    check('styles', 1500, false);
    expect(offenders).toEqual([]);
  });

  test('keeps localStorage and indexedDB inside src/storage', async () => {
    const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else files.push(full);
      }
    };
    walk(srcDir);

    const offenders: string[] = [];
    for (const file of files) {
      const relative = file.slice(srcDir.length + 1).replaceAll('\\', '/');
      const source = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      if (
        !relative.startsWith('storage/') &&
        /\b(localStorage|indexedDB)\b/.test(source)
      ) {
        offenders.push(relative);
      }
      if (
        relative !== 'storage/localStore.ts' &&
        /window\.localStorage\b/.test(source)
      ) {
        offenders.push(`${relative}: window.localStorage`);
      }
      if (
        relative !== 'storage/notebookPages.ts' &&
        /\bindexedDB\b/.test(source)
      ) {
        offenders.push(`${relative}: indexedDB`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
