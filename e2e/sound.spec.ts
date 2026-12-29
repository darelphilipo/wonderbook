import { readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { STARTER_ARTICLES, todaysDiscovery } from '../src/content/explore';
import { SOUND_IDS } from '../src/platform/sound';
import {
  copy,
  pickShelf,
  reloadSettled,
  seedKidMode,
  soundButton,
  openAllStories,
  searchBox,
  searchFor,
} from './helpers';

type SoundProbe = {
  __soundPlays: string[];
  __soundErrors: string[];
};

type ReadProbe = {
  __soundKeyReads: number;
};

type EventProbe = {
  __soundEvents: string[];
};

type QuietProbe = {
  __quietPlays: Array<{ file: string; volume: number }>;
};

const article = STARTER_ARTICLES[0];

/** Keep a fake voice busy forever so Read Aloud stays in its playing state. */
async function installFakeSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    class FakeUtterance {
      text = '';
      lang = '';
      rate = 1;
      pitch = 1;
      volume = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
    }
    const voices = [
      {
        voiceURI: 'fake-en',
        name: 'Fake English',
        lang: 'en-US',
        localService: true,
        default: true,
      },
    ];
    const synth = {
      getVoices: () => voices,
      speak: () => undefined,
      cancel: () => undefined,
      pause: () => undefined,
      resume: () => undefined,
      onvoiceschanged: null,
    };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: FakeUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: synth,
    });
  });
}

async function installEventProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const probe = window as unknown as EventProbe;
    probe.__soundEvents = [];
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      probe.__soundEvents.push(`play:${this.src.split('/').pop()}`);
      return originalPlay.call(this);
    };
    const originalPause = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.pause = function () {
      probe.__soundEvents.push(`pause:${this.src.split('/').pop()}`);
      return originalPause.call(this);
    };
  });
}

async function soundEvents(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as EventProbe).__soundEvents,
  );
}

async function playCount(page: Page, file: string): Promise<number> {
  return (await soundEvents(page)).filter(
    (event) => event === `play:${file}`,
  ).length;
}

async function stoppedAfterPlay(page: Page, file: string): Promise<boolean> {
  const list = await soundEvents(page);
  const lastPlay = list.lastIndexOf(`play:${file}`);
  return lastPlay >= 0 && list.slice(lastPlay + 1).includes(`pause:${file}`);
}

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
    const mute = soundButton(page);
    await expect(mute).toHaveAttribute('data-sound-state', 'on');
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await expect(mute).toHaveAttribute('aria-label', copy.sound.label);

    // Favorite on/off uses two distinct clips (the card lives on All stories).
    await openAllStories(page);
    const favorite = page.locator(
      `[data-favorite-toggle="${article.id}"]`,
    );
    await favorite.click();
    await hasPlayed('/media/sfx/favorite-on.mp3');
    await pauseBetweenTaps();
    await favorite.click();
    await hasPlayed('/media/sfx/favorite-off.mp3');
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);

    // Rex pops in on an empty search and plays the quiet rex-pop earcon.
    await pauseBetweenTaps();
    // Opening search makes a tap sound of its own, so wait before typing too.
    await searchBox(page);
    await pauseBetweenTaps();
    await searchFor(page, 'zzzz');
    await expect(
      page.locator('[data-shelf-empty] [data-rex-pose="magnifying"]'),
    ).toBeVisible();
    await hasPlayed('/media/sfx/rex-pop.mp3');
    await pauseBetweenTaps();
    await page.getByRole('button', { name: copy.explore.clearSearch }).click();
    await expect(page.locator('[data-shelf-empty]')).toHaveCount(0);
    await page.locator('[data-search-back]').click();
    await expect(page.locator('[data-search-page]')).toHaveCount(0);

    // Opening a story and the discovery story uses their own earcons.
    await pauseBetweenTaps();
    await openAllStories(page);
    // Two sounds within 60ms count as one, so wait like a real finger does.
    await pauseBetweenTaps();
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await hasPlayed('/media/sfx/story-open.mp3');
    await page.goBack();
    await expect(reader).toBeHidden();
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);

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
    await openAllStories(page);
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

    await openAllStories(page);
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

    const mute = soundButton(page);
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
    await openAllStories(page);
    const favorite = page.locator(`[data-favorite-toggle="${article.id}"]`);
    await favorite.click();
    await page.waitForTimeout(90);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);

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
    await openAllStories(page);
    await favorite.click();

    expect(await readCount()).toBe(readsAtBoot);
  });

  test('the three tap clips take turns in order', async ({ page }) => {
    await page.addInitScript(() => {
      const probe = window as unknown as SoundProbe;
      probe.__soundPlays = [];
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__soundPlays.push(this.src);
        return originalPlay.call(this);
      };
    });
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as SoundProbe).__soundPlays.length = 0;
    });

    // Picking a shelf and stepping Back each play a tap; four taps wrap
    // back around.
    const allChip = page.locator('[data-category="all"]');
    for (let index = 0; index < 2; index += 1) {
      await allChip.click();
      await expect(page.locator('[data-shelf-page]')).toBeVisible();
      await page.waitForTimeout(90);
      await page.locator('[data-shelf-back]').click();
      await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
      await page.waitForTimeout(90);
    }
    const played = await page.evaluate(() =>
      (window as unknown as SoundProbe).__soundPlays.map((src) =>
        src.split('/').pop(),
      ),
    );
    expect(played).toEqual(['tap.mp3', 'tap-2.mp3', 'tap-3.mp3', 'tap.mp3']);
  });

  test('a badge and a level each play their own win sound once, and mute or leaving stops them', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const probe = window as unknown as EventProbe;
      probe.__soundEvents = [];
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__soundEvents.push(`play:${this.src.split('/').pop()}`);
        return originalPlay.call(this);
      };
      const originalPause = HTMLMediaElement.prototype.pause;
      HTMLMediaElement.prototype.pause = function () {
        probe.__soundEvents.push(`pause:${this.src.split('/').pop()}`);
        return originalPause.call(this);
      };
    });
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [article.id]);
    await page.goto('/');

    const events = () =>
      page.evaluate(() => (window as unknown as EventProbe).__soundEvents);
    const playCount = async (file: string) =>
      (await events()).filter((event) => event === `play:${file}`).length;
    const stoppedAfterPlay = async (file: string) => {
      const list = await events();
      const lastPlay = list.lastIndexOf(`play:${file}`);
      return (
        lastPlay >= 0 && list.slice(lastPlay + 1).includes(`pause:${file}`)
      );
    };

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await expect.poll(() => playCount('badge.mp3')).toBe(1);

    // Turning sound off stops a playing win tune right away.
    await soundButton(page).click();
    await expect(soundButton(page)).toHaveAttribute(
      'data-sound-state',
      'muted',
    );
    await expect.poll(() => stoppedAfterPlay('badge.mp3')).toBe(true);
    await soundButton(page).click();
    await expect(soundButton(page)).toHaveAttribute('data-sound-state', 'on');

    // The Got it tap is a small sound: the badge tune never plays twice.
    await badge.locator('[data-badge-dismiss]').click();
    await expect(badge).toHaveCount(0);
    await page.waitForTimeout(120);
    expect(await playCount('badge.mp3')).toBe(1);

    // Two reads reach Level 2 and play the level-up tune once.
    await page.evaluate((ids) => {
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, STARTER_ARTICLES.slice(0, 2).map((story) => story.id));
    await page.locator('.tabbar [data-tab="notebook"]').click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    const level = page.locator('[data-level-celebration="2"]');
    await expect(level).toBeVisible();
    await expect.poll(() => playCount('level-up.mp3')).toBe(1);
    expect(await playCount('badge.mp3')).toBe(1);

    // Leaving the app stops a playing win tune too.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => stoppedAfterPlay('level-up.mp3')).toBe(true);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  });

  test('a reader Back plays the back clip once, and Android Back does too', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const probe = window as unknown as SoundProbe;
      probe.__soundPlays = [];
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__soundPlays.push(this.src);
        return originalPlay.call(this);
      };
    });
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    const backPlays = async () =>
      (
        await page.evaluate(
          () => (window as unknown as SoundProbe).__soundPlays,
        )
      ).filter((src) => src.endsWith('/media/sfx/back.mp3')).length;

    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await page.waitForTimeout(90);
    await page.locator('[data-reader-back]').click();
    await expect(reader).toBeHidden();
    await expect.poll(backPlays).toBe(1);
    await page.waitForTimeout(120);
    expect(await backPlays()).toBe(1);

    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    await expect(reader).toBeVisible();
    await page.waitForTimeout(90);
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect.poll(backPlays).toBe(2);
  });

  test('the Solar System opening clip stops on Android Back, mute, its button and a planet tap', async ({
    page,
  }) => {
    // Keep planets still so Playwright can tap Earth while it is not moving.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installEventProbe(page);
    await page.goto('/');
    await pickShelf(page, 'space');
    const entry = page.locator('[data-orrery-entry]');
    await expect(entry).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as EventProbe).__soundEvents.length = 0;
    });

    const openOrrery = async (expectedPlays: number) => {
      await page.waitForTimeout(90);
      await page.locator('[data-orrery-open]').click();
      await expect(page.locator('[data-orrery]')).toBeVisible();
      await expect
        .poll(() => playCount(page, 'space-open.mp3'))
        .toBe(expectedPlays);
    };

    // Android Back closes the Solar System and stops its opening clip.
    await openOrrery(1);
    await page.goBack();
    await expect(page.locator('[data-orrery]')).toHaveCount(0);
    await expect.poll(() => stoppedAfterPlay(page, 'space-open.mp3')).toBe(
      true,
    );

    // The on-screen Back button also stops it.
    await openOrrery(2);
    await page.waitForTimeout(90);
    await page.locator('[data-orrery-back]').click();
    await expect(page.locator('[data-orrery]')).toHaveCount(0);
    await expect.poll(() => stoppedAfterPlay(page, 'space-open.mp3')).toBe(
      true,
    );

    // Muting while the Solar System is open silences its opening clip.
    await openOrrery(3);
    await soundButton(page).dispatchEvent('click');
    await expect(soundButton(page)).toHaveAttribute(
      'data-sound-state',
      'muted',
    );
    await expect.poll(() => stoppedAfterPlay(page, 'space-open.mp3')).toBe(
      true,
    );
    await soundButton(page).dispatchEvent('click');
    await expect(soundButton(page)).toHaveAttribute('data-sound-state', 'on');
    await page.waitForTimeout(90);
    await page.locator('[data-orrery-back]').click();
    await expect(page.locator('[data-orrery]')).toHaveCount(0);

    // A planet tap replaces the opening clip with the planet clip.
    await openOrrery(4);
    await page.waitForTimeout(90);
    await page.locator('[data-orrery-planet="earth"]').click();
    await expect(page.locator('[data-orrery-card="earth"]')).toBeVisible();
    await expect.poll(() => playCount(page, 'planet.mp3')).toBe(1);
    await expect.poll(() => stoppedAfterPlay(page, 'space-open.mp3')).toBe(
      true,
    );
  });

  test('a small tap stays silent and a win plays softly while the voice reads', async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await page.addInitScript(() => {
      const probe = window as unknown as QuietProbe;
      probe.__quietPlays = [];
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__quietPlays.push({
          file: this.src.split('/').pop() ?? '',
          volume: this.volume,
        });
        return originalPlay.call(this);
      };
    });
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    const readButton = reader.locator('[data-read-aloud]');
    await expect(readButton).toBeVisible();
    await page.waitForTimeout(90);
    await page.evaluate(() => {
      (window as unknown as QuietProbe).__quietPlays.length = 0;
    });

    await readButton.click();
    await expect(readButton).toHaveAttribute('data-read-aloud-state', 'playing');
    await page.locator('[data-reader-size-toggle]').click();
    await expect(reader.locator('[data-reader-size-pop]')).toBeVisible();
    await page.waitForTimeout(100);
    expect(
      await page.evaluate(
        () => (window as unknown as QuietProbe).__quietPlays,
      ),
    ).toEqual([]);

    // A win sound is still allowed, but quietly.
    await page.evaluate(async () => {
      const url = '/src/platform/sound.ts';
      const sound = (await import(/* @vite-ignore */ url)) as {
        playSound: (id: string, options?: { force?: boolean }) => void;
      };
      sound.playSound('star', { force: true });
    });
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as QuietProbe).__quietPlays,
        ),
      )
      .toEqual([{ file: 'star.mp3', volume: 0.35 }]);
  });

  test('every bundled sfx clip stays under 40 KB and the folder stays under 200 KB', () => {
    const dir = fileURLToPath(new URL('../public/media/sfx/', import.meta.url));
    const files = readdirSync(dir).filter((file) => file.endsWith('.mp3'));
    expect(files.length).toBeGreaterThan(0);
    let total = 0;
    for (const file of files) {
      const bytes = statSync(`${dir}/${file}`).size;
      expect(bytes, file).toBeGreaterThan(0);
      expect(bytes, file).toBeLessThan(40 * 1024);
      total += bytes;
    }
    expect(total, 'total sfx folder size').toBeLessThan(200 * 1024);
  });

  test('search page works with sound off and plays no clips', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const probe = window as unknown as EventProbe;
      probe.__soundEvents = [];
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__soundEvents.push(`play:${this.src.split('/').pop()}`);
        return originalPlay.call(this);
      };
    });
    await page.goto('/');
    const mute = soundButton(page);
    await mute.click();
    await expect(mute).toHaveAttribute('data-sound-state', 'muted');
    await page.evaluate(() => {
      (window as unknown as EventProbe).__soundEvents.length = 0;
    });

    await page.locator('[data-search-open]').click();
    const searchPage = page.locator('[data-search-page]');
    await expect(searchPage).toBeVisible();
    const search = await searchBox(page);
    await expect(search).toBeFocused();
    await search.fill('whale');
    const card = searchPage.locator('[data-article-card="blue-whale"]');
    await expect(card).toBeVisible();
    await card.locator('[data-article-open]').click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(searchPage).toBeVisible();
    await expect(search).toHaveValue('whale');
    await page.locator('[data-search-back]').click();
    await expect(searchPage).toHaveCount(0);
    await expect(page.locator('[data-discovery-hero]')).toBeVisible();

    expect(await soundEvents(page)).toEqual([]);
  });
});
