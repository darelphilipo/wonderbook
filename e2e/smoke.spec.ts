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
  parentsButton,
  openAllStories,
  pickShelf,
  goToTrophies,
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

  test('repaints the fixed bars after each tab switch without moving layout, focus or scroll', async ({
    page,
  }) => {
    await page.goto('/');
    const tabbar = page.locator('.tabbar');
    const notebookTab = tabbar.locator('[data-tab="notebook"]');
    const exploreTab = tabbar.locator('[data-tab="explore"]');

    await expect(tabbar).toHaveAttribute('data-repaint', 'a');
    // T-NEW21c: Explore has no top bar on any viewport (the photo owns the top).
    await expect(page.getByRole('banner')).toHaveCount(0);
    await expect(page.locator('.phone-top-strip')).toHaveCount(0);

    const boxOf = async (locator: Locator) => {
      const box = await locator.boundingBox();
      expect(box).not.toBeNull();
      return { width: box!.width, height: box!.height };
    };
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

    // Watch the fixed bars so a quick first flip plus the 250ms flip are both seen.
    await page.evaluate(() => {
      type BarRecord = { top: string[]; tabbar: string[] };
      const record: BarRecord = { top: [], tabbar: [] };
      (window as unknown as { __repaintRecord?: BarRecord }).__repaintRecord = record;
      const remember = (node: Element | null, key: 'top' | 'tabbar') => {
        if (!node) return;
        const value = node.getAttribute('data-repaint') ?? '';
        if (record[key][record[key].length - 1] !== value) record[key].push(value);
      };
      const tab = document.querySelector('.tabbar');
      const top = document.querySelector('.phone-top-strip');
      remember(top, 'top');
      remember(tab, 'tabbar');
      const observer = new MutationObserver(() => {
        const nextTop = document.querySelector('.phone-top-strip');
        remember(nextTop, 'top');
        remember(document.querySelector('.tabbar'), 'tabbar');
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-repaint'],
      });
    });

    const resetRecord = async () => {
      await barsAreQuiet(page);
      await page.evaluate(() => {
        const record = (
          window as unknown as { __repaintRecord?: { top: string[]; tabbar: string[] } }
        ).__repaintRecord;
        if (!record) return;
        record.top = [];
        record.tabbar = [];
      });
    };
    const readRecord = () =>
      page.evaluate(
        () =>
          (window as unknown as { __repaintRecord?: { top: string[]; tabbar: string[] } })
            .__repaintRecord,
      );
    const expectRepaintFlip = async (withTop: boolean) => {
      await expect
        .poll(async () => {
          const record = await readRecord();
          // Ignore the initial 'a' seen before the first redraw flip.
          const trim = (seq: string[]) =>
            seq[0] === 'a' && seq[1] === 'b' ? seq.slice(1) : seq;
          const top = trim(record?.top ?? []);
          const tab = trim(record?.tabbar ?? []);
          const isPair = (seq: string[]) =>
            seq.length >= 2 &&
            seq.length % 2 === 0 &&
            seq.every((value, index) => value === (index % 2 === 0 ? 'b' : 'a'));
          return isPair(tab) && (!withTop || (isPair(top) && top.length === tab.length));
        })
        .toBe(true);
    };

    // Explore -> Notebook: fixed bars repaint, focus stays on the tapped tab.
    await resetRecord();
    await notebookTab.click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(notebookTab).toBeFocused();
    await expectRepaintFlip(true);
    await expect(page.locator('.phone-top-strip')).toHaveAttribute('data-repaint', 'a');
    expect(await boxOf(tabbar)).toEqual(tabbarSize);
    expect(await boxOf(notebookTab)).toEqual(notebookSize);
    expect(await boxOf(exploreTab)).toEqual(exploreSize);

    // Notebook -> Explore: repaint again, scroll place and focus are kept.
    await resetRecord();
    await exploreTab.click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(exploreTab).toBeFocused();
    await expectRepaintFlip(false);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(scrolledTo);
    expect(await boxOf(tabbar)).toEqual(tabbarSize);
    expect(await boxOf(exploreTab)).toEqual(exploreSize);

    // Coming back to the screen repaints the fixed bars the same way.
    await resetRecord();
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expectRepaintFlip(false);
  });

  test('repaints the fixed bars after a slow lazy Notebook appears and a story closes', async ({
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
      (window as unknown as { __afterNotebook?: LazyRecord }).__afterNotebook = record;
      const read = () => {
        const tab = document.querySelector('.tabbar');
        const top = document.querySelector('.phone-top-strip');
        if (!tab || !top) return;
        if (!record.seen) {
          if (!document.querySelector('[data-notebook]')) return;
          record.seen = true;
          record.initial = `${top.getAttribute('data-repaint') ?? ''}:${tab.getAttribute('data-repaint') ?? ''}`;
          return;
        }
        const value = `${top.getAttribute('data-repaint') ?? ''}:${tab.getAttribute('data-repaint') ?? ''}`;
        if (record.after[record.after.length - 1] !== value) record.after.push(value);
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
            (window as unknown as {
              __afterNotebook?: { seen: boolean; initial: string; after: string[] };
            }).__afterNotebook,
        );
        if (!state?.seen || state.after.length < 2) return false;
        const last = state.after[state.after.length - 1];
        return last === state.initial && state.after[0] !== state.initial;
      })
      .toBe(true);

    // Closing a full-page story repaints the fixed bars as well.
    await tabbar.locator('[data-tab="explore"]').click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    const dialog = page.getByRole('dialog', { name: todaysDiscovery().title });
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    await expect(dialog).toBeVisible();
    await barsAreQuiet(page);
    await page.evaluate(() => {
      type StoryRecord = { top: string[]; tabbar: string[] };
      const record: StoryRecord = { top: [], tabbar: [] };
      (window as unknown as { __afterStory?: StoryRecord }).__afterStory = record;
      const remember = (node: Element | null, key: 'top' | 'tabbar') => {
        if (!node) return;
        const value = node.getAttribute('data-repaint') ?? '';
        if (record[key][record[key].length - 1] !== value) record[key].push(value);
      };
      const observer = new MutationObserver(() => {
        remember(document.querySelector('.phone-top-strip'), 'top');
        remember(document.querySelector('.tabbar'), 'tabbar');
      });
      observer.observe(document.body, {
        subtree: true,
        attributes: true,
        attributeFilter: ['data-repaint'],
      });
    });
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect
      .poll(async () => {
        const record = await page.evaluate(
          () => (window as unknown as { __afterStory?: { top: string[]; tabbar: string[] } }).__afterStory,
        );
        const hasBoth = (seq: string[]) => seq.includes('a') && seq.includes('b');
        return hasBoth(record?.tabbar ?? []);
      })
      .toBe(true);
  });

  test('phones have no header and every screen starts below the clock at 0 and 40px', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    for (const safeTop of [0, 40]) {
      await page.goto('/');
      await page.evaluate((top) => {
        document.documentElement.style.setProperty('--safe-area-inset-top', `${top}px`);
      }, safeTop);
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
      );
      await expect(page.getByRole('banner')).toHaveCount(0);
      await expect(page.locator('.tabbar')).toBeVisible();
      // Explore Discovery photo starts at the top, controls below the clock.
      const heroTop = await page.locator('[data-discovery-hero]').evaluate((node) => node.getBoundingClientRect().top);
      expect(heroTop).toBeLessThanOrEqual(0.5);
      for (const selector of ['[data-trophies-trigger]', '[data-search-open]']) {
        const box = (await page.locator(selector).first().boundingBox())!;
        expect(box.y, `${selector} at ${safeTop}`).toBeGreaterThanOrEqual(safeTop);
      }
      // Shelf page and search page start at the top with their buttons below the clock.
      await pickShelf(page, 'space');
      const shelfTop = await page.locator('.shelf-page__top').evaluate((node) => node.getBoundingClientRect().top);
      expect(shelfTop).toBeLessThanOrEqual(0.5);
      const shelfBack = (await page.locator('[data-shelf-back]').boundingBox())!;
      expect(shelfBack.y, `shelf back at ${safeTop}`).toBeGreaterThanOrEqual(safeTop);
      await page.goBack();
      await expect(page.locator('[data-shelf-page]')).toBeHidden();
      await page.locator('[data-search-open]').click();
      const searchTop = await page.locator('.search-page').evaluate((node) => node.getBoundingClientRect().top);
      expect(searchTop).toBeLessThanOrEqual(0.5);
      const searchBack = (await page.locator('[data-search-back]').boundingBox())!;
      expect(searchBack.y, `search back at ${safeTop}`).toBeGreaterThanOrEqual(safeTop);
      await page.goBack();
      await expect(page.locator('[data-search-page]')).toBeHidden();
      // Sound Lab and Notebook start below the clock and show one thin strip.
      for (const tab of ['sounds', 'notebook']) {
        await page.locator(`.tabbar [data-tab="${tab}"]`).click();
        await expect(page.locator(`.tabbar [data-tab="${tab}"]`)).toHaveAttribute('aria-current', 'page');
        await expect(page.locator('.phone-top-strip')).toHaveCount(1);
        const title = await page
          .locator('.panel__title, .sound-lab__title, [data-notebook-board]')
          .first()
          .boundingBox();
        if (title) expect(title.y, `${tab} title at ${safeTop}`).toBeGreaterThanOrEqual(safeTop);
      }
      // T-NEW23a: Top 10's rank 1 photo owns the top under the clock, so it
      // has no strip; the list buttons stay below the clock.
      await page.locator('.tabbar [data-tab="top10"]').click();
      await expect(page.locator('[data-top10-card]')).toHaveCount(10);
      await expect(page.locator('.phone-top-strip')).toHaveCount(0);
      const top10PhotoTop = await page
        .locator('[data-top10-card]')
        .first()
        .evaluate((node) => node.getBoundingClientRect().top);
      expect(top10PhotoTop).toBeLessThanOrEqual(0.5);
      const listButton = (await page.locator('[data-top10-pick]').first().boundingBox())!;
      expect(listButton.y, `Top 10 list buttons at ${safeTop}`).toBeGreaterThanOrEqual(safeTop);
      // A story starts at the top with its bar below the clock.
      await page.locator('.tabbar [data-tab="explore"]').click();
      await openAllStories(page);
      await page.locator('[data-article-open]').first().click();
      const story = page.getByRole('dialog');
      await expect(story).toBeVisible();
      const storyTop = await story.evaluate((node) => node.getBoundingClientRect().top);
      expect(storyTop).toBeLessThanOrEqual(0.5);
      const storyBack = (await story.locator('[data-modal-bar] button').first().boundingBox())!;
      expect(storyBack.y, `story button at ${safeTop}`).toBeGreaterThanOrEqual(safeTop);
      await page.goBack();
      await expect(story).toBeHidden();
    }
  });

  test('My Trophies sound switch shows a clear speaker icon in on and muted states', async ({
    page,
  }) => {
    await page.goto('/');
    await goToTrophies(page);

    const mute = soundButton(page);
    await expect(mute).toHaveAttribute('data-sound-state', 'on');

    const fill = await mute.evaluate(
      (button) => getComputedStyle(button).backgroundColor,
    );
    // Calm Notebook jewel circle, not the bright yellow-gold primary button.
    const jewel = await computedToken(page, '--jewel-notebook-lip');
    expect(fill).toBe(jewel);
    expect(fill).not.toBe(await computedToken(page, '--gold-btn-light'));

    const iconColor = await mute.evaluate(
      (button) => getComputedStyle(button).color,
    );
    expect(iconColor).toBe(await computedToken(page, '--ink-on-jewel'));
    expect(contrastRatio(iconColor, fill)).toBeGreaterThanOrEqual(4.5);

    // Muting keeps a light icon so the off state still reads.
    await mute.click();
    await expect(mute).toHaveAttribute('data-sound-state', 'muted');
    const mutedColor = await mute.evaluate(
      (button) => getComputedStyle(button).color,
    );
    expect(mutedColor).toBe(await computedToken(page, '--ink-on-jewel'));
  });

  test('primary gold button stays brighter than the calm sound switch', async ({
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

    // The Notebook jewel sound switch stays calmer than the primary gold
    // button's lightest stop.
    const soundJewel = await computedToken(page, '--jewel-notebook-lip');
    const goldLight = await computedToken(page, '--gold-btn-light');
    expect(relativeLuminance(soundJewel)).toBeLessThan(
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
    await goToTrophies(page);
    await parentsButton(page).click();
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
      page.locator('[data-trophies-trigger]').first(),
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
    await goToTrophies(page);

    const trigger = parentsButton(page);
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
    await goToTrophies(page);

    const mute = soundButton(page);
    const parentsLock = page.getByRole('button', { name: copy.parents.open });
    await expect(mute).toBeVisible();
    await expect(mute).toHaveAttribute('aria-label', copy.sound.label);
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');

    // Both My Trophies controls stay chunky 56px targets and share one row.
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

    // Close My Trophies back to Explore before checking the root Back guard.
    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toBeHidden();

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

    await goToTrophies(page);
    await parentsButton(page).click();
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
