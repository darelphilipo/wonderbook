import { expect, test } from '@playwright/test';
import { STARTER_ARTICLES, todaysDiscovery } from '../src/content/explore';
import { SOUND_IDS } from '../src/platform/sound';
import { copy, reloadSettled, seedKidMode } from './helpers';

type SoundProbe = {
  __soundPlays: string[];
  __soundErrors: string[];
};

type ReadProbe = {
  __soundKeyReads: number;
};

const article = STARTER_ARTICLES[0];

test.describe('WonderBook bundled earcons', () => {
  // Rex only plays its rex-pop earcon when motion is allowed.
  test.use({ reducedMotion: 'no-preference' });

  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('preloads clips, plays matched earcons, respects mute, and logs zero audio errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];

    await page.addInitScript(() => {
      const probe = window as unknown as SoundProbe;
      probe.__soundPlays = [];
      probe.__soundErrors = [];

      const NativeAudio = window.Audio;
      const TrackedAudio = function (src?: string) {
        const audio = new NativeAudio(src);
        audio.addEventListener('error', () => {
          probe.__soundErrors.push(audio.src);
        });
        return audio;
      };
      TrackedAudio.prototype = NativeAudio.prototype;
      window.Audio = TrackedAudio as unknown as typeof Audio;

      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__soundPlays.push(this.src);
        return originalPlay.call(this);
      };
    });

    page.on('pageerror', (error) => pageErrors.push(error.message));

    const getProbe = () =>
      page.evaluate(() => {
        const probe = window as unknown as SoundProbe;
        return {
          plays: [...probe.__soundPlays],
          errors: [...probe.__soundErrors],
        };
      });
    const hasPlayed = async (file: string) => {
      await expect
        .poll(async () => (await getProbe()).plays)
        .toEqual(expect.arrayContaining([expect.stringContaining(file)]));
    };
    const pauseBetweenTaps = () => page.waitForTimeout(90);

    await page.goto('/');

    // Every bundled clip is present locally and arrives intact.
    const clips = await page.evaluate(async (ids) => {
      return Promise.all(
        ids.map(async (id) => {
          const response = await fetch(`./media/sfx/${id}.mp3`);
          const bytes = await response.arrayBuffer();
          return { id, ok: response.ok, size: bytes.byteLength };
        }),
      );
    }, [...SOUND_IDS]);
    for (const clip of clips) {
      expect(clip.ok, `${clip.id}.mp3 should load`).toBe(true);
      expect(clip.size, `${clip.id}.mp3 should not be empty`).toBeGreaterThan(0);
    }

    // Sound starts on and the header button reads as pressed with one label.
    const mute = page.locator('[data-sound-toggle]');
    await expect(mute).toHaveAttribute('data-sound-state', 'on');
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await expect(mute).toHaveAttribute('aria-label', copy.sound.label);

    // Favorite on/off uses two distinct clips.
    const favorite = page.locator(
      `[data-favorite-toggle="${article.id}"]`,
    );
    await favorite.click();
    await hasPlayed('/media/sfx/favorite-on.mp3');
    await pauseBetweenTaps();
    await favorite.click();
    await hasPlayed('/media/sfx/favorite-off.mp3');

    // Rex pops in on an empty search and plays the quiet rex-pop earcon.
    await pauseBetweenTaps();
    const search = page.getByRole('searchbox');
    await search.fill('zzzz');
    await expect(
      page.locator('[data-shelf-empty] [data-rex-pose="magnifying"]'),
    ).toBeVisible();
    await hasPlayed('/media/sfx/rex-pop.mp3');
    await pauseBetweenTaps();
    await page.getByRole('button', { name: copy.explore.clearSearch }).click();
    await expect(page.locator('[data-shelf-empty]')).toHaveCount(0);

    // Opening a story and the discovery story uses their own earcons.
    await pauseBetweenTaps();
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await hasPlayed('/media/sfx/story-open.mp3');
    await page.goBack();
    await expect(reader).toBeHidden();

    await pauseBetweenTaps();
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    const discovery = page.getByRole('dialog', {
      name: todaysDiscovery().title,
    });
    await expect(discovery).toBeVisible();
    await hasPlayed('/media/sfx/discovery-twinkle.mp3');
    await page.goBack();
    await expect(discovery).toBeHidden();

    // Parent gate: a wrong try is gentle, solving it unlocks with a chime.
    await pauseBetweenTaps();
    await page.getByRole('button', { name: copy.parents.open }).click();
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();
    await pauseBetweenTaps();
    const input = gate.getByRole('textbox');
    await input.fill('0');
    await gate.getByRole('button', { name: copy.parents.submit }).click();
    await expect(gate.getByRole('alert')).toBeVisible();
    await hasPlayed('/media/sfx/gentle-try-again.mp3');

    await pauseBetweenTaps();
    const question = await gate.locator('label').innerText();
    const numbers = question.match(/(\d+)\s*×\s*(\d+)/);
    expect(numbers).not.toBeNull();
    await input.fill(String(Number(numbers![1]) * Number(numbers![2])));
    await gate.getByRole('button', { name: copy.parents.submit }).click();
    await expect(gate.getByText(copy.parents.welcomeTitle)).toBeVisible();
    await hasPlayed('/media/sfx/gate-unlock.mp3');
    await gate.locator('[data-parents-back]').click();
    await expect(gate).toBeHidden();

    // Muting flips the clear header state and silences every earcon.
    await mute.click();
    await expect(mute).toHaveAttribute('data-sound-state', 'muted');
    await expect(mute).toHaveAttribute('aria-pressed', 'false');
    await expect(mute).toHaveAttribute('aria-label', copy.sound.label);
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'off');
    const playsWhileMuted = (await getProbe()).plays.length;

    await pauseBetweenTaps();
    await page.locator(`[data-article-open="${article.id}"]`).click();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();

    await pauseBetweenTaps();
    await favorite.click();
    expect((await getProbe()).plays.length).toBe(playsWhileMuted);

    // Mute survives a cold reload, still playing nothing.
    await reloadSettled(page);
    await expect(mute).toHaveAttribute('data-sound-state', 'muted');
    await expect(mute).toHaveAttribute('aria-pressed', 'false');
    await expect(mute).toHaveAttribute('aria-label', copy.sound.label);
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'off');

    await favorite.click();
    await pauseBetweenTaps();
    expect((await getProbe()).plays).toEqual([]);

    // Unmuting saves 'on' and confirms with a quiet tap.
    await mute.click();
    await expect(mute).toHaveAttribute('data-sound-state', 'on');
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await expect(mute).toHaveAttribute('aria-label', copy.sound.label);
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.sound.v1'),
      ),
    ).toBe('on');
    await hasPlayed('/media/sfx/tap.mp3');

    expect(pageErrors).toEqual([]);
    expect((await getProbe()).errors).toEqual([]);
  });

  test('keeps the mute flag in memory so taps never re-read storage', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const probe = window as unknown as ReadProbe;
      probe.__soundKeyReads = 0;

      const originalGetItem = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key: string) {
        if (key === 'wonderbook.sound.v1') probe.__soundKeyReads += 1;
        return originalGetItem.call(this, key);
      };
    });
    await seedKidMode(page);
    await page.goto('/');

    const mute = page.locator('[data-sound-toggle]');
    await expect(mute).toHaveAttribute('data-sound-state', 'on');
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');

    const readCount = () =>
      page.evaluate(
        () => (window as unknown as ReadProbe).__soundKeyReads,
      );
    const readsAtBoot = await readCount();
    // The saved choice is read once at cold start, not on every sound check.
    expect(readsAtBoot).toBeLessThanOrEqual(1);

    // A handful of real taps (favorite, story, discovery, mute) play audio.
    const favorite = page.locator(`[data-favorite-toggle="${article.id}"]`);
    await favorite.click();
    await page.waitForTimeout(90);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();

    await page.waitForTimeout(90);
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    const discovery = page.getByRole('dialog', {
      name: todaysDiscovery().title,
    });
    await expect(discovery).toBeVisible();
    await page.goBack();
    await expect(discovery).toBeHidden();

    // Muting + unmuting updates the memory cache instead of reading it back.
    await mute.click();
    await expect(mute).toHaveAttribute('data-sound-state', 'muted');
    await mute.click();
    await expect(mute).toHaveAttribute('data-sound-state', 'on');
    await page.waitForTimeout(90);
    await favorite.click();

    expect(await readCount()).toBe(readsAtBoot);
  });
});
