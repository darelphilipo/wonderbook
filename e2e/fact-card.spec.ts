/* Make a fact card from a story. */
import { expect, test } from '@playwright/test';
import {
  FULL_STORIES,
  copy,
  openAllStories,
  reloadSettled,
  seedKidMode,
} from './helpers';

test.describe('WonderBook explore feature: fact card', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('a story makes a fact card filled in from the story and stays Back-aware', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const story = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await shelf
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();

    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();

    // T-NEW13b/T-NEW16: the shared story bar holds the one Card button.
    const makeCard = reader.locator('[data-make-fact-card]');
    await expect(makeCard).toBeVisible();
    await expect(makeCard).toHaveCount(1);
    await expect(makeCard).toContainText(copy.explore.storyBarCard);
    await expect(makeCard).toHaveAttribute(
      'aria-label',
      copy.explore.factCardButton,
    );
    await expect(reader.locator('.story-bar [data-make-fact-card]')).toHaveCount(1);
    const makeCardBox = await makeCard.boundingBox();
    expect(makeCardBox!.height).toBeGreaterThanOrEqual(56);

    // The card form opens over the story, filled in from the story.
    await makeCard.click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();

    // T9c-3b: the story photo is previewed with a 56px switch on by default.
    const photoPreview = cardDialog.locator('[data-story-fact-card-preview]');
    await expect(photoPreview).toBeVisible();
    await expect(photoPreview).toHaveAttribute('data-enabled', 'true');
    expect(await photoPreview.getAttribute('src')).toMatch(
      /\/media\/articles\/blue-whale\.webp$/,
    );
    await expect(photoPreview).toHaveAttribute('alt', story.photoAlt!);
    await expect
      .poll(() =>
        photoPreview.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    const photoToggle = cardDialog.locator('[data-story-fact-card-use-photo]');
    await expect(photoToggle).toBeVisible();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'true');
    await expect(photoToggle).toContainText(copy.explore.factCardUsePhoto);
    const photoToggleBox = await photoToggle.boundingBox();
    expect(photoToggleBox).not.toBeNull();
    expect(photoToggleBox!.width).toBeGreaterThanOrEqual(56);
    expect(photoToggleBox!.height).toBeGreaterThanOrEqual(56);
    await photoToggle.click();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'false');
    await expect(photoPreview).toHaveAttribute('data-enabled', 'false');
    await photoToggle.click();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'true');
    await expect(photoPreview).toHaveAttribute('data-enabled', 'true');

    await expect(
      cardDialog.locator('[data-story-fact-card-name]'),
    ).toHaveValue(story.title);
    await expect(
      cardDialog.locator('[data-story-fact-card-habitat]'),
    ).toHaveValue(story.habitat!);

    // The first story fact is ready, and tapping another swaps it in.
    const choices = cardDialog.locator('[data-story-fact-choice]');
    await expect(choices).toHaveCount(story.facts.length);
    await expect(choices.first()).toHaveAttribute('aria-pressed', 'true');
    await choices.nth(1).click();
    await expect(choices.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(choices.first()).toHaveAttribute('aria-pressed', 'false');
    await expect(
      cardDialog.locator('[data-story-fact-card-fact]'),
    ).toHaveValue(story.facts[1]);

    // Speed and Size reuse the notebook's 56px bars.
    // T-POLISH14: an Animals card keeps Speed and Size.
    await expect(
      cardDialog.locator('[data-story-fact-card-speed-field]'),
    ).toBeVisible();
    const speed = cardDialog.locator('[data-story-fact-card-speed="2"]');
    await speed.click();
    await expect(speed).toHaveAttribute('aria-pressed', 'true');
    const size = cardDialog.locator('[data-story-fact-card-size="4"]');
    await size.click();
    await expect(size).toHaveAttribute('aria-pressed', 'true');

    await cardDialog.locator('[data-story-fact-card-save]').click();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();
    // T-FIX54a: the First Card badge shows over the story after the form closes.
    const firstCardBadge = page.locator(
      '[data-badge-celebration="first-card"]',
    );
    await expect(firstCardBadge).toBeVisible();
    await expect(reader).toBeVisible();
    await firstCardBadge.locator('[data-badge-dismiss]').click();
    await expect(firstCardBadge).toHaveCount(0);

    // The saved note waited for the badge card, which lies on the same spot.
    const savedStatus = reader.locator('[data-story-fact-card-saved]');
    await expect(savedStatus).toBeVisible();
    await expect(savedStatus).toHaveText(copy.explore.factCardSaved);
    // The saved line sits in view above the story bar.
    const barBox = await reader.locator('.story-bar').boundingBox();
    const savedBox = await savedStatus.boundingBox();
    expect(barBox).not.toBeNull();
    expect(savedBox).not.toBeNull();
    expect(savedBox!.y).toBeGreaterThanOrEqual(0);
    expect(savedBox!.y + savedBox!.height).toBeLessThanOrEqual(barBox!.y + 1);

    // The card lands in the same local store the Field Notebook reads.
    const cards = await page.evaluate(() => {
      const raw = window.localStorage.getItem('wonderbook.cards.v1');
      return raw ? JSON.parse(raw).cards : [];
    });
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      title: story.title,
      habitat: story.habitat,
      speed: 2,
      size: 4,
      funFact: story.facts[1],
      photo: 'blue-whale.webp',
    });

    // Back closes the card one level and returns to the story.
    await makeCard.click();
    await expect(cardDialog).toBeVisible();
    await page.goBack();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();

    // Saving with the photo switch off stores no story photo.
    await makeCard.click();
    await expect(cardDialog).toBeVisible();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'true');
    await photoToggle.click();
    await expect(photoToggle).toHaveAttribute('aria-checked', 'false');
    await cardDialog.locator('[data-story-fact-card-save]').click();
    await expect(cardDialog).toBeHidden();
    const cardsOff = await page.evaluate(() => {
      const raw = window.localStorage.getItem('wonderbook.cards.v1');
      return raw ? JSON.parse(raw).cards : [];
    });
    expect(cardsOff).toHaveLength(2);
    expect(cardsOff[1].photo).toBeUndefined();

    // A second Back leaves the story for the shelf.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('the fact card close X never covers the story photo row while scrolling', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const story = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await shelf.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();

    await reader.locator('[data-make-fact-card]').click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();

    const close = cardDialog.locator('[data-overlay-close]');
    await expect(close).toBeVisible();
    const body = cardDialog.locator('[data-story-fact-card-body]');
    expect(
      await body.evaluate((node) => node.scrollHeight > node.clientHeight),
    ).toBe(true);

    // T-FIX46: the X's bottom margin keeps its 3D edge clear of the sheet
    // body, even when a scroll brings the story photo to the top edge.
    const bodyBox = await body.boundingBox();
    const closeBox = await close.boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(closeBox).not.toBeNull();
    expect(bodyBox!.y - (closeBox!.y + closeBox!.height)).toBeGreaterThanOrEqual(
      8 - 0.5,
    );
    await body.evaluate((node) => {
      const photo = node.querySelector('[data-story-fact-card-preview]')!;
      const row = node.getBoundingClientRect();
      const photoBox = photo.getBoundingClientRect();
      node.scrollTop += photoBox.top - row.top;
    });
    const photoClear = await cardDialog.evaluate((dialog) => {
      const closeRect = dialog
        .querySelector('[data-overlay-close]')!
        .getBoundingClientRect();
      const photoRect = dialog
        .querySelector('[data-story-fact-card-preview]')!
        .getBoundingClientRect();
      return photoRect.top - (closeRect.bottom + 4);
    });
    expect(photoClear).toBeGreaterThanOrEqual(4 - 0.5);

    // T-FIX36b: at the top, middle and bottom the X has its own top row and
    // never lands on the `Use the story photo` switch.
    for (const ratio of [0, 0.5, 1]) {
      await body.evaluate((node, value) => {
        node.scrollTop = Math.round(
          (node.scrollHeight - node.clientHeight) * value,
        );
      }, ratio);
      const overlaps = await cardDialog.evaluate((dialog) => {
        const closeBox = dialog
          .querySelector('[data-overlay-close]')!
          .getBoundingClientRect();
        const rowBox = dialog
          .querySelector('[data-story-fact-card-use-photo]')!
          .getBoundingClientRect();
        return !(
          closeBox.right <= rowBox.left ||
          closeBox.left >= rowBox.right ||
          closeBox.bottom <= rowBox.top ||
          closeBox.top >= rowBox.bottom
        );
      });
      expect(overlaps).toBe(false);
    }

    // Back closes the sheet one level and returns to the story.
    await page.goBack();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();
  });

  test('a History fact card hides Speed and warns when the fact box is nearly full', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const story = FULL_STORIES.find(
      (article) => article.id === 'pyramids-of-giza',
    )!;
    await shelf.locator(`[data-article-open="${story.id}"]`).click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();

    await reader.locator('[data-make-fact-card]').click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();

    // T-POLISH14: Speed is only for Animals and Dinosaurs; Size stays.
    await expect(cardDialog).not.toContainText(copy.notebook.cardSpeed);
    await expect(cardDialog.locator('[data-story-fact-card-speed]')).toHaveCount(0);
    await expect(cardDialog.locator('[data-story-fact-card-size]')).toHaveCount(
      5,
    );
    await expect(cardDialog).toContainText(copy.notebook.cardSize);

    // T-POLISH14: `N left` appears only with 30 or fewer letters left.
    const factBox = cardDialog.locator('[data-story-fact-card-fact]');
    const left = cardDialog.locator('[data-story-fact-card-left]');
    await expect(left).toHaveCount(0);
    await factBox.fill('a'.repeat(149));
    await expect(left).toHaveCount(0);
    await factBox.fill('a'.repeat(150));
    await expect(left).toHaveText('30 left');
    await factBox.fill('a'.repeat(160));
    await expect(left).toHaveText('20 left');
    await factBox.fill('a'.repeat(145));
    await expect(left).toHaveCount(0);

    // Back closes only the card, then the story.
    await page.goBack();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('a Space fact card uses Space placeholders and never saves Speed', async ({
    page,
  }) => {
    await page.goto('/');
    await openAllStories(page);
    const shelf = page.locator('[data-explore-shelf]');
    const story = FULL_STORIES.find(
      (article) => article.id === 'saturn-rings',
    )!;
    const hints = copy.explore.factCardPlaceholders.space;
    await shelf.locator(`[data-article-open="${story.id}"]`).click();
    const reader = page.getByRole('dialog', { name: story.title });
    await expect(reader).toBeVisible();

    await reader.locator('[data-make-fact-card]').click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();

    // T-FIX36: a Space card has no Speed picker and Space placeholder hints.
    await expect(
      cardDialog.locator('[data-story-fact-card-speed-field]'),
    ).toHaveCount(0);
    const nameInput = cardDialog.locator('[data-story-fact-card-name]');
    const habitatInput = cardDialog.locator('[data-story-fact-card-habitat]');
    const factBox = cardDialog.locator('[data-story-fact-card-fact]');
    await expect(nameInput).toHaveAttribute('placeholder', hints.name);
    await expect(habitatInput).toHaveAttribute('placeholder', hints.habitat);
    await expect(factBox).toHaveAttribute('placeholder', hints.fact);

    // Save stays off until the name and the fun fact both have text.
    const save = cardDialog.locator('[data-story-fact-card-save]');
    await expect(save).toBeEnabled();
    await factBox.fill('   ');
    await expect(save).toBeDisabled();
    await factBox.fill('');
    await expect(save).toBeDisabled();
    await factBox.fill(story.facts[0]);
    await expect(save).toBeEnabled();
    await nameInput.fill('   ');
    await expect(save).toBeDisabled();
    await nameInput.fill(story.title);
    await expect(save).toBeEnabled();

    // Back closes only the card sheet and returns to the story.
    await page.goBack();
    await expect(cardDialog).toBeHidden();
    await expect(reader).toBeVisible();

    // Saving stores the card with no made-up speed value.
    await reader.locator('[data-make-fact-card]').click();
    await expect(cardDialog).toBeVisible();
    await cardDialog.locator('[data-story-fact-card-save]').click();
    await expect(cardDialog).toBeHidden();
    const cards = await page.evaluate(() => {
      const raw = window.localStorage.getItem('wonderbook.cards.v1');
      return raw ? JSON.parse(raw).cards : [];
    });
    expect(cards).toHaveLength(1);
    expect(cards[0].speed).toBeUndefined();
    expect(cards[0].photo).toBe('saturn-rings.webp');

    const firstCardBadge = page.locator(
      '[data-badge-celebration="first-card"]',
    );
    await expect(firstCardBadge).toBeVisible();
    await firstCardBadge.locator('[data-badge-dismiss]').click();
    await expect(firstCardBadge).toHaveCount(0);

    const openNotebookSaves = async () => {
      await page
        .getByRole('navigation', { name: copy.tabs.label })
        .getByRole('button', { name: copy.tabs.notebook.label })
        .click();
      await page.locator('[data-notebook-entries]').click();
      await expect(
        page.locator('[data-notebook-entries-panel]'),
      ).toBeVisible();
    };

    await page.goBack();
    await expect(reader).toBeHidden();
    await openNotebookSaves();
    const savedCard = page
      .locator('[data-entry-card]')
      .filter({ hasText: story.title });
    await expect(savedCard).toBeVisible();
    await expect(savedCard.locator('.entries__stat')).toHaveCount(1);
    await expect(savedCard).not.toContainText(copy.notebook.cardSpeed);
    await expect(savedCard).toContainText(copy.notebook.cardSize);

    // T-FIX36: an old Space card saved with speed 3 also hides Speed.
    await page.evaluate(() => {
      const key = 'wonderbook.cards.v1';
      const raw = window.localStorage.getItem(key);
      const store = raw ? JSON.parse(raw) : { version: 1, cards: [] };
      store.cards.push({
        id: 'card-legacy-space',
        title: 'Old Saturn card',
        speed: 3,
        size: 2,
        habitat: 'Far out in space',
        funFact: 'Its rings are made of ice.',
        createdAt: Date.now() + 1,
        photo: 'saturn-rings.webp',
      });
      window.localStorage.setItem(key, JSON.stringify(store));
    });
    await reloadSettled(page);
    await openNotebookSaves();
    const reloadedCard = page
      .locator('[data-entry-card]')
      .filter({ hasText: story.title });
    const legacyCard = page.locator('[data-entry-card="card-legacy-space"]');
    await expect(reloadedCard).toBeVisible();
    await expect(legacyCard).toBeVisible();
    await expect(reloadedCard.locator('.entries__stat')).toHaveCount(1);
    await expect(reloadedCard).not.toContainText(copy.notebook.cardSpeed);
    await expect(legacyCard.locator('.entries__stat')).toHaveCount(1);
    await expect(legacyCard).not.toContainText(copy.notebook.cardSpeed);
  });

  test('the saved note waits for the badge card, then goes away by itself', async ({
    page,
  }) => {
    await page.clock.install();
    await seedKidMode(page);
    await page.goto('/');
    await openAllStories(page);
    await page
      .locator('[data-article-card="blue-whale"] [data-article-open]')
      .click();
    await page.locator('[data-make-fact-card]').click();
    await page.locator('[data-story-fact-card-save]').click();
    const card = page.locator('[data-badge-celebration="first-card"]');
    const note = page.locator('[data-story-fact-card-saved]');
    await expect(card).toBeVisible();
    await page.clock.runFor(10_000);
    await card.locator('[data-badge-dismiss]').click();
    await expect(note).toBeVisible();
    expect(
      await note.evaluate((node) => getComputedStyle(node).pointerEvents),
    ).toBe('none');
    await page.clock.runFor(7000);
    await expect(note).toHaveCount(0);
  });
});
