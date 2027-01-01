import { expect, test, type Locator, type Page } from '@playwright/test';
import { readerBody } from '../src/content/explore';
import { buildSpeech, type SpeechItem } from '../src/content/speechText';
import {
  FULL_STORIES,
  computedToken,
  copy,
  reloadSettled,
  seedKidMode,
  unlockParents,
  openParentsRow,
  tapSoundSwitch,
  openAllStories,
  openQuiz,
  closeTrophies,
} from './helpers';

type FakeVoice = {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
  default: boolean;
};

type FakeSpeechEntry = {
  text: string;
  lang: string;
  rate: number;
  voice: string | null;
};

type FakeSpeechApi = {
  log: FakeSpeechEntry[];
  cancelCount: number;
  autoMs: number;
  fail: boolean;
  finish: () => void;
};

type FakeSpeechOptions = {
  voices: FakeVoice[];
  autoMs?: number;
  fail?: boolean;
};

const OFFLINE_ENGLISH: FakeVoice = {
  voiceURI: 'fake-en',
  name: 'Fake English',
  lang: 'en-US',
  localService: true,
  default: true,
};

const OFFLINE_UK: FakeVoice = {
  voiceURI: 'fake-gb',
  name: 'Fake UK',
  lang: 'en-GB',
  localService: true,
  default: false,
};

const ONLINE_ENGLISH: FakeVoice = {
  voiceURI: 'online-en',
  name: 'Online English',
  lang: 'en-US',
  localService: false,
  default: false,
};

const LOCAL_FRENCH: FakeVoice = {
  voiceURI: 'local-fr',
  name: 'Local French',
  lang: 'fr-FR',
  localService: true,
  default: false,
};

type AudioProbe = {
  __labPlays: string[];
  __labPauses: string[];
};

async function installAudioProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const probe = window as unknown as AudioProbe;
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

async function soundPlays(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (window as unknown as AudioProbe).__labPlays.filter(
      (src) => src.includes('/media/sounds/') && src.endsWith('.ogg'),
    ),
  );
}

const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;

async function installFakeSpeech(
  page: Page,
  options: FakeSpeechOptions,
): Promise<void> {
  await page.addInitScript((opts: FakeSpeechOptions) => {
    type Api = {
      log: FakeSpeechEntry[];
      cancelCount: number;
      autoMs: number;
      fail: boolean;
      finish: () => void;
    };
    class FakeUtterance {
      text = '';
      lang = '';
      rate = 1;
      pitch = 1;
      volume = 1;
      voice: FakeVoice | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
    }
    let current: FakeUtterance | null = null;
    let timer: number | null = null;
    const api: Api = {
      log: [],
      cancelCount: 0,
      autoMs: opts.autoMs ?? 0,
      fail: opts.fail === true,
      finish: () => {
        const utterance = current;
        if (!utterance) return;
        current = null;
        if (timer !== null) {
          window.clearTimeout(timer);
          timer = null;
        }
        utterance.onend?.();
      },
    };
    const synth = {
      getVoices: () => opts.voices,
      speak: (utterance: FakeUtterance) => {
        api.log.push({
          text: utterance.text,
          lang: utterance.lang,
          rate: utterance.rate,
          voice: utterance.voice?.voiceURI ?? null,
        });
        current = utterance;
        if (api.fail) {
          timer = window.setTimeout(() => {
            if (current !== utterance) return;
            current = null;
            timer = null;
            utterance.onerror?.({ error: 'synthesis-failed' });
          }, 5);
          return;
        }
        if (api.autoMs > 0) {
          timer = window.setTimeout(() => {
            if (current !== utterance) return;
            current = null;
            timer = null;
            utterance.onend?.();
          }, api.autoMs);
        }
      },
      cancel: () => {
        api.cancelCount += 1;
        if (timer !== null) {
          window.clearTimeout(timer);
          timer = null;
        }
        current = null;
      },
      pause: () => undefined,
      resume: () => undefined,
      onvoiceschanged: null,
    };
    api.finish = () => {
      const utterance = current;
      if (!utterance) return;
      current = null;
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      utterance.onend?.();
    };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: FakeUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: synth,
    });
    Object.defineProperty(window, '__fakeSpeech', {
      configurable: true,
      value: api,
    });
  }, options);
}

function fake(page: Page) {
  return {
    log: () =>
      page.evaluate(
        () =>
          (window as unknown as { __fakeSpeech: FakeSpeechApi }).__fakeSpeech
            .log,
      ),
    cancelCount: () =>
      page.evaluate(
        () =>
          (window as unknown as { __fakeSpeech: FakeSpeechApi }).__fakeSpeech
            .cancelCount,
      ),
    finish: () =>
      page.evaluate(
        () =>
          (window as unknown as { __fakeSpeech: FakeSpeechApi }).__fakeSpeech.finish(),
      ),
  };
}

function expectedSpeech(
  article: typeof whale,
  level: 'explorer' | 'scholar',
): SpeechItem[] {
  const headings = (article.chunk_headings ?? [])
    .map((heading) => heading.trim())
    .filter(Boolean);
  const body = readerBody(article, level);
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const sections =
    headings.length > 0 && paragraphs.length > 0
      ? paragraphs.map((text, index) => ({
          heading: headings[index] ?? '',
          text,
        }))
      : [{ text: body }];
  return buildSpeech(article.title, sections);
}

async function seedPreferences(
  page: Page,
  preferences: { readingLevel: 'explorer' | 'scholar'; textSize?: string },
): Promise<void> {
  await page.addInitScript((next) => {
    window.localStorage.setItem(
      'wonderbook.preferences.v1',
      JSON.stringify({ ...next, setupComplete: true }),
    );
  }, preferences);
}

async function openWhale(page: Page) {
  await page.goto('/');
  await openAllStories(page);
  const shelf = page.locator('[data-explore-shelf]');
  await expect(shelf).toBeVisible();
  await shelf.locator('[data-article-open="blue-whale"]').click();
  const reader = page.getByRole('dialog', { name: whale.title });
  await expect(reader).toBeVisible();
  await expect(reader.locator('[data-reader-body]')).toBeVisible();
  return { shelf, reader, story: page.locator('.overlay--page') };
}

test.describe('Read Aloud button', () => {
  test('plays, pauses and resumes from the same sentence with the right highlight', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    const button = reader.locator('[data-read-aloud]');
    const heart = reader.locator('[data-reader-favorite]');
    const items = expectedSpeech(whale, 'explorer');

    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPlay,
    );
    await expect(button).toHaveAttribute('data-read-aloud-state', 'idle');
    const box = await button.boundingBox();
    const heartBox = await heart.boundingBox();
    expect(box).not.toBeNull();
    expect(heartBox).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(56);
    expect(box!.height).toBeGreaterThanOrEqual(56);
    if ((page.viewportSize()?.width ?? 0) < 900) {
      expect(box!.x + box!.width).toBeLessThanOrEqual(heartBox!.x + 1);
    } else {
      expect(heartBox!.width).toBeGreaterThanOrEqual(56);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(
        (page.viewportSize()?.width ?? 0) + 1,
      );
    }

    // No sentence spans exist while the voice is idle.
    await expect(reader.locator('[data-reader-sentence]')).toHaveCount(0);
    const firstChunk = reader.locator('.reader__chunk-text').first();
    const originalChunk = await firstChunk.evaluate((node) => node.textContent);

    await button.click();
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPause,
    );
    await expect(reader.locator('[data-reader-sentence]').first()).toBeVisible();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    let log = await fake(page).log();
    expect(log[0].text).toBe(items[0].spoken);
    expect(log[0].voice).toBe('fake-en');
    expect(log[0].rate).toBe(0.85);

    const active = reader.locator('[data-reader-sentence-active="true"]');
    await expect(active).toHaveText(whale.title);
    expect(await firstChunk.evaluate((node) => node.textContent)).toBe(
      originalChunk,
    );
    const activeStyle = await active.evaluate((node) => {
      const style = getComputedStyle(node);
      return { color: style.color, background: style.backgroundColor };
    });
    expect(activeStyle.color).toBe(
      await computedToken(page, '--ink-primary'),
    );
    expect(activeStyle.background).not.toBe('rgba(0, 0, 0, 0)');

    // Finish the title and the first heading, then stop on the first sentence.
    await fake(page).finish();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(2);
    log = await fake(page).log();
    expect(log[1].text).toBe(items[1].spoken);
    await expect(active).toHaveText(items[1].sentence);

    await fake(page).finish();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(3);
    log = await fake(page).log();
    expect(log[2].text).toBe(items[2].spoken);
    await expect(active).toHaveText(items[2].sentence);

    await button.click();
    await expect(button).toHaveAttribute('data-read-aloud-state', 'paused');
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudResume,
    );
    await expect(active).toHaveText(items[2].sentence);
    const pausedCount = (await fake(page).log()).length;
    await page.waitForTimeout(60);
    expect((await fake(page).log()).length).toBe(pausedCount);

    await button.click();
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPause,
    );
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(pausedCount + 1);
    log = await fake(page).log();
    expect(log[pausedCount].text).toBe(items[2].spoken);
    await expect(active).toHaveText(items[2].sentence);

    // The bar keeps the same layout while playing and paused.
    const afterBox = await button.boundingBox();
    const afterHeart = await heart.boundingBox();
    expect(Math.abs(afterBox!.x - box!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(afterHeart!.x - heartBox!.x)).toBeLessThanOrEqual(1);
  });

  test('reads the title, headings and text at the level on screen', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedPreferences(page, { readingLevel: 'scholar' });
    const { reader } = await openWhale(page);
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    const items = expectedSpeech(whale, 'scholar');
    const explorerItems = expectedSpeech(whale, 'explorer');
    expect(items[2].spoken).not.toBe(explorerItems[2].spoken);

    const button = reader.locator('[data-read-aloud]');
    await button.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    await fake(page).finish();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(2);
    await fake(page).finish();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(3);
    const log = await fake(page).log();
    expect(log[0].text).toBe(items[0].spoken);
    expect(log[0].rate).toBe(1);
    expect(log[1].text).toBe(items[1].spoken);
    expect(log[2].text).toBe(items[2].spoken);
    await expect(
      reader.locator('[data-reader-sentence-active="true"]'),
    ).toHaveText(items[2].sentence);
  });

  test('shows no button when there is no offline English voice', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [] });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    await expect(reader.locator('[data-reader-favorite]')).toBeVisible();
    await expect(reader.locator('[data-read-aloud]')).toHaveCount(0);
  });

  test('shows the button when the voice list arrives late', async ({ page }) => {
    await installFakeSpeech(page, {
      voices: [
        {
          voiceURI: 'late-en',
          name: 'Late English',
          lang: 'en-US',
          localService: true,
          default: true,
        },
      ],
    });
    // Chrome gives an empty list first and fills it a moment later.
    await page.addInitScript(() => {
      const synth = window.speechSynthesis;
      const voices = synth.getVoices();
      let firstAsk: number | null = null;
      synth.getVoices = () => {
        firstAsk ??= performance.now();
        return performance.now() - firstAsk > 700 ? voices : [];
      };
    });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    await expect(reader.locator('[data-read-aloud]')).toBeVisible();
  });

  test('shows no button when voices are not offline English', async ({
    page,
  }) => {
    await installFakeSpeech(page, {
      voices: [
        {
          voiceURI: 'online-en',
          name: 'Online English',
          lang: 'en-US',
          localService: false,
          default: false,
        },
        {
          voiceURI: 'local-fr',
          name: 'Local French',
          lang: 'fr-FR',
          localService: true,
          default: false,
        },
      ],
    });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    await expect(reader.locator('[data-reader-favorite]')).toBeVisible();
    await expect(reader.locator('[data-read-aloud]')).toHaveCount(0);
  });

  test('stops on another story, and Back stops the voice and closes only one level', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    const { shelf, story } = await openWhale(page);
    const button = story.locator('[data-read-aloud]');

    await button.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    const cancelBeforeHop = await fake(page).cancelCount();
    const nextCard = story.locator('[data-reader-next-story]').first();
    const nextTitle = await nextCard.locator('.shelf-card__title').innerText();
    await nextCard.click();
    await expect(story.locator('#article-reader-title')).toHaveText(nextTitle);
    await expect(story.locator('[data-reader-body]')).toBeVisible();
    await expect(button).toHaveAttribute('data-read-aloud-state', 'idle');
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPlay,
    );
    await expect(story.locator('[data-reader-sentence]')).toHaveCount(0);
    expect(await fake(page).cancelCount()).toBeGreaterThan(cancelBeforeHop);
    expect((await fake(page).log()).length).toBe(1);

    await button.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(2);
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');
    const cancelBeforeBack = await fake(page).cancelCount();
    await page.goBack();
    await expect(story).toBeVisible();
    await expect(story.locator('#article-reader-title')).toHaveText(
      whale.title,
    );
    await expect(button).toHaveAttribute('data-read-aloud-state', 'idle');
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPlay,
    );
    await expect(story.locator('[data-reader-sentence]')).toHaveCount(0);
    expect(await fake(page).cancelCount()).toBeGreaterThan(cancelBeforeBack);
    await page.waitForTimeout(60);
    expect((await fake(page).log()).length).toBe(2);

    await page.goBack();
    await expect(story).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('a tab tap closes the story and stops the voice', async ({
    page,
  }, testInfo) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    const { shelf, story } = await openWhale(page);
    const button = story.locator('[data-read-aloud]');
    const phone = testInfo.project.name === 'phone';

    await button.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');
    const cancelBefore = await fake(page).cancelCount();

    await expect(page.locator('.story-bar')).toBeVisible();
    if (phone) {
      // The bottom story bar takes the tab bar's place; Back brings tabs back.
      await expect(page.locator('.tabbar')).toBeHidden();
      await page.goBack();
    } else {
      // Tapping the active Explore tab closes the open story.
      await page.locator('.tabbar [data-tab="explore"]').click();
    }
    await expect(story).toBeHidden();
    await expect(shelf).toBeVisible();
    expect(await fake(page).cancelCount()).toBeGreaterThan(cancelBefore);
    await page.waitForTimeout(60);
    expect((await fake(page).log()).length).toBe(1);
    if (phone) await expect(page.locator('.tabbar')).toBeVisible();

    // Reopening the same story starts from a quiet speaker, never mid-voice.
    await openAllStories(page);
    await shelf.locator('[data-article-open="blue-whale"]').click();
    await expect(story).toBeVisible();
    const reopened = story.locator('[data-read-aloud]');
    await expect(reopened).toHaveAttribute('data-read-aloud-state', 'idle');
    await expect(reopened).toHaveAttribute('aria-label', copy.explore.readAloudPlay);
    await expect(story.locator('[data-reader-sentence]')).toHaveCount(0);
    await reopened.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(2);
    await expect(reopened).toHaveAttribute('data-read-aloud-state', 'playing');
  });

  test('stops when the reading level changes', async ({ page }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    const button = reader.locator('[data-read-aloud]');

    await reader.locator('[data-read-it]').click();
    const firstStory = page.locator('[data-badge-celebration="first-story"]');
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await expect(reader.locator('[data-try-scholar]')).toBeVisible();

    await button.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    const cancelBefore = await fake(page).cancelCount();
    await reader.locator('[data-try-scholar]').click();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(button).toHaveAttribute('data-read-aloud-state', 'idle');
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPlay,
    );
    await expect(reader.locator('[data-reader-sentence]')).toHaveCount(0);
    expect(await fake(page).cancelCount()).toBeGreaterThan(cancelBefore);
    await page.waitForTimeout(60);
    expect((await fake(page).log()).length).toBe(1);
  });

  test('sound off looks faded, shows the sound line and stops the voice', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    const button = reader.locator('[data-read-aloud]');

    await button.click();
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    if (test.info().project.name === 'phone') {
      // Phones have no switch over a story, so the kid leaves it first.
      await page.goBack();
      await expect(reader).toBeHidden();
      await tapSoundSwitch(page, 'muted');
      await openAllStories(page);
      await page.locator('[data-article-open="blue-whale"]').first().click();
      await expect(reader.locator('[data-reader-body]')).toBeVisible();
    } else {
      await tapSoundSwitch(page, 'muted');
    }
    await expect(button).toHaveAttribute('data-muted', 'true');
    await expect(button).toHaveAttribute('data-read-aloud-state', 'idle');
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPlay,
    );
    await expect(reader.locator('[data-reader-sentence]')).toHaveCount(0);
    const opacity = await button.evaluate((node) =>
      Number(getComputedStyle(node).opacity),
    );
    expect(opacity).toBeLessThan(1);
    expect(opacity).toBeGreaterThanOrEqual(0.35);

    const stoppedLog = (await fake(page).log()).length;
    await button.click();
    const notice = reader.locator('[data-read-aloud-notice="sound-off"]');
    await expect(notice).toHaveText(copy.explore.readAloudSoundOff);
    await page.waitForTimeout(60);
    expect((await fake(page).log()).length).toBe(stoppedLog);

    // The hint has its own button, so nobody has to go looking for the switch.
    const turnOn = reader.locator('[data-turn-sound-on]');
    expect((await turnOn.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    await turnOn.click();
    await expect(page.locator('html')).toHaveAttribute('data-sound', 'on');
    await expect(notice).toHaveCount(0);
    await expect(button).not.toHaveAttribute('data-muted', 'true');
    await button.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(stoppedLog + 1);
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');
  });

  for (const size of [
    { width: 390, height: 844, xlarge: false },
    { width: 360, height: 740, xlarge: true },
  ]) {
    test(`T-NEW13b: all four story bar buttons fit at ${size.width}x${size.height}${size.xlarge ? ' with Extra large text' : ''}`, async ({
      page,
    }) => {
      test.skip(
        test.info().project.name !== 'phone',
        'sets its own size, so once is enough',
      );
      await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
      await seedPreferences(page, {
        readingLevel: 'explorer',
        ...(size.xlarge ? { textSize: 'xlarge' } : {}),
      });
      await page.setViewportSize({ width: size.width, height: size.height });
      const { reader } = await openWhale(page);
      if (size.xlarge) {
        await expect(page.locator('html')).toHaveAttribute(
          'data-text-size',
          'xlarge',
        );
      }
      // Finish the shorter story so Longer joins the bar too.
      await reader.locator('[data-read-it]').scrollIntoViewIfNeeded();
      await reader.locator('[data-read-it]').click();
      const firstStory = page.locator(
        '[data-badge-celebration="first-story"]',
      );
      await expect(firstStory).toBeVisible();
      await firstStory.locator('[data-badge-dismiss]').click();
      await expect(firstStory).toHaveCount(0);

      const bar = reader.locator('.story-bar');
      await expect(bar).toBeVisible();
      const assertItemsFit = async (items: Locator[]) => {
        const barBox = await bar.boundingBox();
        expect(barBox).not.toBeNull();
        const boxes = [];
        for (const item of items) {
          await expect(item).toBeVisible();
          const box = await item.boundingBox();
          expect(box).not.toBeNull();
          boxes.push(box!);
          expect(box!.width).toBeGreaterThanOrEqual(56);
          expect(box!.height).toBeGreaterThanOrEqual(56);
          expect(box!.x).toBeGreaterThanOrEqual(barBox!.x - 1);
          expect(box!.x + box!.width).toBeLessThanOrEqual(
            barBox!.x + barBox!.width + 1,
          );
          expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
          const detail = await item.evaluate((node) => {
            const label = node.querySelector('span');
            const rect = node.getBoundingClientRect();
            const labelRect = label?.getBoundingClientRect();
            return {
              scrollWidth: node.scrollWidth,
              clientWidth: node.clientWidth,
              labelInside:
                !label ||
                !labelRect ||
                (labelRect.left >= rect.left - 0.5 &&
                  labelRect.right <= rect.right + 0.5),
              fontSize: parseFloat(getComputedStyle(node).fontSize),
              color: getComputedStyle(node).color,
            };
          });
          expect(detail.scrollWidth).toBeLessThanOrEqual(
            detail.clientWidth + 1,
          );
          expect(detail.labelInside).toBe(true);
          expect(detail.fontSize).toBeGreaterThanOrEqual(14);
          if ((await item.getAttribute('data-read-aloud')) === null) {
            expect(detail.color).toBe('rgb(255, 255, 255)');
          }
        }
        for (let index = 1; index < boxes.length; index += 1) {
          expect(boxes[index - 1].x + boxes[index - 1].width).toBeLessThanOrEqual(
            boxes[index].x + 1,
          );
        }
        const overflow = await bar.evaluate((node) => ({
          scrollWidth: node.scrollWidth,
          clientWidth: node.clientWidth,
        }));
        expect(overflow.scrollWidth).toBeLessThanOrEqual(
          overflow.clientWidth + 1,
        );
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(size.width);
      };

      const listen = bar.locator('[data-read-aloud]');
      const card = bar.locator('[data-make-fact-card]');
      const longer = bar.locator('[data-try-scholar]');
      await assertItemsFit([
        listen,
        bar.locator('[data-reader-size-toggle]'),
        card,
        longer,
      ]);
      const buttonText = await listen.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(buttonText.scrollWidth).toBeLessThanOrEqual(
        buttonText.clientWidth + 1,
      );

      // The longest word, Shorter, also fits after tapping Longer.
      await longer.click();
      await assertItemsFit([
        listen,
        bar.locator('[data-reader-size-toggle]'),
        card,
        bar.locator('[data-read-shorter="bar"]'),
      ]);

      // The top bar keeps only Back and the heart.
      const topBar = reader.locator('.reader__bar');
      await expect(topBar.locator('[data-reader-back]')).toBeVisible();
      await expect(topBar.locator('[data-reader-favorite]')).toBeVisible();
      await expect(topBar.locator('[data-read-aloud]')).toHaveCount(0);
      await expect(topBar.locator('[data-reader-size-toggle]')).toHaveCount(0);
    });
  }

  test('finishing the voice shows Now you read it! once and never marks the story read', async ({
    page,
  }) => {
    await installFakeSpeech(page, {
      voices: [OFFLINE_ENGLISH],
      autoMs: 20,
    });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    const button = reader.locator('[data-read-aloud]');
    const end = reader.locator('[data-read-aloud-end]');
    const items = expectedSpeech(whale, 'explorer');

    await button.click();
    await expect(end).toBeVisible({ timeout: 15_000 });
    await expect(end).toHaveText(
      new RegExp(
        `${copy.explore.readAloudFinished}.*${copy.explore.readAloudGoTop}`,
      ),
    );
    await expect(reader.locator('[data-read-aloud-top]')).toHaveText(
      copy.explore.readAloudGoTop,
    );
    await expect(end).toHaveCount(1);
    expect((await fake(page).log()).length).toBe(items.length);
    const readIds = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.read.v1') ?? '[]'),
    );
    expect(readIds).not.toContain('blue-whale');
    await expect(reader.locator('[data-read-it]')).toBeVisible();
    await expect(reader.locator('[data-read-it-done]')).toHaveCount(0);

    const bodyBox = await reader.locator('[data-reader-body]').boundingBox();
    const endBox = await end.boundingBox();
    const factsBox = await reader.locator('[data-reader-facts]').boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(endBox).not.toBeNull();
    expect(factsBox).not.toBeNull();
    expect(endBox!.y).toBeGreaterThanOrEqual(
      bodyBox!.y + bodyBox!.height - 1,
    );
    expect(factsBox!.y).toBeGreaterThanOrEqual(
      endBox!.y + endBox!.height - 1,
    );

    // Starting the voice again hides the end card at once.
    await expect(button).toHaveAttribute('data-read-aloud-state', 'idle');
    await button.click();
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');
    await expect(end).toHaveCount(0);

    // Finish again, then Go to the top hides the card and jumps up.
    await expect(end).toBeVisible({ timeout: 15_000 });
    const bodyScroll = reader.locator('[data-modal-body]');
    await bodyScroll.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await reader.locator('[data-read-aloud-top]').click();
    await expect(end).toHaveCount(0);
    await expect
      .poll(() => bodyScroll.evaluate((node) => node.scrollTop))
      .toBe(0);
  });

  test('shows the failure line and returns to the speaker icon', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH], fail: true });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    const button = reader.locator('[data-read-aloud]');
    await button.click();
    const notice = reader.locator('[data-read-aloud-notice="failed"]');
    await expect(notice).toHaveText(copy.explore.readAloudFailed);
    await expect(button).toHaveAttribute('data-read-aloud-state', 'idle');
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPlay,
    );
    await expect(reader.locator('[data-reader-sentence]')).toHaveCount(0);
    await expect(reader.locator('[data-read-aloud-end]')).toHaveCount(0);
  });

  test('a photo keeps the voice playing, while the quiz and a fact card stop it', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    const { story } = await openWhale(page);
    const button = story.locator('[data-read-aloud]');

    await button.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    await story.locator('[data-reader-photo-open]').click();
    const lightbox = page.locator('[data-photo-lightbox]');
    await expect(lightbox).toBeVisible();
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');
    await page.goBack();
    await expect(lightbox).toHaveCount(0);
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');

    const quiz = await openQuiz(page);
    await expect(button).toHaveAttribute('data-read-aloud-state', 'idle');
    await expect(
      story.locator('[data-reader-sentence-active="true"]'),
    ).toHaveCount(0);
    await quiz.locator('[data-quiz-choice]').first().click();
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(story).toBeVisible();

    await button.click();
    await expect(button).toHaveAttribute('data-read-aloud-state', 'playing');

    const cancelBefore = await fake(page).cancelCount();
    await story.locator('[data-make-fact-card]').click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();
    await expect(button).toHaveAttribute('data-read-aloud-state', 'idle');
    await expect(button).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPlay,
    );
    await expect(story.locator('[data-reader-sentence]')).toHaveCount(0);
    expect(await fake(page).cancelCount()).toBeGreaterThan(cancelBefore);
  });
});

test.describe('Read Aloud voice settings and Sound Lab names (T5b-3a-3)', () => {
  test('saves speed and voice, keeps defaults out of storage, survives reload and stops Try it on Back', async ({
    page,
  }) => {
    await installFakeSpeech(page, {
      voices: [OFFLINE_ENGLISH, OFFLINE_UK],
    });
    await seedPreferences(page, { readingLevel: 'explorer' });
    await page.goto('/');
    await unlockParents(page);
    const parents = await openParentsRow(page, 'text');
    const panel = parents.locator('[data-parents-voice]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-voice-option]')).toHaveCount(2);

    // Nothing saved yet: Explorer defaults to 0.85 and Voice 1, without a write.
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.voice.v1'),
      ),
    ).toBeNull();
    await expect(panel.locator('[data-voice-speed="0.85"]')).toHaveAttribute(
      'data-selected',
      'true',
    );
    await expect(panel.locator('[data-voice-speed="1"]')).toHaveAttribute(
      'data-selected',
      'false',
    );
    const firstVoice = panel.locator('[data-voice-option="fake-en"]');
    const secondVoice = panel.locator('[data-voice-option="fake-gb"]');
    await expect(firstVoice).toHaveAttribute('data-selected', 'true');
    await expect(firstVoice).toContainText('Voice 1');
    await expect(firstVoice).toContainText('United States');
    await expect(secondVoice).toContainText('Voice 2');
    await expect(secondVoice).toContainText('United Kingdom');

    // Save a new speed and voice from the panel.
    await panel.locator('[data-voice-speed="1"]').click();
    await secondVoice.click();
    expect(
      await page.evaluate(() =>
        JSON.parse(
          window.localStorage.getItem('wonderbook.voice.v1') ?? 'null',
        ),
      ),
    ).toEqual({ speed: 1, voiceURI: 'fake-gb' });

    // Try it reads the short line with the saved voice and speed.
    await panel.locator('[data-parents-voice-try]').click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    const tryLog = await fake(page).log();
    expect(tryLog[0]).toMatchObject({
      text: copy.parents.voiceTryText,
      rate: 1,
      voice: 'fake-gb',
    });

    // Back closes Parents' Corner and stops the preview sentence.
    const cancelBefore = await fake(page).cancelCount();
    await page.goBack();
    await expect(parents).toBeHidden();
    await page.goBack();
    await closeTrophies(page);
    await expect
      .poll(() => fake(page).cancelCount())
      .toBeGreaterThan(cancelBefore);

    // Reload: the saved choices are still selected.
    await reloadSettled(page);
    await unlockParents(page);
    const reopened = await openParentsRow(page, 'text');
    const again = reopened.locator('[data-parents-voice]');
    await expect(again.locator('[data-voice-option]')).toHaveCount(2);
    await expect(again.locator('[data-voice-speed="1"]')).toHaveAttribute(
      'data-selected',
      'true',
    );
    await expect(again.locator('[data-voice-option="fake-gb"]')).toHaveAttribute(
      'data-selected',
      'true',
    );
    await page.goBack();
    await expect(reopened).toBeHidden();
    await page.goBack();
    await closeTrophies(page);

    // A story uses the saved speed and voice after the reload.
    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    await openAllStories(page);
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-body]')).toBeVisible();
    await reader.locator('[data-read-aloud]').click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    const readerLog = await fake(page).log();
    expect(readerLog[0]).toMatchObject({
      text: expectedSpeech(whale, 'explorer')[0].spoken,
      rate: 1,
      voice: 'fake-gb',
    });
  });

  test('a saved voice that is gone falls back to the first offline voice', async ({
    page,
  }) => {
    await installFakeSpeech(page, {
      voices: [OFFLINE_ENGLISH, OFFLINE_UK],
    });
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.voice.v1',
        JSON.stringify({ speed: 0.85, voiceURI: 'gone-voice' }),
      );
    });
    await page.goto('/');
    await unlockParents(page);
    const parents = await openParentsRow(page, 'text');
    const panel = parents.locator('[data-parents-voice]');
    await expect(panel.locator('[data-voice-option]')).toHaveCount(2);
    await expect(
      panel.locator('[data-voice-option="fake-en"]'),
    ).toHaveAttribute('data-selected', 'true');
    await panel.locator('[data-parents-voice-try]').click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    const log = await fake(page).log();
    expect(log[0]).toMatchObject({ rate: 0.85, voice: 'fake-en' });
  });

  test('shows only the no-voice note when there is no offline English voice', async ({
    page,
  }) => {
    await installFakeSpeech(page, {
      voices: [ONLINE_ENGLISH, LOCAL_FRENCH],
    });
    await seedKidMode(page);
    await page.goto('/');
    await unlockParents(page);
    const parents = await openParentsRow(page, 'text');
    const panel = parents.locator('[data-parents-voice]');
    await expect(panel).toBeVisible();
    const note = panel.locator('[data-parents-voice-note]');
    await expect(note).toBeVisible();
    await expect(note).toHaveText(copy.parents.voiceNoVoice);
    await expect(panel.locator('[data-voice-speed]')).toHaveCount(0);
    await expect(panel.locator('[data-voice-option]')).toHaveCount(0);
    await expect(panel.locator('[data-parents-voice-try]')).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('wonderbook.voice.v1'),
      ),
    ).toBeNull();
  });

  test('Read Aloud panel fits at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    await installFakeSpeech(page, {
      voices: [OFFLINE_ENGLISH, OFFLINE_UK],
    });
    await seedPreferences(page, {
      readingLevel: 'explorer',
      textSize: 'xlarge',
    });
    await page.setViewportSize(
      testInfo.project.name === 'phone'
        ? { width: 360, height: 740 }
        : { width: 1024, height: 768 },
    );
    await page.goto('/');
    await unlockParents(page);
    const parents = await openParentsRow(page, 'text');
    const panel = parents.locator('[data-parents-voice]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-voice-option]')).toHaveCount(2);
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const fit = await panel.evaluate((node) => {
      const found: string[] = [];
      const panelBox = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      const padLeft = parseFloat(style.paddingLeft);
      const padRight = parseFloat(style.paddingRight);
      const selectors = [
        '.parents-voice__title',
        '.parents-voice__body',
        '.setup__legend',
        '.setup__sound-name',
        '.parents-voice__country',
        '.parents-voice__try',
      ];
      for (const selector of selectors) {
        for (const el of node.querySelectorAll<HTMLElement>(selector)) {
          const box = el.getBoundingClientRect();
          const elStyle = getComputedStyle(el);
          if (parseFloat(elStyle.fontSize) < 14) {
            found.push(`${selector} text is below 14px`);
          }
          if (
            box.left < panelBox.left + padLeft - 1 ||
            box.right > panelBox.right - padRight + 1
          ) {
            found.push(`${selector} spills outside the panel`);
          }
          if (el.scrollWidth > el.clientWidth + 1) {
            found.push(`${selector} clips sideways`);
          }
        }
      }
      for (const el of node.querySelectorAll<HTMLElement>(
        '.parents-voice__option, .parents-voice__try',
      )) {
        const box = el.getBoundingClientRect();
        if (box.width < 56 || box.height < 56) {
          found.push('a control is smaller than 56px');
        }
      }
      return {
        found,
        panelOverflow: node.scrollWidth - node.clientWidth,
        pageOverflow:
          document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(fit.found).toEqual([]);
    expect(fit.panelOverflow).toBeLessThanOrEqual(1);
    expect(fit.pageOverflow).toBeLessThanOrEqual(1);
  });

  test('no-voice note fits at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    await installFakeSpeech(page, { voices: [] });
    await seedPreferences(page, {
      readingLevel: 'explorer',
      textSize: 'xlarge',
    });
    await page.setViewportSize(
      testInfo.project.name === 'phone'
        ? { width: 360, height: 740 }
        : { width: 1024, height: 768 },
    );
    await page.goto('/');
    await unlockParents(page);
    const parents = await openParentsRow(page, 'text');
    const panel = parents.locator('[data-parents-voice]');
    const note = panel.locator('[data-parents-voice-note]');
    await expect(note).toBeVisible();
    const fit = await note.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const panelBox = node.parentElement!.getBoundingClientRect();
      return {
        fontSize: parseFloat(getComputedStyle(node).fontSize),
        leftClear: box.left >= panelBox.left - 1,
        rightClear: box.right <= panelBox.right + 1,
        overflow: node.scrollWidth - node.clientWidth,
        pageOverflow:
          document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(fit.fontSize).toBeGreaterThanOrEqual(14);
    expect(fit.leftClear).toBe(true);
    expect(fit.rightClear).toBe(true);
    expect(fit.overflow).toBeLessThanOrEqual(1);
    expect(fit.pageOverflow).toBeLessThanOrEqual(1);
  });

  test('Sound Lab says the animal name before the call and a second tap stops both', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await installAudioProbe(page);
    await seedKidMode(page);
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();

    const blueTile = page.locator('[data-sound-tile="blue-whale"]');
    await blueTile.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    let speech = await fake(page).log();
    expect(speech[0]).toMatchObject({
      text: 'Blue Whale',
      rate: 0.85,
      voice: 'fake-en',
    });
    expect(await soundPlays(page)).toEqual([]);

    // Finishing the name starts the real call.
    await fake(page).finish();
    await expect
      .poll(() => soundPlays(page))
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/blue-whale.ogg'),
        ]),
      );
    const playsAfterCall = (await soundPlays(page)).length;

    // A second tap stops the call.
    await blueTile.click();
    await expect(blueTile).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(60);
    expect((await soundPlays(page)).length).toBe(playsAfterCall);
    expect((await fake(page).log()).length).toBe(1);

    // A second tap while the name is still being said stops the voice too.
    const orcaTile = page.locator('[data-sound-tile="orca"]');
    await orcaTile.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(2);
    speech = await fake(page).log();
    expect(speech[1].text).toBe('Orca');
    expect((await soundPlays(page)).length).toBe(playsAfterCall);
    await orcaTile.click();
    await expect(orcaTile).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(120);
    expect((await soundPlays(page)).length).toBe(playsAfterCall);
  });

  test('Read myself only keeps the voice out of Sound Lab and plays the call at once', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await installAudioProbe(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          readMyselfOnly: true,
          setupComplete: true,
        }),
      );
    });
    await page.goto('/');
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    const tile = page.locator('[data-sound-tile="blue-whale"]');
    await tile.click();
    await expect
      .poll(() => soundPlays(page))
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/blue-whale.ogg'),
        ]),
      );
    expect(await fake(page).log()).toEqual([]);
    await tile.click();
    await expect(tile).toHaveAttribute('aria-pressed', 'false');
  });

  test('Sound Lab plays the call after 3 seconds when the name does not answer', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await installAudioProbe(page);
    await seedKidMode(page);
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();

    const orcaTile = page.locator('[data-sound-tile="orca"]');
    await orcaTile.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    expect(await soundPlays(page)).toEqual([]);

    await page.clock.runFor(3100);
    await expect
      .poll(() => soundPlays(page))
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/orca.ogg'),
        ]),
      );
  });

  test('Sound Lab goes quiet when the app leaves the screen', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await installAudioProbe(page);
    await seedKidMode(page);
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');
    await page.locator('[data-tab="sounds"]').click();
    const leave = (value: 'hidden' | 'visible') =>
      page.evaluate((state) => {
        Object.defineProperty(document, 'visibilityState', {
          value: state,
          configurable: true,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      }, value);

    // Home while the name is being said: the call never starts later.
    const orca = page.locator('[data-sound-tile="orca"]');
    await orca.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    await leave('hidden');
    await expect(orca).toHaveAttribute('aria-pressed', 'false');
    await page.clock.runFor(4000);
    expect(await soundPlays(page)).toEqual([]);

    // Home while the call itself plays: it stops.
    await leave('visible');
    await orca.click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(2);
    await fake(page).finish();
    await expect.poll(() => soundPlays(page)).not.toEqual([]);
    await expect(orca).toHaveAttribute('aria-pressed', 'true');
    await leave('hidden');
    await expect(orca).toHaveAttribute('aria-pressed', 'false');
  });

  test('the first Sound Lab tap is quick on a device with no voice', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [] });
    await installAudioProbe(page);
    await seedKidMode(page);
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');
    await page.locator('[data-tab="sounds"]').click();
    await page.locator('[data-sound-tile="orca"]').click();
    await page.clock.runFor(700);
    await expect.poll(() => soundPlays(page)).not.toEqual([]);

    // The voice search is still running, but the next tap does not wait again.
    await page.locator('[data-sound-tile="tiger"]').click();
    await page.clock.runFor(50);
    await expect
      .poll(() => soundPlays(page))
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/tiger.ogg'),
        ]),
      );
  });

  test('My Trophies stops a sound and a name still being said', async ({
    page,
  }, testInfo) => {
    // Only the tablet rail has the My Trophies button beside Sound Lab.
    test.skip(testInfo.project.name !== 'tablet');
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH], });
    await installAudioProbe(page);
    await seedKidMode(page);
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');
    await page.locator('[data-tab="sounds"]').click();
    const orca = page.locator('[data-sound-tile="orca"]');
    await orca.click();
    await expect.poll(async () => (await fake(page).log()).length).toBe(1);

    await page.locator('[data-trophies-trigger]').click();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await page.clock.runFor(4000);
    expect(await soundPlays(page)).toEqual([]);

    await page.goBack();
    await expect(page.locator('[data-trophies-panel]')).toHaveCount(0);
    await orca.click();
    await page.clock.runFor(4000);
    await expect.poll(() => soundPlays(page)).toHaveLength(1);
    await expect(orca).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-trophies-trigger]').click();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await expect(orca).toHaveAttribute('aria-pressed', 'false');
  });

  test('Guess the Sound never says an animal name out loud', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await installAudioProbe(page);
    await seedKidMode(page);
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await page.locator('[data-sound-game-open]').click();
    const game = page.locator('[data-guess-sound]');
    await expect(game).toBeVisible();
    await expect
      .poll(() => soundPlays(page))
      .not.toEqual([]);
    await page.locator('[data-guess-listen]').click();
    await page.waitForTimeout(120);
    expect(await fake(page).log()).toEqual([]);
  });
});

test.describe('Read Myself Only (T11)', () => {
  test('hides Read Aloud in stories, saves the choice and turns back on', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    const shelf = page.locator('[data-explore-shelf]');
    const { reader } = await openWhale(page);
    await expect(reader.locator('[data-read-aloud]')).toBeVisible();
    await expect(
      reader.locator('.reader__chunk-head .reader__read-aloud').first(),
    ).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();

    await unlockParents(page);
    const parents = await openParentsRow(page, 'text');
    const group = parents.locator('[data-parents-read-aloud]');
    await expect(group).toBeVisible();
    const on = group.locator('[data-read-aloud-option="on"]');
    const myself = group.locator('[data-read-aloud-option="myself"]');
    await expect(on).toHaveAttribute('data-selected', 'true');
    await expect(
      group.getByRole('radio', { name: copy.parents.readAloudOn, exact: true }),
    ).toBeChecked();
    for (const option of [on, myself]) {
      const box = await option.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    await myself.click();
    await expect(myself).toHaveAttribute('data-selected', 'true');
    await expect(on).toHaveAttribute('data-selected', 'false');
    await expect(
      group.getByRole('radio', {
        name: copy.parents.readMyselfOnly,
        exact: true,
      }),
    ).toBeChecked();
    const stored = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      'wonderbook.preferences.v1',
    );
    expect(JSON.parse(stored ?? '{}')).toMatchObject({
      readMyselfOnly: true,
    });

    // Back closes Parents' Corner, then the story has no Read Aloud controls.
    await page.goBack();
    await expect(parents).toBeHidden();
    await page.goBack();
    await closeTrophies(page);
    await openAllStories(page);
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const readerAgain = page.getByRole('dialog', { name: whale.title });
    await expect(readerAgain.locator('[data-reader-body]')).toBeVisible();
    await expect(readerAgain.locator('[data-read-aloud]')).toHaveCount(0);
    await expect(readerAgain.locator('.reader__read-aloud')).toHaveCount(0);
    await expect(
      readerAgain.locator('[data-reader-chunk-heading]'),
    ).toHaveCount((whale.chunk_headings ?? []).length);
    await expect(readerAgain.locator('[data-reader-favorite]')).toBeVisible();
    await page.goBack();
    await expect(readerAgain).toBeHidden();

    // The choice survives a cold start.
    await reloadSettled(page);
    await openAllStories(page);
    await page.locator('[data-explore-shelf] [data-article-open="blue-whale"]').click();
    const readerReload = page.getByRole('dialog', { name: whale.title });
    await expect(readerReload.locator('[data-reader-body]')).toBeVisible();
    await expect(readerReload.locator('.reader__read-aloud')).toHaveCount(0);
    await page.goBack();
    await expect(readerReload).toBeHidden();

    // Turning it back to Read to me brings the buttons back.
    await unlockParents(page);
    const parentsAgain = await openParentsRow(page, 'text');
    await parentsAgain.locator('[data-read-aloud-option="on"]').click();
    await expect(
      parentsAgain.locator('[data-read-aloud-option="on"]'),
    ).toHaveAttribute('data-selected', 'true');
    await page.goBack();
    await expect(parentsAgain).toBeHidden();
    await page.goBack();
    await closeTrophies(page);
    await openAllStories(page);
    await page.locator('[data-explore-shelf] [data-article-open="blue-whale"]').click();
    const readerBack = page.getByRole('dialog', { name: whale.title });
    await expect(readerBack.locator('[data-reader-body]')).toBeVisible();
    await expect(readerBack.locator('[data-read-aloud]')).toBeVisible();
    await expect(
      readerBack.locator('.reader__chunk-head .reader__read-aloud').first(),
    ).toBeVisible();
    await page.goBack();
    await expect(readerBack).toBeHidden();
  });

  test('Read Myself Only labels fit at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    await seedPreferences(page, {
      readingLevel: 'explorer',
      textSize: 'xlarge',
    });
    await page.setViewportSize(
      testInfo.project.name === 'phone'
        ? { width: 360, height: 740 }
        : { width: 1024, height: 768 },
    );
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await unlockParents(page);
    const parents = await openParentsRow(page, 'text');
    const prefs = parents.locator('[data-parents-prefs]');
    const group = prefs.locator('[data-parents-read-aloud]');
    await expect(group).toBeVisible();
    await expect(group.locator('.setup__sound')).toHaveCount(2);

    const layout = await prefs.evaluate((node) => {
      const read = node.querySelector(
        '[data-parents-read-aloud]',
      ) as HTMLElement | null;
      const sounds = node.querySelector(
        '[data-parents-sounds]',
      ) as HTMLElement | null;
      const sizes = node.querySelector('.setup__sizes') as HTMLElement | null;
      const saved = node.querySelector(
        '.parents-prefs__saved',
      ) as HTMLElement | null;
      const options = [...node.querySelectorAll('[data-read-aloud-option]')].map(
        (element) => {
          const box = element.getBoundingClientRect();
          const name = element.querySelector(
            '.setup__sound-name',
          ) as HTMLElement | null;
          return {
            width: box.width,
            height: box.height,
            left: box.left,
            right: box.right,
            text: name?.textContent ?? '',
            clipped: name ? name.scrollWidth > name.clientWidth + 1 : true,
          };
        },
      );
      if (!read || !sounds || !sizes || !saved) {
        return {
          missing: true,
          options,
          gaps: [0, 0, 0],
          pageOverflow: 0,
          viewportWidth: window.innerWidth,
        };
      }
      const readBox = read.getBoundingClientRect();
      const soundsBox = sounds.getBoundingClientRect();
      const sizesBox = sizes.getBoundingClientRect();
      const savedBox = saved.getBoundingClientRect();
      return {
        missing: false,
        options,
        gaps: [
          soundsBox.top - sizesBox.bottom,
          readBox.top - soundsBox.bottom,
          savedBox.top - readBox.bottom,
        ],
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
        viewportWidth: window.innerWidth,
      };
    });

    expect(layout.missing).toBe(false);
    expect(layout.options.map((option) => option.text)).toEqual([
      copy.parents.readAloudOn,
      copy.parents.readMyselfOnly,
    ]);
    for (const option of layout.options) {
      expect(option.width).toBeGreaterThanOrEqual(56);
      expect(option.height).toBeGreaterThanOrEqual(56);
      expect(option.left).toBeGreaterThanOrEqual(-1);
      expect(option.right).toBeLessThanOrEqual(layout.viewportWidth + 1);
      expect(option.clipped).toBe(false);
    }
    const [neighborGap, gapAbove, gapBelow] = layout.gaps;
    expect(Math.abs(gapAbove - neighborGap)).toBeLessThanOrEqual(2);
    expect(Math.abs(gapBelow - neighborGap)).toBeLessThanOrEqual(2);
    expect(layout.pageOverflow).toBeLessThanOrEqual(1);
  });
});

test.describe('Read One Section (T5b-3b)', () => {
  test('each section button reads only its own part and never shows Now you read it!', async ({
    page,
  }) => {
    await installFakeSpeech(page, {
      voices: [OFFLINE_ENGLISH],
      autoMs: 20,
    });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    const headings = (whale.chunk_headings ?? [])
      .map((heading) => heading.trim())
      .filter(Boolean);
    const items = expectedSpeech(whale, 'explorer');
    const buttons = reader.locator('.reader__chunk-head .reader__read-aloud');
    await expect(buttons).toHaveCount(headings.length);

    for (let index = 0; index < headings.length; index += 1) {
      const button = buttons.nth(index);
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute(
        'aria-label',
        `${copy.explore.readPart} ${headings[index]}`,
      );
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    const sectionZero = items.filter((item) => item.section === 0);
    const sectionOne = items.filter((item) => item.section === 1);
    expect(sectionZero.length).toBeGreaterThan(1);
    expect(sectionOne.length).toBeGreaterThan(1);

    const bar = reader.locator('[data-read-aloud]');
    await buttons.nth(0).click();
    await expect(buttons.nth(0)).toHaveAttribute(
      'data-read-aloud-state',
      'playing',
    );
    await expect(bar).toHaveAttribute('data-read-aloud-state', 'playing');
    await expect(bar).toHaveAttribute('data-read-aloud-state', 'idle', {
      timeout: 15_000,
    });

    const log = await fake(page).log();
    expect(log.map((entry) => entry.text)).toEqual(
      sectionZero.map((item) => item.spoken),
    );
    expect(
      log.some((entry) => entry.text === sectionOne[0].spoken),
    ).toBe(false);
    expect(log[0].text).not.toBe(items[0].spoken);
    await expect(reader.locator('[data-read-aloud-end]')).toHaveCount(0);
    await expect(reader.locator('[data-reader-sentence]')).toHaveCount(0);
    await expect(
      reader.locator('.reader__chunk-head .reader__read-aloud[data-read-aloud-state="idle"]'),
    ).toHaveCount(headings.length);
    const readIds = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('wonderbook.read.v1') ?? '[]'),
    );
    expect(readIds).not.toContain('blue-whale');
  });

  test('the same section button pauses and goes on, the bar pauses it too, and another section stops the first', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    const items = expectedSpeech(whale, 'explorer');
    const sectionZero = items.filter((item) => item.section === 0);
    const sectionOne = items.filter((item) => item.section === 1);
    const buttons = reader.locator('.reader__chunk-head .reader__read-aloud');
    const bar = reader.locator('[data-read-aloud]');

    await buttons.nth(0).click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    let log = await fake(page).log();
    expect(log[0].text).toBe(sectionZero[0].spoken);
    await expect(buttons.nth(0)).toHaveAttribute(
      'data-read-aloud-state',
      'playing',
    );
    await expect(bar).toHaveAttribute('data-read-aloud-state', 'playing');

    await fake(page).finish();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(2);
    log = await fake(page).log();
    expect(log[1].text).toBe(sectionZero[1].spoken);
    await expect(
      reader.locator('[data-reader-sentence-active="true"]'),
    ).toHaveText(sectionZero[1].sentence);

    // Same section button pauses, then goes on from the same sentence.
    await buttons.nth(0).click();
    await expect(buttons.nth(0)).toHaveAttribute(
      'data-read-aloud-state',
      'paused',
    );
    await expect(bar).toHaveAttribute('data-read-aloud-state', 'paused');
    await page.waitForTimeout(60);
    expect((await fake(page).log()).length).toBe(2);

    await buttons.nth(0).click();
    await expect(buttons.nth(0)).toHaveAttribute(
      'data-read-aloud-state',
      'playing',
    );
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(3);
    log = await fake(page).log();
    expect(log[2].text).toBe(sectionZero[1].spoken);

    // The bar button pauses and resumes the section too.
    await bar.click();
    await expect(bar).toHaveAttribute('data-read-aloud-state', 'paused');
    await expect(buttons.nth(0)).toHaveAttribute(
      'data-read-aloud-state',
      'paused',
    );
    await bar.click();
    await expect(bar).toHaveAttribute('data-read-aloud-state', 'playing');
    await expect(buttons.nth(0)).toHaveAttribute(
      'data-read-aloud-state',
      'playing',
    );
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(4);
    log = await fake(page).log();
    expect(log[3].text).toBe(sectionZero[1].spoken);

    // Starting another section stops the first and reads its own heading.
    const cancelBefore = await fake(page).cancelCount();
    await buttons.nth(1).click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(5);
    log = await fake(page).log();
    expect(log[4].text).toBe(sectionOne[0].spoken);
    await expect(buttons.nth(1)).toHaveAttribute(
      'data-read-aloud-state',
      'playing',
    );
    await expect(buttons.nth(1)).toHaveAttribute(
      'aria-label',
      copy.explore.readAloudPause,
    );
    await expect(buttons.nth(0)).toHaveAttribute(
      'data-read-aloud-state',
      'idle',
    );
    await expect(
      reader.locator('[data-reader-sentence-active="true"]'),
    ).toHaveText(sectionOne[0].sentence);
    expect(await fake(page).cancelCount()).toBeGreaterThan(cancelBefore);
  });

  test('Back stops a section voice and closes only one level', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    const { shelf, story } = await openWhale(page);
    const nextCard = story.locator('[data-reader-next-story]').first();
    const nextTitle = await nextCard.locator('.shelf-card__title').innerText();
    await nextCard.click();
    await expect(story.locator('#article-reader-title')).toHaveText(nextTitle);
    await expect(story.locator('[data-reader-body]')).toBeVisible();

    const sectionButton = story.locator('.reader__chunk-head .reader__read-aloud').first();
    await sectionButton.click();
    await expect(sectionButton).toHaveAttribute(
      'data-read-aloud-state',
      'playing',
    );
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBe(1);
    const cancelBefore = await fake(page).cancelCount();

    await page.goBack();
    await expect(story).toBeVisible();
    await expect(story.locator('#article-reader-title')).toHaveText(whale.title);
    await expect(story.locator('[data-read-aloud]')).toHaveAttribute(
      'data-read-aloud-state',
      'idle',
    );
    await expect(
      story.locator('.reader__chunk-head .reader__read-aloud[data-read-aloud-state="playing"]'),
    ).toHaveCount(0);
    await expect(story.locator('[data-reader-sentence]')).toHaveCount(0);
    expect(await fake(page).cancelCount()).toBeGreaterThan(cancelBefore);
    await page.waitForTimeout(60);
    expect((await fake(page).log()).length).toBe(1);

    await page.goBack();
    await expect(story).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('section buttons hide when there is no offline English voice', async ({
    page,
  }) => {
    await installFakeSpeech(page, {
      voices: [ONLINE_ENGLISH, LOCAL_FRENCH],
    });
    await seedKidMode(page);
    const { reader } = await openWhale(page);
    await expect(reader.locator('[data-reader-favorite]')).toBeVisible();
    await expect(reader.locator('[data-read-aloud]')).toHaveCount(0);
    await expect(reader.locator('.reader__chunk-head .reader__read-aloud')).toHaveCount(0);
    await expect(reader.locator('[data-reader-chunk-heading]')).toHaveCount(
      (whale.chunk_headings ?? []).length,
    );
  });

  test('sound off fades section buttons and tapping one shows the sound line', async ({
    page,
  }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedKidMode(page);
    await page.goto('/');
    await tapSoundSwitch(page, 'muted');
    const { reader } = await openWhale(page);

    const first = reader.locator('.reader__chunk-head .reader__read-aloud').first();
    await expect(first).toHaveAttribute('data-muted', 'true');
    const opacity = await first.evaluate((node) =>
      Number(getComputedStyle(node).opacity),
    );
    expect(opacity).toBeLessThan(1);
    expect(opacity).toBeGreaterThanOrEqual(0.35);

    await first.click();
    await expect(
      reader.locator('[data-read-aloud-notice="sound-off"]'),
    ).toHaveText(copy.explore.readAloudSoundOff);
    await expect(first).toHaveAttribute('data-read-aloud-state', 'idle');
    expect(await fake(page).log()).toEqual([]);
  });

  test('section headings keep their place and fit at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH] });
    await seedPreferences(page, {
      readingLevel: 'explorer',
      textSize: 'xlarge',
    });
    await page.setViewportSize(
      testInfo.project.name === 'phone'
        ? { width: 360, height: 740 }
        : { width: 1024, height: 768 },
    );
    const { reader } = await openWhale(page);
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    const headings = (whale.chunk_headings ?? [])
      .map((heading) => heading.trim())
      .filter(Boolean);
    await expect(reader.locator('.reader__chunk-head .reader__read-aloud')).toHaveCount(
      headings.length,
    );

    const layout = await reader.evaluate((node) => {
      const found: string[] = [];
      const gaps: number[] = [];
      const viewportWidth = window.innerWidth;
      const body = node.querySelector('[data-reader-body]')!;
      const bodyBox = body.getBoundingClientRect();
      const chunks = [...node.querySelectorAll('[data-reader-chunk]')];
      chunks.forEach((chunk, index) => {
        const head = chunk.querySelector('.reader__chunk-head') as HTMLElement | null;
        const heading = chunk.querySelector(
          '[data-reader-chunk-heading]',
        ) as HTMLElement | null;
        const button = chunk.querySelector('.reader__read-aloud') as HTMLElement | null;
        const text = chunk.querySelector(
          '.reader__chunk-text',
        ) as HTMLElement | null;
        if (!head || !heading || !button || !text) {
          found.push(`chunk ${index} is missing its heading row`);
          return;
        }
        const headBox = head.getBoundingClientRect();
        const headingBox = heading.getBoundingClientRect();
        const buttonBox = button.getBoundingClientRect();
        const textBox = text.getBoundingClientRect();
        if (buttonBox.width < 56 || buttonBox.height < 56) {
          found.push(`chunk ${index} button is smaller than 56px`);
        }
        if (buttonBox.left < headingBox.right - 1) {
          found.push(`chunk ${index} button overlaps the heading`);
        }
        if (
          buttonBox.right > bodyBox.right + 1 ||
          buttonBox.right > viewportWidth + 1 ||
          buttonBox.left < bodyBox.left - 1
        ) {
          found.push(`chunk ${index} button spills outside the column`);
        }
        if (headingBox.left < bodyBox.left - 1) {
          found.push(`chunk ${index} heading spills left`);
        }
        if (heading.scrollWidth > heading.clientWidth + 1) {
          found.push(`chunk ${index} heading clips sideways`);
        }
        if (headingBox.bottom > textBox.top + 1) {
          found.push(`chunk ${index} heading is not above its text`);
        }
        if (Math.abs(headingBox.left - textBox.left) > 1) {
          found.push(`chunk ${index} heading no longer lines up with text`);
        }
        if (textBox.top < headBox.bottom - 1) {
          found.push(`chunk ${index} text overlaps the heading row`);
        }
        gaps.push(textBox.top - headBox.bottom);
      });
      return {
        found,
        gaps,
        chunkCount: chunks.length,
        pageOverflow: document.documentElement.scrollWidth - viewportWidth,
        chunkOverflow: chunks.map(
          (chunk) => chunk.scrollWidth - chunk.clientWidth,
        ),
      };
    });
    expect(layout.found).toEqual([]);
    expect(layout.chunkCount).toBe(headings.length);
    expect(layout.pageOverflow).toBeLessThanOrEqual(1);
    expect(layout.chunkOverflow.every((n) => n <= 1)).toBe(true);
    expect(layout.gaps.length).toBe(headings.length);
    expect(layout.gaps.every((gap) => Math.abs(gap - 6) <= 2)).toBe(true);
  });

  test('a new level page stops the voice', async ({ page }) => {
    await installFakeSpeech(page, { voices: [OFFLINE_ENGLISH], autoMs: 300 });
    await seedKidMode(page);
    const other = FULL_STORIES.find((article) => article.id !== whale.id)!.id;
    await page.addInitScript((id) => {
      if (localStorage.getItem('wonderbook.level.v1')) return;
      localStorage.setItem('wonderbook.read.v1', JSON.stringify([id]));
      localStorage.setItem(
        'wonderbook.level.v1',
        JSON.stringify({ version: 2, highest: 1, celebrated: 1 }),
      );
      localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({ version: 1, earned: {}, celebrated: ['first-story'] }),
      );
    }, other);
    await page.goto('/');
    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    await page.locator('[data-story-bar] [data-read-aloud]').click();
    await expect
      .poll(async () => (await fake(page).log()).length)
      .toBeGreaterThan(0);

    await page.locator('[data-read-it]').click();
    await expect(page.locator('[data-level-celebration="2"]')).toBeVisible();
    const spoken = (await fake(page).log()).length;
    await page.waitForTimeout(1200);
    expect((await fake(page).log()).length).toBe(spoken);
  });
});
