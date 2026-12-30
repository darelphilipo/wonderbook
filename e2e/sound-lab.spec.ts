import { expect, test, type Page } from '@playwright/test';
import soundsData from '../public/media/sounds/sounds.json' with { type: 'json' };
import {
  computedToken,
  copy,
  seedKidMode,
  tapSoundSwitch,
  tapInView,
} from './helpers';
import { format } from '../src/i18n';
import { STARTER_ARTICLES } from '../src/content/explore';
import {
  createGuessPicker,
  nextGuessRound,
} from '../src/content/soundGame';

type LabProbe = {
  __labPlays: string[];
  __labPauses: string[];
};

type SoundRow = {
  id: string;
  animal?: string;
  name?: string;
  habitat?: string;
  shelf?: string;
  photo: string;
  photoAlt: string;
  photoFocus?: string;
  audio: string;
  durationSec: number;
  fact: string;
  story?: string;
  alike?: string[];
};

const SOUNDS: SoundRow[] = soundsData.sounds;
const HABITATS = ['Ocean', 'Jungle', 'Savanna', 'Woodland'] as const;
const SHELVES = ['body', 'earth', 'machines'] as const;

function soundName(sound: { animal?: string; name?: string }): string {
  return sound.name ?? sound.animal ?? '';
}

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

function soundIdFromSrc(src: string): string | null {
  const match = src.match(/\/media\/sounds\/([a-z0-9-]+)\.ogg$/);
  return match ? match[1] : null;
}

function secondsFromTime(text: string): number {
  const [minutes, seconds] = text.split(':').map(Number);
  return (minutes || 0) * 60 + (seconds || 0);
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

    // The Sound Lab screen is its own file, loaded early while the app is idle.
    await expect(page.locator('[data-sound-lab]')).toHaveCount(0);

    await soundsTab.click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await expect
      .poll(() => chunkRequests.length)
      .toBeGreaterThanOrEqual(1);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.sounds.title }),
    ).toBeVisible();
    await expect(page.getByText(copy.tabs.sounds.blurb)).toBeVisible();

    // Habitat groups first, then shelf groups that have sounds, in a stable
    // order, with every clip placed in its group.
    const expectedGroups = [
      ...HABITATS.filter((habitat) =>
        SOUNDS.some((sound) => sound.habitat === habitat),
      ),
      ...SHELVES.filter((shelf) => SOUNDS.some((sound) => sound.shelf === shelf)),
    ];
    const groups = page.locator('[data-sound-group]');
    await expect(groups).toHaveCount(expectedGroups.length);
    expect(
      await groups.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-sound-group')),
      ),
    ).toEqual(expectedGroups);

    const tiles = page.locator('[data-sound-tile]');
    await expect(tiles).toHaveCount(SOUNDS.length);
    for (const groupName of expectedGroups) {
      const group = page.locator(`[data-sound-group="${groupName}"]`);
      const isHabitat = (HABITATS as readonly string[]).includes(groupName);
      const heading = isHabitat
        ? copy.soundsLab.habitats[groupName as (typeof HABITATS)[number]]
        : copy.explore.categories[groupName as (typeof SHELVES)[number]];
      await expect(
        group.getByRole('heading', {
          level: 2,
          name: heading,
        }),
      ).toBeVisible();
      const expectedIds = SOUNDS.filter((sound) =>
        isHabitat
          ? sound.habitat === groupName
          : sound.shelf === groupName,
      ).map((sound) => sound.id);
      expect(
        await group
          .locator('[data-sound-tile]')
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getAttribute('data-sound-tile')),
          ),
      ).toEqual(expectedIds);
    }

    // Every card has its round photo, sound name, fact for screen readers
    // and a 56px target.
    for (const sound of SOUNDS) {
      const tile = page.locator(`[data-sound-tile="${sound.id}"]`);
      await expect(tile).toBeVisible();
      await expect(tile).toContainText(soundName(sound));
      await expect(tile).toContainText(sound.fact);
      await expect(tile).toHaveAttribute('aria-pressed', 'false');
      await expect(tile).toHaveAttribute(
        'aria-label',
        format(copy.soundsLab.playLabel, { name: soundName(sound) }),
      );
      await expect(tile).toHaveAttribute(
        'aria-describedby',
        `sound-fact-${sound.id}`,
      );
      await expect(page.locator(`#sound-fact-${sound.id}`)).toHaveText(
        sound.fact,
      );
      const img = tile.locator('img');
      await expect(img).toHaveAttribute('alt', sound.photoAlt);
      await expect(img).toHaveAttribute(
        'src',
        new RegExp(`${sound.photo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
      );
      await expect(img).toHaveCSS('object-fit', 'cover');
      expect(
        await img.evaluate((node) => getComputedStyle(node).objectPosition),
      ).toBe(sound.photoFocus ?? '50% 50%');
      const box = await tile.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
      const media = (await tile.locator('.sound-tile__media').boundingBox())!;
      expect(Math.abs(media.width - media.height)).toBeLessThanOrEqual(2);
      const radius = await tile
        .locator('.sound-tile__disc')
        .evaluate((node) => getComputedStyle(node).borderRadius);
      expect(radius).toBe('50%');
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

    // Phone puts two round cards across; tablet (1024px) puts four across.
    const bodyBoxes = await page
      .locator('[data-sound-group="body"] [data-sound-tile]')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return { x: box.x, y: box.y, width: box.width, height: box.height };
        }),
      );
    expect(bodyBoxes.length).toBeGreaterThanOrEqual(5);
    const columns = testInfo.project.name === 'tablet' ? 4 : 2;
    for (let index = 1; index < columns; index += 1) {
      expect(Math.abs(bodyBoxes[index].y - bodyBoxes[0].y)).toBeLessThanOrEqual(
        2,
      );
      expect(bodyBoxes[index].x).toBeGreaterThanOrEqual(
        bodyBoxes[index - 1].x + bodyBoxes[index - 1].width,
      );
    }
    expect(bodyBoxes[columns].y).toBeGreaterThanOrEqual(
      bodyBoxes[0].y + bodyBoxes[0].height,
    );

    // Phone: every last row is centered. Tablet: every row starts at the left
    // under its shelf name, so a lone card never floats in the middle.
    const isTablet = testInfo.project.name === 'tablet';
    const untidyRows = await page.evaluate((tablet) => {
      const untidy: string[] = [];
      for (const grid of document.querySelectorAll<HTMLElement>(
        '.sound-lab__grid',
      )) {
        const gridBox = grid.getBoundingClientRect();
        const items = [...grid.children].map((item) =>
          item.getBoundingClientRect(),
        );
        if (items.length === 0) continue;
        const lastTop = Math.max(...items.map((item) => item.top));
        const lastRow = items.filter(
          (item) => Math.abs(item.top - lastTop) <= 2,
        );
        const left = Math.min(...lastRow.map((item) => item.left)) - gridBox.left;
        const right =
          gridBox.right - Math.max(...lastRow.map((item) => item.right));
        if (tablet ? left > 2 : Math.abs(left - right) > 2) {
          untidy.push(
            `${grid.parentElement?.getAttribute('data-sound-group')}: ${left} vs ${right}`,
          );
        }
      }
      return untidy;
    }, isTablet);
    expect(untidyRows).toEqual([]);
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);

    // Tap once: the right clip starts, the ring turns yellow, the mark shows
    // Stop and the wave ring plays.
    const blueTile = page.locator('[data-sound-tile="blue-whale"]');
    const gold = await computedToken(page, '--accent-gold');
    const idleRing = await blueTile
      .locator('.sound-tile__disc')
      .evaluate((node) => getComputedStyle(node).borderTopColor);
    expect(idleRing).not.toBe(gold);
    const idleMark = await blueTile
      .locator('.sound-tile__action')
      .innerHTML();
    await blueTile.click();
    await expect(blueTile).toHaveAttribute('aria-pressed', 'true');
    await expect(blueTile).toHaveAttribute('data-sound-playing', 'true');
    const playingRing = await blueTile
      .locator('.sound-tile__disc')
      .evaluate((node) => getComputedStyle(node).borderTopColor);
    expect(playingRing).toBe(gold);
    expect(
      await blueTile.locator('.sound-tile__action').innerHTML(),
    ).not.toBe(idleMark);
    await expect(blueTile).toHaveAttribute(
      'aria-label',
      format(copy.soundsLab.stopLabel, { name: 'Blue Whale' }),
    );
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
    // with a plain hint and a button that turns it back on.
    await tapSoundSwitch(page, 'muted');
    await page.locator('[data-tab="sounds"]').first().click();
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
    await tapInView(page.locator('[data-turn-sound-on]'));
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');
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

  test('round sound cards show five across on wide tablets', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'screen size check runs once');
    await seedKidMode(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-tile]')).toHaveCount(SOUNDS.length);
    const boxes = await page
      .locator('[data-sound-group="body"] [data-sound-tile]')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return { x: box.x, y: box.y, width: box.width, height: box.height };
        }),
      );
    expect(boxes.length).toBeGreaterThanOrEqual(6);
    for (let index = 1; index < 5; index += 1) {
      expect(Math.abs(boxes[index].y - boxes[0].y)).toBeLessThanOrEqual(2);
      expect(boxes[index].x).toBeGreaterThanOrEqual(
        boxes[index - 1].x + boxes[index - 1].width,
      );
    }
    expect(boxes[5].y).toBeGreaterThanOrEqual(
      boxes[0].y + boxes[0].height,
    );
  });

  test('plays the Steam Train clip and photo in Sound Lab and Guess the Sound', async ({
    page,
  }) => {
    await seedKidMode(page);
    await installAudioProbe(page);
    const train = SOUNDS.find((sound) => sound.id === 'train')!;
    expect(train.name).toBe('Steam Train');
    expect(train.story).toBeUndefined();
    const subset = ['train', 'rocket', 'wind-turbine'].map(
      (id) => SOUNDS.find((sound) => sound.id === id)!,
    );
    await page.route('**/media/sounds/sounds.json', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ sounds: subset }),
      }),
    );
    await page.addInitScript(() => {
      Math.random = () => 0.999999;
    });
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav.getByRole('button', { name: copy.tabs.sounds.label }).click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();

    const tile = page.locator('[data-sound-tile="train"]');
    await expect(tile).toContainText('Steam Train');
    await expect(tile.locator('img')).toHaveAttribute(
      'src',
      /media\/sounds\/train\.webp$/,
    );
    await expect(tile.locator('img')).toHaveAttribute('alt', train.photoAlt);
    await expect
      .poll(() =>
        tile.locator('img').evaluate((image) => {
          const img = image as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      )
      .toBe(true);
    await tapInView(tile);
    await expect
      .poll(async () =>
        (await labAudio(page)).plays.some(
          (src) => soundIdFromSrc(src) === 'train',
        ),
      )
      .toBe(true);
    await tapInView(tile);

    const playsBeforeGame = (await labAudio(page)).plays.length;
    await tapInView(page.locator('[data-sound-game-open]'));
    const game = page.locator('[data-guess-sound]');
    await expect(game).toBeVisible();
    await expect
      .poll(async () => {
        const plays = (await labAudio(page)).plays;
        return (
          plays.length > playsBeforeGame &&
          soundIdFromSrc(plays[plays.length - 1]) === 'train'
        );
      })
      .toBe(true);
    const choice = page.locator('[data-guess-choice="train"]');
    await expect(choice.locator('img')).toHaveAttribute(
      'src',
      /media\/sounds\/train\.webp$/,
    );
    await expect(choice.locator('img')).toHaveAttribute('alt', train.photoAlt);
    await tapInView(choice);
    await expect(game).toHaveAttribute('data-guess-solved', 'true');
    await expect(page.locator('[data-guess-correct]')).toContainText(
      'Steam Train',
    );
  });

  test('adds shelf groups after habitats from the sound data route', async ({
    page,
  }) => {
    await seedKidMode(page);
    const added = [
      {
        id: 'test-heartbeat',
        name: 'Heartbeat',
        shelf: 'body',
        photo: 'media/sounds/orca.webp',
        photoAlt: 'Two orcas leap out of the sea.',
        audio: 'media/sounds/blue-whale.ogg',
        durationSec: 5.61,
        fact: 'A heart beats about 100,000 times a day.',
        story: 'beating-heart',
        alike: ['test-breathing'],
      },
      {
        id: 'test-breathing',
        name: 'Breathing',
        shelf: 'body',
        photo: 'media/sounds/owl.webp',
        photoAlt: 'A small owl sits on a branch.',
        audio: 'media/sounds/orca.ogg',
        durationSec: 5.01,
        fact: 'You breathe in and out all day long.',
        alike: ['test-heartbeat'],
      },
      {
        id: 'test-rain',
        name: 'Rain',
        shelf: 'earth',
        photo: 'media/sounds/tiger.webp',
        photoAlt: 'A tiger walks through tall grass.',
        audio: 'media/sounds/tiger.ogg',
        durationSec: 7.01,
        fact: 'Rain falls from clouds made of tiny water drops.',
      },
      {
        id: 'both-pairs',
        animal: 'Bad Cat',
        name: 'Bad Name',
        habitat: 'Ocean',
        photo: 'media/sounds/orca.webp',
        photoAlt: 'Two orcas leap out of the sea.',
        audio: 'media/sounds/orca.ogg',
        durationSec: 5.01,
        fact: 'This row should never show.',
      },
      {
        id: 'no-pairs',
        photo: 'media/sounds/orca.webp',
        photoAlt: 'Two orcas leap out of the sea.',
        audio: 'media/sounds/orca.ogg',
        durationSec: 5.01,
        fact: 'This row should never show.',
      },
      {
        id: 'both-homes',
        name: 'Bad Home',
        habitat: 'Ocean',
        shelf: 'body',
        photo: 'media/sounds/orca.webp',
        photoAlt: 'Two orcas leap out of the sea.',
        audio: 'media/sounds/orca.ogg',
        durationSec: 5.01,
        fact: 'This row should never show.',
      },
      {
        id: 'no-home',
        name: 'No Home',
        photo: 'media/sounds/orca.webp',
        photoAlt: 'Two orcas leap out of the sea.',
        audio: 'media/sounds/orca.ogg',
        durationSec: 5.01,
        fact: 'This row should never show.',
      },
    ];
    const baseHabitatSounds = SOUNDS.filter(
      (sound) => sound.habitat !== undefined,
    );
    await page.route('**/media/sounds/sounds.json', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...soundsData,
          sounds: [...baseHabitatSounds, ...added],
        }),
      }),
    );

    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-tile]')).toHaveCount(
      baseHabitatSounds.length + 3,
    );

    const baseGroups = HABITATS.filter((habitat) =>
      baseHabitatSounds.some((sound) => sound.habitat === habitat),
    );
    const expectedGroups = [...baseGroups, 'body', 'earth'];
    const groups = page.locator('[data-sound-group]');
    await expect(groups).toHaveCount(expectedGroups.length);
    expect(
      await groups.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-sound-group')),
      ),
    ).toEqual(expectedGroups);
    for (const shelf of ['body', 'earth'] as const) {
      const group = page.locator(`[data-sound-group="${shelf}"]`);
      await expect(
        group.getByRole('heading', {
          level: 2,
          name: copy.explore.categories[shelf],
        }),
      ).toBeVisible();
    }
    await expect(page.locator('[data-sound-group="machines"]')).toHaveCount(0);
    await expect(
      page.locator('[data-sound-group="body"] [data-sound-tile]'),
    ).toHaveCount(2);

    const heartbeat = page.locator('[data-sound-tile="test-heartbeat"]');
    await expect(heartbeat).toBeVisible();
    await expect(heartbeat).toContainText('Heartbeat');
    await expect(heartbeat).toContainText('A heart beats about 100,000 times a day.');
    await expect(heartbeat).toHaveAttribute(
      'aria-label',
      format(copy.soundsLab.playLabel, { name: 'Heartbeat' }),
    );
    for (const badId of [
      'both-pairs',
      'no-pairs',
      'both-homes',
      'no-home',
    ]) {
      await expect(page.locator(`[data-sound-tile="${badId}"]`)).toHaveCount(0);
    }
    const bodyBox = (await page
      .locator('[data-sound-group="body"]')
      .boundingBox())!;
    const woodlandBox = (await page
      .locator('[data-sound-group="Woodland"]')
      .boundingBox())!;
    expect(bodyBox.y).toBeGreaterThan(woodlandBox.y);

    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);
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
        '.sound-tile__media',
        '.sound-tile__name',
        '.sound-tile__action',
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
        for (const part of ['.sound-tile__media', '.sound-tile__name']) {
          const box = tile.querySelector(part)!.getBoundingClientRect();
          if (box.left < tileBox.left - 1) {
            found.push(`${part} crosses the tile's left edge`);
          }
          if (box.right > tileBox.right + 1) {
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
        const nameEl = tile.querySelector<HTMLElement>('.sound-tile__name')!;
        const style = getComputedStyle(nameEl);
        if (
          style.overflowWrap === 'anywhere' ||
          style.wordBreak === 'break-all' ||
          style.hyphens !== 'none'
        ) {
          found.push(`name "${nameEl.textContent}" allows breaking inside a word`);
        }
        const walker = document.createTreeWalker(nameEl, NodeFilter.SHOW_TEXT);
        let textNode: Node | null;
        while ((textNode = walker.nextNode())) {
          const value = textNode.textContent ?? '';
          for (const match of value.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(textNode, match.index ?? 0);
            range.setEnd(
              textNode,
              (match.index ?? 0) + match[0].length,
            );
            const tops = new Set(
              [...range.getClientRects()]
                .filter((rect) => rect.width > 0.5)
                .map((rect) => Math.round(rect.top)),
            );
            if (tops.size > 1) {
              found.push(`"${match[0]}" breaks inside the word`);
            }
          }
        }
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
    await tapSoundSwitch(page, 'muted');
    await page.locator('[data-tab="sounds"]').first().click();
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
    const turnOnBox = (await page.locator('[data-turn-sound-on]').boundingBox())!;
    expect(turnOnBox.height).toBeGreaterThanOrEqual(56);
    expect(turnOnBox.x + turnOnBox.width).toBeLessThanOrEqual(mutedFit.width);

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

  test('player shows the first sound ready, plays, stops, switches and opens its story', async ({
    page,
  }) => {
    await seedKidMode(page);
    await installAudioProbe(page);
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();

    const first = SOUNDS[0];
    const player = page.locator('[data-sound-player]');
    await expect(player).toBeVisible();
    await expect(player).toHaveAttribute('data-sound-picked', first.id);
    await expect(player).toHaveAttribute('data-sound-playing', 'false');
    await expect(page.locator('[data-sound-player-name]')).toHaveText(
      soundName(first),
    );
    await expect(page.locator('[data-sound-player-fact]')).toHaveText(
      first.fact,
    );
    const toggle = page.locator('[data-sound-player-toggle]');
    await expect(toggle).toHaveText(copy.soundsLab.play);
    const toggleBox = (await toggle.boundingBox())!;
    expect(toggleBox.width).toBeGreaterThanOrEqual(56);
    expect(toggleBox.height).toBeGreaterThanOrEqual(56);
    expect((await labAudio(page)).plays).toEqual([]);

    // Nothing plays by itself; the first tap starts the picked sound.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await toggle.click();
    await expect(player).toHaveAttribute('data-sound-playing', 'true');
    await expect(toggle).toHaveText(copy.soundsLab.stop);
    await expect(toggle).toHaveAttribute(
      'aria-label',
      format(copy.soundsLab.stopLabel, { name: soundName(first) }),
    );
    await expect(page.locator(`[data-sound-tile="${first.id}"]`)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const ringAnimation = await page
      .locator('[data-sound-player-ring]')
      .evaluate((node) => getComputedStyle(node).animationName);
    expect(ringAnimation).toContain('sound-player-ring');
    await expect
      .poll(async () => (await labAudio(page)).plays.at(-1) ?? '')
      .toContain(`/${first.audio.split('/').at(-1)}`);

    await toggle.click();
    await expect(player).toHaveAttribute('data-sound-playing', 'false');
    await expect(toggle).toHaveText(copy.soundsLab.play);
    await expect(page.locator('[data-sound-lab]')).toHaveAttribute(
      'data-sound-active',
      '',
    );

    // Picking another sound moves the player to it and plays that clip.
    const other = SOUNDS.find((sound) => sound.id !== first.id && !sound.story)!;
    await tapInView(page.locator(`[data-sound-tile="${other.id}"]`));
    await expect(player).toHaveAttribute('data-sound-picked', other.id);
    await expect(page.locator('[data-sound-player-name]')).toHaveText(
      soundName(other),
    );
    await expect(page.locator('[data-sound-player-fact]')).toHaveText(
      other.fact,
    );
    await expect(toggle).toHaveText(copy.soundsLab.stop);
    await expect(page.locator('[data-sound-player-story]')).toHaveCount(0);

    // A sound with a story stops first, then opens it like Top 10 does.
    const withStory = SOUNDS.find((sound) => Boolean(sound.story))!;
    await tapInView(page.locator(`[data-sound-tile="${withStory.id}"]`));
    await expect(player).toHaveAttribute('data-sound-picked', withStory.id);
    await expect(page.locator('[data-sound-player-story]')).toHaveText(
      copy.explore.openStory,
    );
    await expect
      .poll(async () => (await labAudio(page)).plays.at(-1) ?? '')
      .toContain(`/${withStory.audio.split('/').at(-1)}`);
    const pausesBeforeStory = (await labAudio(page)).pauses.length;
    await tapInView(page.locator('[data-sound-player-story]'));
    const article = STARTER_ARTICLES.find(
      (item) => item.id === withStory.story,
    )!;
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { level: 2, name: article.title })).toBeVisible();
    await expect(page.locator('[data-sound-lab]')).toHaveAttribute(
      'data-sound-active',
      '',
    );
    await expect
      .poll(async () => (await labAudio(page)).pauses.length)
      .toBeGreaterThan(pausesBeforeStory);
    await expect(
      page.locator(`[data-sound-tile="${withStory.id}"]`),
    ).toHaveAttribute('aria-pressed', 'false');

    // Back closes the story and comes back to the same picked sound.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(player).toBeVisible();
    await expect(player).toHaveAttribute('data-sound-picked', withStory.id);

    // Sound off shows the reason and disables the player button.
    await tapSoundSwitch(page, 'muted');
    await page.locator('[data-tab="sounds"]').first().click();
    await expect(page.locator('[data-sound-muted]')).toHaveText(
      copy.soundsLab.muted,
    );
    await expect(toggle).toBeDisabled();
    await expect(toggle).toHaveAttribute('aria-describedby', 'sound-muted-note');
  });

  test('player fits the longest name, fact and buttons at 360x740 Extra large and 1024x768', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await installAudioProbe(page);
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
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    const longestName = [...SOUNDS].sort(
      (a, b) => soundName(b).length - soundName(a).length,
    )[0];
    const longestFact = [...SOUNDS].sort((a, b) => b.fact.length - a.fact.length)[0];
    for (const sound of [longestName, longestFact]) {
      await tapInView(page.locator(`[data-sound-tile="${sound.id}"]`));
      await expect(page.locator('[data-sound-player]')).toHaveAttribute(
        'data-sound-picked',
        sound.id,
      );
      await page.evaluate(() => window.scrollTo(0, 0));
      const issues = await page.evaluate(() => {
        const found: string[] = [];
        for (const selector of [
          '[data-sound-player-name]',
          '[data-sound-player-fact]',
          '[data-sound-player-toggle]',
        ]) {
          const node = document.querySelector<HTMLElement>(selector)!;
          const box = node.getBoundingClientRect();
          if (box.left < -1 || box.right > window.innerWidth + 1) {
            found.push(`${selector} sits past the screen edge`);
          }
          if (node.scrollWidth > node.clientWidth + 1) {
            found.push(`${selector} clips sideways`);
          }
          if (parseFloat(getComputedStyle(node).fontSize) < 14) {
            found.push(`${selector} text is below 14px`);
          }
          if (node.matches('button') && (box.height < 56 || box.width < 56)) {
            found.push(`${selector} is under 56px`);
          }
        }
        const ring = document
          .querySelector<HTMLElement>('.sound-player__ring')!
          .getBoundingClientRect();
        const info = document
          .querySelector<HTMLElement>('.sound-player__info')!
          .getBoundingClientRect();
        if (
          ring.left < info.right - 1 &&
          info.left < ring.right - 1 &&
          ring.top < info.bottom - 1 &&
          info.top < ring.bottom - 1
        ) {
          found.push('ring and text overlap');
        }
        return found;
      });
      expect(issues).toEqual([]);
    }
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);
  });

  test('Now playing card follows a far sound, clears the tapped tile, stops it and leaves on tab change', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await installAudioProbe(page);
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav.getByRole('button', { name: copy.tabs.sounds.label }).click();
    await expect(page.locator('[data-sound-tile]')).toHaveCount(SOUNDS.length);

    const last = SOUNDS[SOUNDS.length - 1];
    const lastTile = page.locator(`[data-sound-tile="${last.id}"]`);
    const card = page.locator('[data-sound-now]');
    const stop = page.locator('[data-sound-now-stop]');
    await expect(card).toHaveCount(0);

    await tapInView(lastTile);
    await expect(card).toBeVisible();
    await expect
      .poll(async () => (await labAudio(page)).plays.at(-1) ?? '')
      .toContain(`/${last.audio.split('/').at(-1)}`);
    await expect(card).toHaveAttribute('data-sound-now-id', last.id);
    await expect(page.locator('[data-sound-now-name]')).toHaveText(
      soundName(last),
    );
    await expect(page.locator('[data-sound-now-fact]')).toHaveText(last.fact);
    await expect(stop).toHaveText(copy.soundsLab.stop);
    await expect(stop).toHaveAttribute(
      'aria-label',
      format(copy.soundsLab.stopLabel, { name: soundName(last) }),
    );
    const stopBox = (await stop.boundingBox())!;
    expect(stopBox.width).toBeGreaterThanOrEqual(56);
    expect(stopBox.height).toBeGreaterThanOrEqual(56);
    await expect(card).toHaveAttribute('data-repaint', /^[ab]$/);

    const portal = await card.evaluate((node) => ({
      position: getComputedStyle(node).position,
      insideMain: Boolean(node.closest('main')),
      parentIsBody: node.parentElement === document.body,
    }));
    expect(portal.position).toBe('fixed');
    expect(portal.insideMain).toBe(false);
    expect(portal.parentIsBody).toBe(true);

    // The card never sits over the sound tile that was just tapped.
    await expect
      .poll(async () => {
        const cardBox = await card.boundingBox();
        const tileBox = await lastTile.boundingBox();
        if (!cardBox || !tileBox) return true;
        return (
          tileBox.y < cardBox.y + cardBox.height - 1 &&
          tileBox.y + tileBox.height > cardBox.y + 1
        );
      })
      .toBe(false);

    const layout = await page.evaluate(() => {
      const cardEl = document.querySelector<HTMLElement>('[data-sound-now]')!;
      const bar = document.querySelector<HTMLElement>('.tabbar')!;
      const c = cardEl.getBoundingClientRect();
      const b = bar.getBoundingClientRect();
      return {
        cardLeft: c.left,
        cardBottom: c.bottom,
        barRight: b.right,
        barTop: b.top,
        height: window.innerHeight,
      };
    });
    if (testInfo.project.name === 'tablet') {
      expect(layout.cardLeft).toBeGreaterThanOrEqual(layout.barRight - 1);
      expect(layout.cardBottom).toBeLessThanOrEqual(layout.height);
    } else {
      expect(layout.cardBottom).toBeLessThanOrEqual(layout.barTop + 1);
    }

    // Back at the top, the player is in view again so the card leaves.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(card).toHaveCount(0);
    await lastTile.evaluate((node) =>
      node.scrollIntoView({ block: 'center', inline: 'nearest' }),
    );
    await expect(card).toBeVisible();

    const pausesBeforeStop = (await labAudio(page)).pauses.length;
    await stop.click();
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-sound-lab]')).toHaveAttribute(
      'data-sound-active',
      '',
    );
    await expect
      .poll(async () => (await labAudio(page)).pauses.length)
      .toBeGreaterThan(pausesBeforeStop);
    await expect(lastTile).toHaveAttribute('aria-pressed', 'false');

    // Changing tab also stops the clip and takes the card away.
    const playsBeforeTab = (await labAudio(page)).plays.length;
    await tapInView(lastTile);
    await expect(card).toBeVisible();
    await expect
      .poll(async () => (await labAudio(page)).plays.length)
      .toBeGreaterThan(playsBeforeTab);
    const pausesBeforeTab = (await labAudio(page)).pauses.length;
    await nav.getByRole('button', { name: copy.tabs.explore.label }).click();
    await expect(page.locator('[data-sound-lab]')).toHaveCount(0);
    await expect(card).toHaveCount(0);
    await expect
      .poll(async () => (await labAudio(page)).pauses.length)
      .toBeGreaterThan(pausesBeforeTab);
  });

  test('starting a sound moves no other tile, and the room under the page follows the card', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own sizes, so once is enough',
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page
      .getByRole('button', { name: copy.tabs.sounds.label })
      .first()
      .click();
    const tiles = page.locator('[data-sound-tile]');
    await expect(tiles).toHaveCount(SOUNDS.length);
    const tileTops = () =>
      tiles.evaluateAll((nodes) =>
        nodes.map((node) =>
          Math.round(node.getBoundingClientRect().top + window.scrollY),
        ),
      );
    const before = await tileTops();
    await tiles.first().click();
    await expect(tiles.first()).toHaveAttribute('data-sound-playing', 'true');
    expect(await tileTops()).toEqual(before);

    await tiles.last().click();
    await expect(page.locator('[data-sound-now]')).toBeVisible();
    for (const width of [360, 320, 390]) {
      await page.setViewportSize({ width, height: 740 });
      await expect
        .poll(() =>
          page.evaluate(() => {
            const card = document.querySelector<HTMLElement>('[data-sound-now]')!;
            const room =
              document.documentElement.style.getPropertyValue('--sound-now-space');
            return parseFloat(room) - card.offsetHeight;
          }),
        )
        .toBe(12);
    }
  });

  test('rings around a sound at the right edge never widen the page or move the card', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    // Tests run with motion off, which hides the rings.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await page
      .getByRole('button', { name: copy.tabs.sounds.label })
      .first()
      .click();
    const tile = page.locator('[data-sound-tile="wind-turbine"]');
    await tile.click();
    await expect(page.locator('[data-sound-now]')).toBeVisible();
    await expect(tile.locator('.sound-tile__wave')).toBeVisible();

    // One round of the rings takes 1.1 seconds, plus 0.6 for the last ring.
    const seen = await page.evaluate(async () => {
      const root = document.documentElement;
      const card = document.querySelector('[data-sound-now]')!;
      const widths = new Set<number>();
      const tops = new Set<number>();
      const start = performance.now();
      while (performance.now() - start < 1900) {
        await new Promise((next) => requestAnimationFrame(next));
        widths.add(root.scrollWidth);
        if (card.isConnected) {
          tops.add(Math.round(card.getBoundingClientRect().top));
        }
      }
      return { widths: [...widths], tops: tops.size };
    });
    expect(seen).toEqual({ widths: [360], tops: 1 });
  });

  test('Now playing card shows its name, fact and Stop whole at 360x740 Extra large text', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await installAudioProbe(page);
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
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-tile]')).toHaveCount(SOUNDS.length);

    const longestName = [...SOUNDS].sort(
      (a, b) => soundName(b).length - soundName(a).length,
    )[0];
    const longestFact = [...SOUNDS].sort(
      (a, b) => b.fact.length - a.fact.length,
    )[0];
    for (const sound of [longestName, longestFact]) {
      const tile = page.locator(`[data-sound-tile="${sound.id}"]`);
      const card = page.locator('[data-sound-now]');
      await tapInView(tile);
      await expect(card).toBeVisible();
      await expect(page.locator('[data-sound-now-fact]')).toHaveText(
        sound.fact,
      );
      const issues = await page.evaluate(() => {
        const found: string[] = [];
        const cardEl = document.querySelector<HTMLElement>('[data-sound-now]')!;
        const cardBox = cardEl.getBoundingClientRect();
        if (cardBox.top < -1 || cardBox.bottom > window.innerHeight + 1) {
          found.push('card sits outside the screen');
        }
        if (
          cardEl.scrollWidth > cardEl.clientWidth + 1 ||
          cardEl.scrollHeight > cardEl.clientHeight + 1
        ) {
          found.push('card clips its contents');
        }
        for (const selector of [
          '[data-sound-now-name]',
          '[data-sound-now-fact]',
          '[data-sound-now-stop]',
        ]) {
          const node = document.querySelector<HTMLElement>(selector)!;
          const box = node.getBoundingClientRect();
          if (box.left < -1 || box.right > window.innerWidth + 1) {
            found.push(`${selector} sits past the screen edge`);
          }
          if (box.top < cardBox.top - 1 || box.bottom > cardBox.bottom + 1) {
            found.push(`${selector} sits outside the card`);
          }
          if (node.scrollWidth > node.clientWidth + 1) {
            found.push(`${selector} clips sideways`);
          }
          if (parseFloat(getComputedStyle(node).fontSize) < 14) {
            found.push(`${selector} text is below 14px`);
          }
          if (node.matches('button') && (box.width < 56 || box.height < 56)) {
            found.push(`${selector} is under 56px`);
          }
        }
        return found;
      });
      expect(issues).toEqual([]);
      await page.locator('[data-sound-now-stop]').click();
      await expect(card).toHaveCount(0);
    }
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);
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

test.describe('Guess the Sound game (T7c)', () => {
  test('plays every sound once per cycle and never repeats early', () => {
    const guessSounds = SOUNDS.map((sound) => ({ id: sound.id, kind: 'animal' }));
    const ids = guessSounds.map((sound) => sound.id);
    const seeded = (seed: number) => {
      let value = seed >>> 0;
      return () => {
        value = (value * 1664525 + 1013904223) >>> 0;
        return value / 0x100000000;
      };
    };

    for (const seed of [1, 7, 42, 2026]) {
      const random = seeded(seed);
      let picker = createGuessPicker();
      const answers: string[] = [];
      const seenChoices = new Set<string>();
      const picks = ids.length * 3 + 5;

      for (let index = 0; index < picks; index += 1) {
        const draw = nextGuessRound(guessSounds, picker, random);
        expect(draw).not.toBeNull();
        const { round, next } = draw!;
        expect(round.choiceIds).toHaveLength(3);
        expect(new Set(round.choiceIds).size).toBe(3);
        expect(round.choiceIds).toContain(round.answerId);
        for (const id of round.choiceIds) seenChoices.add(id);
        answers.push(round.answerId);
        picker = next;
      }

      // Each full cycle uses every sound exactly once, going past the cap.
      for (let start = 0; start + ids.length <= answers.length; start += ids.length) {
        const cycle = answers.slice(start, start + ids.length);
        expect(new Set(cycle).size).toBe(cycle.length);
        expect([...cycle].sort()).toEqual([...ids].sort());
      }
      // No sound plays twice in a row, even when a fresh cycle starts.
      for (let index = 1; index < answers.length; index += 1) {
        expect(answers[index]).not.toBe(answers[index - 1]);
      }
      expect(seenChoices.size).toBe(ids.length);
    }

    expect(
      nextGuessRound(
        [
          { id: 'a', kind: 'animal' },
          { id: 'b', kind: 'animal' },
        ],
        createGuessPicker(),
      ),
    ).toBeNull();
    expect(nextGuessRound([], createGuessPicker())).toBeNull();
  });

  test('never mixes kinds or alike pairs over 240 seeded rounds', () => {
    const pickerSounds: Array<{
      id: string;
      kind: string;
      alike?: string[];
    }> = [
      { id: 'a1', kind: 'animal' },
      { id: 'a2', kind: 'animal' },
      { id: 'a3', kind: 'animal' },
      { id: 'a4', kind: 'animal' },
      { id: 'b1', kind: 'body', alike: ['b2'] },
      { id: 'b2', kind: 'body', alike: ['b3'] },
      { id: 'b3', kind: 'body' },
      { id: 'b4', kind: 'body' },
      { id: 'b5', kind: 'body', alike: ['b1'] },
      { id: 'm1', kind: 'machines' },
      { id: 'm2', kind: 'machines' },
      { id: 'm3', kind: 'machines' },
      { id: 'm4', kind: 'machines', alike: ['m1', 'm2'] },
      { id: 'e1', kind: 'earth' },
      { id: 'e2', kind: 'earth' },
      { id: 'e3', kind: 'earth', alike: ['e1', 'e2'] },
      { id: 'solo', kind: 'solo' },
    ];
    const eligible = [
      'a1', 'a2', 'a3', 'a4',
      'b1', 'b2', 'b3', 'b4', 'b5',
      'm1', 'm2', 'm3',
    ];
    const ineligible = ['m4', 'e1', 'e2', 'e3', 'solo'];
    const byId = new Map(pickerSounds.map((sound) => [sound.id, sound]));
    let value = 2026 >>> 0;
    const random = () => {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 0x100000000;
    };
    let picker = createGuessPicker();
    const answers: string[] = [];

    for (let index = 0; index < 240; index += 1) {
      const draw = nextGuessRound(pickerSounds, picker, random);
      expect(draw).not.toBeNull();
      const { round, next } = draw!;
      expect(round.choiceIds).toHaveLength(3);
      expect(new Set(round.choiceIds).size).toBe(3);
      expect(round.choiceIds).toContain(round.answerId);
      expect(eligible).toContain(round.answerId);
      const answer = byId.get(round.answerId)!;
      for (const wrongId of round.choiceIds.filter(
        (id) => id !== round.answerId,
      )) {
        const wrong = byId.get(wrongId)!;
        expect(wrong.kind).toBe(answer.kind);
        expect(answer.alike ?? []).not.toContain(wrongId);
        expect(wrong.alike ?? []).not.toContain(answer.id);
      }
      answers.push(round.answerId);
      picker = next;
    }

    for (const id of ineligible) expect(answers).not.toContain(id);
    const cycleSize = eligible.length;
    for (let start = 0; start + cycleSize <= answers.length; start += cycleSize) {
      const cycle = answers.slice(start, start + cycleSize);
      expect(new Set(cycle).size).toBe(cycleSize);
      expect([...cycle].sort()).toEqual([...eligible].sort());
    }
    for (let index = 1; index < answers.length; index += 1) {
      expect(answers[index]).not.toBe(answers[index - 1]);
    }

    // Every sound in this small library has fewer than 2 fair wrong choices.
    expect(
      nextGuessRound(
        [
          { id: 'e1', kind: 'earth' },
          { id: 'e2', kind: 'earth' },
          { id: 'e3', kind: 'earth', alike: ['e1', 'e2'] },
        ],
        createGuessPicker(),
      ),
    ).toBeNull();
  });

  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('plays a call, picks from 3 photo tiles, forgives wrong picks, and Back closes the game first', async ({
    page,
  }) => {
    await installAudioProbe(page);
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const soundsTab = nav.getByRole('button', {
      name: copy.tabs.sounds.label,
    });
    await soundsTab.click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();

    // The game card sits on Sound Lab with one 56px play button.
    const gameCard = page.locator('[data-sound-game-card]');
    await expect(gameCard).toBeVisible();
    await expect(
      gameCard.getByRole('heading', { level: 2, name: copy.soundsGame.title }),
    ).toBeVisible();
    await expect(gameCard).toContainText(copy.soundsGame.blurb);
    const openGame = page.locator('[data-sound-game-open]');
    await expect(openGame).toHaveText(copy.soundsGame.start);
    const openBox = (await openGame.boundingBox())!;
    expect(openBox.width).toBeGreaterThanOrEqual(56);
    expect(openBox.height).toBeGreaterThanOrEqual(56);

    await openGame.click();
    const game = page.locator('[data-guess-sound]');
    await expect(game).toBeVisible();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(
      game.getByRole('heading', { level: 2, name: copy.soundsGame.title }),
    ).toBeVisible();
    await expect(game).toContainText(copy.soundsGame.intro);
    await expect(page.locator('[data-guess-back]')).toHaveText(
      copy.soundsGame.back,
    );

    // Three distinct photo tiles, each at least 56px with a loaded photo.
    const choices = page.locator('[data-guess-choice]');
    await expect(choices).toHaveCount(3);
    const choiceIds = await choices.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('data-guess-choice') ?? ''),
    );
    expect(new Set(choiceIds).size).toBe(3);
    for (const choiceId of choiceIds) {
      const sound = SOUNDS.find((item) => item.id === choiceId)!;
      const tile = page.locator(`[data-guess-choice="${choiceId}"]`);
      await expect(tile).toHaveAccessibleName(
        format(copy.soundsGame.pickLabel, { name: soundName(sound) }),
      );
      const image = tile.locator('img');
      await expect(image).toHaveAttribute('alt', sound.photoAlt);
      await expect(image).toHaveAttribute(
        'src',
        new RegExp(`${sound.photo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
      );
      const box = (await tile.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
    }
    await expect
      .poll(() =>
        choices.locator('img').evaluateAll((images) =>
          images.every(
            (image) =>
              (image as HTMLImageElement).complete &&
              (image as HTMLImageElement).naturalWidth > 0,
          ),
        ),
      )
      .toBe(true);
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);

    // Opening a round auto-plays the mystery call and shows the calm timer.
    await expect
      .poll(async () => (await labAudio(page)).plays.length)
      .toBeGreaterThanOrEqual(1);
    const firstAudio = await labAudio(page);
    const answerId = soundIdFromSrc(
      firstAudio.plays[firstAudio.plays.length - 1],
    );
    expect(answerId).not.toBeNull();
    expect(choiceIds).toContain(answerId);
    const listen = page.locator('[data-guess-listen]');
    await expect(listen).toHaveAttribute('data-guess-playing', 'true');
    await expect(listen).toContainText(copy.soundsGame.listen);
    await expect(page.locator('[data-guess-wave]')).toBeVisible();
    await expect(page.locator('[data-guess-timer]')).toContainText(
      copy.soundsGame.timeLabel,
    );
    const time = page.locator('[data-guess-time]');
    await expect(time).toHaveText(/^\d+:\d{2}$/);

    // The calm timer counts up and never ends the round.
    await expect
      .poll(async () => secondsFromTime((await time.textContent()) ?? '0:00'))
      .toBeGreaterThan(0);
    await expect(game).toHaveAttribute('data-guess-solved', 'false');

    // Listen again restarts the same call and never stacks clips.
    const beforeListen = await labAudio(page);
    const pausesBeforeListen = beforeListen.pauses.filter((src) =>
      src.includes(`/${answerId}.ogg`),
    ).length;
    await listen.click();
    await expect
      .poll(async () => (await labAudio(page)).plays.length)
      .toBe(beforeListen.plays.length + 1);
    const afterListen = await labAudio(page);
    expect(afterListen.plays[afterListen.plays.length - 1]).toContain(
      `/media/sounds/${answerId}.ogg`,
    );
    expect(
      afterListen.pauses.filter((src) => src.includes(`/${answerId}.ogg`))
        .length,
    ).toBeGreaterThan(pausesBeforeListen);

    // A wrong pick gets a calm note and no penalty: the round stays open and
    // the other two tiles can still be tapped.
    const [wrongA, wrongB] = choiceIds.filter((id) => id !== answerId);
    const tileA = page.locator(`[data-guess-choice="${wrongA}"]`);
    const tileB = page.locator(`[data-guess-choice="${wrongB}"]`);
    const answerTile = page.locator(`[data-guess-choice="${answerId}"]`);
    await tileA.click();
    const feedback = page.locator('[data-guess-feedback]');
    await expect(feedback).toBeVisible();
    await expect(page.locator('[data-guess-wrong]')).toHaveText(
      copy.soundsGame.wrong,
    );
    await expect(game).toHaveAttribute('data-guess-solved', 'false');
    await expect(tileA).toBeDisabled();
    await expect(tileA).toHaveAttribute('data-guess-choice-state', 'wrong');
    await expect(tileB).toBeEnabled();
    await expect(answerTile).toBeEnabled();
    await expect(page.locator('[data-guess-correct]')).toHaveCount(0);

    await tileB.click();
    await expect(tileB).toBeDisabled();
    await expect(tileB).toHaveAttribute('data-guess-choice-state', 'wrong');
    await expect(game).toHaveAttribute('data-guess-solved', 'false');
    await expect(answerTile).toBeEnabled();

    // The right pick reveals the name, fact and one gold Next sound button.
    await answerTile.click();
    await expect(game).toHaveAttribute('data-guess-solved', 'true');
    await expect(answerTile).toHaveAttribute('data-guess-choice-state', 'correct');
    await expect(answerTile).toBeDisabled();
    const answerSound = SOUNDS.find((sound) => sound.id === answerId)!;
    await expect(page.locator('[data-guess-correct]')).toHaveText(
      format(copy.soundsGame.correct, { name: soundName(answerSound) }),
    );
    await expect(feedback).toContainText(answerSound.fact);
    await expect(page.locator('[data-guess-wrong]')).toHaveCount(0);
    await expect(page.locator('[data-guess-choice]:disabled')).toHaveCount(3);
    await expect(listen).toHaveAttribute('data-guess-playing', 'false');
    await expect(page.locator('[data-guess-wave]')).toHaveCount(0);

    const next = page.locator('[data-guess-next]');
    await expect(next).toHaveText(copy.soundsGame.next);
    await expect(next).toBeInViewport();
    const nextBox = (await next.boundingBox())!;
    expect(nextBox.width).toBeGreaterThanOrEqual(56);
    expect(nextBox.height).toBeGreaterThanOrEqual(56);

    // The calm timer stops once the round is solved.
    const solvedTime = (await time.textContent()) ?? '0:00';
    await page.waitForTimeout(1150);
    await expect(time).toHaveText(solvedTime);

    // Next sound starts a fresh round with a new call, never the same one.
    const playsBeforeNext = (await labAudio(page)).plays.length;
    await next.click();
    await expect(game).toHaveAttribute('data-guess-round', '1');
    await expect(game).toHaveAttribute('data-guess-solved', 'false');
    await expect(page.locator('[data-guess-correct]')).toHaveCount(0);
    await expect(page.locator('[data-guess-choice]')).toHaveCount(3);
    await expect(page.locator('[data-guess-choice]:disabled')).toHaveCount(0);
    await expect(time).toHaveText(/^\d+:\d{2}$/);
    await expect
      .poll(async () => (await labAudio(page)).plays.length)
      .toBeGreaterThan(playsBeforeNext);
    const afterNext = await labAudio(page);
    const nextAnswerId = soundIdFromSrc(
      afterNext.plays[afterNext.plays.length - 1],
    );
    expect(nextAnswerId).not.toBeNull();
    expect(nextAnswerId).not.toBe(answerId);
    const nextChoiceIds = await page
      .locator('[data-guess-choice]')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-guess-choice') ?? ''),
      );
    expect(new Set(nextChoiceIds).size).toBe(3);
    expect(nextChoiceIds).toContain(nextAnswerId);

    // Back closes only the game first and stops the call; the next Back does
    // the usual tab-level hint instead of leaving the app.
    const pausesBeforeBack = (await labAudio(page)).pauses.length;
    await page.goBack();
    await expect(game).toBeHidden();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await expect(page.locator('[data-sound-lab]')).toHaveAttribute(
      'data-sound-active',
      '',
    );
    await expect
      .poll(async () => (await labAudio(page)).pauses.length)
      .toBeGreaterThan(pausesBeforeBack);

    await page.goBack();
    await expect(page.locator('[data-back-hint]')).toBeVisible();
    await expect(page.locator('[data-back-hint]')).toHaveText(
      copy.app.backHint,
    );
    await expect(page.locator('[data-sound-lab]')).toBeVisible();

    // Muted Sound Lab blocks opening the game with the calm mute hint.
    await tapSoundSwitch(page, 'muted');
    await page.locator('[data-tab="sounds"]').first().click();
    await expect(page.locator('[data-sound-muted]')).toHaveText(
      copy.soundsLab.muted,
    );
    await expect(openGame).toBeDisabled();
    await expect(openGame).toHaveAttribute(
      'aria-describedby',
      'sound-muted-note',
    );
    await page.evaluate(() => {
      (
        document.querySelector('[data-sound-game-open]') as HTMLButtonElement
      ).click();
    });
    await expect(page.locator('[data-guess-sound]')).toHaveCount(0);
    await page.locator('[data-turn-sound-on]').click();
    await expect(openGame).toBeEnabled();

    // The on-screen Back button also closes the game in one step.
    await openGame.click();
    await expect(page.locator('[data-guess-sound]')).toBeVisible();
    await page.locator('[data-guess-back]').click();
    await expect(page.locator('[data-guess-sound]')).toHaveCount(0);
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
  });

  test('game, photo tiles and feedback fit at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'small phone check only');
    await installAudioProbe(page);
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
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-game-open]')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const cardIssues = await page.evaluate(() => {
      const found: string[] = [];
      const card = document.querySelector<HTMLElement>('[data-sound-game-card]')!;
      const cardBox = card.getBoundingClientRect();
      if (cardBox.left < -1 || cardBox.right > window.innerWidth + 1) {
        found.push('game card sits past the screen edge');
      }
      for (const selector of [
        '.sound-lab__game-title',
        '.sound-lab__game-blurb',
        '[data-sound-game-open]',
      ]) {
        const node = card.querySelector<HTMLElement>(selector)!;
        const box = node.getBoundingClientRect();
        if (box.left < cardBox.left - 1 || box.right > cardBox.right + 1) {
          found.push(`${selector} crosses the card edge`);
        }
        if (node.scrollWidth > node.clientWidth + 1) {
          found.push(`${selector} clips sideways`);
        }
        if (parseFloat(getComputedStyle(node).fontSize) < 14) {
          found.push(`${selector} text is below 14px`);
        }
      }
      const open = card.querySelector<HTMLElement>('[data-sound-game-open]')!;
      const openBox = open.getBoundingClientRect();
      if (openBox.height < 56 || openBox.width < 56) {
        found.push('game start button is under 56px');
      }
      if (openBox.width < cardBox.width - 40) {
        found.push('game start button is not full width on a phone');
      }
      return found;
    });
    expect(cardIssues).toEqual([]);

    await page.locator('[data-sound-game-open]').click();
    const game = page.locator('[data-guess-sound]');
    await expect(game).toBeVisible();

    const gameIssues = await page.evaluate(() => {
      const found: string[] = [];
      for (const selector of [
        '.guess-sound__title',
        '.guess-sound__intro',
        '.guess-sound__timer',
        '.guess-sound__listen',
        '[data-guess-back]',
      ]) {
        for (const node of document.querySelectorAll<HTMLElement>(selector)) {
          const box = node.getBoundingClientRect();
          if (box.left < -1 || box.right > window.innerWidth + 1) {
            found.push(`${selector} sits past the screen edge`);
          }
          if (node.scrollWidth > node.clientWidth + 1) {
            found.push(`${selector} clips sideways`);
          }
          if (parseFloat(getComputedStyle(node).fontSize) < 14) {
            found.push(`${selector} text is below 14px`);
          }
        }
      }
      const tiles = [...document.querySelectorAll<HTMLElement>('.guess-choice')];
      if (tiles.length !== 3) found.push('not 3 choice tiles');
      for (const tile of tiles) {
        const box = tile.getBoundingClientRect();
        if (box.width < 56 || box.height < 56) {
          found.push('choice tile is under 56px');
        }
        if (box.left < -1 || box.right > window.innerWidth + 1) {
          found.push('choice tile sits past the screen edge');
        }
      }
      if (tiles.length === 3) {
        const boxes = tiles.map((tile) => tile.getBoundingClientRect());
        // On a phone the answers stack, so each photo and name is big.
        if (Math.abs(boxes[0].left - boxes[2].left) > 2) {
          found.push('choice tiles are not in one column');
        }
        for (let index = 1; index < boxes.length; index += 1) {
          if (boxes[index].top < boxes[index - 1].bottom - 1) {
            found.push('choice tiles overlap');
          }
        }
      }
      return found;
    });
    expect(gameIssues).toEqual([]);
    const tiles = page.locator('[data-guess-choice]');
    for (let index = 0; index < 3; index += 1) {
      await expect(tiles.nth(index)).toBeInViewport();
    }
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);

    const plays = await labAudio(page);
    const answerId = soundIdFromSrc(plays.plays[plays.plays.length - 1])!;
    const choiceIds = await page
      .locator('[data-guess-choice]')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-guess-choice') ?? ''),
      );
    const wrongId = choiceIds.find((id) => id !== answerId)!;
    await page.locator(`[data-guess-choice="${wrongId}"]`).click();
    await expect(page.locator('[data-guess-wrong]')).toBeVisible();
    await expect(page.locator('[data-guess-wrong]')).toBeInViewport();
    const wrongFit = await page
      .locator('[data-guess-feedback]')
      .evaluate((node) => {
        const box = node.getBoundingClientRect();
        const text = node.querySelector<HTMLElement>('.guess-sound__wrong')!;
        return {
          left: box.left,
          right: box.right,
          width: window.innerWidth,
          overflow: node.scrollWidth - node.clientWidth,
          font: parseFloat(getComputedStyle(text).fontSize),
        };
      });
    expect(wrongFit.left).toBeGreaterThanOrEqual(-1);
    expect(wrongFit.right).toBeLessThanOrEqual(wrongFit.width + 1);
    expect(wrongFit.overflow).toBeLessThanOrEqual(1);
    expect(wrongFit.font).toBeGreaterThanOrEqual(14);

    await page.locator(`[data-guess-choice="${answerId}"]`).click();
    await expect(page.locator('[data-guess-next]')).toBeVisible();
    await expect(page.locator('[data-guess-next]')).toBeInViewport();
    for (let index = 0; index < 3; index += 1) {
      await expect(page.locator('[data-guess-choice]').nth(index)).toBeInViewport();
    }
    const solvedIssues = await page.evaluate(() => {
      const found: string[] = [];
      for (const selector of [
        '.guess-sound__correct',
        '.guess-sound__fact',
        '[data-guess-next]',
      ]) {
        const node = document.querySelector<HTMLElement>(selector)!;
        const box = node.getBoundingClientRect();
        if (box.left < -1 || box.right > window.innerWidth + 1) {
          found.push(`${selector} sits past the screen edge`);
        }
        if (node.scrollWidth > node.clientWidth + 1) {
          found.push(`${selector} clips sideways`);
        }
        if (parseFloat(getComputedStyle(node).fontSize) < 14) {
          found.push(`${selector} text is below 14px`);
        }
        if (node.matches('button') && (box.height < 56 || box.width < 56)) {
          found.push(`${selector} is under 56px`);
        }
      }
      return found;
    });
    expect(solvedIssues).toEqual([]);
    const solvedFit = await page
      .locator('[data-guess-feedback]')
      .evaluate((node) => {
        const box = node.getBoundingClientRect();
        return {
          left: box.left,
          right: box.right,
          width: window.innerWidth,
          overflow: node.scrollWidth - node.clientWidth,
        };
      });
    expect(solvedFit.left).toBeGreaterThanOrEqual(-1);
    expect(solvedFit.right).toBeLessThanOrEqual(solvedFit.width + 1);
    expect(solvedFit.overflow).toBeLessThanOrEqual(1);
  });

  for (const size of [
    { width: 390, height: 844, photo: 110, rows: 3 },
    { width: 950, height: 1500, photo: 240, rows: 1 },
    { width: 1500, height: 940, photo: 240, rows: 1 },
  ]) {
    test(`game photos are big and the panda listens at ${size.width}x${size.height}`, async ({
      page,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== 'phone',
        'custom size check runs on phone project only',
      );
      await installAudioProbe(page);
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/');
      await page
        .getByRole('navigation', { name: copy.tabs.label })
        .getByRole('button', { name: copy.tabs.sounds.label })
        .click();
      await page.locator('[data-sound-game-open]').click();
      await expect(page.locator('.guess-sound__rex')).toBeInViewport({
        ratio: 1,
      });
      const photos = await page
        .locator('.guess-choice__media')
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect();
            return { width: box.width, top: Math.round(box.top) };
          }),
        );
      expect(new Set(photos.map((photo) => photo.top)).size).toBe(size.rows);
      for (const photo of photos) {
        expect(photo.width).toBeGreaterThanOrEqual(size.photo);
      }
    });
  }

  for (const size of [
    { width: 390, height: 844 },
    { width: 950, height: 1500 },
    { width: 1200, height: 640 },
  ]) {
    test(`game keeps all answers and next in view at ${size.width}x${size.height} and Back closes only the game`, async ({
      page,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== 'phone',
        'custom size check runs on phone project only',
      );
      await installAudioProbe(page);
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/');
      await page
        .getByRole('navigation', { name: copy.tabs.label })
        .getByRole('button', { name: copy.tabs.sounds.label })
        .click();
      await expect(page.locator('[data-sound-game-open]')).toBeVisible();
      await page.locator('[data-sound-game-open]').click();
      const game = page.locator('[data-guess-sound]');
      await expect(game).toBeVisible();
      // The round sits centered in the tall brown page, never stuck at the top
      // with one huge empty lower area.
      const balance = await page.evaluate(() => {
        const body = document
          .querySelector('.guess-page__panel > .modal__body')!
          .getBoundingClientRect();
        const head = document
          .querySelector('.guess-sound__head')!
          .getBoundingClientRect();
        const round = document
          .querySelector('.guess-sound__round')!
          .getBoundingClientRect();
        return {
          above: head.top - body.top,
          below: body.bottom - round.bottom,
        };
      });
      expect(balance.above).toBeGreaterThan(0);
      expect(Math.abs(balance.above - balance.below)).toBeLessThanOrEqual(32);
      const choices = page.locator('[data-guess-choice]');
      await expect(choices).toHaveCount(3);
      for (let index = 0; index < 3; index += 1) {
        await expect(choices.nth(index)).toBeInViewport();
      }
      const plays = await labAudio(page);
      const answerId = soundIdFromSrc(plays.plays[plays.plays.length - 1])!;
      const choiceIds = await choices.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-guess-choice') ?? ''),
      );
      const wrongId = choiceIds.find((id) => id !== answerId)!;
      await page.locator(`[data-guess-choice="${wrongId}"]`).click();
      await expect(page.locator('[data-guess-wrong]')).toBeInViewport();
      await page.locator(`[data-guess-choice="${answerId}"]`).click();
      await expect(page.locator('[data-guess-correct]')).toBeVisible();
      await expect(page.locator('[data-guess-next]')).toBeInViewport();
      for (let index = 0; index < 3; index += 1) {
        await expect(choices.nth(index)).toBeInViewport();
      }
      await page.goBack();
      await expect(game).toBeHidden();
      await expect(page.locator('[data-sound-lab]')).toBeVisible();
    });
  }
});
