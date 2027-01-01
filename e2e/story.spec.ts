/* The story page: text, sizes, facts, levels and Back. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { relatedStories, todaysDiscovery } from '../src/content/explore';
import { factsWithoutSizeRepeats } from '../src/content/articleText';
import { SHELVES, shelfById } from '../src/content/shelves';
import { loadStory, peekStory, preloadStory } from '../src/content/storyLoader';
import blueWhaleStoryFile from '../public/packs/starter/stories/blue-whale.json' with { type: 'json' };
import {
  FULL_STORIES,
  PHONE,
  TABLET,
  computedToken,
  contrastRatio,
  copy,
  normalizeCssColor,
  injectStories,
  reloadSettled,
  seedKidMode,
  openAllStories,
  showAllCards,
  closeLevelPage,
  goToTrophies,
  soundButton,
  parentsButton,
  searchBox,
  searchFor,
} from './helpers';

/** Real-pixel contrast for one text element: hides text, samples its box. */
async function pixelTextContrast(page: Page, target: Locator): Promise<number> {
  await target.scrollIntoViewIfNeeded();
  const color = await target.evaluate(
    (node) => getComputedStyle(node).color,
  );
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.id = 't-new14a-hide-text';
    style.textContent = `
      *, *::before, *::after {
        color: transparent !important;
        -webkit-text-fill-color: transparent !important;
        text-shadow: none !important;
      }
    `;
    document.head.appendChild(style);
  });
  try {
    const shot = await target.screenshot({ type: 'png' });
    const stats = await sharp(shot).stats();
    const background = `rgb(${stats.channels
      .slice(0, 3)
      .map((channel) => Math.round(channel.mean))
      .join(', ')})`;
    return contrastRatio(color, background);
  } finally {
    await page.evaluate(() => {
      document.getElementById('t-new14a-hide-text')?.remove();
    });
  }
}

/** Checks a reader body against story text, with or without chunk headings. */
async function expectReaderBody(reader: Locator, text: string): Promise<void> {
  const body = reader.locator('[data-reader-body]');
  const chunkTexts = body.locator('.reader__chunk-text');
  if ((await chunkTexts.count()) > 0) {
    const paragraphs = text
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);
    await expect(chunkTexts).toHaveCount(paragraphs.length);
    for (let index = 0; index < paragraphs.length; index += 1) {
      await expect(chunkTexts.nth(index)).toHaveText(paragraphs[index]);
    }
    return;
  }
  await expect(body).toHaveText(text);
}

test.describe('WonderBook explore feature: story', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  /**
   * New stories may match a search too, so a test never counts results. It
   * checks that every story found really has a word that starts this way.
   */
  const expectOnlyRealMatches = async (
    cards: Locator,
    word: string,
    level: 'explorer' | 'scholar' = 'explorer',
  ) => {
    await expect(cards.first()).toBeVisible();
    const start = new RegExp(`\\b${word}`, 'i');
    await expect(async () => {
      const ids = await cards.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-article-card')),
      );
      expect(ids.length).toBeGreaterThan(0);
      const wrong = ids.filter((id) => {
        const story = FULL_STORIES.find((article) => article.id === id)!;
        const { body, scholarBody, ...rest } = story;
        const text = level === 'scholar' ? scholarBody : body;
        return !start.test(`${text} ${JSON.stringify(rest)}`);
      });
      expect(wrong, `stories without "${word}"`).toEqual([]);
    }).toPass({ timeout: 5_000 });
  };

  test('reader uses the grown-up level, grows type, then Back closes', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await openAllStories(page);

    const shelf = page.locator('[data-explore-shelf]');
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;

    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();

    let dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();

    // T-READER1a: the reader is a real full page, not a dimmed pop-up, with
    // no backdrop or sheet rounding and no top-right X.
    await expect(dialog).toHaveAttribute('data-modal-variant', 'page');
    const overlayChrome = await dialog.evaluate((panel) => {
      const style = getComputedStyle(panel.parentElement!);
      return {
        background: style.backgroundColor,
        backdropFilter: style.backdropFilter,
      };
    });
    expect(overlayChrome.background).toBe('rgba(0, 0, 0, 0)');
    expect(overlayChrome.backdropFilter).toBe('none');

    const viewport = page.viewportSize()!;
    const sheetBox = await dialog.boundingBox();
    expect(sheetBox).not.toBeNull();
    expect(
      await dialog.evaluate((node) => getComputedStyle(node).borderRadius),
    ).toBe('0px');
    // T-NEW21c: no header on either viewport, so the story starts at the top.
    await expect(page.locator('.app-shell > header')).toHaveCount(0);
    expect(sheetBox!.y).toBeLessThanOrEqual(1);
    expect(sheetBox!.y + sheetBox!.height).toBeGreaterThanOrEqual(
      viewport.height - 1,
    );
    if (testInfo.project.name === 'phone') {
      expect(sheetBox!.x).toBeLessThanOrEqual(1);
      expect(sheetBox!.width).toBeGreaterThanOrEqual(PHONE.width - 1);
    } else {
      // Tablet: fills the content area beside the left navigation rail.
      const railBox = (await page.locator('.tabbar').boundingBox())!;
      expect(sheetBox!.x).toBeGreaterThanOrEqual(
        railBox.x + railBox.width - 1,
      );
      expect(sheetBox!.x).toBeLessThanOrEqual(
        railBox.x + railBox.width + 1,
      );
      expect(sheetBox!.width).toBeGreaterThanOrEqual(
        TABLET.width - 148 - 1,
      );
    }
    const modalBar = dialog.locator('[data-modal-bar]');
    const modalBody = dialog.locator('[data-modal-body]');
    if (testInfo.project.name === 'phone') {
      const barChrome = await modalBar.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          background: style.backgroundColor,
          borderBottomWidth: style.borderBottomWidth,
          borderBottomStyle: style.borderBottomStyle,
        };
      });
      // Polls, because a bar redraw tints it for a moment.
      await expect(modalBar).toHaveCSS(
        'background-color',
        await computedToken(page, '--surface-card'),
      );
      expect(barChrome.borderBottomWidth).toBe('1px');
      expect(barChrome.borderBottomStyle).toBe('solid');
      const modalBarBox = await modalBar.boundingBox();
      const modalBodyBox = await modalBody.boundingBox();
      expect(modalBarBox).not.toBeNull();
      expect(modalBodyBox).not.toBeNull();
      expect(modalBarBox!.y + modalBarBox!.height).toBeLessThanOrEqual(
        modalBodyBox!.y + 1,
      );
    } else {
      // T-NEW16: the reader top bar is gone; Back and the heart sit on the photo.
      await expect(modalBar).toBeHidden();
    }

    // T-POLISH12: the reader opens on the story's whole photo in its own 3:2
    // shape (no crop), capped at 45% of the screen height and centered.
    const hero = dialog.locator('[data-reader-photo="blue-whale"]');
    await expect(hero).toBeVisible();
    const heroInfo = await hero.evaluate((node) => {
      const img = node as HTMLImageElement;
      const box = img.getBoundingClientRect();
      const frame = img.closest('.reader__hero')!.getBoundingClientRect();
      return {
        loaded: img.complete && img.naturalWidth > 0,
        src: img.currentSrc,
        width: box.width,
        height: box.height,
        x: box.x,
        center: box.x + box.width / 2,
        frameCenter: frame.x + frame.width / 2,
        frameWidth: frame.width,
        naturalRatio: img.naturalWidth / img.naturalHeight,
        shownRatio: box.width / box.height,
        fitted: getComputedStyle(img).objectFit,
        viewportHeight: window.innerHeight,
      };
    });
    expect(heroInfo.loaded).toBe(true);
    expect(heroInfo.src).toContain('media/articles/blue-whale.webp');
    if (testInfo.project.name === 'phone') {
      // T-NEW12a: the photo fills the phone width edge to edge, about 330px
      // tall, cropped around its focus point.
      expect(heroInfo.fitted).toBe('cover');
      expect(Math.abs(heroInfo.x)).toBeLessThanOrEqual(1);
      expect(heroInfo.width).toBeGreaterThanOrEqual(PHONE.width - 1);
      expect(heroInfo.height).toBeGreaterThanOrEqual(300);
      expect(heroInfo.height).toBeLessThanOrEqual(340);
    } else {
      // T-NEW16: the tall left photo crops around its focus point and fills the
      // same left pane width as Today's Discovery.
      expect(heroInfo.fitted).toBe('cover');
      expect(Math.abs(heroInfo.x - sheetBox!.x)).toBeLessThanOrEqual(1);
      expect(heroInfo.width).toBeGreaterThanOrEqual(320 - 1);
      expect(heroInfo.width).toBeLessThanOrEqual(392 + 1);
    }
    expect(Math.abs(heroInfo.center - heroInfo.frameCenter)).toBeLessThanOrEqual(
      1,
    );
    expect(heroInfo.frameWidth).toBeLessThanOrEqual(heroInfo.width + 4);

    // The reader hero describes what the photo shows for screen readers, and
    // every Starter story ships a real description instead of an empty alt.
    await expect(hero).toHaveAttribute('alt', whale.photoAlt!);
    for (const article of FULL_STORIES) {
      expect(article.photoAlt?.trim().length ?? 0).toBeGreaterThan(12);
      expect(article.photoAlt).not.toContain('—');
    }

    const heroBox = await hero.boundingBox();
    const titleBox = await dialog
      .locator('#article-reader-title')
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(heroBox!.y).toBeLessThan(titleBox!.y);

    // The top bar keeps only Back on the left and the favorite heart on the
    // right; Listen and Text sit in the dark bottom story bar.
    const phoneLayout = testInfo.project.name === 'phone';
    const bar = phoneLayout
      ? dialog.locator('.reader__bar')
      : dialog.locator('.reader__head .reader__nav');
    const storyBar = dialog.locator('.story-bar');
    await expect(bar).toBeVisible();
    await expect(storyBar).toBeVisible();
    const back = bar.locator('[data-reader-back]');
    const heart = bar.locator('[data-reader-favorite]');
    const sizeToggle = storyBar.locator('[data-reader-size-toggle]');
    await expect(back).toBeVisible();
    await expect(back).toHaveText(copy.explore.readerBack);
    await expect(heart).toBeVisible();
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await expect(bar.locator('[data-read-aloud]')).toHaveCount(0);
    await expect(bar.locator('[data-reader-size-toggle]')).toHaveCount(0);
    await expect(sizeToggle).toBeVisible();
    await expect(sizeToggle).toHaveAttribute('aria-expanded', 'false');
    // The old 3-button A-/Size/A+ bar is gone until the Aa toggle is tapped.
    await expect(dialog.locator('[data-reader-size-pop]')).toHaveCount(0);
    await expect(dialog.locator('[data-reader-font]')).toHaveCount(0);

    // One way out: Back on the left; the top-right X and bottom close are gone.
    await expect(dialog.locator('[data-overlay-close]')).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: copy.explore.readerClose }),
    ).toHaveCount(0);

    const barBox = await bar.boundingBox();
    expect(barBox).not.toBeNull();
    if (phoneLayout) {
      expect(barBox!.y).toBeLessThan(heroBox!.y);
    } else {
      expect(barBox!.y).toBeGreaterThanOrEqual(heroBox!.y - 1);
    }

    // Back and heart are 56px kid targets on one row.
    const backBox = await back.boundingBox();
    const heartBox = await heart.boundingBox();
    expect(backBox).not.toBeNull();
    expect(heartBox).not.toBeNull();
    expect(backBox!.x).toBeLessThan(heartBox!.x);
    for (const box of [backBox!, heartBox!]) {
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
      if (phoneLayout) {
        expect(box.y + box.height).toBeLessThanOrEqual(
          barBox!.y + barBox!.height + 1,
        );
      }
    }
    expect(backBox!.x + backBox!.width).toBeLessThanOrEqual(heartBox!.x + 1);
    expect(await storyBar.getAttribute('data-repaint')).toMatch(/^[ab]$/);
    expect(
      await storyBar.evaluate((node) => getComputedStyle(node).position),
    ).toBe('fixed');

    // No tool row between the hook and the story: on tablets the text starts
    // right after, and on phones the white sheet rises 32px over the head.
    const hookBox = await dialog.locator('.reader__hook').boundingBox();
    const bodyBox = await dialog.locator('[data-reader-body]').boundingBox();
    expect(hookBox).not.toBeNull();
    expect(bodyBox).not.toBeNull();
    expect(dialog.locator('.reader__tools')).toHaveCount(0);
    if (phoneLayout) {
      const headBox = await dialog.locator('.reader__head').boundingBox();
      const whiteSheetBox = await dialog.locator('.reader__sheet').boundingBox();
      expect(headBox).not.toBeNull();
      expect(whiteSheetBox).not.toBeNull();
      expect(
        Math.abs(whiteSheetBox!.y - (headBox!.y + headBox!.height - 32)),
      ).toBeLessThanOrEqual(1.5);
      expect(bodyBox!.y).toBeGreaterThan(hookBox!.y + hookBox!.height);
    } else {
      // T-NEW16: the title and hook stay in the left pane while the story
      // sits in the scrolling right pane.
      expect(bodyBox!.x).toBeGreaterThan(hookBox!.x);
      const sheetBoxRight = await dialog
        .locator('.reader__sheet')
        .boundingBox();
      expect(sheetBoxRight).not.toBeNull();
      expect(bodyBox!.y).toBeGreaterThanOrEqual(sheetBoxRight!.y - 1);
    }

    // On a 390x844 phone the title stays in the first screen and the story
    // starts below the shelf-color title block on the white sheet.
    if (testInfo.project.name === 'phone') {
      const panelBox = await dialog.boundingBox();
      expect(panelBox).not.toBeNull();
      const titleBox = await dialog
        .locator('#article-reader-title')
        .boundingBox();
      expect(titleBox).not.toBeNull();
      expect(titleBox!.y - panelBox!.y).toBeLessThan(panelBox!.height * 0.65);
      expect(bodyBox!.y).toBeLessThan(panelBox!.y + panelBox!.height);
    }

    // No per-story Explorer / Scholar row: the grown-up's level decides, so
    // the title and hook sit higher on a phone screen.
    await expect(dialog.locator('[data-reader-level]')).toHaveCount(0);
    await expect(dialog.locator('.reader__levels')).toHaveCount(0);

    // Explorer text is the default because that is the grown-up's level.
    const body = dialog.locator('[data-reader-body]');
    await expectReaderBody(dialog, whale.body);
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );

    // Compact Aa popover: one tap opens the size group with both 56px targets.
    await sizeToggle.click();
    await expect(sizeToggle).toHaveAttribute('aria-expanded', 'true');
    const pop = dialog.locator('[data-reader-size-pop]');
    await expect(pop).toBeVisible();
    await expect(
      dialog.getByRole('group', { name: copy.explore.readerTextLabel }),
    ).toBeVisible();
    const popBox = await pop.boundingBox();
    expect(popBox).not.toBeNull();
    expect(popBox!.width).toBeLessThanOrEqual(sheetBox!.width);
    await expect(dialog.locator('[data-reader-font-value]')).toHaveText(
      'Size 2 of 4',
    );
    for (const size of ['smaller', 'larger'] as const) {
      const box = await dialog
        .locator(`[data-reader-font="${size}"]`)
        .boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // Tapping outside closes only the popover, not the story.
    await dialog.locator('.reader__hook').click();
    await expect(pop).toHaveCount(0);
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await sizeToggle.focus();
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(sizeToggle).toBeFocused();

    // A+ scales the story text; A− steps it back down below the baseline.
    const fontSize = () =>
      body.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    const baseSize = await fontSize();

    await sizeToggle.click();
    await dialog.locator('[data-reader-font="larger"]').click();
    await expect(dialog.locator('[data-reader-font-value]')).toHaveText(
      'Size 3 of 4',
    );
    expect(await fontSize()).toBeGreaterThan(baseSize);

    await dialog.locator('[data-reader-font="smaller"]').click();
    await dialog.locator('[data-reader-font="smaller"]').click();
    await expect(dialog.locator('[data-reader-font-value]')).toHaveText(
      'Size 1 of 4',
    );
    expect(await fontSize()).toBeLessThan(baseSize);

    // A tap outside the popover only closes it. The next tap on the heart
    // saves the story to favorites and the card heart follows along.
    await expect(pop).toBeVisible();
    await heart.click();
    await expect(pop).toHaveCount(0);
    await expect(sizeToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'true');
    await expect(
      shelf.locator('[data-favorite-toggle="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await expect(
      shelf.locator('[data-favorite-toggle="blue-whale"]'),
    ).toHaveAttribute('aria-pressed', 'false');

    // Android / browser Back closes the reader instead of leaving the app.
    await page.goBack();
    await expect(dialog).toBeHidden();

    // The kid's text size is local-only and survives reopening, while the
    // story text still follows the grown-up's level.
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, whale.body);
    expect(
      await dialog
        .locator('[data-reader-body]')
        .evaluate((node) => parseFloat(getComputedStyle(node).fontSize)),
    ).toBeLessThan(baseSize);

    // The left Back button closes the reader the same way Android Back does.
    await dialog.locator('[data-reader-back]').click();
    await expect(dialog).toBeHidden();
    await expect(
      shelf.locator('[data-article-card="blue-whale"] [data-article-open]'),
    ).toBeFocused();

    // T-READER1a: Android/browser Back returns to the shelf at the same scroll
    // position instead of jumping to the top.
    const scrolledTo = await page.evaluate(() => {
      const first = document.querySelector<HTMLElement>('[data-article-open]');
      const firstTop = first
        ? first.getBoundingClientRect().top + window.scrollY
        : 0;
      window.scrollTo(0, Math.max(0, firstTop - 110));
      return window.scrollY;
    });
    expect(scrolledTo).toBeGreaterThan(0);
    const visibleStory = await page.evaluate(() => {
      const bottomLimit =
        window.innerHeight -
        (window.matchMedia('(min-width: 900px)').matches ? 8 : 88);
      const cards = Array.from(
        document.querySelectorAll<HTMLElement>('[data-article-open]'),
      );
      const card = cards.find((node) => {
        const box = node.getBoundingClientRect();
        return box.top >= 70 && box.bottom <= bottomLimit;
      });
      return card?.getAttribute('data-article-open') ?? null;
    });
    expect(visibleStory).not.toBeNull();
    await page.locator(`[data-article-open="${visibleStory}"]`).click();
    const reopened = page.getByRole('dialog');
    await expect(reopened).toBeVisible();
    await page.goBack();
    await expect(reopened).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolledTo);
  });

  test('Back closes only the text size panel and closing it by tap leaves no extra history step (T-FIX25)', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const openStory = async () => {
      await shelf
        .locator('[data-article-card="blue-whale"] [data-article-open]')
        .click();
      const dialog = page.getByRole('dialog', { name: whale.title });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    // Back closes only the panel, the story stays open and focus returns to Aa.
    let dialog = await openStory();
    let sizeToggle = dialog.locator('[data-reader-size-toggle]');
    let pop = dialog.locator('[data-reader-size-pop]');
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await page.goBack();
    await expect(pop).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(sizeToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(sizeToggle).toBeFocused();

    // A second Back closes the story and lands back on Explore.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();

    // Closing the panel by tapping Aa trims its history step.
    dialog = await openStory();
    sizeToggle = dialog.locator('[data-reader-size-toggle]');
    pop = dialog.locator('[data-reader-size-pop]');
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await sizeToggle.click();
    await expect(pop).toHaveCount(0);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();

    // Tapping outside the panel also leaves no extra history step behind.
    dialog = await openStory();
    sizeToggle = dialog.locator('[data-reader-size-toggle]');
    pop = dialog.locator('[data-reader-size-pop]');
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await dialog.locator('[data-reader-favorite]').click();
    await expect(pop).toHaveCount(0);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();

    // Escape closes the panel the same way, with one Back still closing the story.
    dialog = await openStory();
    sizeToggle = dialog.locator('[data-reader-size-toggle]');
    pop = dialog.locator('[data-reader-size-pop]');
    await sizeToggle.click();
    await expect(pop).toBeVisible();
    await sizeToggle.focus();
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  for (const target of [
    '[data-reader-back]',
    '[data-quiz-open]',
    '[data-make-fact-card]',
    '[data-reader-photo-open]',
  ]) {
    test(`a tap outside the text size panel only closes the panel: ${target}`, async ({
      page,
    }) => {
      await page.goto('/');
      await openAllStories(page);
      await page
        .locator('[data-article-card="blue-whale"] [data-article-open]')
        .click();
      const story = page.locator('[role="dialog"]:has([data-reader-photo])');
      const pop = story.locator('[data-reader-size-pop]');
      await story.locator(target).scrollIntoViewIfNeeded();
      await story.locator('[data-reader-size-toggle]').click();
      await expect(pop).toBeVisible();
      await story.locator(target).click();
      await expect(pop).toHaveCount(0);
      await expect(page.locator('[role="dialog"]')).toHaveCount(1);
      await expect(story).toBeVisible();

      // The next tap works as always, and each Back closes one layer.
      await story.locator(target).click();
      if (target !== '[data-reader-back]') {
        await expect(page.locator('[role="dialog"]')).toHaveCount(2);
        await page.goBack();
        await expect(page.locator('[role="dialog"]')).toHaveCount(1);
        await page.goBack();
      }
      await expect(page.locator('[role="dialog"]')).toHaveCount(0);
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    });
  }

  test('Explorer kids can try the Scholar version after finishing a story without changing their level', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const cheetah = FULL_STORIES.find(
      (article) => article.id === 'cheetah',
    )!;

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const openStory = async (id: string, title: string) => {
      await shelf
        .locator(`[data-article-card="${id}"] [data-article-open]`)
        .click();
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    let dialog = await openStory(whale.id, whale.title);
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, whale.body);
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(0);

    // Finishing the story shows First Story over the open reader.
    await dialog.locator('[data-read-it]').click();
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);

    const phone = (page.viewportSize()?.width ?? 0) < 900;
    const bar = dialog.locator('.story-bar');

    // Finishing the story reveals the Longer job in the shared story bar on
    // phones and tablets, with no second button inside the story.
    const offer = bar.locator('[data-try-scholar]');
    await expect(offer).toBeVisible();
    await expect(offer).toHaveText(copy.explore.storyBarLonger);
    expect(copy.explore.tryScholar).not.toContain('—');
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(1);
    const offerBox = await offer.boundingBox();
    expect(offerBox).not.toBeNull();
    expect(offerBox!.width).toBeGreaterThanOrEqual(56);
    expect(offerBox!.height).toBeGreaterThanOrEqual(56);

    // Tapping it swaps the same reader to Scholar text, jumps to the top and
    // hides the offer, while the saved Explorer level stays untouched.
    const bodyScroll = phone
      ? dialog.locator('[data-modal-body]')
      : dialog.locator('.reader__sheet');
    await bodyScroll.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    expect(await bodyScroll.evaluate((node) => node.scrollTop)).toBeGreaterThan(
      0,
    );
    await offer.click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expectReaderBody(dialog, whale.scholarBody);
    await expect(dialog.locator('[data-reader-scholar]')).toHaveAttribute(
      'data-reader-scholar',
      'true',
    );
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(0);
    await expect
      .poll(() => bodyScroll.evaluate((node) => node.scrollTop))
      .toBe(0);

    // T-NEW13b/T-NEW16: one Shorter job in the shared story bar, no buttons
    // inside the story on either viewport.
    const barShorter = bar.locator('[data-read-shorter="bar"]');
    await expect(dialog.locator('[data-read-shorter]')).toHaveCount(1);
    await expect(barShorter).toBeVisible();
    await expect(barShorter).toHaveText(copy.explore.storyBarShorter);
    expect(copy.explore.readShorter).not.toContain('—');
    const shorterBox = await barShorter.boundingBox();
    expect(shorterBox).not.toBeNull();
    expect(shorterBox!.width).toBeGreaterThanOrEqual(56);
    expect(shorterBox!.height).toBeGreaterThanOrEqual(56);

    // Shorter swaps back to the shorter text and jumps to the top.
    await bodyScroll.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await barShorter.click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, whale.body);
    await expect(dialog.locator('[data-read-shorter]')).toHaveCount(0);
    await expect(bar.locator('[data-try-scholar]')).toBeVisible();
    await expect
      .poll(() => bodyScroll.evaluate((node) => node.scrollTop))
      .toBe(0);

    // Going longer again and tapping Shorter brings the shorter story back too.
    await bar.locator('[data-try-scholar]').click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await barShorter.click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, whale.body);
    await expect(bar.locator('[data-try-scholar]')).toBeVisible();
    await expect
      .poll(() => bodyScroll.evaluate((node) => node.scrollTop))
      .toBe(0);

    const saved = await page.evaluate(() =>
      JSON.parse(
        window.localStorage.getItem('wonderbook.preferences.v1') ?? '{}',
      ),
    );
    expect(saved.readingLevel).toBe('explorer');

    // Back steps out one level; the next story still opens in Explorer text.
    await page.goBack();
    await expect(dialog).toBeHidden();
    dialog = await openStory(cheetah.id, cheetah.title);
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectReaderBody(dialog, cheetah.body);
    await page.goBack();
    await expect(dialog).toBeHidden();

    // Scholar-level kids follow the grown-up's level and get no extra button.
    await page.evaluate(() =>
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await openAllStories(page);
    await expect(shelf).toBeVisible();
    await showAllCards(shelf);
    dialog = await openStory(whale.id, whale.title);
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expectReaderBody(dialog, whale.scholarBody);
    await expect(dialog.locator('[data-try-scholar]')).toHaveCount(0);
    await expect(dialog.locator('[data-read-shorter]')).toHaveCount(0);
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('T-NEW13b: story bar holds Card and Longer/Shorter at 390x844 with one job each', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'phone',
      'the phone story bar only shows these buttons below 900px',
    );
    await seedKidMode(page);
    const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const bar = reader.locator('.story-bar');
    await expect(bar).toBeVisible();
    const textSize = bar.locator('[data-reader-size-toggle]');
    const card = bar.locator('[data-make-fact-card]');
    await expect(textSize).toBeVisible();
    await expect(card).toBeVisible();
    await expect(card).toHaveText(copy.explore.storyBarCard);
    await expect(card).toHaveAttribute(
      'aria-label',
      copy.explore.factCardButton,
    );
    // The old in-story jobs are gone, so each job has one button.
    await expect(reader.locator('[data-make-fact-card]')).toHaveCount(1);
    await expect(bar.locator('[data-try-scholar]')).toHaveCount(0);
    await expect(reader.locator('[data-read-shorter]')).toHaveCount(0);

    // Card opens the same sheet and Back returns to the same story place.
    const bodyScroll = reader.locator('[data-modal-body]');
    await bodyScroll.evaluate((node) => {
      node.scrollTop = 240;
    });
    const before = await bodyScroll.evaluate((node) => node.scrollTop);
    await card.click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();
    await page.goBack();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();
    await expect
      .poll(() => bodyScroll.evaluate((node) => node.scrollTop))
      .toBe(before);

    // A saved fact card says so above the bar, in view.
    await card.click();
    await expect(cardDialog).toBeVisible();
    await cardDialog.locator('[data-story-fact-card-save]').click();
    await expect(cardDialog).toBeHidden();
    const firstCard = page.locator('[data-badge-celebration="first-card"]');
    await expect(firstCard).toBeVisible();
    await firstCard.locator('[data-badge-dismiss]').click();
    await expect(firstCard).toHaveCount(0);
    const saved = reader.locator('[data-story-fact-card-saved]');
    await expect(saved).toBeVisible();
    await expect(saved).toHaveText(copy.explore.factCardSaved);
    const savedBox = await saved.boundingBox();
    const barBox = await bar.boundingBox();
    const viewport = page.viewportSize()!;
    expect(savedBox).not.toBeNull();
    expect(barBox).not.toBeNull();
    expect(savedBox!.y).toBeGreaterThanOrEqual(0);
    expect(savedBox!.y + savedBox!.height).toBeLessThanOrEqual(barBox!.y + 1);
    expect(savedBox!.y + savedBox!.height).toBeLessThanOrEqual(viewport.height);

    // Finishing the shorter story adds Longer to the same bar row.
    await reader.locator('[data-read-it]').scrollIntoViewIfNeeded();
    await reader.locator('[data-read-it]').click();
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    const longer = bar.locator('[data-try-scholar]');
    await expect(longer).toBeVisible();
    await expect(longer).toHaveText(copy.explore.storyBarLonger);
    for (const item of [textSize, card, longer]) {
      const box = await item.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
      expect(box!.x).toBeGreaterThanOrEqual(barBox!.x - 1);
      expect(box!.x + box!.width).toBeLessThanOrEqual(
        barBox!.x + barBox!.width + 1,
      );
      const fits = await item.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(fits.scrollWidth).toBeLessThanOrEqual(fits.clientWidth + 1);
    }

    // Longer swaps to the longer story and becomes Shorter; Shorter swaps
    // back. Both start at the top and keep only one swap button.
    await bodyScroll.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await longer.click();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(bar.locator('[data-try-scholar]')).toHaveCount(0);
    const shorter = bar.locator('[data-read-shorter="bar"]');
    await expect(shorter).toBeVisible();
    await expect(shorter).toHaveText(copy.explore.storyBarShorter);
    await expect(reader.locator('[data-read-shorter]')).toHaveCount(1);
    await expect.poll(() => bodyScroll.evaluate((node) => node.scrollTop)).toBe(0);
    await bodyScroll.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await shorter.click();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expect(bar.locator('[data-read-shorter]')).toHaveCount(0);
    await expect(longer).toBeVisible();
    await expect.poll(() => bodyScroll.evaluate((node) => node.scrollTop)).toBe(0);

    // A Scholar kid has no Longer or Shorter button and leaves no hole.
    await page.evaluate(() =>
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await openAllStories(page);
    await page.locator('[data-article-open]').first().click();
    const scholarReader = page.getByRole('dialog').first();
    await expect(scholarReader).toBeVisible();
    await expect(
      scholarReader.locator('.story-bar [data-try-scholar]'),
    ).toHaveCount(0);
    await expect(
      scholarReader.locator('.story-bar [data-read-shorter]'),
    ).toHaveCount(0);
    await expect(
      scholarReader.locator('.story-bar [data-make-fact-card]'),
    ).toBeVisible();
  });

  test('Longer story needs its own I read it! tap and Back still closes in one step', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const scholarKey = 'wonderbook.scholar.v1';
    const storedScholar = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? '[]'),
        scholarKey,
      );

    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const dialog = page.getByRole('dialog', { name: whale.title });
    const bodyScroll =
      (page.viewportSize()?.width ?? 0) < 900
        ? dialog.locator('[data-modal-body]')
        : dialog.locator('.reader__sheet');

    // Finish the shorter story, close First Story, then open the longer one.
    await dialog.locator('[data-read-it]').click();
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await dialog.locator('[data-try-scholar]').click();
    await expect(dialog.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expectReaderBody(dialog, whale.scholarBody);

    // Opening the longer story alone does not count it, and it gets its own
    // I read it! button at the end of the longer text.
    expect(await storedScholar()).toEqual([]);
    const readIt = dialog.locator('[data-reader-read-it]');
    await expect(readIt).toHaveAttribute('data-scholar-read', 'false');
    await expect(readIt.locator('[data-read-it]')).toBeVisible();
    await expect(readIt.locator('[data-read-it]')).toHaveText(
      copy.explore.readItButton,
    );

    // Back closes the story in one step while the longer text is showing.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // Reopen and tap I read it! in the longer story: now it counts once.
    await page.locator('[data-article-open="blue-whale"]').click();
    const again = page.getByRole('dialog', { name: whale.title });
    await again.locator('[data-try-scholar]').click();
    await expect(again.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    expect(await storedScholar()).toEqual([]);
    await bodyScroll.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await again.locator('[data-read-it]').click();
    await expect.poll(storedScholar).toEqual(['blue-whale']);
    await expect(page.locator('[data-level-celebration="2"]')).toBeVisible();
    await closeLevelPage(page);
    await expect(
      again.locator('[data-reader-read-it]'),
    ).toHaveAttribute('data-scholar-read', 'true');
    await expect(again.locator('[data-read-it-done]')).toContainText(
      copy.explore.readItDone,
    );
    await page.goBack();
    await expect(again).toBeHidden();

    // Already-counted longer stories stay counted after a reload, and the
    // kid sees the done line instead of another counting button.
    await reloadSettled(page);
    expect(await storedScholar()).toEqual(['blue-whale']);
    await openAllStories(page);
    await showAllCards(page.locator('[data-explore-shelf]'));
    await page.locator('[data-article-open="blue-whale"]').click();
    const third = page.getByRole('dialog', { name: whale.title });
    await third.locator('[data-try-scholar]').click();
    const thirdReadIt = third.locator('[data-reader-read-it]');
    await expect(thirdReadIt).toHaveAttribute('data-scholar-read', 'true');
    await expect(thirdReadIt.locator('[data-read-it]')).toHaveCount(0);
    await expect(thirdReadIt.locator('[data-read-it-done]')).toBeVisible();
    await page.goBack();
    await expect(third).toBeHidden();

    // A Scholar-level kid still finishes straight from the shorter flow with
    // no shorter-story buttons anywhere.
    await page.evaluate(() =>
      localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await openAllStories(page);
    await page.locator('[data-article-open="cheetah"]').click();
    const cheetah = FULL_STORIES.find(
      (article) => article.id === 'cheetah',
    )!;
    const scholarReader = page.getByRole('dialog', { name: cheetah.title });
    await expect(scholarReader.locator('[data-read-shorter]')).toHaveCount(0);
    await expect(
      scholarReader.locator('[data-try-scholar]'),
    ).toHaveCount(0);
    await scholarReader.locator('[data-read-it]').click();
    await expect.poll(storedScholar).toEqual(['blue-whale', 'cheetah']);
    await page.goBack();
    await expect(scholarReader).toBeHidden();
  });

  test('Still a mystery! card shows between Word to know and Quick quiz only when a story has mystery', async ({
    page,
  }) => {
    const mysteryText =
      'Scientists still do not know why the test sky glows at night.';
    const testStory = {
      id: 'test-mystery',
      category: 'space',
      title: 'Test Mystery Story',
      hook: 'Why does the test sky glow at night?',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test sky glows at night. Kids can read this short test story.',
      scholarBody:
        'The test sky glows at night, and scientists keep asking why. This is the longer test story for older readers.',
      facts: ['The test sky glows at night.'],
      glossary: [{ word: 'Glow', meaning: 'A soft light in the dark.' }],
      mystery: mysteryText,
    };
    const testQuiz = [
      {
        prompt: 'What glows at night?',
        choices: ['The test sky', 'The test rock', 'The test tree'],
        answer: 0,
        because: 'The test sky glows at night.',
      },
    ];
    const plainStory = {
      ...testStory,
      id: 'test-no-mystery',
      title: 'Test No Mystery Story',
      mystery: undefined,
    };

    // Inject one story with mystery and one without into the dev module only.
    await injectStories(page, [
      { ...testStory, quiz: testQuiz },
      plainStory,
    ]);

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await expect(
      shelf.locator('[data-article-card="test-mystery"]'),
    ).toBeVisible();

    // A story without mystery shows no card at all.
    await shelf
      .locator('[data-article-card="test-no-mystery"] [data-article-open]')
      .click();
    let reader = page.getByRole('dialog', { name: 'Test No Mystery Story' });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-mystery]')).toHaveCount(0);
    await page.goBack();
    await expect(reader).toBeHidden();

    const openTestStory = async (): Promise<Locator> => {
      await shelf
        .locator('[data-article-card="test-mystery"] [data-article-open]')
        .click();
      const dialog = page.getByRole('dialog', { name: 'Test Mystery Story' });
      await expect(dialog).toBeVisible();
      return dialog;
    };
    const expectMysteryCard = async (dialog: Locator) => {
      const card = dialog.locator('[data-reader-mystery]');
      await card.scrollIntoViewIfNeeded();
      await expect(card).toBeVisible();
      await expect(card.locator('[data-reader-mystery-label]')).toHaveText(
        copy.explore.mysteryLabel,
      );
      await expect(card.locator('[data-reader-mystery-text]')).toHaveText(
        mysteryText,
      );
      expect(copy.explore.mysteryLabel).not.toContain('—');
      expect(mysteryText).not.toContain('—');

      // T-NEW14a: flat blue box with no round icon beside the label.
      await expect(card.locator('.wb-medallion')).toHaveCount(0);
      await expect(card.locator('svg')).toHaveCount(0);
      const textSize = await card
        .locator('[data-reader-mystery-text]')
        .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
      expect(textSize).toBeGreaterThanOrEqual(16);

      // Reading order: Word to know, then Still a mystery!, then Quick quiz.
      const order = await dialog.evaluate((node) => {
        const glossary = node.querySelector('[data-reader-glossary]');
        const mystery = node.querySelector('[data-reader-mystery]');
        const quiz = node.querySelector('[data-quiz-card]');
        if (!glossary || !mystery || !quiz) return false;
        const follows = (a: Element, b: Element) =>
          Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        return follows(glossary, mystery) && follows(mystery, quiz);
      });
      expect(order).toBe(true);

      // Nothing runs past the viewport edge or the card box.
      const fit = await card.evaluate((node) => {
        const box = node.getBoundingClientRect();
        return {
          left: box.left,
          right: box.right,
          width: box.width,
          viewport: window.innerWidth,
          contentOverflow: node.scrollWidth - node.clientWidth,
          pageOverflow:
            document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(fit.left).toBeGreaterThanOrEqual(0);
      expect(fit.right).toBeLessThanOrEqual(fit.viewport + 1);
      expect(fit.width).toBeLessThanOrEqual(640);
      expect(fit.contentOverflow).toBeLessThanOrEqual(1);
      expect(fit.pageOverflow).toBeLessThanOrEqual(1);

      // On tablet the card shares the centered 640px column with Word to know.
      if ((page.viewportSize()?.width ?? 0) >= 900) {
        const glossaryBox = await dialog
          .locator('[data-reader-glossary]')
          .boundingBox();
        const cardBox = await card.boundingBox();
        expect(glossaryBox).not.toBeNull();
        expect(cardBox).not.toBeNull();
        expect(Math.abs(cardBox!.x - glossaryBox!.x)).toBeLessThanOrEqual(1);
        expect(cardBox!.width).toBeCloseTo(glossaryBox!.width, 0);
      }
    };

    // Short Explorer story.
    reader = await openTestStory();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectMysteryCard(reader);

    // Small phone check: nothing cut off at 360x740.
    if ((page.viewportSize()?.width ?? 0) < 900) {
      await page.setViewportSize({ width: 360, height: 740 });
      await expectMysteryCard(reader);
    }

    // Back still closes the story.
    await page.goBack();
    await expect(reader).toBeHidden();

    // Longer Scholar story keeps the same card.
    await page.evaluate(() =>
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await openAllStories(page);
    await expect(shelf).toBeVisible();
    reader = await openTestStory();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(reader.locator('[data-reader-body]')).toHaveText(
      testStory.scholarBody,
    );
    await expectMysteryCard(reader);
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('story chunks show headings above paragraphs and size_it_up leads Quick facts only when present', async ({
    page,
  }) => {
    const chunkStory = {
      id: 'test-chunks',
      category: 'space',
      title: 'Test Chunk Story',
      hook: 'What makes a test sky glow?',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test sky glows at night.\n\nTiny bits of ice bounce the light.\n\nThe glow can be seen from far away.',
      scholarBody:
        'The test sky glows at night because tiny ice crystals scatter moonlight.\n\nThe ice crystals bounce light in every direction like a mirror.\n\nScientists can see the glow from a small telescope.',
      chunk_headings: ['What is it?', 'How does it work?', 'Wow!'],
      size_it_up: 'It is about as wide as a school bus.',
      facts: ['The test sky glows at night.'],
      glossary: [{ word: 'Glow', meaning: 'A soft light in the dark.' }],
    };
    const plainStory = {
      id: 'test-plain',
      category: 'space',
      title: 'Test Plain Story',
      hook: 'A story with no extra parts.',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The plain test story has one short paragraph.',
      scholarBody: 'The plain test story has one longer Scholar paragraph.',
      facts: ['A plain fact for the test.'],
    };

    // Inject one story with both parts and one with neither into the dev module.
    await injectStories(page, [chunkStory, plainStory]);

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await expect(
      shelf.locator('[data-article-card="test-chunks"]'),
    ).toBeVisible();

    const openStory = async (id: string, title: string): Promise<Locator> => {
      await shelf
        .locator(`[data-article-card="${id}"] [data-article-open]`)
        .click();
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    const expectChunks = async (dialog: Locator, paragraphs: string[]) => {
      const headings = dialog.locator('[data-reader-chunk-heading]');
      await expect(headings).toHaveCount(chunkStory.chunk_headings.length);
      for (let i = 0; i < chunkStory.chunk_headings.length; i += 1) {
        await expect(headings.nth(i)).toHaveText(chunkStory.chunk_headings[i]);
      }

      const chunks = await dialog.evaluate((node) =>
        Array.from(node.querySelectorAll('[data-reader-chunk]')).map((chunk) => {
          const heading = chunk.querySelector('[data-reader-chunk-heading]')!;
          const text = chunk.querySelector('.reader__chunk-text')!;
          const headingStyle = getComputedStyle(heading);
          const headingBox = heading.getBoundingClientRect();
          const textBox = text.getBoundingClientRect();
          const bodyBox = node
            .querySelector('[data-reader-body]')!
            .getBoundingClientRect();
          return {
            heading: heading.textContent?.trim(),
            text: text.textContent?.trim(),
            headingFontSize: parseFloat(headingStyle.fontSize),
            headingWeight: Number(headingStyle.fontWeight),
            headingColor: headingStyle.color,
            textLineHeight:
              parseFloat(getComputedStyle(text).lineHeight) /
              parseFloat(getComputedStyle(text).fontSize),
            headingBelow: headingBox.bottom <= textBox.top + 1,
            headingLeft: headingBox.left,
            textLeft: textBox.left,
            textWidth: textBox.width,
            bodyLeft: bodyBox.left,
            bodyWidth: bodyBox.width,
            viewport: window.innerWidth,
            pageOverflow:
              document.documentElement.scrollWidth - window.innerWidth,
          };
        }),
      );
      expect(chunks).toHaveLength(paragraphs.length);
      const bodyInk = await dialog.evaluate((node) =>
        getComputedStyle(node.querySelector('[data-reader-body]')!).color,
      );
      const shelfInk = normalizeCssColor(
        await computedToken(page, '--jewel-notebook-ink'),
      );
      chunks.forEach((chunk, index) => {
        expect(chunk.heading).toBe(chunkStory.chunk_headings[index]);
        expect(chunk.text).toBe(paragraphs[index]);
        // Heading sits right above its own paragraph, shelf ink at --text-lg.
        expect(chunk.headingBelow).toBe(true);
        expect(chunk.headingFontSize).toBeCloseTo(24, 0);
        expect(chunk.headingWeight).toBeGreaterThanOrEqual(700);
        expect(normalizeCssColor(chunk.headingColor)).toBe(shelfInk);
        expect(normalizeCssColor(chunk.headingColor)).not.toBe(
          normalizeCssColor(bodyInk),
        );
        expect(chunk.textLineHeight).toBeCloseTo(1.6, 2);
        // Same 640px reading column, nothing past the viewport edge.
        expect(chunk.textWidth).toBeLessThanOrEqual(640.5);
        expect(chunk.headingLeft).toBeCloseTo(chunk.textLeft, 0);
        expect(chunk.headingLeft).toBeGreaterThanOrEqual(0);
        expect(chunk.headingLeft + chunk.textWidth).toBeLessThanOrEqual(
          chunk.viewport + 1,
        );
        expect(chunk.pageOverflow).toBeLessThanOrEqual(1);
      });
      if ((page.viewportSize()?.width ?? 0) >= 900) {
        // T-NEW16: the two-pane tablet reader keeps a full reading column in
        // the right pane beside the sticky photo.
        expect(chunks[0].bodyWidth).toBeGreaterThanOrEqual(440);
        expect(chunks[0].bodyLeft).toBeCloseTo(chunks[0].textLeft, 0);
      }
    };

    const expectSizeItUp = async (dialog: Locator) => {
      const sizeBox = dialog.locator('[data-reader-size-it-up]');
      await expect(sizeBox).toBeVisible();
      await expect(sizeBox).toHaveAttribute('data-reader-size-it-up', 'true');
      await expect(sizeBox).toContainText(chunkStory.size_it_up);
      await expect(sizeBox.locator('.reader__size-up-label')).toHaveText(
        copy.explore.sizeItUp,
      );
      const facts = dialog.locator('[data-reader-facts] .story__fact');
      await expect(facts).toHaveCount(chunkStory.facts.length);
      await expect(
        dialog.locator('[data-reader-facts] .story__fact svg'),
      ).toHaveCount(0);
      const metrics = await dialog
        .locator('[data-reader-facts]')
        .evaluate((node) => {
          const items = Array.from(
            node.querySelectorAll<HTMLElement>('.story__fact'),
          );
          const firstStyle = getComputedStyle(items[0]);
          const sizeEl = node.querySelector<HTMLElement>(
            '[data-reader-size-it-up]',
          )!;
          const sizeStyle = getComputedStyle(sizeEl);
          const label = node.querySelector('.story__facts-label')!;
          const boxes = items.map((item) => item.getBoundingClientRect());
          return {
            fontSize: parseFloat(firstStyle.fontSize),
            borderLeft: parseFloat(firstStyle.borderLeftWidth),
            radius: parseFloat(firstStyle.borderRadius),
            factBackground: firstStyle.backgroundColor,
            lefts: boxes.map((box) => box.left),
            rights: boxes.map((box) => box.right),
            icons: node.querySelectorAll('.story__fact svg').length,
            sizeBeforeFacts: Boolean(
              sizeEl.compareDocumentPosition(label) &
                Node.DOCUMENT_POSITION_FOLLOWING,
            ),
            sizeBackground: sizeStyle.backgroundColor,
            sizeColor: sizeStyle.color,
            viewport: window.innerWidth,
            pageOverflow:
              document.documentElement.scrollWidth - window.innerWidth,
          };
        });
      expect(metrics.fontSize).toBeGreaterThanOrEqual(16);
      expect(metrics.borderLeft).toBe(0);
      expect(metrics.radius).toBeCloseTo(20, 0);
      expect(metrics.icons).toBe(0);
      expect(metrics.sizeBeforeFacts).toBe(true);
      expect(normalizeCssColor(metrics.sizeBackground)).toBe(
        normalizeCssColor(await computedToken(page, '--jewel-notebook-dark')),
      );
      expect(normalizeCssColor(metrics.sizeColor)).toBe(
        normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
      );
      expect(normalizeCssColor(metrics.factBackground)).toBe(
        normalizeCssColor(await computedToken(page, '--surface-sunk')),
      );
      for (const left of metrics.lefts) {
        expect(Math.abs(left - metrics.lefts[0])).toBeLessThanOrEqual(1);
      }
      for (const right of metrics.rights) {
        expect(right).toBeLessThanOrEqual(metrics.viewport + 1);
      }
      expect(metrics.pageOverflow).toBeLessThanOrEqual(1);
    };

    // Story with both parts, Explorer text.
    let reader = await openStory('test-chunks', chunkStory.title);
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    await expectChunks(
      reader,
      chunkStory.body.split('\n\n'),
    );
    await expectSizeItUp(reader);
    if ((page.viewportSize()?.width ?? 0) < 900) {
      await page.setViewportSize({ width: 360, height: 740 });
      await expectChunks(reader, chunkStory.body.split('\n\n'));
      await expectSizeItUp(reader);
    }
    await page.goBack();
    await expect(reader).toBeHidden();

    // Story with neither part keeps today's single paragraph and plain facts.
    reader = await openStory('test-plain', plainStory.title);
    await expect(reader.locator('[data-reader-chunk-heading]')).toHaveCount(0);
    await expect(reader.locator('[data-reader-size-it-up]')).toHaveCount(0);
    await expect(reader.locator('[data-reader-body]')).toHaveText(
      plainStory.body,
    );
    await expect(
      reader.locator('[data-reader-facts] .story__fact'),
    ).toHaveText(plainStory.facts);
    await page.goBack();
    await expect(reader).toBeHidden();

    // Back in phone/tablet size, Scholar text chunks with the same headings.
    await page.setViewportSize(
      (page.viewportSize()?.width ?? 0) < 900 ? { width: 390, height: 844 } : { width: 1024, height: 768 },
    );
    await page.evaluate(() =>
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await openAllStories(page);
    await expect(shelf).toBeVisible();
    reader = await openStory('test-chunks', chunkStory.title);
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expectChunks(reader, chunkStory.scholarBody.split('\n\n'));
    await expectSizeItUp(reader);
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  for (const look of ['day', 'space'] as const) {
    test(`${look === 'day' ? 'Day' : 'Space'} story headings use shelf ink and clear 4.5 to 1`, async ({
      page,
    }) => {
      const headingStory = {
        id: 'test-heading-ink',
        category: 'space',
        title: 'Test Heading Ink',
        hook: 'Does every shelf color keep words easy to read?',
        photo: 'saturn-rings.webp',
        photoAlt: 'A test planet with bright rings',
        body: 'The test sky glows at night.\n\nTiny bits of ice bounce the light.',
        scholarBody:
          'The test sky glows at night.\n\nTiny bits of ice bounce the light.',
        chunk_headings: ['What is it?', 'How does it work?'],
        facts: ['The test sky glows at night.'],
      };
      await injectStories(page, [headingStory]);
      await page.goto('/');
      if (look === 'space') {
        await page.evaluate(() =>
          document.documentElement.setAttribute('data-theme', 'space'),
        );
      }
      const sheet = await computedToken(page, '--surface-card');
      for (const shelf of SHELVES) {
        const ink = await computedToken(page, `--${shelf.colorToken}-ink`);
        expect(
          contrastRatio(ink, sheet),
          `${look} ${shelf.id} heading ink`,
        ).toBeGreaterThanOrEqual(4.5);
      }
      await openAllStories(page);
      await page
        .locator('[data-article-card="test-heading-ink"] [data-article-open]')
        .click();
      const reader = page.getByRole('dialog', { name: headingStory.title });
      await expect(reader).toBeVisible();
      const heading = reader.locator('[data-reader-chunk-heading]').first();
      await expect(heading).toBeVisible();
      expect(await pixelTextContrast(page, heading)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(
        normalizeCssColor(
          await heading.evaluate((node) => getComputedStyle(node).color),
        ),
      ).toBe(
        normalizeCssColor(await computedToken(page, '--jewel-notebook-ink')),
      );
      await page.goBack();
      await expect(reader).toBeHidden();
    });
  }

  test('Size it up and Quick facts use the new boxes on phone and tablet', async ({
    page,
  }, testInfo) => {
    const longestFact =
      [...FULL_STORIES]
        .flatMap((article) => article.facts ?? [])
        .sort((a, b) => b.length - a.length)[0] ?? 'The test fact is very long.';
    const factStory = {
      id: 'test-new-facts',
      category: 'animals',
      title: 'Test New Facts',
      hook: 'How do the new facts look?',
      photo: 'blue-whale.webp',
      photoAlt: 'A blue whale swimming in the ocean',
      body: 'The test story has facts and a size box.\n\nIt has a second part too.',
      scholarBody:
        'The test story has facts and a size box for Scholar readers.\n\nIt has a second part too.',
      chunk_headings: ['First part', 'Second part'],
      size_it_up: 'It is about as long as two and a half school buses parked in a row.',
      facts: [longestFact, 'A short fact.', 'A middle-sized fact for the last row.'],
    };
    const noSizeStory = {
      ...factStory,
      id: 'test-no-size-box',
      title: 'Test No Size Box',
      size_it_up: undefined,
      facts: ['One plain fact without a size box.'],
    };
    await injectStories(page, [factStory, noSizeStory]);
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const openStory = async (id: string, title: string): Promise<Locator> => {
      await shelf.locator(`[data-article-card="${id}"] [data-article-open]`).click();
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    const reader = await openStory(factStory.id, factStory.title);
    const factsBox = reader.locator('[data-reader-facts]');
    await expect(factsBox).toBeVisible();
    const sizeBox = factsBox.locator('[data-reader-size-it-up]');
    await expect(sizeBox).toBeVisible();
    await expect(sizeBox.locator('.reader__size-up-label')).toHaveText(
      copy.explore.sizeItUp,
    );
    await expect(sizeBox.locator('.reader__size-up-text')).toHaveText(
      factStory.size_it_up,
    );
    const facts = factsBox.locator('.story__fact');
    await expect(facts).toHaveCount(3);
    for (let index = 0; index < factStory.facts.length; index += 1) {
      await expect(facts.nth(index)).toHaveText(factStory.facts[index]);
    }

    const style = await factsBox.evaluate((node) => {
      const sizeEl = node.querySelector<HTMLElement>('[data-reader-size-it-up]')!;
      const sizeText = sizeEl.querySelector<HTMLElement>('.reader__size-up-text')!;
      const label = node.querySelector<HTMLElement>('.story__facts-label')!;
      const firstFact = node.querySelector<HTMLElement>('.story__fact')!;
      const ls = getComputedStyle(label);
      const ss = getComputedStyle(sizeEl);
      const sts = getComputedStyle(sizeText);
      const fs = getComputedStyle(firstFact);
      return {
        sizeBeforeLabel: Boolean(
          sizeEl.compareDocumentPosition(label) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ),
        sizeBackground: ss.backgroundColor,
        sizeColor: ss.color,
        sizeTextColor: sts.color,
        sizeTextSize: parseFloat(sts.fontSize),
        labelSize: parseFloat(ls.fontSize),
        labelTransform: ls.textTransform,
        labelFamily: ls.fontFamily,
        labelColor: ls.color,
        factBackground: fs.backgroundColor,
        factRadius: parseFloat(fs.borderRadius),
        factBorderLeft: parseFloat(fs.borderLeftWidth),
        factShadow: fs.boxShadow,
      };
    });
    expect(style.sizeBeforeLabel).toBe(true);
    expect(normalizeCssColor(style.sizeBackground)).toBe(
      normalizeCssColor(await computedToken(page, '--jewel-explore-dark')),
    );
    expect(normalizeCssColor(style.sizeColor)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
    );
    expect(normalizeCssColor(style.sizeTextColor)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
    );
    expect(style.sizeTextSize).toBeGreaterThanOrEqual(16);
    const mdSize = await factsBox.evaluate((node) => {
      const probe = document.createElement('span');
      probe.style.fontSize = 'var(--text-md)';
      node.append(probe);
      const size = parseFloat(getComputedStyle(probe).fontSize);
      probe.remove();
      return size;
    });
    expect(style.labelSize).toBeCloseTo(mdSize, 1);
    expect(style.labelTransform).toBe('none');
    expect(style.labelFamily).toContain('Lexend');
    expect(normalizeCssColor(style.labelColor)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-primary')),
    );
    expect(normalizeCssColor(style.factBackground)).toBe(
      normalizeCssColor(await computedToken(page, '--surface-sunk')),
    );
    expect(style.factRadius).toBeCloseTo(20, 0);
    expect(style.factBorderLeft).toBe(0);
    expect(style.factShadow).toBe('none');

    const layout = await factsBox.evaluate((node) => {
      const list = node.querySelector('.reader__facts .story__facts')!;
      const listBox = list.getBoundingClientRect();
      const boxes = [...node.querySelectorAll<HTMLElement>('.story__fact')].map(
        (item) => {
          const rect = item.getBoundingClientRect();
          return {
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
            right: rect.right,
            width: rect.width,
            height: rect.height,
            fits:
              item.scrollWidth <= item.clientWidth + 1 &&
              item.scrollHeight <= item.clientHeight + 1,
          };
        },
      );
      return {
        boxes,
        listBottom: listBox.bottom,
        viewport: window.innerWidth,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(layout.pageOverflow).toBeLessThanOrEqual(1);
    for (const box of layout.boxes) {
      expect(box.fits).toBe(true);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(layout.viewport + 1);
    }
    const tablet = (testInfo.project.name === 'tablet') || layout.viewport >= 900;
    if (tablet) {
      const [first, second, third] = layout.boxes;
      expect(Math.abs(first.top - second.top)).toBeLessThanOrEqual(1);
      expect(third.top).toBeGreaterThanOrEqual(first.bottom + 9);
      expect(Math.abs(third.left - first.left)).toBeLessThanOrEqual(1);
      expect(Math.abs(first.width - second.width)).toBeLessThanOrEqual(1);
      // An odd last fact is as wide as the two above it: no hole beside it.
      expect(Math.abs(third.right - second.right)).toBeLessThanOrEqual(1);
      expect(second.height).toBeLessThan(first.height - 4);
      expect(Math.abs(third.top - first.bottom - 10)).toBeLessThanOrEqual(1);
      expect(Math.abs(layout.listBottom - third.bottom)).toBeLessThanOrEqual(1);
    } else {
      for (let index = 1; index < layout.boxes.length; index += 1) {
        expect(layout.boxes[index].left).toBeCloseTo(layout.boxes[0].left, 0);
        expect(layout.boxes[index].top).toBeGreaterThanOrEqual(
          layout.boxes[index - 1].bottom + 9,
        );
      }
      expect(
        Math.abs(layout.listBottom - layout.boxes[2].bottom),
      ).toBeLessThanOrEqual(1);
    }

    await page.goBack();
    await expect(reader).toBeHidden();
    const plain = await openStory(noSizeStory.id, noSizeStory.title);
    await expect(plain.locator('[data-reader-size-it-up]')).toHaveCount(0);
    await expect(plain.locator('[data-reader-facts] .story__fact')).toHaveText(
      noSizeStory.facts,
    );
    await page.goBack();
    await expect(plain).toBeHidden();
  });

  test('the longest Quick fact never cuts at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Phone size only');
    const longestFact =
      [...FULL_STORIES]
        .flatMap((article) => article.facts ?? [])
        .sort((a, b) => b.length - a.length)[0] ?? 'The test fact is very long.';
    const story = {
      id: 'test-long-fact',
      category: 'space',
      title: 'Test Long Fact',
      hook: 'Does the longest fact fit?',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test story has a very long fact.',
      scholarBody: 'The test story has a very long fact for older readers.',
      size_it_up: 'It is about as wide as a school bus parked at the curb.',
      facts: [longestFact, 'Builders used 250,000 stones.'],
    };
    await injectStories(page, [story]);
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
    await openAllStories(page);
    await page.locator('[data-article-open="test-long-fact"]').click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();
    const factsBox = reader.locator('[data-reader-facts]');
    await factsBox.scrollIntoViewIfNeeded();
    const fit = await factsBox.evaluate((node) => {
      const items = [
        ...node.querySelectorAll<HTMLElement>(
          '.story__fact, .reader__size-up-text, .reader__size-up-label, .story__facts-label',
        ),
      ];
      return {
        clipped: items
          .filter(
            (el) =>
              el.scrollWidth > el.clientWidth + 1 ||
              el.scrollHeight > el.clientHeight + 1,
          )
          .map((el) => el.textContent),
        minFont: Math.min(
          ...items.map((el) => parseFloat(getComputedStyle(el).fontSize)),
        ),
        left: Math.min(...items.map((el) => el.getBoundingClientRect().left)),
        right: Math.max(
          ...items.map((el) => el.getBoundingClientRect().right),
        ),
        viewport: window.innerWidth,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(fit.clipped).toEqual([]);
    expect(fit.minFont).toBeGreaterThanOrEqual(16);
    expect(fit.left).toBeGreaterThanOrEqual(0);
    expect(fit.right).toBeLessThanOrEqual(fit.viewport + 1);
    expect(fit.pageOverflow).toBeLessThanOrEqual(1);
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('Quick facts skips bullets that repeat a size_it_up number', async ({
    page,
  }) => {
    const dedupeStory = {
      id: 'test-fact-dedupe',
      category: 'space',
      title: 'Test Fact Dedupe Story',
      hook: 'A test story for quick facts.',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test story checks which facts show.',
      scholarBody: 'The test story checks which facts show for older readers.',
      size_it_up:
        'The test tower is about 2,430 m tall, about as tall as two school buses.',
      facts: [
        'The test tower is 2430 m high.',
        'About as tall as two school buses.',
        'No two test towers look the same.',
        'Builders used 250,000 stones.',
        'It took 9 years to build.',
      ],
    };

    await injectStories(page, [dedupeStory]);

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="test-fact-dedupe"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: dedupeStory.title });
    await expect(reader).toBeVisible();

    // T-POLISH16a: the ruler row keeps its numbers, and only bullets with a
    // new number or meaning survive (commas compare as the same value).
    const sizeBox = reader.locator('[data-reader-size-it-up]');
    await expect(sizeBox).toHaveAttribute('data-reader-size-it-up', 'true');
    await expect(sizeBox).toContainText(dedupeStory.size_it_up);
    const facts = reader.locator('[data-reader-facts] .story__fact');
    await expect(facts).toHaveCount(3);
    await expect(facts.nth(0)).toHaveText('No two test towers look the same.');
    await expect(facts.nth(1)).toHaveText('Builders used 250,000 stones.');
    await expect(facts.nth(2)).toHaveText('It took 9 years to build.');

    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('Weird but true! shows open above Quick facts and Keep exploring shows photo cards', async ({
    page,
  }, testInfo) => {
    const weirdFact =
      'A test star hums a quiet song that radio dishes can hear.';
    const questionHook =
      'Why does the test sky glow and wrap around the whole test planet on a very dark night while tiny test stars hum a quiet song that never stops?';
    const weirdStory = {
      id: 'test-weird',
      category: 'space',
      title: 'Test Weird Story',
      hook: 'A plain test hook with no question mark.',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test sky glows at night. Kids can read this short test story.',
      scholarBody:
        'The test sky glows at night, and scientists keep asking why. This is the longer test story for older readers.',
      facts: ['The test sky glows at night.'],
      weird_but_true: weirdFact,
      glossary: [{ word: 'Glow', meaning: 'A soft light in the dark.' }],
    };
    const questionStory = {
      id: 'test-question',
      category: 'space',
      title: 'Test Question Story',
      hook: questionHook,
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test question story has a plain short body.',
      scholarBody: 'The test question story has a longer Scholar body.',
      facts: ['A question test fact.'],
    };
    const hostStory = {
      id: 'test-host',
      category: 'space',
      title: 'Test Host Story',
      hook: 'A host story with no weird fact.',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The host story points at its next reads.',
      scholarBody: 'The host story points at its next reads for older readers.',
      facts: ['A host test fact.'],
      related: [questionStory.id, weirdStory.id],
    };

    // Inject stories into the dev module only.
    // T-MOTION1: the suite defaults to reduced motion; opt in to check flips.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await injectStories(page, [weirdStory, questionStory, hostStory]);

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await expect(
      shelf.locator('[data-article-card="test-weird"]'),
    ).toBeVisible();

    const openStory = async (id: string, title: string): Promise<Locator> => {
      await shelf
        .locator(`[data-article-card="${id}"] [data-article-open]`)
        .click();
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    const expectWeirdCard = async (dialog: Locator) => {
      const card = dialog.locator('[data-reader-weird]');
      await card.scrollIntoViewIfNeeded();
      await expect(card.locator('[data-reader-weird-label]')).toHaveText(
        copy.explore.weirdLabel,
      );
      expect(copy.explore.weirdLabel).not.toContain('—');
      expect(weirdFact).not.toContain('—');
      // Always open: the fact shows with no tap.
      await expect(card.getByRole('button')).toHaveCount(0);
      const fact = card.locator('[data-reader-weird-text]');
      await expect(fact).toBeVisible();
      await expect(fact).toHaveText(weirdFact);
      const textSize = await fact.evaluate((node) =>
        parseFloat(getComputedStyle(node).fontSize),
      );
      expect(textSize).toBeGreaterThanOrEqual(16);

      // Sits after the story and before Quick facts, with even gaps.
      const gaps = await dialog.evaluate((node) => {
        const box = (selector: string) =>
          node.querySelector(selector)!.getBoundingClientRect();
        const weird = box('[data-reader-weird]');
        const before = node
          .querySelector('[data-reader-weird]')!
          .previousElementSibling!.getBoundingClientRect();
        return {
          above: weird.top - before.bottom,
          below: box('[data-reader-facts]').top - weird.bottom,
        };
      });
      expect(gaps.above).toBeGreaterThanOrEqual(12);
      expect(gaps.below).toBeGreaterThanOrEqual(12);
      expect(Math.abs(gaps.above - gaps.below)).toBeLessThanOrEqual(4);

      const fit = await card.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          width: rect.width,
          viewport: window.innerWidth,
          contentOverflow: node.scrollWidth - node.clientWidth,
          pageOverflow:
            document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(fit.left).toBeGreaterThanOrEqual(0);
      expect(fit.right).toBeLessThanOrEqual(fit.viewport + 1);
      expect(fit.width).toBeLessThanOrEqual(640);
      expect(fit.contentOverflow).toBeLessThanOrEqual(1);
      expect(fit.pageOverflow).toBeLessThanOrEqual(1);
    };

    // Story with weird_but_true shows the card before Quick facts.
    let reader = await openStory('test-weird', weirdStory.title);
    await expectWeirdCard(reader);

    // Small phone check: nothing cut off at 360x740.
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
      await expectWeirdCard(reader);
      await page.setViewportSize({ width: 390, height: 844 });
    }

    // Back still closes the story in one step.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();

    // A story without weird_but_true shows no Weird card.
    reader = await openStory('test-host', hostStory.title);
    await expect(reader.locator('[data-reader-weird]')).toHaveCount(0);

    // T-NEW14c: Keep exploring cards are photo cards with a title and a
    // reason line. Question hooks and the Read story line are gone.
    const nextSection = reader.locator('[data-reader-next]');
    const questionCard = nextSection.locator(
      `[data-reader-next-story="${questionStory.id}"]`,
    );
    await expect(questionCard).toBeVisible();
    await expect(questionCard.locator('.shelf-card__title')).toHaveText(
      questionStory.title,
    );
    await expect(questionCard.locator('[data-reader-next-reason]')).not.toBeEmpty();
    await expect(questionCard.locator('[class*="next-hook"]')).toHaveCount(0);
    await expect(questionCard.locator('[class*="next-more"]')).toHaveCount(0);
    await expect(questionCard.locator('.shelf-card__fav')).toHaveCount(0);

    const plainCard = nextSection.locator(
      `[data-reader-next-story="${weirdStory.id}"]`,
    );
    await expect(plainCard).toBeVisible();
    await expect(plainCard.locator('.shelf-card__title')).toHaveText(
      weirdStory.title,
    );
    await expect(plainCard.locator('[data-reader-next-reason]')).not.toBeEmpty();
    await expect(plainCard.locator('[class*="next-hook"]')).toHaveCount(0);

    const nextCards = nextSection.locator('[data-reader-next-story]');
    expect(await nextCards.count()).toBeGreaterThanOrEqual(2);
    for (const card of await nextCards.all()) {
      const box = await card.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
      await expect(card.locator('.shelf-card__title')).toBeVisible();
      await expect(card.locator('[data-reader-next-reason]')).toBeVisible();
      await expect(card.locator('[data-reader-next-reason]')).not.toBeEmpty();
    }

    const nextFit = await nextSection.evaluate((node) => ({
      overflow: node.scrollWidth - node.clientWidth,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(nextFit.overflow).toBeLessThanOrEqual(1);
    expect(nextFit.pageOverflow).toBeLessThanOrEqual(1);

    // Back closes the host story too.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  for (const look of ['day', 'space'] as const) {
    test(`${look === 'day' ? 'Day' : 'Space'} story color boxes use the flat look and keep real-pixel contrast`, async ({
      page,
    }) => {
      await page.goto('/');
      if (look === 'space') {
        await page.evaluate(() =>
          document.documentElement.setAttribute('data-theme', 'space'),
        );
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          'space',
        );
      }

      const wondersBg = await computedToken(page, '--jewel-wonders-dark');
      const notebookBg = await computedToken(page, '--jewel-notebook-dark');
      const wordBg = await computedToken(page, '--tint-word');
      const white = await computedToken(page, '--ink-on-jewel');
      const wordInk = await computedToken(page, '--ink-on-gold');
      expect(normalizeCssColor(wordBg)).toBe('rgb(255, 241, 199)');
      const mdSize = await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.fontSize = 'var(--text-md)';
        document.body.append(probe);
        const size = parseFloat(getComputedStyle(probe).fontSize);
        probe.remove();
        return size;
      });

      await openAllStories(page);
      const whale = FULL_STORIES.find(
        (article) => article.id === 'blue-whale',
      )!;
      await page
        .locator('[data-article-card="blue-whale"] [data-article-open]')
        .click();
      const reader = page.getByRole('dialog', { name: whale.title });
      await expect(reader).toBeVisible();

      const specs = [
        {
          box: '[data-reader-weird]',
          label: '[data-reader-weird-label]',
          text: '[data-reader-weird-text]',
          background: wondersBg,
          color: white,
          titleFont: true,
        },
        {
          box: '[data-reader-glossary]',
          label: '[data-reader-glossary-label]',
          text: '.reader__glossary-meaning',
          background: wordBg,
          color: wordInk,
          titleFont: false,
        },
        {
          box: '[data-reader-mystery]',
          label: '[data-reader-mystery-label]',
          text: '[data-reader-mystery-text]',
          background: notebookBg,
          color: white,
          titleFont: false,
        },
      ];

      for (const spec of specs) {
        const box = reader.locator(spec.box);
        await box.scrollIntoViewIfNeeded();
        await expect(box).toBeVisible();
        const styleInfo = await box.evaluate(
          (node, selectors) => {
            const s = getComputedStyle(node);
            const label = node.querySelector(selectors.label)!;
            const text = node.querySelector(selectors.text)!;
            const ls = getComputedStyle(label);
            const ts = getComputedStyle(text);
            return {
              background: s.backgroundColor,
              radius: s.borderRadius,
              padding: [
                s.paddingTop,
                s.paddingRight,
                s.paddingBottom,
                s.paddingLeft,
              ],
              border: [
                s.borderTopWidth,
                s.borderRightWidth,
                s.borderBottomWidth,
                s.borderLeftWidth,
              ],
              shadow: s.boxShadow,
              medallions: node.querySelectorAll('.wb-medallion').length,
              labelSize: parseFloat(ls.fontSize),
              labelFamily: ls.fontFamily,
              labelTransform: ls.textTransform,
              labelSpacing: ls.letterSpacing,
              labelColor: ls.color,
              labelOverflow: ls.overflow,
              textSize: parseFloat(ts.fontSize),
              textFamily: ts.fontFamily,
              textColor: ts.color,
              textOverflow: ts.overflow,
            };
          },
          { label: spec.label, text: spec.text },
        );
        expect(normalizeCssColor(styleInfo.background)).toBe(
          normalizeCssColor(spec.background),
        );
        expect(styleInfo.radius).toBe('28px');
        expect(styleInfo.padding).toEqual(['22px', '22px', '22px', '22px']);
        expect(styleInfo.border).toEqual(['0px', '0px', '0px', '0px']);
        expect(styleInfo.shadow).toBe('none');
        expect(styleInfo.medallions).toBe(0);
        expect(styleInfo.labelSize).toBeCloseTo(mdSize, 1);
        expect(styleInfo.textSize).toBeCloseTo(mdSize, 1);
        expect(styleInfo.labelFamily).toContain('Lexend');
        expect(styleInfo.labelTransform).toBe('none');
        expect(styleInfo.labelSpacing).toBe('normal');
        expect(styleInfo.labelOverflow).toBe('visible');
        expect(styleInfo.textOverflow).toBe('visible');
        expect(normalizeCssColor(styleInfo.labelColor)).toBe(
          normalizeCssColor(spec.color),
        );
        expect(normalizeCssColor(styleInfo.textColor)).toBe(
          normalizeCssColor(spec.color),
        );
        expect(styleInfo.textFamily.includes('Lexend')).toBe(spec.titleFont);

        for (const selector of [spec.label, spec.text]) {
          const ratio = await pixelTextContrast(page, box.locator(selector));
          expect(
            ratio,
            `${spec.box} ${selector} contrast in ${look}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }

      const gaps = await reader.evaluate((node) => {
        const box = (selector: string) =>
          node.querySelector(selector)!.getBoundingClientRect();
        const weirdEl = node.querySelector('[data-reader-weird]')!;
        const weird = weirdEl.getBoundingClientRect();
        const before = weirdEl.previousElementSibling!.getBoundingClientRect();
        const facts = box('[data-reader-facts]');
        const text = box('[data-reader-text]');
        const glossary = box('[data-reader-glossary]');
        const mystery = box('[data-reader-mystery]');
        return {
          aboveWeird: weird.top - before.bottom,
          belowWeird: facts.top - weird.bottom,
          aboveGlossary: glossary.top - text.bottom,
          aboveMystery: mystery.top - glossary.bottom,
        };
      });
      const gapValues = Object.values(gaps);
      expect(Math.min(...gapValues)).toBeGreaterThanOrEqual(12);
      expect(Math.max(...gapValues) - Math.min(...gapValues)).toBeLessThanOrEqual(
        2,
      );
    });
  }

  test('longest story color boxes never cut a word at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Phone size only');
    const longestWeird = [...FULL_STORIES].sort(
      (a, b) =>
        (b.weird_but_true?.length ?? 0) - (a.weird_but_true?.length ?? 0),
    )[0].weird_but_true!;
    const longestMystery = [...FULL_STORIES].sort(
      (a, b) => (b.mystery?.length ?? 0) - (a.mystery?.length ?? 0),
    )[0].mystery!;
    const glossaryLength = (story: (typeof FULL_STORIES)[number]) =>
      (story.glossary ?? []).reduce(
        (total, entry) => total + entry.word.length + entry.meaning.length,
        0,
      );
    const longestGlossary = [...FULL_STORIES].sort(
      (a, b) => glossaryLength(b) - glossaryLength(a),
    )[0].glossary!;

    const longStory = {
      id: 'test-long-boxes',
      category: 'space',
      title: 'Test Long Boxes Story',
      hook: 'Why does the test sky glow at night?',
      photo: 'saturn-rings.webp',
      photoAlt: 'A test planet with bright rings',
      body: 'The test sky glows at night. Kids can read this short test story.',
      scholarBody:
        'The test sky glows at night, and scientists keep asking why. This is the longer test story for older readers.',
      facts: ['The test sky glows at night.'],
      glossary: longestGlossary,
      mystery: longestMystery,
      weird_but_true: longestWeird,
    };

    await injectStories(page, [longStory]);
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
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await openAllStories(page);
    const card = page.locator(
      '[data-article-card="test-long-boxes"] [data-article-open]',
    );
    await expect(card).toBeVisible();
    await card.click();
    const reader = page.getByRole('dialog', { name: longStory.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-weird]')).toBeVisible();

    const report = await reader.evaluate((node) => {
      const specs = [
        {
          box: '[data-reader-weird]',
          texts: [
            '[data-reader-weird-label]',
            '[data-reader-weird-text]',
          ],
        },
        {
          box: '[data-reader-glossary]',
          texts: [
            '[data-reader-glossary-label]',
            '.reader__glossary-word',
            '.reader__glossary-meaning',
          ],
        },
        {
          box: '[data-reader-mystery]',
          texts: [
            '[data-reader-mystery-label]',
            '[data-reader-mystery-text]',
          ],
        },
      ];
      const overlap = (
        a: DOMRect,
        b: DOMRect,
      ) =>
        a.left < b.right &&
        b.left < a.right &&
        a.top < b.bottom &&
        b.top < a.bottom;
      return specs.map((spec) => {
        const box = node.querySelector(spec.box)!;
        const boxRect = box.getBoundingClientRect();
        const rex = box.querySelector('[data-rex-pose="peeking"]');
        const rexRect = rex ? rex.getBoundingClientRect() : null;
        const texts = spec.texts.flatMap((selector) =>
          [...box.querySelectorAll(selector)].map((el) => {
            const rect = el.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = [...range.getClientRects()].filter(
              (r) => r.width > 0 && r.height > 0,
            );
            return {
              selector,
              textOverflow: el.scrollWidth - el.clientWidth,
              heightOverflow: el.scrollHeight - el.clientHeight,
              overflowStyle: getComputedStyle(el).overflow,
              linesInsideBox: lines.every(
                (line) =>
                  line.left >= boxRect.left - 1 &&
                  line.right <= boxRect.right + 1 &&
                  line.top >= boxRect.top - 1 &&
                  line.bottom <= boxRect.bottom + 1,
              ),
              linesInViewport: lines.every(
                (line) =>
                  line.left >= -1 &&
                  line.right <= window.innerWidth + 1,
              ),
              linesClearOfRex:
                rexRect === null ||
                lines.every((line) => !overlap(line, rexRect)),
              insideBox:
                rect.left >= boxRect.left - 1 &&
                rect.right <= boxRect.right + 1 &&
                rect.top >= boxRect.top - 1 &&
                rect.bottom <= boxRect.bottom + 1,
            };
          }),
        );
        return {
          box: spec.box,
          boxOverflow: box.scrollWidth - box.clientWidth,
          heightOverflow: box.scrollHeight - box.clientHeight,
          inViewport:
            boxRect.left >= -1 &&
            boxRect.right <= window.innerWidth + 1,
          texts,
        };
      });
    });

    for (const box of report) {
      expect(box.boxOverflow, box.box).toBeLessThanOrEqual(1);
      expect(box.heightOverflow, box.box).toBeLessThanOrEqual(1);
      expect(box.inViewport, box.box).toBe(true);
      expect(box.texts.length).toBeGreaterThan(0);
      for (const text of box.texts) {
        expect(text.textOverflow, `${box.box} ${text.selector}`).toBeLessThanOrEqual(1);
        expect(text.heightOverflow, `${box.box} ${text.selector}`).toBeLessThanOrEqual(1);
        expect(text.overflowStyle, `${box.box} ${text.selector}`).toBe('visible');
        expect(text.linesInsideBox, `${box.box} ${text.selector}`).toBe(true);
        expect(text.linesInViewport, `${box.box} ${text.selector}`).toBe(true);
        expect(text.linesClearOfRex, `${box.box} ${text.selector}`).toBe(true);
        expect(text.insideBox, `${box.box} ${text.selector}`).toBe(true);
      }
    }
  });

  test('story page keeps the shell controls and tabs live while Back returns to the story', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const overlayState = () =>
      page.evaluate(() => window.history.state?.wonderbookOverlay ?? null);
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    // T-FIX20: only the page content is inert, so the shell controls stay
    // live and the page panel never announces aria-modal.
    await expect(reader).not.toHaveAttribute('aria-modal');
    expect(
      await page
        .locator('main.content')
        .evaluate((node) => node.hasAttribute('inert')),
    ).toBe(true);
    expect(
      await page
        .locator('.app-shell')
        .evaluate((node) => node.hasAttribute('inert')),
    ).toBe(false);

    await expect(page.locator('.app-shell > header')).toHaveCount(0);
    if (testInfo.project.name === 'tablet') {
      // T-NEW21c: the rail's reader picture opens My Trophies on top of the
      // story; the sound and lock controls live there now. Back returns to it.
      await goToTrophies(page);
      await expect(page.locator('[data-trophies-panel]')).toBeVisible();
      const sound = soundButton(page);
      const soundBefore = await sound.getAttribute('data-sound-state');
      await sound.click();
      await expect(sound).not.toHaveAttribute('data-sound-state', soundBefore!);
      // My Trophies covers the story for now, and the story stays open below.
      await expect(page.locator('.overlay--page')).toHaveCount(1);
      await expect(reader).toBeHidden();

      // The lock opens the parent gate on top of My Trophies; Back returns
      // to My Trophies, and one more Back returns to the story.
      await parentsButton(page).click();
      const gate = page.getByRole('dialog', { name: copy.parents.title });
      await expect(gate).toBeVisible();
      await page.goBack();
      await expect(gate).toBeHidden();
      await expect(page.locator('[data-trophies-panel]')).toBeVisible();
      await page.goBack();
      await expect(page.locator('[data-trophies-panel]')).toBeHidden();
      await expect(reader).toBeVisible();
    } else {
      await expect(page.locator('[data-trophies-trigger]')).toHaveCount(0);
    }

    if (testInfo.project.name === 'phone') {
      // The bottom story bar takes the tab bar's place until Back returns.
      await expect(page.locator('.story-bar')).toBeVisible();
      await expect(page.locator('.tabbar')).toBeHidden();
      await page.goBack();
      await expect(reader).toBeHidden();
      await expect(page.locator('.tabbar')).toBeVisible();
      await expect(shelf).toBeVisible();
      return;
    }

    // Tapping Notebook closes the story page through the overlay history and
    // shows the notebook, so Back never reopens the hidden story.
    await page.locator('.tabbar [data-tab="notebook"]').click();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect
      .poll(overlayState)
      .toBeNull();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();

    // Tapping the active Explore tab closes an open story too.
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(shelf).toBeVisible();
    await openAllStories(page);
    const beforeReopen = await overlayState();
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reopened = page.getByRole('dialog', { name: whale.title });
    await expect(reopened).toBeVisible();
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(reopened).toBeHidden();
    await expect(shelf).toBeVisible();
    await expect.poll(overlayState).toBe(beforeReopen);
    await page.goBack();
    await expect(reopened).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('modals portal out of the inert shell, restore focus, and keep primary ink at Extra large text', async ({
    page,
  }) => {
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
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    const opener = page.locator(
      '[data-article-card="blue-whale"] [data-article-open]',
    );
    await opener.click();
    const dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();

    // T-FIX20: the portal sits outside the shell, so a page story keeps the
    // header and tabs live while only the page content is made inert.
    const placement = await dialog.evaluate((panel) => ({
      insideShell: panel.closest('.app-shell') !== null,
      portalParentIsBody: panel.parentElement?.parentElement === document.body,
      shellInert:
        document.querySelector('.app-shell')?.hasAttribute('inert') ?? false,
      contentInert:
        document
          .querySelector('main.content')
          ?.hasAttribute('inert') ?? false,
      dialogInert: panel.closest('[inert]') !== null,
    }));
    expect(placement.insideShell).toBe(false);
    expect(placement.portalParentIsBody).toBe(true);
    expect(placement.shellInert).toBe(false);
    expect(placement.contentInert).toBe(true);
    expect(placement.dialogInert).toBe(false);

    // Story text reads in primary ink instead of faded secondary ink.
    const inkPrimary = await computedToken(page, '--ink-primary');
    await expect
      .poll(() =>
        dialog
          .locator('[data-reader-text]')
          .evaluate((node) => getComputedStyle(node).color),
      )
      .toBe(inkPrimary);
    expect(
      await dialog
        .locator('[data-reader-body]')
        .evaluate((node) => getComputedStyle(node).color),
    ).toBe(inkPrimary);

    // At Extra large text the single 56px Back button stays inside the top bar
    // on phones, and inside the photo head on the two-pane tablet reader.
    await expect(dialog.locator('[data-overlay-close]')).toHaveCount(0);
    const back = dialog.locator('[data-reader-back]');
    const backBox = await back.boundingBox();
    const panelBox = await dialog.boundingBox();
    expect(backBox).not.toBeNull();
    expect(panelBox).not.toBeNull();
    expect(backBox!.width).toBeGreaterThanOrEqual(56);
    expect(backBox!.height).toBeGreaterThanOrEqual(56);
    expect(backBox!.x).toBeGreaterThanOrEqual(panelBox!.x - 1);
    expect(backBox!.x + backBox!.width).toBeLessThanOrEqual(
      panelBox!.x + panelBox!.width + 1,
    );
    if ((page.viewportSize()?.width ?? 0) < 900) {
      const barBox = await dialog.locator('[data-modal-bar]').boundingBox();
      expect(barBox).not.toBeNull();
      expect(backBox!.y).toBeGreaterThanOrEqual(barBox!.y - 1);
      expect(backBox!.y + backBox!.height).toBeLessThanOrEqual(
        barBox!.y + barBox!.height + 1,
      );
      expect(
        Math.abs(
          backBox!.y +
            backBox!.height / 2 -
            (barBox!.y + barBox!.height / 2),
        ),
      ).toBeLessThanOrEqual(2);
    } else {
      const headBox = await dialog.locator('.reader__head').boundingBox();
      expect(headBox).not.toBeNull();
      expect(backBox!.y).toBeGreaterThanOrEqual(headBox!.y - 1);
      expect(backBox!.y + backBox!.height).toBeLessThanOrEqual(
        headBox!.y + headBox!.height + 1,
      );
      await expect(dialog.locator('[data-modal-bar]')).toBeHidden();
    }

    // Escape closes the portal, lifts inert, and returns focus to the opener.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    expect(
      await page
        .locator('.app-shell')
        .evaluate((shell) => shell.hasAttribute('inert')),
    ).toBe(false);
    expect(
      await page
        .locator('main.content')
        .evaluate((content) => content.hasAttribute('inert')),
    ).toBe(false);

    // Android/browser Back still closes the portal and restores focus.
    await opener.click();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('reader title and hook step with the text size under a flat eyebrow', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);

    const shelf = page.locator('[data-explore-shelf]');
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;

    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();

    const dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-reader-body]')).toBeVisible();

    // The shelf name leaves the screen on every size (T-NEW12a/T-NEW16) and
    // stays in the tree for screen readers.
    const eyebrow = dialog.locator('[data-reader-eyebrow]');
    await expect(eyebrow).toHaveText(copy.explore.categories.animals);
    const eyebrowStyle = await eyebrow.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        transform: style.textTransform,
        background: style.backgroundColor,
        radius: style.borderTopLeftRadius,
        borderWidth: style.borderTopWidth,
        position: style.position,
        clipPath: style.clipPath,
        width: style.width,
        height: style.height,
      };
    });
    expect(eyebrowStyle.transform).toBe('uppercase');
    expect(eyebrowStyle.background).toBe('rgba(0, 0, 0, 0)');
    expect(parseFloat(eyebrowStyle.radius)).toBe(0);
    expect(parseFloat(eyebrowStyle.borderWidth)).toBe(0);
    expect(eyebrowStyle.position).toBe('absolute');
    expect(eyebrowStyle.clipPath).toBe('inset(50%)');
    expect(eyebrowStyle.width).toBe('1px');
    expect(eyebrowStyle.height).toBe('1px');

    const heroBox = await dialog
      .locator('[data-reader-photo="blue-whale"]')
      .boundingBox();
    const titleBox = await dialog
      .locator('#article-reader-title')
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(heroBox!.y + heroBox!.height).toBeLessThanOrEqual(titleBox!.y + 1);

    // Title, hook and body use the shared type scale: a 32px title, a 24px
    // line box (1.15 ratio) and a 19px hook over the 19px Explorer body.
    const metrics = () =>
      dialog.evaluate((node) => {
        const size = (selector: string) =>
          parseFloat(
            getComputedStyle(node.querySelector(selector)!).fontSize,
          );
        const title = node.querySelector('#article-reader-title')!;
        const titleSize = parseFloat(getComputedStyle(title).fontSize);
        const hook = node.querySelector('.reader__hook')!;
        return {
          body: size('[data-reader-body]'),
          title: titleSize,
          titleLine: parseFloat(getComputedStyle(title).lineHeight),
          titleColor: getComputedStyle(title).color,
          hook: size('.reader__hook'),
          hookColor: getComputedStyle(hook).color,
        };
      });

    const base = await metrics();
    expect(base.body).toBeCloseTo(19, 0);
    expect(base.title).toBeCloseTo(32, 0);
    expect(base.title / base.body).toBeCloseTo(32 / 19, 2);
    expect(base.titleLine / base.title).toBeCloseTo(1.15, 1);
    expect(base.hook).toBeCloseTo(19, 0);
    const white = await computedToken(page, '--ink-on-jewel');
    expect(normalizeCssColor(base.titleColor)).toBe(normalizeCssColor(white));
    expect(normalizeCssColor(base.hookColor)).toBe(normalizeCssColor(white));

    // A+ grows the whole hierarchy, so the page keeps the same rhythm.
    await dialog.locator('[data-reader-size-toggle]').click();
    await dialog.locator('[data-reader-font="larger"]').click();
    const bigger = await metrics();
    expect(bigger.body).toBeGreaterThan(base.body);
    expect(bigger.title).toBeGreaterThan(base.title);
    expect(bigger.title / bigger.body).toBeCloseTo(32 / 19, 2);
    expect(bigger.hook).toBeGreaterThan(base.hook);

    // T-FIX25: the open Aa panel owns the first Back press, so it closes
    // only the panel and the story stays open.
    await page.goBack();
    await expect(dialog.locator('[data-reader-size-pop]')).toHaveCount(0);
    await expect(dialog).toBeVisible();

    // Android / browser Back still closes the reader one level.
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  const storyTopSizes = [
    { width: 390, height: 844, xlarge: false },
    { width: 360, height: 740, xlarge: true },
    { width: 750, height: 1130, xlarge: false },
  ] as const;

  for (const size of storyTopSizes) {
    test(`T-NEW12a: story top at ${size.width}x${size.height}${size.xlarge ? ' with Extra large text' : ''}`, async ({
      page,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== 'phone',
        'Phone and upright tablet sizes only',
      );
      if (size.xlarge) {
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
      }
      await page.setViewportSize({ width: size.width, height: size.height });
      // The suite defaults to reduced motion; the 390 test opts in to check
      // the one quiet slide up, and the other sizes keep it off.
      if (size.width === 390) {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
      }
      await page.goto('/');
      const longest = [...FULL_STORIES].sort(
        (a, b) => b.title.length - a.title.length,
      )[0];
      const article = size.xlarge
        ? longest
        : FULL_STORIES.find((entry) => entry.id === 'blue-whale')!;
      if (size.xlarge) {
        await searchFor(page, 'Philippines');
      } else {
        await openAllStories(page);
      }
      await page.locator(`[data-article-open="${article.id}"]`).click();
      const reader = page.getByRole('dialog', { name: article.title });
      await expect(reader).toBeVisible();
      await expect(reader.locator('[data-reader-body]')).toBeVisible();

      // T-NEW12a: the photo runs edge to edge, about 330px high at 390px
      // wide, with no border, no round corners and no caption line.
      const photoButton = reader.locator('[data-reader-photo-open]');
      const photoBox = await photoButton.boundingBox();
      expect(photoBox).not.toBeNull();
      expect(Math.abs(photoBox!.x)).toBeLessThanOrEqual(1);
      expect(photoBox!.x + photoBox!.width).toBeGreaterThanOrEqual(
        size.width - 1,
      );
      expect(
        Math.abs(photoBox!.height - Math.min(330, size.width * 0.85)),
      ).toBeLessThanOrEqual(2);
      const heroStyle = await photoButton.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          border: parseFloat(style.borderTopWidth),
          radius: parseFloat(style.borderTopLeftRadius),
          shadow: style.boxShadow,
        };
      });
      expect(heroStyle.border).toBe(0);
      expect(heroStyle.radius).toBe(0);
      expect(heroStyle.shadow).toBe('none');
      await expect(reader.locator('[data-reader-photo-caption]')).toBeHidden();
      expect(
        await reader
          .locator('[data-reader-photo]')
          .evaluate((node) => getComputedStyle(node).objectFit),
      ).toBe('cover');

      // Under the photo, the shelf-color block holds the title and hook in
      // white, and the shelf name stays only for screen readers.
      const head = reader.locator('.reader__head');
      const sheet = reader.locator('.reader__sheet');
      const darkToken = `--${shelfById(article.category)!.colorToken}-dark`;
      expect(
        normalizeCssColor(
          await head.evaluate((node) => getComputedStyle(node).backgroundColor),
        ),
      ).toBe(normalizeCssColor(await computedToken(page, darkToken)));
      const title = reader.locator('#article-reader-title');
      const hook = reader.locator('.reader__hook');
      await expect(title).toHaveText(article.title);
      const textStyles = await reader.evaluate((node) => {
        const titleEl = node.querySelector('#article-reader-title')!;
        const hookEl = node.querySelector('.reader__hook')!;
        const sizeToken = (token: string) => {
          const probe = document.createElement('span');
          probe.style.fontSize = `var(${token})`;
          node.append(probe);
          const value = parseFloat(getComputedStyle(probe).fontSize);
          probe.remove();
          return value;
        };
        return {
          titleColor: getComputedStyle(titleEl).color,
          hookColor: getComputedStyle(hookEl).color,
          titleSize: parseFloat(getComputedStyle(titleEl).fontSize),
          hookSize: parseFloat(getComputedStyle(hookEl).fontSize),
          xl: sizeToken('--text-xl'),
          md: sizeToken('--text-md'),
        };
      });
      const white = await computedToken(page, '--ink-on-jewel');
      expect(normalizeCssColor(textStyles.titleColor)).toBe(
        normalizeCssColor(white),
      );
      expect(normalizeCssColor(textStyles.hookColor)).toBe(
        normalizeCssColor(white),
      );
      expect(textStyles.titleSize).toBeGreaterThanOrEqual(textStyles.xl - 0.1);
      expect(textStyles.titleSize).toBeGreaterThanOrEqual(32);
      expect(textStyles.hookSize).toBeCloseTo(textStyles.md, 1);
      for (const [label, target] of [
        ['title', title],
        ['hook', hook],
      ] as const) {
        const ratio = await pixelTextContrast(page, target);
        expect(
          ratio,
          `${label} white contrast at ${size.width}`,
        ).toBeGreaterThanOrEqual(4.5);
      }

      const eyebrow = reader.locator('[data-reader-eyebrow]');
      await expect(eyebrow).toHaveText(
        copy.explore.categories[article.category],
      );
      const eyebrowStyle = await eyebrow.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          clip: style.clipPath,
          width: style.width,
          height: style.height,
        };
      });
      expect(eyebrowStyle.clip).toBe('inset(50%)');
      expect(eyebrowStyle.width).toBe('1px');
      expect(eyebrowStyle.height).toBe('1px');

      // The longest title breaks only between words and never overflows.
      const titleFit = await title.evaluate((node) => {
        const style = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        return {
          overflow: node.scrollWidth - node.clientWidth,
          overflowWrap: style.overflowWrap,
          wordBreak: style.wordBreak,
          left: box.left,
          right: box.right,
          pageOverflow:
            document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(titleFit.overflow).toBeLessThanOrEqual(1);
      expect(titleFit.overflowWrap).toBe('normal');
      expect(titleFit.wordBreak).toBe('normal');
      expect(titleFit.left).toBeGreaterThanOrEqual(0);
      expect(titleFit.right).toBeLessThanOrEqual(size.width + 1);
      expect(titleFit.pageOverflow).toBeLessThanOrEqual(1);

      // The white sheet rises 32px over the dark block and keeps the page
      // color token, with the one quiet slide up.
      const sheetInfo = await sheet.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          background: style.backgroundColor,
          radius: style.borderTopLeftRadius,
          animation: style.animationName,
          duration: style.animationDuration,
        };
      });
      expect(normalizeCssColor(sheetInfo.background)).toBe(
        normalizeCssColor(await computedToken(page, '--surface-card')),
      );
      const sheetRadius = await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.borderTopLeftRadius = 'var(--radius-sheet)';
        document.body.append(probe);
        const radius = getComputedStyle(probe).borderTopLeftRadius;
        probe.remove();
        return radius;
      });
      expect(sheetInfo.radius).toBe(sheetRadius);
      if (size.width === 390) {
        expect(sheetInfo.animation).toBe('reader-sheet-rise');
        expect(sheetInfo.duration).toBe('0.2s');
      } else {
        expect(sheetInfo.animation).toBe('none');
      }
      await expect
        .poll(() => sheet.evaluate((node) => getComputedStyle(node).transform))
        .toBe('none');
      const headBox = await head.boundingBox();
      const sheetBox = await sheet.boundingBox();
      expect(headBox).not.toBeNull();
      expect(sheetBox).not.toBeNull();
      expect(
        Math.abs(sheetBox!.y - (headBox!.y + headBox!.height - 32)),
      ).toBeLessThanOrEqual(1.5);

      // Space keeps the same shelf head and token sheet.
      if (size.width === 390) {
        await page.evaluate(() =>
          document.documentElement.setAttribute('data-theme', 'space'),
        );
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          'space',
        );
        expect(
          normalizeCssColor(
            await head.evaluate(
              (node) => getComputedStyle(node).backgroundColor,
            ),
          ),
        ).toBe(normalizeCssColor(await computedToken(page, darkToken)));
        expect(
          normalizeCssColor(
            await sheet.evaluate(
              (node) => getComputedStyle(node).backgroundColor,
            ),
          ),
        ).toBe(normalizeCssColor(await computedToken(page, '--surface-card')));
        expect(await pixelTextContrast(page, title)).toBeGreaterThanOrEqual(
          4.5,
        );
      }

      await page.goBack();
      await expect(reader).toBeHidden();

      // The longest single story word also fits at 360x740 Extra large.
      if (size.xlarge) {
        await searchFor(page, 'Therizinosaurus');
        await page.locator('[data-article-open="therizinosaurus"]').click();
        const dino = page.getByRole('dialog', { name: 'Therizinosaurus' });
        await expect(dino).toBeVisible();
        const dinoFit = await dino
          .locator('#article-reader-title')
          .evaluate((node) => ({
            overflow: node.scrollWidth - node.clientWidth,
            left: node.getBoundingClientRect().left,
            right: node.getBoundingClientRect().right,
            pageOverflow:
              document.documentElement.scrollWidth - window.innerWidth,
          }));
        expect(dinoFit.overflow).toBeLessThanOrEqual(1);
        expect(dinoFit.left).toBeGreaterThanOrEqual(0);
        expect(dinoFit.right).toBeLessThanOrEqual(size.width + 1);
        expect(dinoFit.pageOverflow).toBeLessThanOrEqual(1);
        await page.goBack();
        await expect(dino).toBeHidden();
      }
    });
  }

  test('reader caps line length, matches facts weight, focuses Blue Whale and keeps meanings readable', async ({
    page,
  }, testInfo) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    expect(whale.photoFocus).toBe('65% 60%');

    await page.goto('/');
    await openAllStories(page);
    // The shelf card and the reader hero both honor the story focus point.
    const cardPhoto = page.locator('[data-article-photo="blue-whale"]');
    expect(
      await cardPhoto.evaluate((node) => getComputedStyle(node).objectPosition),
    ).toBe('65% 60%');

    await page.locator('[data-article-open="blue-whale"]').click();
    const dialog = page.getByRole('dialog', { name: whale.title });
    await expect(dialog).toBeVisible();
    expect(
      await dialog
        .locator('[data-reader-photo]')
        .evaluate((node) => getComputedStyle(node).objectPosition),
    ).toBe('65% 60%');

    // A story without photoFocus keeps the default calm focus point.
    const otherCard = page.locator('[data-article-photo="petra"]');
    expect(
      await otherCard.evaluate((node) => getComputedStyle(node).objectPosition),
    ).not.toBe('65% 60%');

    // Story prose and Word to know cap at 640px and center in the pane that
    // holds them: the modal body on phones, the right sheet on tablets.
    const textBox = await dialog
      .locator('[data-reader-text]')
      .boundingBox();
    const glossaryBox = await dialog
      .locator('[data-reader-glossary]')
      .boundingBox();
    const phoneLayout = testInfo.project.name === 'phone';
    const pane = dialog.locator(phoneLayout ? '.modal__body' : '.reader__sheet');
    const paneBox = await pane.boundingBox();
    const inner = await pane.evaluate((node) => {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      return {
        left: box.left + parseFloat(style.paddingLeft),
        width:
          box.width -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight),
      };
    });
    expect(textBox).not.toBeNull();
    expect(glossaryBox).not.toBeNull();
    expect(paneBox).not.toBeNull();
    expect(textBox!.width).toBeLessThanOrEqual(640.5);
    expect(glossaryBox!.width).toBeLessThanOrEqual(640.5);
    if (!phoneLayout) {
      const expected = Math.min(640, inner.width);
      expect(Math.abs(textBox!.width - expected)).toBeLessThanOrEqual(2);
      expect(Math.abs(glossaryBox!.width - expected)).toBeLessThanOrEqual(2);
    }
    const sheetCenter = inner.left + inner.width / 2;
    expect(
      Math.abs(textBox!.x + textBox!.width / 2 - sheetCenter),
    ).toBeLessThanOrEqual(2);
    expect(
      Math.abs(glossaryBox!.x + glossaryBox!.width / 2 - sheetCenter),
    ).toBeLessThanOrEqual(2);

    // Quick facts read with the same weight and size as the story body, and
    // Word to know meanings never drop under 16px.
    const type = await dialog.evaluate((node) => {
      const body = node.querySelector('[data-reader-body]')!;
      const fact = node.querySelector('[data-reader-facts] .story__fact')!;
      const meaning = node.querySelector('.reader__glossary-meaning')!;
      const bodyStyle = getComputedStyle(body);
      const factStyle = getComputedStyle(fact);
      return {
        bodyWeight: bodyStyle.fontWeight,
        factWeight: factStyle.fontWeight,
        bodySize: parseFloat(bodyStyle.fontSize),
        factSize: parseFloat(factStyle.fontSize),
        meaningSize: parseFloat(getComputedStyle(meaning).fontSize),
      };
    });
    expect(type.factWeight).toBe(type.bodyWeight);
    expect(type.factSize).toBe(type.bodySize);
    expect(type.meaningSize).toBeGreaterThanOrEqual(16);

    // The dialog body scrolls with a thin scrollbar on every viewport.
    expect(
      await dialog
        .locator('.modal__body')
        .evaluate((node) => getComputedStyle(node).scrollbarWidth),
    ).toBe('thin');

    // Android / browser Back still closes the reader one level.
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Brachiosaurus keeps its head in the phone crop and updated photo alts are set', async ({
    page,
  }) => {
    const brachiosaurus = FULL_STORIES.find(
      (article) => article.id === 'brachiosaurus',
    )!;
    const ankylosaurus = FULL_STORIES.find(
      (article) => article.id === 'ankylosaurus',
    )!;
    const stegosaurus = FULL_STORIES.find(
      (article) => article.id === 'stegosaurus',
    )!;
    const therizinosaurus = FULL_STORIES.find(
      (article) => article.id === 'therizinosaurus',
    )!;
    expect(brachiosaurus.photoFocus).toBe('40% 0%');
    expect(ankylosaurus.photoAlt).toBe(
      'A life-size Ankylosaurus model with armor plates and a tail club in a museum',
    );
    expect(ankylosaurus.photoFocus).toBe('50% 50%');
    expect(stegosaurus.photoFocus).toBe('50% 100%');
    expect(therizinosaurus.photoAlt).toBe(
      'A painting of a feathered Therizinosaurus with two small young on gray',
    );

    await page.goto('/');
    await openAllStories(page);
    await showAllCards(page.locator('[data-explore-shelf]'));
    const cardPhoto = page.locator('[data-article-photo="brachiosaurus"]');
    await expect(cardPhoto).toBeVisible();
    expect(
      await cardPhoto.evaluate((node) => getComputedStyle(node).objectPosition),
    ).toBe('40% 0%');
  });

  test('tablet story blocks share one centered 640px left edge', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'tablet', 'tablet layout only');
    await page.goto('/');
    await openAllStories(page);

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const blocks = await reader.evaluate((node) => {
      const selectors = {
        prose: '[data-reader-body]',
        facts: '[data-reader-facts]',
        quiz: '[data-quiz-card]',
        next: '[data-reader-next]',
      };
      const copy = node.querySelector('.reader__head-copy')!.getBoundingClientRect();
      const sheet = node.querySelector('.reader__sheet') as HTMLElement;
      const sheetStyle = getComputedStyle(sheet);
      const innerWidth =
        sheet.getBoundingClientRect().width -
        parseFloat(sheetStyle.paddingLeft) -
        parseFloat(sheetStyle.paddingRight);
      return {
        head: { x: copy.x, width: copy.width },
        innerWidth,
        blocks: Object.fromEntries(
          Object.entries(selectors).map(([name, selector]) => {
            const box = node.querySelector(selector)!.getBoundingClientRect();
            return [name, { x: box.x, width: box.width }];
          }),
        ) as Record<string, { x: number; width: number }>,
      };
    });
    const expectedLineWidth = Math.min(640, blocks.innerWidth);
    for (const [name, box] of Object.entries(blocks.blocks)) {
      expect(
        Math.abs(box.x - blocks.blocks.prose.x),
        name,
      ).toBeLessThanOrEqual(2);
      expect(box.width, name).toBeLessThanOrEqual(640.5);
      expect(box.width, name).toBeLessThanOrEqual(blocks.innerWidth + 1);
      expect(Math.abs(box.width - expectedLineWidth), name).toBeLessThanOrEqual(
        2,
      );
    }
    const leftPane = await reader
      .locator('.reader__head')
      .boundingBox();
    expect(leftPane).not.toBeNull();
    expect(blocks.head.x).toBeGreaterThanOrEqual(leftPane!.x);
    expect(blocks.head.x + blocks.head.width).toBeLessThanOrEqual(
      leftPane!.x + leftPane!.width + 1,
    );

    await page.goBack();
    await expect(reader).toBeHidden();
    // One more Back leaves All stories for Explore home.
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);

    // Today's Discovery reuses the same reader and single left edge too.
    await page.getByRole('button', { name: copy.discovery.cta }).click();
    const discovery = page.getByRole('dialog');
    await expect(discovery).toBeVisible();
    const discoveryBlocks = await discovery.evaluate((node) => {
      const selectors = {
        prose: '[data-reader-body]',
        facts: '[data-reader-facts]',
      };
      const sheet = node.querySelector('.reader__sheet') as HTMLElement;
      const sheetStyle = getComputedStyle(sheet);
      const innerWidth =
        sheet.getBoundingClientRect().width -
        parseFloat(sheetStyle.paddingLeft) -
        parseFloat(sheetStyle.paddingRight);
      return {
        innerWidth,
        blocks: Object.fromEntries(
          Object.entries(selectors).map(([name, selector]) => {
            const box = node.querySelector(selector)!.getBoundingClientRect();
            return [name, { x: box.x, width: box.width }];
          }),
        ) as Record<string, { x: number; width: number }>,
      };
    });
    expect(
      Math.abs(
        discoveryBlocks.blocks.facts.x - discoveryBlocks.blocks.prose.x,
      ),
    ).toBeLessThanOrEqual(2);
    expect(
      Math.abs(
        discoveryBlocks.blocks.prose.width -
          Math.min(640, discoveryBlocks.innerWidth),
      ),
    ).toBeLessThanOrEqual(2);
    await page.goBack();
    await expect(discovery).toBeHidden();
  });

  test('Rex pops in once on Word to know and guide an empty search', async ({
    page,
  }, testInfo) => {
    // T-MOTION1: this test checks the one-shot pop-in before turning it off.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);

    // Empty search: the magnifying Rex turns a typo into a next step.
    await search.fill('zzzz');
    const empty = shelf.locator('[data-shelf-empty]');
    await expect(empty).toBeVisible();
    const emptyRex = empty.locator('[data-rex-pose="magnifying"]');
    await expect(emptyRex).toBeVisible();
    await expect(emptyRex).toHaveAttribute('alt', '');
    await expect(emptyRex).toHaveAttribute('aria-hidden', 'true');

    const emptyInfo = await emptyRex.evaluate((node) => {
      const img = node as HTMLImageElement;
      const style = getComputedStyle(img);
      return {
        loaded: img.complete && img.naturalWidth > 0,
        src: img.getAttribute('src') ?? '',
        sameOrigin: new URL(img.currentSrc).origin === window.location.origin,
        animation: style.animationName,
        duration: style.animationDuration,
        iterations: style.animationIterationCount,
        // Layout width, not the shrinking pop-in transform.
        width: parseFloat(style.width),
      };
    });
    expect(emptyInfo.loaded).toBe(true);
    expect(emptyInfo.src).toContain('media/mascot/rex-magnifying.webp');
    expect(emptyInfo.src).not.toMatch(/^https?:/);
    // The pose is bundled with the app, never fetched from a CDN.
    expect(emptyInfo.sameOrigin).toBe(true);
    // One crisp 350ms pop-in, never a looping cartoon.
    expect(emptyInfo.animation).toBe('rex-pop-in');
    expect(emptyInfo.duration).toBe('0.35s');
    expect(emptyInfo.iterations).toBe('1');
    expect(emptyInfo.width).toBeGreaterThanOrEqual(100);
    if (testInfo.project.name === 'tablet') {
      expect(emptyInfo.width).toBeGreaterThanOrEqual(120);
    }

    // Clearing the search removes the fallback and its mascot.
    await search.fill('');
    await expect(empty).toHaveCount(0);
    await page.locator('[data-search-back]').click();
    await expect(page.locator('[data-search-page]')).toHaveCount(0);

    // Reader: one Rex per story. The peeking mascot on Word to know stays;
    // Quick facts carry no mascot at all.
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const facts = reader.locator('[data-reader-facts]');
    await expect(facts).toBeVisible();
    await expect(reader.locator('[data-rex-pose]')).toHaveCount(1);
    await expect(facts.locator('[data-rex-pose]')).toHaveCount(0);
    const peek = reader.locator(
      '[data-reader-glossary] [data-rex-pose="peeking"]',
    );
    await expect(peek).toBeVisible();
    await expect(peek).toHaveAttribute('alt', '');

    // Reduced motion turns the pop-in off completely.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(
      await peek.evaluate((node) => getComputedStyle(node).animationName),
    ).toBe('none');

    // Android / browser Back still closes the reader one level.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('full-screen views close from one Back exit and compact dialogs from a 56px X', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const heading = page.getByRole('heading', {
      level: 1,
      name: copy.tabs.explore.title,
    });

    // Today's Discovery: one tap on Back leaves the story; no X or bottom close.
    const discovery = todaysDiscovery();
    const trigger = page.getByRole('button', { name: copy.discovery.cta });
    const story = page.getByRole('dialog', {
      name: discovery.title,
    });

    await trigger.click();
    await expect(story).toBeVisible();
    await expect(story).toHaveAttribute('data-modal-variant', 'page');
    const discoveryOverlay = await story.evaluate((panel) => {
      const style = getComputedStyle(panel.parentElement!);
      return {
        background: style.backgroundColor,
        backdropFilter: style.backdropFilter,
      };
    });
    expect(discoveryOverlay.background).toBe('rgba(0, 0, 0, 0)');
    expect(discoveryOverlay.backdropFilter).toBe('none');
    const storyBox = await story.boundingBox();
    expect(storyBox).not.toBeNull();
    await expect(page.locator('.app-shell > header')).toHaveCount(0);
    expect(storyBox!.y).toBeLessThanOrEqual(1);
    expect(storyBox!.y + storyBox!.height).toBeGreaterThanOrEqual(
      page.viewportSize()!.height - 1,
    );
    if (testInfo.project.name === 'phone') {
      expect(storyBox!.x).toBeLessThanOrEqual(1);
      expect(storyBox!.width).toBeGreaterThanOrEqual(PHONE.width - 1);
    } else {
      const discoveryRail = (await page.locator('.tabbar').boundingBox())!;
      expect(storyBox!.x).toBeGreaterThanOrEqual(
        discoveryRail.x + discoveryRail.width - 1,
      );
      expect(storyBox!.width).toBeGreaterThanOrEqual(TABLET.width - 148 - 1);
    }

    await expect(story.locator('[data-overlay-close]')).toHaveCount(0);
    expect(copy.explore.readerBack).toBe('Back');
    const back = story.locator('[data-reader-back]');
    await expect(back).toHaveText(copy.explore.readerBack);

    const backBox = await back.boundingBox();
    const panelBox = await story.boundingBox();
    expect(backBox).not.toBeNull();
    expect(panelBox).not.toBeNull();
    expect(backBox!.width).toBeGreaterThanOrEqual(56);
    expect(backBox!.height).toBeGreaterThanOrEqual(56);
    // The one exit sits on the left side of the pinned top bar.
    expect(backBox!.x).toBeLessThan(panelBox!.x + panelBox!.width / 2);
    expect(backBox!.y).toBeLessThan(panelBox!.y + 64);

    await back.click();
    await expect(story).toBeHidden();
    await expect(heading).toBeVisible();
    await expect(trigger).toBeFocused();

    // T-READER1b: the discovery page has no dimmed backdrop, so a corner tap
    // stays on the page and Android/browser Back closes it in one step.
    await trigger.click();
    await expect(story).toBeVisible();
    if (testInfo.project.name === 'phone') {
      await page.locator('.overlay').click({ position: { x: 4, y: 4 } });
    } else {
      // T-NEW16 fills the tablet top corner with the photo, so tap the blank
      // padding of the scrolling right pane instead.
      const headBox = (await story.locator('.reader__head').boundingBox())!;
      await page.locator('.overlay').click({
        position: { x: headBox.width + 10, y: 10 },
      });
    }
    await expect(story).toBeVisible();
    await page.goBack();
    await expect(story).toBeHidden();
    await expect(heading).toBeVisible();

    // The Explore reader carries the same single Back exit, and the pinned top
    // bar keeps its place while a long story scrolls in the body wrapper.
    // A short story fits a phone screen, so cap the body to force scrolling.
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-overlay-close]')).toHaveCount(0);

    const phoneLayout = testInfo.project.name === 'phone';
    if (phoneLayout) {
      const readerBody = reader.locator('[data-modal-body]');
      const scrolled = await readerBody.evaluate((body) => {
        (body as HTMLElement).style.maxHeight = '300px';
        body.scrollTop = body.scrollHeight;
        return body.scrollTop;
      });
      expect(scrolled).toBeGreaterThan(0);

      const readerPanel = await reader.boundingBox();
      const readerBar = await reader.locator('[data-modal-bar]').boundingBox();
      const readerBodyBox = await readerBody.boundingBox();
      const readerBack = await reader
        .locator('[data-reader-back]')
        .boundingBox();
      expect(readerPanel).not.toBeNull();
      expect(readerBar).not.toBeNull();
      expect(readerBodyBox).not.toBeNull();
      expect(readerBack).not.toBeNull();
      expect(readerBack!.y).toBeLessThan(readerPanel!.y + 64);
      // The pinned bar ends before the scrollable body begins, so scrolled
      // body text can never slide under the top controls.
      expect(readerBar!.y + readerBar!.height).toBeLessThanOrEqual(
        readerBodyBox!.y + 1,
      );
      expect(readerBack!.y + readerBack!.height).toBeLessThanOrEqual(
        readerBodyBox!.y + 1,
      );
    } else {
      // T-NEW16: the left pane with Back stays put while the right pane scrolls.
      const sheet = reader.locator('.reader__sheet');
      const scrolled = await sheet.evaluate((pane) => {
        pane.scrollTop = pane.scrollHeight;
        return pane.scrollTop;
      });
      expect(scrolled).toBeGreaterThan(0);
      const readerPanel = await reader.boundingBox();
      const readerBack = await reader
        .locator('[data-reader-back]')
        .boundingBox();
      const sheetBox = await sheet.boundingBox();
      expect(readerPanel).not.toBeNull();
      expect(readerBack).not.toBeNull();
      expect(sheetBox).not.toBeNull();
      expect(readerBack!.y).toBeLessThan(readerPanel!.y + 80);
      expect(readerBack!.x + readerBack!.width).toBeLessThanOrEqual(
        sheetBox!.x + 1,
      );
    }

    await reader.locator('[data-reader-back]').click();
    await expect(reader).toBeHidden();
    await expect(heading).toBeVisible();
  });

  test('reader shows a Word to know glossary that search can reach', async ({
    page,
  }, testInfo) => {
    // T-MOTION1: this test checks the peeking Rex pop-in animation.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Every Starter story ships at least one word, so no reader ends empty.
    for (const article of FULL_STORIES) {
      expect(article.glossary?.length, article.id).toBeGreaterThan(0);
      for (const entry of article.glossary ?? []) {
        expect(entry.word.trim(), article.id).not.toBe('');
        expect(entry.meaning.trim(), article.id).not.toBe('');
        expect(entry.meaning, article.id).not.toContain('—');
      }
    }

    const petra = FULL_STORIES.find((article) => article.id === 'petra')!;
    const glossary = petra.glossary ?? [];

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    const search = await searchBox(page);

    // In Petra "pressed" is only in the glossary meaning, so a hit proves the
    // mini-glossary is part of search and not just reader decoration.
    await search.fill('pressed');
    await expectOnlyRealMatches(
      shelf.locator('[data-article-card]'),
      'pressed',
    );
    await expect(
      shelf.locator('[data-article-card="petra"]'),
    ).toBeVisible();
    await search.fill('');
    await expect(shelf.locator('[data-article-card]')).toHaveCount(0);
    await page.locator('[data-search-back]').click();

    await openAllStories(page);
    await showAllCards(page.locator('[data-shelf-page]'));
    await shelf
      .locator('[data-article-card="petra"] [data-article-open]')
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const card = dialog.locator('[data-reader-glossary]');
    await expect(card).toBeVisible();
    await expect(card.locator('[data-reader-glossary-label]')).toHaveText(
      copy.explore.wordToKnow,
    );

    const items = card.locator('.reader__glossary-item');
    await expect(items).toHaveCount(glossary.length);
    for (const entry of glossary) {
      const item = card.locator(`[data-glossary-word="${entry.word}"]`);
      await expect(item).toBeVisible();
      await expect(item.locator('dt')).toHaveText(entry.word);
      await expect(item.locator('dd')).toHaveText(entry.meaning);
    }
    expect(await card.innerText()).not.toContain('—');

    // A flat read-only card with a readable word/meaning step, never a
    // pressable bevel, and no sideways overflow on either viewport.
    const layout = await card.evaluate((node) => {
      const style = getComputedStyle(node);
      const word = node.querySelector('dt')!;
      const meaning = node.querySelector('dd')!;
      return {
        shadow: style.boxShadow,
        overflow: node.scrollWidth - node.clientWidth,
        width: node.getBoundingClientRect().width,
        wordSize: parseFloat(getComputedStyle(word).fontSize),
        meaningSize: parseFloat(getComputedStyle(meaning).fontSize),
        meaningColor: getComputedStyle(meaning).color,
        background: getComputedStyle(node).backgroundColor,
      };
    });
    expect(layout.shadow).toBe('none');
    expect(layout.overflow).toBeLessThanOrEqual(1);
    expect(layout.wordSize).toBeGreaterThan(layout.meaningSize);
    expect(layout.meaningSize).toBeGreaterThanOrEqual(16);
    expect(
      contrastRatio(layout.meaningColor, layout.background),
    ).toBeGreaterThanOrEqual(4.5);

    const panelBox = await dialog.boundingBox();
    expect(panelBox).not.toBeNull();
    expect(layout.width).toBeLessThanOrEqual(panelBox!.width);

    // Rex peeks over the Word to know card, bundled and decorative.
    const peek = card.locator('[data-rex-pose="peeking"]');
    await expect(peek).toBeVisible();
    await expect(peek).toHaveAttribute('alt', '');
    await expect(peek).toHaveAttribute('aria-hidden', 'true');
    const peekInfo = await peek.evaluate((node) => {
      const img = node as HTMLImageElement;
      const style = getComputedStyle(img);
      return {
        loaded: img.complete && img.naturalWidth > 0,
        src: img.getAttribute('src') ?? '',
        animation: style.animationName,
        iterations: style.animationIterationCount,
        width: parseFloat(style.width),
      };
    });
    expect(peekInfo.loaded).toBe(true);
    expect(peekInfo.src).toContain('media/mascot/rex-peeking.webp');
    expect(peekInfo.src).not.toMatch(/^https?:/);
    expect(peekInfo.animation).toBe('rex-pop-in');
    expect(peekInfo.iterations).toBe('1');
    expect(peekInfo.width).toBeGreaterThanOrEqual(56);

    // Let the one-shot pop-in settle, then check Rex never covers the meanings.
    await peek.evaluate(async (node) => {
      await Promise.all(
        node.getAnimations().map((animation) =>
          animation.finished.catch(() => undefined),
        ),
      );
    });
    const peekBox = await peek.boundingBox();
    const cardBox = await card.boundingBox();
    expect(peekBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    expect(peekBox!.x).toBeGreaterThanOrEqual(panelBox!.x);
    expect(peekBox!.x + peekBox!.width).toBeLessThanOrEqual(
      panelBox!.x + panelBox!.width,
    );
    for (const entry of glossary) {
      const itemBox = await card
        .locator(`[data-glossary-word="${entry.word}"]`)
        .boundingBox();
      expect(itemBox).not.toBeNull();
      const overlaps =
        peekBox!.x < itemBox!.x + itemBox!.width &&
        itemBox!.x < peekBox!.x + peekBox!.width &&
        peekBox!.y < itemBox!.y + itemBox!.height &&
        itemBox!.y < peekBox!.y + peekBox!.height;
      expect(overlaps).toBe(false);
    }

    // On a phone, Rex peeks above the list so definitions get the full width.
    if (testInfo.project.name === 'phone') {
      const listBox = await card.locator('.reader__glossary-list').boundingBox();
      const meaningBox = await card
        .locator('.reader__glossary-meaning')
        .first()
        .boundingBox();
      expect(listBox).not.toBeNull();
      expect(meaningBox).not.toBeNull();
      expect(listBox!.y).toBeGreaterThanOrEqual(peekBox!.y + peekBox!.height - 1);
      expect(meaningBox!.width).toBeGreaterThan(cardBox!.width - 50);
    }

    // Back steps out of the story instead of leaving the app.
    await page.goBack();
    await expect(dialog).toBeHidden();
  });
});

test.describe('Story loader', () => {
  test('loads a story once, caches it, and peekStory reads the cached body', async () => {
    const id = 'loader-cache-test';
    const raw = {
      body: 'Short Explorer body.',
      scholarBody: 'Longer Scholar body.',
      facts: ['One fact.'],
      word_to_know: { word: 'Glow', meaning: 'A soft light.' },
    };
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls += 1;
      expect(String(input)).toContain(
        `packs/starter/stories/${id}.json`,
      );
      return new Response(JSON.stringify(raw), { status: 200 });
    }) as typeof fetch;
    try {
      expect(peekStory(id)).toBeUndefined();
      const first = loadStory(id);
      const second = loadStory(id);
      expect(second).toBe(first);
      const [a, b] = await Promise.all([first, second]);
      expect(calls).toBe(1);
      expect(b).toBe(a);
      expect(a.quiz).toEqual([]);
      expect(a.glossary).toEqual([{ word: 'Glow', meaning: 'A soft light.' }]);
      expect(peekStory(id)).toEqual(a);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('preloadStory starts the load and ignores failures', async () => {
    const id = 'loader-preload-test';
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          body: 'Preloaded body.',
          scholarBody: 'Preloaded Scholar body.',
          facts: [],
        }),
        { status: 200 },
      );
    }) as typeof fetch;
    try {
      preloadStory(id);
      const loaded = await loadStory(id);
      expect(calls).toBe(1);
      expect(loaded.body).toBe('Preloaded body.');
      expect(peekStory(id)).toEqual(loaded);
    } finally {
      globalThis.fetch = originalFetch;
    }

    const badId = 'loader-preload-bad-test';
    globalThis.fetch = (async () =>
      new Response('missing', { status: 404 })) as typeof fetch;
    try {
      preloadStory(badId);
      await expect(loadStory(badId)).rejects.toThrow(/was not found/);
      expect(peekStory(badId)).toBeUndefined();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('rejects a missing or bad story file and retries on the next call', async () => {
    const originalFetch = globalThis.fetch;
    const good = {
      body: 'Good body.',
      scholarBody: 'Good Scholar body.',
      facts: ['A good fact.'],
    };

    const checkBad = async (
      id: string,
      firstResponse: Response,
      pattern: RegExp,
    ) => {
      let calls = 0;
      globalThis.fetch = (async () => {
        calls += 1;
        return calls === 1
          ? firstResponse
          : new Response(JSON.stringify(good), { status: 200 });
      }) as typeof fetch;
      try {
        await expect(loadStory(id)).rejects.toThrow(pattern);
        expect(peekStory(id)).toBeUndefined();
        const loaded = await loadStory(id);
        expect(calls).toBe(2);
        expect(loaded.body).toBe('Good body.');
        expect(peekStory(id)).toEqual(loaded);
      } finally {
        globalThis.fetch = originalFetch;
      }
    };

    await checkBad(
      'loader-missing-test',
      new Response('missing', { status: 404 }),
      /was not found/,
    );
    await checkBad(
      'loader-bad-body-test',
      new Response(
        JSON.stringify({ body: '', scholarBody: 'ok', facts: [] }),
        { status: 200 },
      ),
      /Explorer text/,
    );
    await checkBad(
      'loader-bad-quiz-test',
      new Response(
        JSON.stringify({
          ...good,
          quiz: [{ prompt: 'Pick one', choices: [], answer: 0 }],
        }),
        { status: 200 },
      ),
      /choices and an answer/,
    );
  });

  test('mapped blue-whale body equals the bundled full story entry', async () => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    );
    expect(whale).toBeTruthy();
    const indexKeys = new Set([
      'id',
      'category',
      'tier',
      'title',
      'hook',
      'photo',
      'photoAlt',
      'photoFocus',
      'tags',
      'related',
      'search_words',
    ]);
    const expectedBody = Object.fromEntries(
      Object.entries(whale!).filter(([key]) => !indexKeys.has(key)),
    );

    const originalFetch = globalThis.fetch;
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify(blueWhaleStoryFile), {
        status: 200,
      });
    }) as typeof fetch;
    try {
      const body = await loadStory('blue-whale');
      expect(urls).toHaveLength(1);
      expect(urls[0]).toContain('packs/starter/stories/blue-whale.json');
      expect(body).toEqual(expectedBody);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test.describe('Story reader loads its own text', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
  const whaleStart = whale.body.slice(0, 48);
  const whaleFact = factsWithoutSizeRepeats(whale)[0];
  const whaleFile = '**/packs/starter/stories/blue-whale.json';

  test('shows photo and title with a calm loading block, then the story, facts and quiz', async ({
    page,
  }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(whaleFile, async (route) => {
      await gate;
      await route.continue();
    });

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    // Photo, shelf name, title and hook show straight away.
    await expect(
      reader.locator('[data-reader-photo="blue-whale"]'),
    ).toBeVisible();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      whale.title,
    );
    await expect(reader.locator('[data-reader-eyebrow]')).toHaveCount(1);
    await expect(reader.locator('.reader__hook')).toHaveText(whale.hook);

    // One plain parchment block, no words, spinner or taps below it.
    const loading = reader.locator('[data-reader-loading]');
    await expect(loading).toBeVisible();
    await expect(loading).toHaveAttribute('aria-busy', 'true');
    expect((await loading.innerText()).trim()).toBe('');
    await expect(loading.locator('svg, img')).toHaveCount(0);
    const loadingBox = await loading.boundingBox();
    const viewport = page.viewportSize();
    expect(loadingBox).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(loadingBox!.height).toBeGreaterThanOrEqual(
      viewport!.height * 0.55,
    );
    for (const selector of [
      '[data-reader-text]',
      '[data-reader-facts]',
      '[data-reader-weird]',
      '[data-reader-glossary]',
      '[data-reader-mystery]',
      '[data-quiz-card]',
      '[data-reader-read-it]',
      '[data-reader-next]',
      '[data-read-it]',
    ]) {
      await expect(reader.locator(selector)).toHaveCount(0);
    }

    release();
    await expect(loading).toHaveCount(0);
    await expect(reader.locator('[data-reader-text]')).toBeVisible();
    await expect(reader.locator('[data-reader-body]')).toContainText(
      whaleStart,
    );
    await expect(reader.locator('[data-reader-facts]')).toContainText(
      whaleFact,
    );
    await expect(reader.locator('[data-quiz-card]')).toBeVisible();
    await expect(reader.locator('[data-read-it]')).toBeVisible();
  });

  test('Back while the story file is loading closes the reader with no console error', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(whaleFile, async (route) => {
      await gate;
      await route.continue();
    });

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader.locator('[data-reader-loading]')).toBeVisible();

    const response = page.waitForResponse((item) =>
      item.url().includes('packs/starter/stories/blue-whale.json'),
    );
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();

    // The late answer arrives after the reader closed and is ignored.
    release();
    await response;
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve());
          });
        }),
    );
    expect(errors).toEqual([]);
    await expect(reader).toBeHidden();
  });

  test('a 404 story file shows the story error screen with Back, then the same story opens once the file works', async ({
    page,
  }) => {
    let missing = true;
    await page.route(whaleFile, async (route) => {
      if (missing) {
        await route.fulfill({ status: 404, body: 'missing' });
        return;
      }
      await route.continue();
    });

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const openWhale = async () => {
      await shelf
        .locator('[data-article-card="blue-whale"] [data-article-open]')
        .click();
    };

    await openWhale();
    const errorScreen = page.locator('[data-error-screen="story"]');
    await expect(errorScreen).toBeVisible();
    await expect(errorScreen).toContainText(copy.error.storyMessage);
    await expect(page.locator('[data-reader-loading]')).toHaveCount(0);

    await page.goBack();
    await expect(errorScreen).toHaveCount(0);
    await expect(shelf).toBeVisible();

    // The loader forgets the failed load, so tapping the story retries.
    missing = false;
    await openWhale();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-loading]')).toHaveCount(0);
    await expect(reader.locator('[data-reader-body]')).toContainText(
      whaleStart,
    );
  });

  test('a Keep exploring hop shows the next story own text and Back steps back one story', async ({
    page,
  }) => {
    const next = relatedStories(whale)[0];
    const nextStory = FULL_STORIES.find(
      (article) => article.id === next.id,
    )!;
    const nextStart = nextStory.body.slice(0, 48);

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog');
    await expect(reader.locator('#article-reader-title')).toHaveText(
      whale.title,
    );
    await expect(reader.locator('[data-reader-body]')).toContainText(
      whaleStart,
    );

    await reader.locator(`[data-reader-next-story="${next.id}"]`).click();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      next.title,
    );
    await expect(reader.locator('[data-reader-loading]')).toHaveCount(0);
    await expect(
      reader.locator(`[data-reader-photo="${next.id}"]`),
    ).toBeVisible();
    await expect(reader.locator('[data-reader-body]')).toContainText(
      nextStart,
    );
    await expect(reader.locator('[data-reader-body]')).not.toContainText(
      whaleStart,
    );

    await page.goBack();
    await expect(reader).toBeVisible();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      whale.title,
    );
    await expect(
      reader.locator('[data-reader-photo="blue-whale"]'),
    ).toBeVisible();
    await expect(reader.locator('[data-reader-body]')).toContainText(
      whaleStart,
    );

    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });
});
