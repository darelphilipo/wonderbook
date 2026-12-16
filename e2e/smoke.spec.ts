import { expect, test, type Locator } from '@playwright/test';
import { STARTER_ARTICLES } from '../src/content/explore';
import { TAB_IDS, type TabId } from '../src/tabs';
import {
  computedToken,
  contrastRatio,
  copy,
  seedKidMode,
} from './helpers';

test.describe('WonderBook app shell', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('shows the four kid tabs and switches sections', async ({ page }) => {
    await page.goto('/');

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await expect(nav).toBeVisible();

    for (const tabId of TAB_IDS) {
      await expect(
        nav.getByRole('button', { name: copy.tabs[tabId].label }),
      ).toBeVisible();
    }

    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();

    await nav.getByRole('button', { name: copy.tabs.sounds.label }).click();

    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.sounds.title }),
    ).toBeVisible();
    await expect(
      nav.getByRole('button', { name: copy.tabs.sounds.label }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toHaveCount(0);
  });

  test('keeps only the selected tab highlighted', async ({ page }) => {
    await page.goto('/');

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const tabButton = (tabId: TabId) =>
      page.locator(`.tabbar__button[data-tab="${tabId}"]`);
    const readTabStyle = (tabId: TabId) =>
      tabButton(tabId).evaluate((button) => {
        const style = getComputedStyle(button);
        return {
          background: style.backgroundColor,
          border: style.borderTopColor,
        };
      });

    const expectOnlyActive = async (activeTab: TabId) => {
      await expect(page.locator('.tabbar__button.is-active')).toHaveCount(1);
      await expect(page.locator('.tabbar__button.is-active')).toHaveAttribute(
        'data-tab',
        activeTab,
      );
      await expect(
        nav.getByRole('button', { name: copy.tabs[activeTab].label }),
      ).toHaveAttribute('aria-current', 'page');

      for (const other of TAB_IDS.filter((id) => id !== activeTab)) {
        await expect(
          nav.getByRole('button', { name: copy.tabs[other].label }),
        ).not.toHaveAttribute('aria-current', 'page');
      }
    };

    await expectOnlyActive('explore');
    expect((await readTabStyle('explore')).background).not.toBe(
      'rgba(0, 0, 0, 0)',
    );

    // Real-device bug: tapping Field Notebook left Explore's green pill on
    // screen. Read the old tab straight after the tap, with no polling, so a
    // lingering fade would fail here.
    await nav.getByRole('button', { name: copy.tabs.notebook.label }).click();
    expect((await readTabStyle('explore')).background).toBe('rgba(0, 0, 0, 0)');
    expect((await readTabStyle('explore')).border).toBe('rgba(0, 0, 0, 0)');
    await expectOnlyActive('notebook');

    await nav.getByRole('button', { name: copy.tabs.sounds.label }).click();
    expect((await readTabStyle('notebook')).background).toBe(
      'rgba(0, 0, 0, 0)',
    );
    await expectOnlyActive('sounds');

    await nav.getByRole('button', { name: copy.tabs.top10.label }).click();
    await expectOnlyActive('top10');
  });

  test('sound-on button uses a dark speaker icon on brass', async ({ page }) => {
    await page.goto('/');

    const mute = page.locator('[data-sound-toggle]');
    await expect(mute).toHaveAttribute('data-sound-state', 'on');

    const fill = await mute.evaluate(
      (button) => getComputedStyle(button).backgroundImage,
    );
    // Solid brass fill, not the old 28%-alpha gold wash.
    expect(fill).toContain('rgb(247, 200, 92)');

    const iconColor = await mute.evaluate(
      (button) => getComputedStyle(button).color,
    );
    // Dark ink instead of light brass on gold.
    expect(iconColor).toBe('rgb(31, 25, 18)');
    const brass = await computedToken(page, '--jewel-brass-light');
    expect(contrastRatio(iconColor, brass)).toBeGreaterThanOrEqual(7);

    // Muting keeps a light icon so the off state still reads on the header.
    await mute.click();
    await expect(mute).toHaveAttribute('data-sound-state', 'muted');
    const mutedColor = await mute.evaluate(
      (button) => getComputedStyle(button).color,
    );
    expect(mutedColor).toContain('255, 253, 247');
  });

  test('reads the discovery story and closes it with Android Back', async ({
    page,
  }) => {
    await page.goto('/');

    const dialog = page.getByRole('dialog', {
      name: copy.discovery.storyTitle,
    });
    const trigger = page.getByRole('button', { name: copy.discovery.cta });

    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(copy.discovery.facts[0])).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
    ).toBeVisible();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: copy.discovery.close }).click();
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
    const story = page.getByRole('dialog', { name: copy.discovery.storyTitle });
    await expectOpensAtTop(story);
    await story.getByRole('button', { name: copy.discovery.close }).click();
    await expect(story).toBeHidden();

    // Explore story reader.
    const article = STARTER_ARTICLES[0];
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expectOpensAtTop(reader);
    await page.goBack();
    await expect(reader).toBeHidden();

    // Parents' Corner gate.
    await page.getByRole('button', { name: copy.parents.open }).click();
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expectOpensAtTop(gate);
    await gate.getByRole('button', { name: copy.parents.close }).click();
    await expect(gate).toBeHidden();
  });

  test('keeps kid controls at least 56px', async ({ page }) => {
    await page.goto('/');
    const controls = [
      ...TAB_IDS.map((tabId) =>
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
      page.getByRole('heading', { level: 1, name: copy.tabs.explore.title }),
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
    // Two-digit x single-digit multiplication, harder than simple addition.
    expect(Number(numbers![1])).toBeGreaterThanOrEqual(12);
    expect(Number(numbers![1])).toBeLessThanOrEqual(19);
    expect(Number(numbers![2])).toBeGreaterThanOrEqual(3);
    expect(Number(numbers![2])).toBeLessThanOrEqual(8);
    await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
    await dialog
      .getByRole('button', { name: copy.parents.submit })
      .click();

    await expect(dialog.getByText(copy.parents.welcomeTitle)).toBeVisible();

    await dialog
      .getByRole('button', { name: copy.parents.close })
      .click();
    await expect(dialog).toBeHidden();
  });

  test('mute switch flips with one tap and Back asks once before leaving', async ({
    page,
  }) => {
    await page.goto('/');

    const mute = page.locator('[data-sound-toggle]');
    const parentsLock = page.getByRole('button', { name: copy.parents.open });
    await expect(mute).toBeVisible();
    await expect(mute).toHaveAttribute('aria-label', copy.sound.turnOff);
    await expect(mute).toHaveAttribute('aria-pressed', 'false');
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

    // One tap mutes the whole app and the label describes the next action.
    await mute.click();
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await expect(mute).toHaveAttribute('aria-label', copy.sound.turnOn);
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
    const heading = page.getByRole('heading', {
      level: 1,
      name: copy.tabs.explore.title,
    });

    // Closing a story with its own button must not disarm the guard: only a
    // kid pressing Back may trigger the hint.
    const article = STARTER_ARTICLES[0];
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await reader.getByRole('button', { name: copy.explore.readerClose }).click();
    await expect(reader).toBeHidden();
    await expect(hint).toHaveCount(0);

    await page.goBack();
    await expect(hint).toHaveText(copy.app.backHint);
    await expect(shell).toBeVisible();

    // A quick second Back lets the press through without nagging twice.
    await page.goBack();
    await expect(hint).toHaveCount(0);
    await expect(shell).toBeVisible();
    await expect(heading).toBeVisible();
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
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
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
});
