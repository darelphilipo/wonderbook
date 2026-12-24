import { expect, test, type Page } from '@playwright/test';
import soundsData from '../public/media/sounds/sounds.json' with { type: 'json' };
import { copy, seedKidMode } from './helpers';
import { format } from '../src/i18n';

type LabProbe = {
  __labPlays: string[];
  __labPauses: string[];
};

const SOUNDS = soundsData.sounds;

async function installAudioProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const probe = window as unknown as LabProbe;
    probe.__labPlays = [];
    probe.__labPauses = [];
    HTMLMediaElement.prototype.play = function () {
      probe.__labPlays.push(this.src);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      probe.__labPauses.push(this.src);
    };
  });
}

async function labAudio(
  page: Page,
): Promise<{ plays: string[]; pauses: string[] }> {
  return page.evaluate(() => {
    const probe = window as unknown as LabProbe;
    const isClip = (src: string) =>
      src.includes('/media/sounds/') && src.endsWith('.ogg');
    return {
      plays: probe.__labPlays.filter(isClip),
      pauses: probe.__labPauses.filter(isClip),
    };
  });
}

test.describe('WonderBook Sound Lab tab (T7b)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('groups habitat cards, plays one clip at a time, stops on second tap and leaving, and respects mute', async ({
    page,
  }, testInfo) => {
    await installAudioProbe(page);
    const chunkRequests: string[] = [];
    page.on('request', (request) => {
      if (/\/SoundLab(?:\.tsx|-[^/]+\.js)/.test(request.url())) {
        chunkRequests.push(request.url());
      }
    });

    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const soundsTab = nav.getByRole('button', {
      name: copy.tabs.sounds.label,
    });
    await expect(soundsTab).toBeVisible();

    // The Sound Lab screen stays in its own lazy chunk until the tab opens.
    await expect(page.locator('[data-sound-lab]')).toHaveCount(0);
    expect(chunkRequests).toEqual([]);

    await soundsTab.click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await expect
      .poll(() => chunkRequests.length)
      .toBeGreaterThanOrEqual(1);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.sounds.title }),
    ).toBeVisible();
    await expect(page.getByText(copy.tabs.sounds.blurb)).toBeVisible();
    await expect(page.locator('.panel__chips')).toHaveCount(0);

    // Four habitat groups in a stable order, every clip placed in its group.
    const groups = page.locator('[data-sound-group]');
    await expect(groups).toHaveCount(4);
    expect(
      await groups.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-sound-group')),
      ),
    ).toEqual(['Ocean', 'Jungle', 'Savanna', 'Woodland']);

    const tiles = page.locator('[data-sound-tile]');
    await expect(tiles).toHaveCount(SOUNDS.length);
    for (const habitat of ['Ocean', 'Jungle', 'Savanna', 'Woodland'] as const) {
      const group = page.locator(`[data-sound-group="${habitat}"]`);
      await expect(
        group.getByRole('heading', {
          level: 2,
          name: copy.soundsLab.habitats[habitat],
        }),
      ).toBeVisible();
      const expectedIds = SOUNDS.filter((sound) => sound.habitat === habitat).map(
        (sound) => sound.id,
      );
      expect(
        await group
          .locator('[data-sound-tile]')
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getAttribute('data-sound-tile')),
          ),
      ).toEqual(expectedIds);
    }

    // Every card has its real photo, animal name, fact and a 56px target.
    for (const sound of SOUNDS) {
      const tile = page.locator(`[data-sound-tile="${sound.id}"]`);
      await expect(tile).toBeVisible();
      await expect(tile).toContainText(sound.animal);
      await expect(tile).toContainText(sound.fact);
      await expect(tile).toHaveAttribute('aria-pressed', 'false');
      await expect(tile).toHaveAttribute(
        'aria-label',
        format(copy.soundsLab.playLabel, { animal: sound.animal }),
      );
      const img = tile.locator('img');
      await expect(img).toHaveAttribute('alt', sound.photoAlt);
      await expect(img).toHaveAttribute(
        'src',
        new RegExp(`${sound.photo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
      );
      const box = await tile.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    await expect
      .poll(() =>
        tiles
          .locator('img')
          .evaluateAll((images) =>
            images.every(
              (image) =>
                (image as HTMLImageElement).complete &&
                (image as HTMLImageElement).naturalWidth > 0,
            ),
          ),
      )
      .toBe(true);

    // Phone stacks one card per row; tablet uses two columns and centers the
    // lone Savanna card in its row instead of leaving a hole.
    const blueBox = (await page
      .locator('[data-sound-tile="blue-whale"]')
      .boundingBox())!;
    const orcaBox = (await page.locator('[data-sound-tile="orca"]').boundingBox())!;
    if (testInfo.project.name === 'tablet') {
      expect(Math.abs(blueBox.y - orcaBox.y)).toBeLessThanOrEqual(2);
      expect(orcaBox.x).toBeGreaterThanOrEqual(blueBox.x + blueBox.width);
      const savannaGrid = (await page
        .locator('[data-sound-group="Savanna"] .sound-lab__grid')
        .boundingBox())!;
      const cheetahBox = (await page
        .locator('[data-sound-tile="cheetah"]')
        .boundingBox())!;
      const leftGap = cheetahBox.x - savannaGrid.x;
      const rightGap =
        savannaGrid.x + savannaGrid.width - (cheetahBox.x + cheetahBox.width);
      expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(2);
      expect(cheetahBox.width).toBeLessThan(savannaGrid.width * 0.6);
    } else {
      expect(orcaBox.y).toBeGreaterThanOrEqual(blueBox.y + blueBox.height);
    }
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);

    // Tap once: the right clip starts, one tile shows the wave ring.
    const blueTile = page.locator('[data-sound-tile="blue-whale"]');
    await blueTile.click();
    await expect(blueTile).toHaveAttribute('aria-pressed', 'true');
    await expect(blueTile).toHaveAttribute('data-sound-playing', 'true');
    await expect(blueTile).toHaveAttribute(
      'aria-label',
      format(copy.soundsLab.stopLabel, { animal: 'Blue Whale' }),
    );
    await expect(blueTile).toContainText(copy.soundsLab.stop);
    await expect(page.locator('[data-sound-lab]')).toHaveAttribute(
      'data-sound-active',
      'blue-whale',
    );
    await expect(page.locator('[data-sound-tile][aria-pressed="true"]')).toHaveCount(
      1,
    );
    const wave = blueTile.locator('[data-sound-wave]');
    await expect(wave).toBeVisible();
    await expect
      .poll(async () => (await labAudio(page)).plays)
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/blue-whale.ogg'),
        ]),
      );

    // Reduced motion keeps a still ring; normal motion animates the wave.
    const waveAnimation = () =>
      wave.evaluate((node) => getComputedStyle(node).animationName);
    expect(await waveAnimation()).toBe('none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(waveAnimation).toContain('sound-lab-wave');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await waveAnimation()).toBe('none');

    // Tap the same tile again: it stops and leaves the ring behind.
    const playsBeforeStop = (await labAudio(page)).plays.length;
    await blueTile.click();
    await expect(blueTile).toHaveAttribute('aria-pressed', 'false');
    await expect(blueTile).toHaveAttribute('data-sound-playing', 'false');
    await expect(blueTile.locator('[data-sound-wave]')).toHaveCount(0);
    await expect(page.locator('[data-sound-lab]')).toHaveAttribute(
      'data-sound-active',
      '',
    );
    expect((await labAudio(page)).plays.length).toBe(playsBeforeStop);
    await expect
      .poll(async () => (await labAudio(page)).pauses)
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/blue-whale.ogg'),
        ]),
      );

    // Starting another call stops the first: only one clip plays at a time.
    const orcaTile = page.locator('[data-sound-tile="orca"]');
    const tigerTile = page.locator('[data-sound-tile="tiger"]');
    await orcaTile.click();
    await expect(orcaTile).toHaveAttribute('aria-pressed', 'true');
    const orcaPausesBefore = (await labAudio(page)).pauses.filter((src) =>
      src.includes('/media/sounds/orca.ogg'),
    ).length;
    await tigerTile.click();
    await expect(tigerTile).toHaveAttribute('aria-pressed', 'true');
    await expect(orcaTile).toHaveAttribute('aria-pressed', 'false');
    await expect(orcaTile.locator('[data-sound-wave]')).toHaveCount(0);
    await expect(page.locator('[data-sound-tile][aria-pressed="true"]')).toHaveCount(
      1,
    );
    expect(
      (await labAudio(page)).pauses.filter((src) =>
        src.includes('/media/sounds/orca.ogg'),
      ).length,
    ).toBeGreaterThan(orcaPausesBefore);
    const afterSwitch = await labAudio(page);
    expect(afterSwitch.plays[afterSwitch.plays.length - 1]).toContain(
      '/media/sounds/tiger.ogg',
    );

    // Turning sound off while a clip plays stops it and disables the tiles
    // with a plain hint about where the Sound button lives.
    await page.locator('[data-sound-toggle]').click();
    await expect(page.locator('[data-sound-toggle]')).toHaveAttribute(
      'data-sound-state',
      'muted',
    );
    const muted = page.locator('[data-sound-muted]');
    await expect(muted).toBeVisible();
    await expect(muted).toHaveText(copy.soundsLab.muted);
    await expect(tigerTile).toHaveAttribute('aria-pressed', 'false');
    await expect(tigerTile.locator('[data-sound-wave]')).toHaveCount(0);
    await expect
      .poll(async () => (await labAudio(page)).pauses)
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/tiger.ogg'),
        ]),
      );
    await expect(orcaTile).toBeDisabled();
    const disabledLook = await orcaTile.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        opacity: parseFloat(style.opacity),
        shadow: style.boxShadow,
      };
    });
    expect(disabledLook.opacity).toBeLessThanOrEqual(0.6);
    expect(disabledLook.shadow).toBe('none');
    const playsWhileMuted = (await labAudio(page)).plays.length;
    await page.evaluate(() => {
      (
        document.querySelector('[data-sound-tile="orca"]') as HTMLButtonElement
      ).click();
    });
    expect((await labAudio(page)).plays.length).toBe(playsWhileMuted);

    // Turning sound back on enables the cards and plays again.
    await page.locator('[data-sound-toggle]').click();
    await expect(page.locator('[data-sound-toggle]')).toHaveAttribute(
      'data-sound-state',
      'on',
    );
    await expect(muted).toHaveCount(0);
    await expect(orcaTile).toBeEnabled();
    await orcaTile.click();
    await expect(orcaTile).toHaveAttribute('aria-pressed', 'true');

    // Leaving the tab stops the animal call and returns a fresh quiet screen.
    const orcaPausesOnLeave = (await labAudio(page)).pauses.filter((src) =>
      src.includes('/media/sounds/orca.ogg'),
    ).length;
    await nav.getByRole('button', { name: copy.tabs.explore.label }).click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-sound-lab]')).toHaveCount(0);
    expect(
      (await labAudio(page)).pauses.filter((src) =>
        src.includes('/media/sounds/orca.ogg'),
      ).length,
    ).toBeGreaterThan(orcaPausesOnLeave);

    const playsBeforeReturn = (await labAudio(page)).plays.length;
    await soundsTab.click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await expect(
      page.locator('[data-sound-tile][aria-pressed="true"]'),
    ).toHaveCount(0);
    await expect(page.locator('[data-sound-wave]')).toHaveCount(0);
    expect((await labAudio(page)).plays.length).toBe(playsBeforeReturn);
  });

  test('tiles, labels and hints fit at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
    });
    await page.setViewportSize(
      testInfo.project.name === 'phone'
        ? { width: 360, height: 740 }
        : { width: 1024, height: 768 },
    );
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-tile]')).toHaveCount(SOUNDS.length);
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const issues = await page.evaluate(() => {
      const found: string[] = [];
      const selectors = [
        '.sound-tile',
        '.sound-tile__name',
        '.sound-tile__action',
        '.sound-tile__fact',
        '.sound-lab__habitat-title',
      ];
      for (const selector of selectors) {
        for (const node of document.querySelectorAll<HTMLElement>(selector)) {
          const box = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          if (box.left < -1 || box.right > window.innerWidth + 1) {
            found.push(`${selector} sits past the screen edge`);
          }
          if (node.scrollWidth > node.clientWidth + 1) {
            found.push(`${selector} clips sideways`);
          }
          if (parseFloat(style.fontSize) < 14) {
            found.push(`${selector} text is below 14px`);
          }
        }
      }
      for (const tile of document.querySelectorAll<HTMLElement>('.sound-tile')) {
        const tileBox = tile.getBoundingClientRect();
        const padding = parseFloat(getComputedStyle(tile).paddingRight);
        for (const part of ['.sound-tile__name', '.sound-tile__action', '.sound-tile__fact']) {
          const box = tile.querySelector(part)!.getBoundingClientRect();
          if (box.left < tileBox.left + padding - 1) {
            found.push(`${part} crosses the tile's left edge`);
          }
          if (box.right > tileBox.right - padding + 1) {
            found.push(`${part} crosses the tile's right edge`);
          }
        }
        const name = tile
          .querySelector('.sound-tile__name')!
          .getBoundingClientRect();
        const action = tile
          .querySelector('.sound-tile__action')!
          .getBoundingClientRect();
        const overlaps =
          name.left < action.right - 1 &&
          action.left < name.right - 1 &&
          name.top < action.bottom - 1 &&
          action.top < name.bottom - 1;
        if (overlaps) found.push('name and action overlap');
      }
      return found;
    });
    expect(issues).toEqual([]);
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);

    // Turning sound off shows the plain mute hint inside the small screen.
    await page.locator('[data-sound-toggle]').click();
    const muted = page.locator('[data-sound-muted]');
    await expect(muted).toBeVisible();
    await expect(muted).toHaveText(copy.soundsLab.muted);
    const mutedFit = await muted.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        width: window.innerWidth,
        overflow: node.scrollWidth - node.clientWidth,
        font: parseFloat(getComputedStyle(node).fontSize),
      };
    });
    expect(mutedFit.left).toBeGreaterThanOrEqual(-1);
    expect(mutedFit.right).toBeLessThanOrEqual(mutedFit.width + 1);
    expect(mutedFit.overflow).toBeLessThanOrEqual(1);
    expect(mutedFit.font).toBeGreaterThanOrEqual(14);

    // A failed sound list keeps its calm error text and 56px retry button inside
    // the screen at the same small size.
    await page.route('**/media/sounds/sounds.json', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'text/plain',
        body: 'No sounds right now',
      }),
    );
    await page.reload();
    await nav
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    const error = page.locator('[data-sound-error]');
    await expect(error).toBeVisible();
    const errorFit = await error.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        width: window.innerWidth,
        scroll: document.documentElement.scrollWidth,
        overflow: node.scrollWidth - node.clientWidth,
      };
    });
    expect(errorFit.left).toBeGreaterThanOrEqual(-1);
    expect(errorFit.right).toBeLessThanOrEqual(errorFit.width + 1);
    expect(errorFit.scroll).toBeLessThanOrEqual(errorFit.width);
    expect(errorFit.overflow).toBeLessThanOrEqual(1);
    const retryBox = await page.locator('[data-sound-retry]').boundingBox();
    expect(retryBox).not.toBeNull();
    expect(retryBox!.width).toBeGreaterThanOrEqual(56);
    expect(retryBox!.height).toBeGreaterThanOrEqual(56);
  });

  test('shows a calm error and a 56px Try again button when the sound list fails', async ({
    page,
  }) => {
    await seedKidMode(page);
    let failNext = true;
    await page.route('**/media/sounds/sounds.json', async (route) => {
      if (failNext) {
        failNext = false;
        await route.fulfill({
          status: 500,
          contentType: 'text/plain',
          body: 'No sounds right now',
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();

    const error = page.locator('[data-sound-error]');
    await expect(error).toBeVisible();
    await expect(error).toContainText(copy.soundsLab.error);
    const retry = page.locator('[data-sound-retry]');
    await expect(retry).toHaveText(copy.soundsLab.retry);
    const box = await retry.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(56);
    expect(box!.height).toBeGreaterThanOrEqual(56);

    await retry.click();
    await expect(page.locator('[data-sound-tile]')).toHaveCount(SOUNDS.length);
    await expect(error).toHaveCount(0);
  });
});
