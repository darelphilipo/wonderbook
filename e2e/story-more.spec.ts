/* The end of a story: photos, the photo viewer and Keep exploring. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  READER_RELATED_COUNT,
  articlePhotoAlt,
  relatedStories,
} from '../src/content/explore';
import {
  FULL_STORIES,
  PHONE,
  TABLET,
  computedToken,
  contrastRatio,
  copy,
  injectStories,
  normalizeCssColor,
  seedKidMode,
  seedSeenBadges,
  openAllStories,
  showAllCards,
} from './helpers';

/** Escapes visible copy so it can be matched inside an accessible-name RegExp. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

test.describe('WonderBook explore feature: story more', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('T-NEW14c: a Space story shows photo cards without question hooks', async ({
    page,
  }) => {
    const spaceStory = FULL_STORIES.find(
      (article) => article.id === 'sun',
    )!;
    const pick = relatedStories(spaceStory).find(
      (candidate) =>
        candidate.category === 'space' &&
        candidate.hook.trim().endsWith('?'),
    )!;
    expect(pick).toBeTruthy();

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await showAllCards(shelf);
    await shelf
      .locator('[data-article-card="sun"] [data-article-open]')
      .click();
    const dialog = page.getByRole('dialog', { name: spaceStory.title });
    await expect(dialog).toBeVisible();
    const section = dialog.locator('[data-reader-next]');
    await expect(section.locator('[class*="next-hook"]')).toHaveCount(0);
    await expect(section.locator('[class*="next-more"]')).toHaveCount(0);
    const card = dialog.locator(`[data-reader-next-story="${pick.id}"]`);
    await expect(card).toBeVisible();
    await expect(card.locator('.shelf-card__title')).toHaveText(pick.title);
    await expect(card.locator('[data-reader-next-reason]')).not.toBeEmpty();
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('reader ends with three Keep exploring photo cards that open the next story at the top', async ({
    page,
  }, testInfo) => {
    // Every Starter story suggests two other real stories, never itself.
    for (const article of FULL_STORIES) {
      const picks = relatedStories(article);
      expect(picks).toHaveLength(READER_RELATED_COUNT);
      expect(new Set(picks.map((pick) => pick.id)).size).toBe(
        READER_RELATED_COUNT,
      );
      for (const pick of picks) {
        expect(pick.id).not.toBe(article.id);
      }
      // Stable order so reopening a story never shuffles its cards.
      expect(relatedStories(article).map((pick) => pick.id)).toEqual(
        picks.map((pick) => pick.id),
      );
    }

    // A pack's own `related` ids lead, and unknown ids fill from the shelf.
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const custom = relatedStories({
      ...whale,
      related: ['petra', 'not-a-real-story'],
    });
    expect(custom[0].id).toBe('petra');
    expect(custom).toHaveLength(READER_RELATED_COUNT);
    expect(custom[1].id).not.toBe('petra');
    expect(custom[1].id).not.toBe('blue-whale');
    expect(FULL_STORIES.map((article) => article.id)).toContain(
      custom[1].id,
    );

    // T-FIX24: the story just left is skipped when other picks can fill both
    // cards, so hops never ping-pong straight back.
    const avoiding = relatedStories(
      { ...whale, related: ['petra', 'giant-squid', 'narwhal'] },
      READER_RELATED_COUNT,
      ['petra'],
    );
    expect(avoiding).toHaveLength(READER_RELATED_COUNT);
    expect(avoiding.map((pick) => pick.id)).not.toContain('petra');

    const next = relatedStories(whale);

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const section = dialog.locator('[data-reader-next]');
    await expect(section).toBeVisible();
    await expect(section.locator('[data-reader-next-label]')).toHaveText(
      copy.explore.keepExploring,
    );
    expect(await section.innerText()).not.toContain('—');

    const cards = section.locator('[data-reader-next-story]');
    await expect(cards).toHaveCount(READER_RELATED_COUNT);
    for (const pick of next) {
      const card = section.locator(`[data-reader-next-story="${pick.id}"]`);
      await expect(card).toBeVisible();
      const badge = copy.explore.categories[pick.category];
      // The accessible name comes from the visible badge, title and reason, so
      // speech-input users can read what is on screen (WCAG 2.5.3).
      expect(await card.getAttribute('aria-label')).toBeNull();
      const reason = (await card
        .locator('[data-reader-next-reason]')
        .innerText()).trim();
      expect(reason.length).toBeGreaterThan(0);
      await expect(card).toHaveAccessibleName(
        new RegExp(
          `${escapeRegExp(badge)}.*${escapeRegExp(pick.title)}.*${escapeRegExp(
            reason,
          )}`,
        ),
      );
      await expect(card).toContainText(badge);
      await expect(card).toContainText(pick.title);
      await expect(card.locator('[class*="next-hook"]')).toHaveCount(0);
      await expect(card.locator('[class*="next-more"]')).toHaveCount(0);
      await expect(card.locator('.shelf-card__fav')).toHaveCount(0);
    }

    // Cards are chunky 56px photo targets that fit the reading sheet.
    const panelBox = await dialog.boundingBox();
    const boxes = await cards.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
        };
      }),
    );
    expect(panelBox).not.toBeNull();
    expect(boxes).toHaveLength(READER_RELATED_COUNT);
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.width).toBeLessThanOrEqual(panelBox!.width);
    }
    const overflow = await section.evaluate(
      (node) => node.scrollWidth - node.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // The first card is wide and the next two sit side by side. Three across
    // needs 1100px (tested in `tablet-wide`), or long names are cut off.
    expect(boxes[0].width).toBeGreaterThan(boxes[1].width + 10);
    expect(Math.abs(boxes[1].y - boxes[2].y)).toBeLessThan(2);
    expect(boxes[2].x).toBeGreaterThanOrEqual(boxes[1].x + boxes[1].width - 1);
    expect(boxes[1].y).toBeGreaterThanOrEqual(boxes[0].y + boxes[0].height - 1);

    // Reading down the story, then tapping a card swaps the story and lands
    // back at the top of the new one in the same single dialog.
    const modalBody = dialog.locator('[data-modal-body]');
    const scroller =
      testInfo.project.name === 'phone'
        ? modalBody
        : dialog.locator('.reader__sheet');
    await scroller.evaluate((node) => {
      node.scrollTop = 300;
    });
    expect(
      await scroller.evaluate((node) => node.scrollTop),
    ).toBeGreaterThan(0);

    const pick = next[1];
    await section.locator(`[data-reader-next-story="${pick.id}"]`).click();

    await expect(dialog.locator('#article-reader-title')).toHaveText(pick.title);
    const pickStory = FULL_STORIES.find((article) => article.id === pick.id)!;
    await expectReaderBody(dialog, pickStory.body);
    await expect(
      dialog.locator(`[data-reader-photo="${pick.id}"]`),
    ).toBeVisible();
    expect(await page.getByRole('dialog').count()).toBe(1);
    await expect
      .poll(() => scroller.evaluate((node) => node.scrollTop))
      .toBe(0);
    expect(await modalBody.innerText()).not.toContain('—');

    // T-FIX24: each swap adds one history step, so Back returns to the story
    // the kid came from, and one more Back closes the reader to Explore.
    await page.goBack();
    await expect(dialog.locator('#article-reader-title')).toHaveText(
      whale.title,
    );
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('T-READER5: Keep exploring cards show loaded thumbnails and the reader photo has a quiet caption line', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
    const next = relatedStories(whale);

    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // The quiet line sits directly under the hero photo, matches the photo's
    // checked alt text, and stays hidden from screen readers so it is not
    // spoken twice. On phones the caption leaves the screen (T-NEW12a).
    const heroButton = dialog.locator('[data-reader-photo-open]');
    const hero = dialog.locator('[data-reader-photo="blue-whale"]');
    const expectedAlt = articlePhotoAlt(whale);
    await expect(hero).toHaveAttribute('alt', expectedAlt);
    const caption = dialog.locator('[data-reader-photo-caption]');
    await expect(caption).toHaveText(expectedAlt);
    await expect(caption).toHaveAttribute('aria-hidden', 'true');
    const heroBox = await heroButton.boundingBox();
    expect(heroBox).not.toBeNull();
    // T-NEW12a/T-NEW16: the caption leaves the screen on phones and tablets.
    await expect(caption).toBeHidden();
    const captionDisplay = await caption.evaluate(
      (node) => getComputedStyle(node).display,
    );
    expect(captionDisplay).toBe('none');

    // Both next-read cards carry their story's small thumbnail, with empty
    // alt text because the title sits beside it, using the shelf photo shape
    // and crop.
    const section = dialog.locator('[data-reader-next]');
    await expect(section).toBeVisible();
    const cards = section.locator('[data-reader-next-story]');
    await expect(cards).toHaveCount(next.length);
    expect(next).toHaveLength(READER_RELATED_COUNT);
    for (const pick of next) {
      const card = section.locator(`[data-reader-next-story="${pick.id}"]`);
      const photo = card.locator(`[data-reader-next-photo="${pick.id}"]`);
      await expect(photo).toBeVisible();
      await expect(photo).toHaveAttribute('alt', '');
      await expect
        .poll(() =>
          photo.evaluate((node) => {
            const img = node as HTMLImageElement;
            return img.complete && img.naturalWidth > 0;
          }),
        )
        .toBe(true);
      const photoInfo = await photo.evaluate((node) => {
        const img = node as HTMLImageElement;
        const style = getComputedStyle(img);
        const box = img.getBoundingClientRect();
        return {
          src: img.currentSrc || img.src,
          objectFit: style.objectFit,
          ratio: box.width / box.height,
          width: box.width,
        };
      });
      // A sharp phone screen loads the 800px photo, others the small one.
      expect(photoInfo.src).toMatch(new RegExp(`${pick.id}(-thumb)?\\.webp$`));
      expect(photoInfo.objectFit).toBe('cover');
      expect(photoInfo.width).toBeGreaterThan(0);
      const photoBox = await photo.boundingBox();
      const titleBox = await card
        .locator('.shelf-card__title')
        .boundingBox();
      const reasonBox = await card
        .locator('[data-reader-next-reason]')
        .boundingBox();
      expect(photoBox).not.toBeNull();
      expect(titleBox).not.toBeNull();
      expect(reasonBox).not.toBeNull();
      const cardBox = await card.boundingBox();
      expect(cardBox).not.toBeNull();
      expect(cardBox!.height).toBeGreaterThanOrEqual(56);
      // The photo fills the whole card and the words sit over its fade.
      expect(photoBox!.width).toBeGreaterThanOrEqual(cardBox!.width - 1);
      expect(photoBox!.height).toBeGreaterThanOrEqual(cardBox!.height - 1);
      expect(titleBox!.y).toBeGreaterThanOrEqual(photoBox!.y - 1);
      expect(titleBox!.y + titleBox!.height).toBeLessThanOrEqual(
        cardBox!.y + cardBox!.height + 1,
      );
      expect(reasonBox!.y).toBeGreaterThanOrEqual(
        titleBox!.y + titleBox!.height - 1,
      );
      expect(reasonBox!.y + reasonBox!.height).toBeLessThanOrEqual(
        cardBox!.y + cardBox!.height + 1,
      );
    }

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('Back from a Keep exploring story lands on the same cards, and a hop starts at the top', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);
    await showAllCards(page.locator('[data-explore-shelf]'));
    await page.locator('[data-article-open="pyramids-of-giza"]').click();
    const reader = page.getByRole('dialog');
    const cards = reader.locator('[data-reader-next-story]');
    const scrollTop = () =>
      reader.evaluate((node) =>
        Math.max(
          ...[
            node.querySelector('.reader__sheet'),
            node.querySelector('[data-modal-body]'),
          ].map((pane) => pane?.scrollTop ?? 0),
        ),
      );
    const places: number[] = [];
    for (let hop = 0; hop < 2; hop += 1) {
      await expect(cards).toHaveCount(READER_RELATED_COUNT);
      await cards.first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      places.push(await scrollTop());
      expect(places[hop]).toBeGreaterThan(200);
      const nextId = await cards.first().getAttribute('data-reader-next-story');
      await cards.first().click();
      await expect(reader.locator('#article-reader-title')).toHaveText(
        FULL_STORIES.find((story) => story.id === nextId)!.title,
      );
      await expect.poll(scrollTop).toBe(0);
    }
    for (const place of places.reverse()) {
      await page.goBack();
      await expect
        .poll(async () => Math.abs((await scrollTop()) - place))
        .toBeLessThanOrEqual(2);
      await expect(cards.first()).toBeInViewport();
    }
  });

  test('Back steps through 3 Keep exploring hops in order, then returns to Explore at the same scroll (T-FIX24)', async ({
    page,
  }) => {
    const titleFor = (id: string) =>
      FULL_STORIES.find((article) => article.id === id)!.title;
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    await showAllCards(shelf);
    const reader = page.getByRole('dialog');

    // Keep Explore scrolled down before opening Pyramids of Giza, the start of
    // the known Pyramids to Petra ping-pong pair.
    const scrolledTo = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>(
        '[data-article-open="pyramids-of-giza"]',
      );
      const cardTop = card
        ? card.getBoundingClientRect().top + window.scrollY
        : 0;
      window.scrollTo(0, Math.max(0, cardTop - 120));
      return window.scrollY;
    });
    expect(scrolledTo).toBeGreaterThan(0);

    await shelf.locator('[data-article-open="pyramids-of-giza"]').click();
    await expect(reader).toBeVisible();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('pyramids-of-giza'),
    );
    // Record the Explore scroll position once the story is open, then make sure
    // the whole trail returns to exactly that spot.
    const keptScroll = await page.evaluate(() => window.scrollY);
    expect(keptScroll).toBeGreaterThan(0);

    const visited = ['pyramids-of-giza'];
    // Hop 1 lands on Petra, whose default related ids point back at Pyramids.
    await reader.locator('[data-reader-next-story="petra"]').click();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('petra'),
    );
    await expect(
      reader.locator('[data-reader-next-story="pyramids-of-giza"]'),
    ).toHaveCount(0);
    visited.push('petra');

    // Two more hops pick the first offered card each time.
    for (let hop = 0; hop < 2; hop += 1) {
      const previousId = visited[visited.length - 1];
      const cards = reader.locator('[data-reader-next-story]');
      await expect(cards).toHaveCount(READER_RELATED_COUNT);
      const nextId = await cards.first().getAttribute('data-reader-next-story');
      expect(nextId).not.toBeNull();
      expect(nextId).not.toBe(previousId);
      await cards.first().click();
      await expect(reader.locator('#article-reader-title')).toHaveText(
        titleFor(nextId!),
      );
      // The story just left is never offered back while other picks exist.
      await expect(
        reader.locator(`[data-reader-next-story="${previousId}"]`),
      ).toHaveCount(0);
      await expect(cards).toHaveCount(READER_RELATED_COUNT);
      visited.push(nextId!);
    }

    // 3 hops: Back lands on each earlier story in order.
    for (let step = visited.length - 2; step >= 0; step -= 1) {
      await page.goBack();
      await expect(reader).toBeVisible();
      await expect(reader.locator('#article-reader-title')).toHaveText(
        titleFor(visited[step]),
      );
    }

    // The 4th Back returns to Explore with its scroll position kept.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(keptScroll);
  });

  test('Explore keeps the kid place across a Notebook tab switch and a 3-story Keep exploring chain (T-FIX38b)', async ({
    page,
  }) => {
    const titleFor = (id: string) =>
      FULL_STORIES.find((article) => article.id === id)!.title;
    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');

    // Switching to Notebook and back restores the home scroll position.
    const scrolledTo = await page.evaluate(() => {
      const rows = document.querySelector<HTMLElement>('[data-explore-rows]');
      const rowsTop = rows
        ? rows.getBoundingClientRect().top + window.scrollY
        : 0;
      window.scrollTo(0, Math.max(0, rowsTop - 140));
      return window.scrollY;
    });
    expect(scrolledTo).toBeGreaterThan(0);
    await page.locator('.tabbar [data-tab="notebook"]').click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(shelf).toBeVisible();
    expect(
      Math.abs((await page.evaluate(() => window.scrollY)) - scrolledTo),
    ).toBeLessThanOrEqual(2);

    // The story list now lives on All stories. Open a card lower down after
    // one Show more, then run a 3-story Keep exploring chain from it.
    await openAllStories(page);
    const shelfPage = page.locator('[data-shelf-page]');
    const cardSelector =
      '[data-shelf-page] [data-article-open="pyramids-of-giza"]';
    const more = shelfPage.locator('[data-show-more]');
    while (
      (await shelfPage.locator(cardSelector).count()) === 0 &&
      (await more.count()) > 0
    ) {
      await more.click();
    }
    const openedTop = await page.evaluate((selector) => {
      const card = document.querySelector<HTMLElement>(selector)!;
      const cardTop = card.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, Math.max(0, cardTop - 120));
      return document.querySelector<HTMLElement>(selector)!.getBoundingClientRect()
        .top;
    }, cardSelector);
    const beforeChain = await page.evaluate(() => window.scrollY);
    expect(beforeChain).toBeGreaterThan(0);

    const card = shelfPage.locator(
      '[data-article-open="pyramids-of-giza"]',
    );
    await card.click();
    const reader = page.getByRole('dialog');
    await expect(reader).toBeVisible();
    const heart = reader.locator('[data-reader-favorite]');
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'true');

    // 3 stories: Pyramids of Giza -> Petra -> one more Keep exploring hop.
    await reader.locator('[data-reader-next-story="petra"]').click();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('petra'),
    );
    const nextCards = reader.locator('[data-reader-next-story]');
    const nextId = await nextCards.first().getAttribute('data-reader-next-story');
    expect(nextId).not.toBeNull();
    await nextCards.first().click();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor(nextId!),
    );

    // Back walks the whole chain and returns to the same spot on All stories.
    await page.goBack();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('petra'),
    );
    await page.goBack();
    await expect(reader.locator('#article-reader-title')).toHaveText(
      titleFor('pyramids-of-giza'),
    );
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelfPage).toBeVisible();

    const cardTop = () =>
      page.evaluate((selector) => {
        const node = document.querySelector<HTMLElement>(selector);
        return node ? node.getBoundingClientRect().top : 0;
      }, cardSelector);
    await expect
      .poll(async () => Math.abs((await cardTop()) - openedTop))
      .toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => window.scrollY)).toBe(beforeChain);

    // Closing from the reader's Back button also keeps the same place.
    await card.click();
    await expect(reader).toBeVisible();
    await heart.click();
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await reader.locator('[data-reader-back]').click();
    await expect(reader).toBeHidden();
    await expect
      .poll(async () => Math.abs((await cardTop()) - openedTop))
      .toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => window.scrollY)).toBe(beforeChain);

    // Back to Explore home: with no heart or read left there are no picks.
    await page.goBack();
    await expect(shelfPage).toBeHidden();
    await expect(shelf.locator('[data-picked-for-you]')).toHaveCount(0);
  });

  test('reader photo opens a zoom lightbox with caption, credit and one-level Back', async ({
    page,
  }, testInfo) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const viewport = testInfo.project.name === 'phone' ? PHONE : TABLET;
    await page.goto('/');
    await openAllStories(page);

    const shelf = page.locator('[data-explore-shelf]');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    // The reader hero is a chunky tappable photo button, not a flat picture.
    const photoButton = reader.locator('[data-reader-photo-open]');
    await expect(photoButton).toBeVisible();
    await expect(photoButton).toHaveAccessibleName(
      copy.explore.openPhoto.replace('{title}', whale.title),
    );
    const photoButtonBox = await photoButton.boundingBox();
    expect(photoButtonBox).not.toBeNull();
    expect(photoButtonBox!.height).toBeGreaterThanOrEqual(56);
    await photoButton.click();

    const lightbox = page.locator('.overlay__panel--lightbox');
    await expect(lightbox).toBeVisible();
    // Only the top lightbox is exposed as a modal: the covered reader is inert
    // and hidden from TalkBack while the zoom plate is open.
    await expect(page.getByRole('dialog')).toHaveCount(1);
    const stackedOverlays = page.locator('.overlay');
    await expect(stackedOverlays).toHaveCount(2);
    await expect(stackedOverlays.first()).toHaveAttribute('aria-hidden', 'true');
    await expect(stackedOverlays.first()).toHaveAttribute('inert');
    await expect(
      stackedOverlays.first().locator('[role="dialog"]'),
    ).not.toHaveAttribute('aria-modal', 'true');
    await expect(lightbox).toHaveAttribute('aria-modal', 'true');
    expect(await lightbox.innerText()).not.toContain('—');

    // Caption sits in white on the dark fade at the bottom of the black page.
    const strip = lightbox.locator('[data-lightbox-caption-wrap]');
    const caption = lightbox.locator('[data-lightbox-caption]');
    await expect(caption).toHaveText(whale.photoAlt!);
    const inkOnHeader = await computedToken(page, '--ink-on-header');
    const photoBg = await computedToken(page, '--photo-bg');
    const stripStyle = await strip.evaluate((node) => {
      const figcaption = node.querySelector('figcaption');
      return {
        background: getComputedStyle(node).backgroundImage,
        color: figcaption ? getComputedStyle(figcaption).color : '',
      };
    });
    expect(stripStyle.background).toContain('linear-gradient');
    expect(stripStyle.color).toBe(inkOnHeader);
    expect(contrastRatio(stripStyle.color, photoBg)).toBeGreaterThanOrEqual(4.5);

    // Small credit line names the author and license from the bundled credits.
    await expect(lightbox.locator('[data-lightbox-credit]')).toContainText(
      'NMFS Northeast Fisheries Science Center (NOAA)',
    );
    await expect(lightbox.locator('[data-lightbox-credit]')).toContainText(
      'Public domain',
    );
    await expect(lightbox.locator('[data-lightbox-hint]')).toHaveText(
      copy.explore.photoZoomHint,
    );

    // 56px close X in the top-right corner of the dark stage.
    const close = lightbox.locator('[data-overlay-close]');
    const closeBox = await close.boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.width).toBeGreaterThanOrEqual(56);
    expect(closeBox!.height).toBeGreaterThanOrEqual(56);
    expect(closeBox!.x).toBeGreaterThan(viewport.width / 2);
    expect(closeBox!.y).toBeLessThan(70);

    // Photo loads at 1x; tapping the dark area leaves the lightbox open.
    const stage = lightbox.locator('[data-lightbox-stage]');
    const photo = lightbox.locator('[data-lightbox-photo="blue-whale"]');
    expect(
      await photo.evaluate((node) => {
        const img = node as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }),
    ).toBe(true);
    await expect(stage).toHaveAttribute('data-lightbox-scale', '1.00');
    await stage.click({ position: { x: 6, y: 6 } });
    await expect(lightbox).toBeVisible();

    // Double-tap / double-click toggles 2.5x, then back to 1x.
    await stage.dblclick();
    await expect(stage).toHaveAttribute('data-lightbox-scale', '2.50');
    expect(
      await photo.evaluate(
        (node) => new DOMMatrixReadOnly(getComputedStyle(node).transform).a,
      ),
    ).toBeCloseTo(2.5, 1);
    await stage.dblclick();
    await expect(stage).toHaveAttribute('data-lightbox-scale', '1.00');

    // Pinch zooms past 2.5x and stops at 4x; panning stays inside the photo edges.
    const stageBox = await stage.boundingBox();
    expect(stageBox).not.toBeNull();
    const cx = stageBox!.x + stageBox!.width / 2;
    const cy = stageBox!.y + stageBox!.height / 2;
    const sendPointer = async (
      type: string,
      pointerId: number,
      x: number,
      y: number,
    ) => {
      await stage.evaluate((node, event) => {
        node.dispatchEvent(
          new PointerEvent(event.type, {
            bubbles: true,
            cancelable: true,
            pointerId: event.pointerId,
            pointerType: 'touch',
            isPrimary: event.pointerId === 11,
            button: 0,
            buttons: event.type === 'pointerup' ? 0 : 1,
            clientX: event.x,
            clientY: event.y,
          }),
        );
      }, { type, pointerId, x, y });
    };
    await sendPointer('pointerdown', 11, cx - 30, cy);
    await sendPointer('pointerdown', 12, cx + 30, cy);
    await sendPointer('pointermove', 11, cx - 220, cy);
    await sendPointer('pointermove', 12, cx + 220, cy);
    await expect(stage).toHaveAttribute('data-lightbox-scale', '4.00');
    await sendPointer('pointerup', 11, cx - 220, cy);
    await sendPointer('pointermove', 12, cx + 3000, cy + 3000);
    await sendPointer('pointerup', 12, cx + 3000, cy + 3000);
    const panCheck = await photo.evaluate((node) => {
      const img = node as HTMLImageElement;
      const stageEl = img.closest('[data-lightbox-stage]') as HTMLElement;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(img).transform);
      return {
        x: matrix.e,
        y: matrix.f,
        scale: matrix.a,
        maxX: Math.max(0, (img.offsetWidth * matrix.a - stageEl.clientWidth) / 2),
        maxY: Math.max(0, (img.offsetHeight * matrix.a - stageEl.clientHeight) / 2),
      };
    });
    expect(panCheck.scale).toBeCloseTo(4, 1);
    expect(Math.abs(panCheck.x)).toBeLessThanOrEqual(panCheck.maxX + 1);
    expect(Math.abs(panCheck.y)).toBeLessThanOrEqual(panCheck.maxY + 1);

    // Back closes only the lightbox, leaving the reader open underneath.
    await page.goBack();
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    // The reader page is interactive again once the lightbox is gone, and as
    // a page overlay it never announces aria-modal (T-FIX20).
    await expect(page.locator('.overlay').first()).not.toHaveAttribute(
      'aria-hidden',
    );
    await expect(page.locator('.overlay').first()).not.toHaveAttribute('inert');
    await expect(reader).not.toHaveAttribute('aria-modal');
    // Focus lands back on the reader panel underneath the closed lightbox.
    await expect(reader).toBeFocused();

    // Reopening resets to 1x, and Escape also closes only the lightbox.
    await photoButton.click();
    await expect(lightbox).toBeVisible();
    await expect(stage).toHaveAttribute('data-lightbox-scale', '1.00');
    await page.keyboard.press('Escape');
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();

    // The close X closes only the lightbox too, then a second Back leaves the story.
    await photoButton.click();
    await expect(lightbox).toBeVisible();
    await lightbox.locator('[data-overlay-close]').click();
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('a story with extra photos shows the More photos strip and lightbox arrows move through them', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
    const extras = whale.more_photos!;
    expect(extras).toHaveLength(2);
    // Every real story now has extra photos, so inject a story without any.
    const noExtras = {
      id: 'test-no-more-photos',
      category: 'animals',
      title: 'Test No More Photos',
      hook: 'What does a story with no extra photos look like?',
      photo: 'blue-whale.webp',
      photoAlt: 'A blue whale swimming in the ocean',
      body: 'The test story has no extra photos.\n\nIt still reads in three parts.\n\nThe last part is here.',
      scholarBody:
        'The test story has no extra photos for Scholar readers.\n\nIt still reads in three parts.\n\nThe last part is here.',
      chunk_headings: ['First part', 'Second part', 'Third part'],
      facts: ['No extra photos means no strip.'],
    };
    await injectStories(page, [noExtras]);
    await page.goto('/');
    await openAllStories(page);

    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const strip = reader.locator('[data-reader-more-photos]');
    await expect(strip).toBeVisible();
    await expect(strip.locator('[data-reader-more-label]')).toHaveText(
      copy.explore.morePhotos,
    );
    expect(copy.explore.morePhotos).not.toContain('—');
    const thumbs = strip.locator('[data-more-photo]');
    await expect(thumbs).toHaveCount(2);
    for (let index = 0; index < extras.length; index += 1) {
      const thumb = thumbs.nth(index);
      await expect(thumb).toHaveAttribute('data-more-photo', extras[index].file);
      await expect(thumb.locator('img')).toHaveAttribute(
        'alt',
        extras[index].alt,
      );
      await expect(thumb.locator('img')).toHaveAttribute(
        'src',
        new RegExp(extras[index].file.replace(/\.webp$/, '-thumb\\.webp')),
      );
      expect(
        await thumb.locator('img').evaluate((node) => {
          const img = node as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ).toBe(true);
      await expect(
        strip.locator('[data-more-photo-caption]').nth(index),
      ).toHaveText(extras[index].caption);
      const box = await thumb.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }

    // The strip sits after the second story part and before the third.
    const stripOrder = await reader.evaluate((node) => {
      const chunks = [...node.querySelectorAll('[data-reader-chunk]')];
      const more = node.querySelector('[data-reader-more-photos]');
      if (!more || chunks.length < 3) return false;
      const follows = (a: Element, b: Element) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return follows(chunks[1], more) && follows(more, chunks[2]);
    });
    expect(stripOrder).toBe(true);

    // Tapping the second extra opens the lightbox on that photo.
    await thumbs.nth(1).click();
    const lightbox = page.locator('.overlay__panel--lightbox');
    await expect(lightbox).toBeVisible();
    const count = lightbox.locator('[data-lightbox-count]');
    const credit = lightbox.locator('[data-lightbox-credit]');
    await expect(
      lightbox.locator('[data-lightbox-photo="blue-whale-3"]'),
    ).toBeVisible();
    await expect(lightbox.locator('[data-lightbox-caption]')).toHaveText(
      extras[1].alt,
    );
    await expect(count).toHaveText('3 of 3');
    await expect(credit).toContainText('AWeith');
    await expect(credit).toContainText('CC BY-SA 4.0');

    const prev = lightbox.locator('[data-lightbox-prev]');
    const next = lightbox.locator('[data-lightbox-next]');
    const inkOnHeader = await computedToken(page, '--ink-on-header');
    const headerInk = await computedToken(page, '--bg-header');
    for (const arrow of [prev, next]) {
      const box = await arrow.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
      const look = await arrow.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          background: style.backgroundColor,
          color: style.color,
          radius: style.borderRadius,
          border: parseFloat(style.borderTopWidth),
        };
      });
      expect(look.background).toBe(inkOnHeader);
      expect(look.color).toBe(headerInk);
      expect(parseFloat(look.radius)).toBeGreaterThanOrEqual(28);
      expect(look.border).toBe(0);
    }
    await expect(prev).toHaveAccessibleName(copy.explore.photoPrevious);
    await expect(next).toHaveAccessibleName(copy.explore.photoNext);

    // The arrows stay under the finger however many lines the words need.
    const arrowSpot = async (arrow: Locator) => {
      const box = (await arrow.boundingBox())!;
      return { x: Math.round(box.x), y: Math.round(box.y) };
    };
    const steadyPrev = await arrowSpot(prev);
    const steadyNext = await arrowSpot(next);
    const steady = steadyNext.y;
    await credit.evaluate((node) => {
      node.style.display = 'none';
    });
    expect((await arrowSpot(next)).y).toBe(steady);
    await credit.evaluate((node) => {
      node.style.display = '';
      node.style.minHeight = '80px';
    });
    expect((await arrowSpot(next)).y).toBe(steady);
    await credit.evaluate((node) => {
      node.style.minHeight = '';
    });

    // Previous moves to the middle photo with its own caption and credit.
    await prev.click();
    await expect(
      lightbox.locator('[data-lightbox-photo="blue-whale-2"]'),
    ).toBeVisible();
    await expect(count).toHaveText('2 of 3');
    await expect(lightbox.locator('[data-lightbox-caption]')).toHaveText(
      extras[0].alt,
    );
    await expect(credit).toContainText('Shulman');
    // The round arrows stay in the same place on every photo.
    expect(await arrowSpot(prev)).toEqual(steadyPrev);
    expect(await arrowSpot(next)).toEqual(steadyNext);

    // Swiping left at 1x moves to the next photo.
    const stage = lightbox.locator('[data-lightbox-stage]');
    const stageBox = await stage.boundingBox();
    expect(stageBox).not.toBeNull();
    const cy = stageBox!.y + stageBox!.height / 2;
    const sendPointer = async (type: string, x: number, y: number) => {
      await stage.evaluate(
        (node, event) => {
          node.dispatchEvent(
            new PointerEvent(event.type, {
              bubbles: true,
              cancelable: true,
              pointerId: 21,
              pointerType: 'touch',
              isPrimary: true,
              button: 0,
              buttons: event.type === 'pointerup' ? 0 : 1,
              clientX: event.x,
              clientY: event.y,
            }),
          );
        },
        { type, x, y },
      );
    };
    const startX = stageBox!.x + stageBox!.width * 0.75;
    const endX = stageBox!.x + stageBox!.width * 0.25;
    await sendPointer('pointerdown', startX, cy);
    await sendPointer('pointermove', (startX + endX) / 2, cy);
    await sendPointer('pointermove', endX, cy);
    await sendPointer('pointerup', endX, cy);
    await expect(
      lightbox.locator('[data-lightbox-photo="blue-whale-3"]'),
    ).toBeVisible();
    await expect(count).toHaveText('3 of 3');

    // Next arrow wraps to the main photo and its own credit.
    await next.click();
    await expect(
      lightbox.locator('[data-lightbox-photo="blue-whale"]'),
    ).toBeVisible();
    await expect(count).toHaveText('1 of 3');
    await expect(credit).toContainText(
      'NMFS Northeast Fisheries Science Center (NOAA)',
    );
    expect(await arrowSpot(prev)).toEqual(steadyPrev);
    expect(await arrowSpot(next)).toEqual(steadyNext);

    // While zoomed, a swipe pans and never changes the photo.
    await stage.dblclick();
    await expect(stage).toHaveAttribute('data-lightbox-scale', '2.50');
    await sendPointer('pointerdown', startX, cy);
    await sendPointer('pointermove', endX, cy);
    await sendPointer('pointerup', endX, cy);
    await expect(count).toHaveText('1 of 3');

    // Back closes only the lightbox and stays in the story.
    await page.goBack();
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);

    // A story without extra photos shows no strip.
    await page.goBack();
    await expect(reader).toBeHidden();
    await page.locator('[data-article-open="test-no-more-photos"]').click();
    const otherReader = page.getByRole('dialog', { name: noExtras.title });
    await expect(otherReader).toBeVisible();
    await expect(otherReader.locator('[data-reader-more-photos]')).toHaveCount(
      0,
    );
  });

  test('More photos has the new heading and rounded corners and Back keeps the reader place', async ({
    page,
  }, testInfo) => {
    const longParagraph = (label: string) =>
      `${label} tells a long test story about the sea so the page has to scroll a lot. `.repeat(
        4,
      ).trim();
    const story = {
      id: 'test-new-photo-look',
      category: 'animals',
      title: 'Test New Photo Look',
      hook: 'How do the extra photos look now?',
      photo: 'blue-whale.webp',
      photoAlt: 'A blue whale swimming in the ocean',
      body: `${longParagraph('Part one')}\n\n${longParagraph('Part two')}\n\n${longParagraph('Part three')}\n\n${longParagraph('Part four')}`,
      scholarBody: `${longParagraph('Part one')}\n\n${longParagraph('Part two')}\n\n${longParagraph('Part three')}\n\n${longParagraph('Part four')}`,
      chunk_headings: ['First part', 'Second part', 'Third part', 'Fourth part'],
      facts: ['Extra photos have rounded corners.'],
      more_photos: [
        {
          file: 'blue-whale-2.webp',
          alt: 'A blue whale lifts its tail out of the ocean',
          caption: 'A blue whale shows its tail',
        },
        {
          file: 'blue-whale-3.webp',
          alt: 'A blue whale blows a spray of water',
          caption: 'A blue whale blows air and water',
        },
      ],
    };
    await injectStories(page, [story]);
    await page.goto('/');
    await openAllStories(page);
    await page
      .locator('[data-article-card="test-new-photo-look"] [data-article-open]')
      .click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();

    const strip = reader.locator('[data-reader-more-photos]');
    await strip.scrollIntoViewIfNeeded();
    await expect(strip).toBeVisible();
    await expect(strip.locator('[data-reader-more-label]')).toHaveText(
      copy.explore.morePhotos,
    );
    await expect(strip.locator('[data-more-photo-caption]')).toHaveCount(2);
    const style = await strip.evaluate((node) => {
      const label = node.querySelector<HTMLElement>('[data-reader-more-label]')!;
      const btn = node.querySelector<HTMLElement>('[data-more-photo]')!;
      const probe = document.createElement('span');
      probe.style.fontSize = 'var(--text-md)';
      node.append(probe);
      const md = parseFloat(getComputedStyle(probe).fontSize);
      probe.remove();
      const ls = getComputedStyle(label);
      const bs = getComputedStyle(btn);
      return {
        labelSize: parseFloat(ls.fontSize),
        md,
        labelTransform: ls.textTransform,
        labelFamily: ls.fontFamily,
        labelColor: ls.color,
        radius: parseFloat(bs.borderRadius),
        border: parseFloat(bs.borderTopWidth),
      };
    });
    expect(style.labelSize).toBeCloseTo(style.md, 1);
    expect(style.labelTransform).toBe('none');
    expect(style.labelFamily).toContain('Lexend');
    expect(normalizeCssColor(style.labelColor)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-primary')),
    );
    expect(style.radius).toBeCloseTo(20, 0);
    expect(style.border).toBe(0);

    const body =
      testInfo.project.name === 'phone'
        ? reader.locator('.modal__body')
        : reader.locator('.reader__sheet');
    // A full-height tablet page may show the strip without any scroll.
    await body.evaluate((node) => node.scrollBy(0, 60));
    const before = await body.evaluate((node) => node.scrollTop);
    expect(before).toBeGreaterThan(0);
    await strip.locator('[data-more-photo]').first().click();
    const lightbox = page.locator('.overlay__panel--lightbox');
    await expect(lightbox).toBeVisible();
    await page.goBack();
    await expect(lightbox).toBeHidden();
    await expect(reader).toBeVisible();
    const after = await body.evaluate((node) => node.scrollTop);
    expect(Math.abs(after - before)).toBeLessThanOrEqual(2);

    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('More photos keeps equal 18px gaps and shares the row with one or two photos (T-POLISH21)', async ({
    page,
  }) => {
    const baseStory = {
      category: 'animals',
      hook: 'What do extra photos look like in a story?',
      photo: 'blue-whale.webp',
      photoAlt: 'A blue whale swimming in the ocean',
      body: 'The test story has extra photos.\n\nThey sit between two text parts.\n\nThe last part comes after them.',
      scholarBody:
        'The test story has extra photos for Scholar readers.\n\nThey sit between two text parts.\n\nThe last part comes after them.',
      chunk_headings: ['First part', 'Second part', 'Third part'],
      facts: ['Extra photos sit between story parts.'],
    };
    const twoPhotoStory = {
      ...baseStory,
      id: 'test-two-more-photos',
      title: 'Test Two More Photos',
      more_photos: [
        {
          file: 'blue-whale-2.webp',
          alt: 'A blue whale lifts its tail out of the ocean',
          caption: 'A blue whale shows its tail',
        },
        {
          file: 'blue-whale-3.webp',
          alt: 'A blue whale blows a spray of water',
          caption: 'A blue whale blows air and water',
        },
      ],
    };
    const onePhotoStory = {
      ...baseStory,
      id: 'test-one-more-photo',
      title: 'Test One More Photo',
      more_photos: [twoPhotoStory.more_photos[0]],
    };
    const cases = [
      { id: twoPhotoStory.id, title: twoPhotoStory.title, count: 2 },
      { id: onePhotoStory.id, title: onePhotoStory.title, count: 1 },
    ];
    await injectStories(page, [twoPhotoStory, onePhotoStory]);
    for (const entry of cases) {
      await page.goto('/');
      await openAllStories(page);
      await page.locator(`[data-article-open="${entry.id}"]`).click();
      const reader = page.getByRole('dialog', { name: entry.title });
      await expect(reader).toBeVisible();
      const strip = reader.locator('[data-reader-more-photos]');
      await expect(strip).toBeVisible();
      await expect(strip.locator('[data-more-photo]')).toHaveCount(
        entry.count,
      );

      const gaps = await reader.evaluate((node) => {
        const more = node.querySelector('[data-reader-more-photos]')!;
        const previous = more.previousElementSibling;
        const next = more.nextElementSibling;
        const moreBox = more.getBoundingClientRect();
        return {
          chunks: node.querySelectorAll('[data-reader-chunk]').length,
          previousIsChunk:
            previous?.matches('[data-reader-chunk]') ?? false,
          nextIsChunk: next?.matches('[data-reader-chunk]') ?? false,
          before: previous
            ? moreBox.top - previous.getBoundingClientRect().bottom
            : null,
          after: next
            ? next.getBoundingClientRect().top - moreBox.bottom
            : null,
        };
      });
      expect(gaps.chunks).toBeGreaterThanOrEqual(3);
      expect(gaps.previousIsChunk).toBe(true);
      expect(gaps.nextIsChunk).toBe(true);
      expect(Math.abs(gaps.before! - 18)).toBeLessThanOrEqual(1);
      expect(Math.abs(gaps.after! - 18)).toBeLessThanOrEqual(1);

      const layout = await strip.evaluate((node) => {
        const list = node.querySelector('.reader__more-list')!;
        const listBox = list.getBoundingClientRect();
        return {
          listLeft: listBox.left,
          listRight: listBox.right,
          listWidth: listBox.width,
          items: [...node.querySelectorAll('.reader__more-item')].map(
            (item) => {
              const box = item.getBoundingClientRect();
              return { left: box.left, right: box.right, width: box.width };
            },
          ),
        };
      });
      expect(layout.items).toHaveLength(entry.count);
      if (entry.count === 2) {
        // Two photos split the whole row evenly.
        expect(
          Math.abs(layout.items[0].width - layout.items[1].width),
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(layout.items[0].left - layout.listLeft),
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(layout.items[1].right - layout.listRight),
        ).toBeLessThanOrEqual(1);
      } else {
        // One photo fills the row up to 420px.
        expect(layout.items[0].width).toBeLessThanOrEqual(420.5);
        if (layout.listWidth > 420) {
          expect(Math.abs(layout.items[0].width - 420)).toBeLessThanOrEqual(
            1,
          );
        } else {
          expect(
            Math.abs(layout.items[0].width - layout.listWidth),
          ).toBeLessThanOrEqual(1);
        }
      }

      await page.goBack();
      await expect(reader).toBeHidden();
    }
  });

  test('a story with one bad extra photo still opens and shows the good photo', async ({
    page,
  }) => {
    const goodExtra = {
      file: 'blue-whale-2.webp',
      alt: 'A blue whale swimming seen from above',
      caption: 'A good extra photo.',
    };
    const story = {
      id: 'test-bad-extra-photo',
      category: 'animals',
      title: 'Test Bad Extra Photo',
      hook: 'What happens to one bad extra photo?',
      photo: 'blue-whale.webp',
      photoAlt: 'A blue whale swimming in the ocean',
      body: 'This test story has one good extra photo and one bad extra photo. Kids can still read it.',
      scholarBody:
        'This longer test story has one good extra photo and one bad extra photo, and kids can still read every part of it.',
      facts: ['A bad extra photo is skipped.'],
      more_photos: [
        goodExtra,
        { file: 'broken.webp', alt: 'Broken photo' },
      ],
    };
    await injectStories(page, [story]);
    await page.goto('/');
    await openAllStories(page);

    const shelf = page.locator('[data-explore-shelf]');
    const card = shelf.locator('[data-article-card="test-bad-extra-photo"]');
    await expect(card).toBeVisible();
    await card.locator('[data-article-open]').click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-reader-body]')).toContainText(
      'one good extra photo',
    );

    const strip = reader.locator('[data-reader-more-photos]');
    await expect(strip).toBeVisible();
    await expect(strip.locator('[data-more-photo]')).toHaveCount(1);
    await expect(strip.locator('[data-more-photo]')).toHaveAttribute(
      'data-more-photo',
      goodExtra.file,
    );
    // T-POLISH21: the gap stays when the photos sit outside the chunked body.
    const outsideGap = await reader.evaluate((node) => {
      const body = node.querySelector('[data-reader-body]')!;
      const more = node.querySelector('[data-reader-more-photos]')!;
      return more.getBoundingClientRect().top - body.getBoundingClientRect().bottom;
    });
    expect(Math.abs(outsideGap - 18)).toBeLessThanOrEqual(1);

    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('T-NEW14c: Keep exploring heading and photo card layout fit phone and tablet', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: 'Blue Whale' });
    await expect(reader).toBeVisible();
    const section = reader.locator('[data-reader-next]');
    await expect(section).toBeVisible();
    const label = section.locator('[data-reader-next-label]');
    await expect(label).toHaveText(copy.explore.keepExploring);
    const styles = await label.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        fontSize: style.fontSize,
        fontFamily: style.fontFamily,
        textTransform: style.textTransform,
      };
    });
    const tokens = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.fontSize = 'var(--text-md)';
      probe.style.fontFamily = 'var(--font-head)';
      document.body.append(probe);
      const style = getComputedStyle(probe);
      const out = { fontSize: style.fontSize, fontFamily: style.fontFamily };
      probe.remove();
      return out;
    });
    expect(styles.fontSize).toBe(tokens.fontSize);
    expect(styles.fontFamily).toBe(tokens.fontFamily);
    expect(styles.textTransform).toBe('none');

    const cards = section.locator('[data-reader-next-story]');
    await expect(cards).toHaveCount(READER_RELATED_COUNT);
    const viewport = page.viewportSize()!;
    const boxes = await cards.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      }),
    );
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
    }
    expect(boxes[0].width).toBeGreaterThan(boxes[1].width + 10);
    expect(Math.abs(boxes[1].y - boxes[2].y)).toBeLessThan(2);
    expect(boxes[2].x).toBeGreaterThanOrEqual(boxes[1].x + boxes[1].width - 1);
    expect(boxes[1].y).toBeGreaterThanOrEqual(boxes[0].y + boxes[0].height - 1);
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('T-NEW14c: a kid who read everything still gets next cards that make sense', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await page.addInitScript((ids) => {
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, FULL_STORIES.map((article) => article.id));
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: 'Blue Whale' });
    await expect(reader).toBeVisible();
    const cards = reader.locator('[data-reader-next-story]');
    await expect(cards).toHaveCount(READER_RELATED_COUNT);
    const ids = await cards.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('data-reader-next-story')),
    );
    expect(new Set(ids).size).toBe(READER_RELATED_COUNT);
    for (const card of await cards.all()) {
      const id = await card.getAttribute('data-reader-next-story');
      expect(id).not.toBe('blue-whale');
      await expect(card.locator('.shelf-card__title')).toBeVisible();
      await expect(card.locator('[data-reader-next-reason]')).not.toBeEmpty();
      await expect(card.locator('[class*="next-hook"]')).toHaveCount(0);
    }
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  for (const textSize of ['large', 'xlarge'] as const) {
    test(`T-NEW14c: Keep exploring cards stack one per row at 360x740 with ${textSize} text`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'sets its own phone size');
      await page.addInitScript((size) => {
        window.localStorage.setItem(
          'wonderbook.preferences.v1',
          JSON.stringify({
            readingLevel: 'explorer',
            textSize: size,
            setupComplete: true,
          }),
        );
      }, textSize);
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute(
        'data-text-size',
        textSize,
      );
      await openAllStories(page);
      const shelf = page.locator('[data-shelf-page]');
      const host = FULL_STORIES.map((article) => ({
        article,
        picks: relatedStories(article),
      }))
        .filter((entry) => entry.picks.length === READER_RELATED_COUNT)
        .sort(
          (left, right) =>
            Math.max(...right.picks.map((pick) => pick.title.length)) -
            Math.max(...left.picks.map((pick) => pick.title.length)),
        )[0].article;
      await showAllCards(shelf);
      const hostCard = shelf.locator(`[data-article-open="${host.id}"]`);
      await hostCard.scrollIntoViewIfNeeded();
      await hostCard.click();
      const reader = page.getByRole('dialog', { name: host.title });
      await expect(reader).toBeVisible();
      const section = reader.locator('[data-reader-next]');
      await expect(section).toBeVisible();
      const cards = section.locator('[data-reader-next-story]');
      await expect(cards).toHaveCount(READER_RELATED_COUNT);
      const boxes = await cards.evaluateAll((nodes) =>
        nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
        }),
      );
      for (let index = 0; index < boxes.length; index += 1) {
        const box = boxes[index];
        expect(box.x).toBeGreaterThanOrEqual(-1);
        expect(box.x + box.width).toBeLessThanOrEqual(360 + 1);
        if (index > 0) {
          expect(box.y).toBeGreaterThanOrEqual(
            boxes[index - 1].y + boxes[index - 1].height - 1,
          );
          expect(Math.abs(box.x - boxes[0].x)).toBeLessThan(2);
        }
      }
      const fits = await cards.evaluateAll((nodes) =>
        nodes.map((node) => {
          const card = node.closest('.shelf-card')!;
          const title = node.querySelector('.shelf-card__title')!;
          const reason = node.querySelector('[data-reader-next-reason]')!;
          const cardBox = card.getBoundingClientRect();
          const inside = (child: Element) => {
            const box = child.getBoundingClientRect();
            return (
              box.left >= cardBox.left - 1 &&
              box.right <= cardBox.right + 1 &&
              box.top >= cardBox.top - 1 &&
              box.bottom <= cardBox.bottom + 1
            );
          };
          return {
            cardOverflow: card.scrollHeight - card.clientHeight,
            titleOverflow: title.scrollWidth - title.clientWidth,
            reasonOverflow: reason.scrollWidth - reason.clientWidth,
            titleInside: inside(title),
            reasonInside: inside(reason),
          };
        }),
      );
      for (const fit of fits) {
        expect(fit.cardOverflow).toBeLessThanOrEqual(1);
        expect(fit.titleOverflow).toBeLessThanOrEqual(1);
        expect(fit.reasonOverflow).toBeLessThanOrEqual(1);
        expect(fit.titleInside).toBe(true);
        expect(fit.reasonInside).toBe(true);
      }
      await page.goBack();
      await expect(reader).toBeHidden();
    });
  }
});

test('a saved heart is red in a story and the bar has no hole without a voice', async ({ page }) => {
  await seedKidMode(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
  });
  await page.goto('/');
  await page.locator('[data-discovery-title]').click();
  const heart = page.locator('[data-reader-favorite]');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await expect(heart).toHaveCSS('color', await computedToken(page, '--heart-fill'));
  await page.locator('html').evaluate((node) => node.setAttribute('data-theme', 'space'));
  await expect(heart).toHaveCSS('background-color', 'rgb(255, 255, 255)');

  const bar = page.locator('[data-story-bar]');
  await expect(bar.locator('.reader__read-aloud')).toHaveCount(0);
  const barBox = (await bar.boundingBox())!;
  const last = (await bar.locator('button').last().boundingBox())!;
  const first = (await bar.locator('button').first().boundingBox())!;
  expect(first.x - barBox.x).toBeLessThan(24);
  expect(barBox.x + barBox.width - (last.x + last.width)).toBeLessThan(24);
});

/** Open a story from a card, then follow Keep exploring for some hops. */
async function followStories(page: Page, hops: number): Promise<void> {
  const reader = page.getByRole('dialog');
  for (let hop = 0; hop < hops; hop += 1) {
    const title = reader.locator('#article-reader-title');
    const before = await title.textContent();
    await reader.locator('[data-reader-next-story]').first().click();
    await expect(title).not.toHaveText(before!);
  }
}

test.describe('leaving a chain of stories', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('Home leaves a long chain of stories at once on a phone', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Tablets keep their tabs.');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          setupComplete: true,
          textSize: 'xlarge',
        }),
      );
    });
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open]').first().click();
    const reader = page.getByRole('dialog');
    const home = reader.locator('[data-reader-home]');
    await expect(reader.locator('[data-reader-next-story]').first()).toBeVisible();
    // One story deep, Back already leaves, so there is one way out.
    await expect(home).toHaveCount(0);

    await followStories(page, 4);
    await expect(home).toBeVisible();
    const boxes = [];
    for (const name of ['back', 'home', 'favorite']) {
      boxes.push((await reader.locator(`[data-reader-${name}]`).boundingBox())!);
    }
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.width).toBeGreaterThanOrEqual(56);
    }
    expect(boxes[1].x).toBeGreaterThanOrEqual(boxes[0].x + boxes[0].width + 8);
    expect(boxes[2].x).toBeGreaterThanOrEqual(boxes[1].x + boxes[1].width + 8);
    expect(boxes[2].x + boxes[2].width).toBeLessThanOrEqual(360);

    // Back still goes one story back and keeps Home while stories wait below.
    await page.goBack();
    await expect(home).toBeVisible();

    await home.click();
    await expect(reader).toHaveCount(0);
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(page.locator('[data-explore-rows]')).toBeVisible();
    await expect(page.locator('.tabbar')).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    // No closed story comes back: the next Back only asks before leaving.
    await page.goBack();
    await expect(page.getByText(copy.app.backHint)).toBeVisible();
    await expect(reader).toHaveCount(0);
  });

  test('Home from a Top 10 story opens Explore on a phone', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Tablets keep their tabs.');
    await page.goto('/');
    await page.locator('.tabbar [data-tab="top10"]').click();
    await page.locator('[data-top10-open]').first().click();
    await followStories(page, 2);
    await page.locator('[data-reader-home]').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('[data-explore-rows]')).toBeVisible();
    await expect(page.locator('.tabbar [data-tab="explore"]')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('the tablet tabs leave a long chain of stories at once', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'Phones have Home.');
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open]').first().click();
    await followStories(page, 3);
    await expect(page.locator('[data-reader-home]')).toHaveCount(0);
    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
