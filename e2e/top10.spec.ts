import { expect, test, type Page } from '@playwright/test';
import { loadTop10Lists } from '../src/content/records';
import { STARTER_ARTICLES } from '../src/content/explore';
import { VISIBLE_TAB_IDS } from '../src/tabs';
import { PHONE, SETUP_KEY, copy, seedKidMode } from './helpers';

const LISTS = loadTop10Lists();

async function openTop10(page: Page) {
  const nav = page.getByRole('navigation', { name: copy.tabs.label });
  await nav.getByRole('button', { name: copy.tabs.top10.label }).click();
  await expect(page.locator('[data-top10]')).toBeVisible();
  await expect(page.locator('[data-top10-card]')).toHaveCount(10);
}

test.describe('WonderBook Top 10 tab (T8b)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('loads its own chunk, shows 5 lists and 10 ranked photo cards in data order, and switches lists', async ({
    page,
  }, testInfo) => {
    const chunkRequests: string[] = [];
    page.on('request', (request) => {
      if (/(\/Top10(?:\.tsx|-[^/]+\.js)|\/top10\.css)/.test(request.url())) {
        chunkRequests.push(request.url());
      }
    });

    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const tab = nav.getByRole('button', { name: copy.tabs.top10.label });
    await expect(tab).toBeVisible();

    // The Top 10 screen stays in its own lazy chunk until the tab opens.
    await expect(page.locator('[data-top10]')).toHaveCount(0);
    expect(chunkRequests).toEqual([]);

    await tab.click();
    await expect(page.locator('[data-top10]')).toBeVisible();
    await expect
      .poll(() => chunkRequests.length)
      .toBeGreaterThanOrEqual(1);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.top10.title }),
    ).toBeVisible();
    await expect(page.getByText(copy.tabs.top10.blurb)).toBeVisible();

    // No old coming-soon copy reaches a kid.
    for (const oldText of [
      'New records coming',
      'Big lists with real photos are on the way.',
      'Deepest',
    ]) {
      await expect(page.getByText(oldText)).toHaveCount(0);
    }

    expect(LISTS).toHaveLength(5);
    const pickButtons = page.locator('[data-top10-pick]');
    await expect(pickButtons).toHaveCount(5);
    expect(
      await pickButtons.evaluateAll((nodes) =>
        nodes.map((node) => node.textContent?.trim()),
      ),
    ).toEqual(LISTS.map((list) => list.title));
    const pickRowTops: number[] = [];
    for (let index = 0; index < LISTS.length; index += 1) {
      const button = pickButtons.nth(index);
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
      pickRowTops.push(box!.y);
      await expect(button).toHaveAttribute(
        'aria-pressed',
        index === 0 ? 'true' : 'false',
      );
    }
    // All five list buttons share one row at the default size.
    for (const top of pickRowTops) {
      expect(Math.abs(top - pickRowTops[0])).toBeLessThanOrEqual(2);
    }

    const expectListCards = async (listIndex: number) => {
      const list = LISTS[listIndex];
      await expect(
        page.locator(`[data-top10-pick="${list.id}"]`),
      ).toHaveAttribute('aria-pressed', 'true');
      const cards = page.locator('[data-top10-card]');
      await expect(cards).toHaveCount(10);
      expect(
        await cards.evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-top10-card')),
        ),
      ).toEqual(list.records.map((record) => record.story));
      expect(
        await cards.evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-top10-rank')),
        ),
      ).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);

      for (let index = 0; index < list.records.length; index += 1) {
        const record = list.records[index];
        const card = cards.nth(index);
        await expect(card).toContainText(record.what);
        await expect(card).toContainText(record.value);
        await expect(card.locator('.top10-card__rank')).toHaveText(
          String(index + 1),
        );
        const photo = card.locator('[data-top10-photo]');
        await expect(photo).toHaveAttribute('src', /-thumb\.webp$/);
        await expect
          .poll(() =>
            photo.evaluate(
              (node) => (node as HTMLImageElement).naturalWidth,
            ),
          )
          .toBeGreaterThan(0);
      }
    };

    await expectListCards(0);

    // Phone cards stack in one column; tablet cards sit two across.
    const firstBox = (await page.locator('[data-top10-card]').nth(0).boundingBox())!;
    const secondBox = (await page.locator('[data-top10-card]').nth(1).boundingBox())!;
    const thirdBox = (await page.locator('[data-top10-card]').nth(2).boundingBox())!;
    if (testInfo.project.name === 'phone') {
      expect(Math.abs(firstBox.x - secondBox.x)).toBeLessThan(2);
      expect(secondBox.y).toBeGreaterThan(firstBox.y + 20);
      expect(Math.abs(secondBox.x - thirdBox.x)).toBeLessThan(2);
    } else {
      expect(Math.abs(firstBox.y - secondBox.y)).toBeLessThan(2);
      expect(secondBox.x).toBeGreaterThan(firstBox.x + 40);
      expect(Math.abs(thirdBox.x - firstBox.x)).toBeLessThan(2);
      expect(thirdBox.y).toBeGreaterThan(firstBox.y + 20);
    }

    // Picking every other list swaps all 10 cards in data order.
    for (const listIndex of [1, 2, 3, 4]) {
      const list = LISTS[listIndex];
      await page.locator(`[data-top10-pick="${list.id}"]`).click();
      await expectListCards(listIndex);
      await expect(
        page.locator(`[data-top10-pick="${list.id}"]`),
      ).toHaveAttribute('aria-pressed', 'true');
      for (let other = 0; other < LISTS.length; other += 1) {
        if (other === listIndex) continue;
        await expect(
          page.locator(`[data-top10-pick="${LISTS[other].id}"]`),
        ).toHaveAttribute('aria-pressed', 'false');
      }
    }
  });

  test('opens a card full story and Back returns to the same list and scroll place', async ({
    page,
  }) => {
    await page.goto('/');
    await openTop10(page);

    const tall = LISTS[1];
    await page.locator(`[data-top10-pick="${tall.id}"]`).click();
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);

    // Scroll to a card low on the screen and open it.
    const targetRecord = tall.records[7];
    const targetCard = page.locator(
      `[data-top10-card="${targetRecord.story}"]`,
    );
    await targetCard.scrollIntoViewIfNeeded();
    const place = await page.evaluate(() => window.scrollY);
    expect(place).toBeGreaterThan(0);
    const cardTop = await targetCard.evaluate(
      (node) => node.getBoundingClientRect().top,
    );

    await targetCard.locator('[data-top10-open]').click();
    const article = STARTER_ARTICLES.find(
      (item) => item.id === targetRecord.story,
    )!;
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('heading', { level: 2, name: article.title }),
    ).toBeVisible();
    await expect(dialog.locator('[data-reader-text]')).toBeVisible();
    await expect(dialog.locator('[data-reader-back]')).toHaveCount(1);

    // Closing the story comes back to Top 10 on the same list and place.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-top10]')).toBeVisible();
    await expect(
      page.locator(`[data-top10-pick="${tall.id}"]`),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
    expect(
      await page.locator('[data-top10-card]').evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-top10-card')),
      ),
    ).toEqual(tall.records.map((record) => record.story));
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThanOrEqual(place - 2);
    const backTop = await page
      .locator(`[data-top10-card="${targetRecord.story}"]`)
      .evaluate((node) => node.getBoundingClientRect().top);
    expect(Math.abs(backTop - cardTop)).toBeLessThanOrEqual(2);

    // The same list stays picked after leaving and returning to the tab.
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.explore.label })
      .click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await openTop10(page);
    await expect(
      page.locator(`[data-top10-pick="${tall.id}"]`),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
  });

  test('finishing a Top 10 story saves the read and shows the First Story badge over the story', async ({
    page,
  }) => {
    await page.goto('/');
    await openTop10(page);

    const record = LISTS[0].records[1];
    const article = STARTER_ARTICLES.find(
      (item) => item.id === record.story,
    )!;
    await page
      .locator(`[data-top10-card="${record.story}"] [data-top10-open]`)
      .click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();

    const readButton = dialog.locator('[data-read-it]');
    await readButton.scrollIntoViewIfNeeded();
    await readButton.click();
    await expect(dialog.locator('[data-read-it-done]')).toBeVisible();
    expect(
      await page.evaluate(() => {
        const raw = window.localStorage.getItem('wonderbook.read.v1');
        return raw ? (JSON.parse(raw) as string[]) : [];
      }),
    ).toContain(record.story);

    // The badge card shows right over the still-open story, then Back closes
    // the story back to Top 10.
    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await expect(dialog).toBeVisible();
    await badge.locator('[data-badge-dismiss]').click();
    await expect(badge).toBeHidden();
    await expect(dialog).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
  });

  test('Back walks 3 levels deep through story hop and photo zoom one layer at a time', async ({
    page,
  }) => {
    await page.goto('/');
    await openTop10(page);

    const first = LISTS[0].records[0];
    const firstArticle = STARTER_ARTICLES.find(
      (article) => article.id === first.story,
    )!;
    await page
      .locator(`[data-top10-card="${first.story}"] [data-top10-open]`)
      .click();
    const firstDialog = page.getByRole('dialog', { name: firstArticle.title });
    await expect(firstDialog).toBeVisible();
    await expect(firstDialog.locator('[data-reader-next]')).toBeVisible();

    // Level 2: Keep exploring opens another story over the first.
    const nextButton = firstDialog.locator('[data-reader-next-story]').first();
    const nextId = await nextButton.getAttribute('data-reader-next-story');
    const nextArticle = STARTER_ARTICLES.find(
      (article) => article.id === nextId,
    )!;
    await nextButton.click();
    const nextDialog = page.getByRole('dialog', { name: nextArticle.title });
    await expect(nextDialog).toBeVisible();
    await expect(
      nextDialog.getByRole('heading', { level: 2, name: nextArticle.title }),
    ).toBeVisible();

    // Level 3: tapping the hero photo opens the zoom lightbox over the story.
    await nextDialog.locator('[data-reader-photo-open]').click();
    const lightbox = page.locator('[data-photo-lightbox]');
    await expect(lightbox).toBeVisible();

    // Back 1 closes only the lightbox.
    await page.goBack();
    await expect(lightbox).toBeHidden();
    await expect(nextDialog).toBeVisible();

    // Back 2 returns to the first story.
    await page.goBack();
    await expect(nextDialog).toBeHidden();
    await expect(firstDialog).toBeVisible();

    // Back 3 closes the story back to Top 10.
    await page.goBack();
    await expect(firstDialog).toBeHidden();
    await expect(page.locator('[data-top10]')).toBeVisible();
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
  });

  test('all 4 tabs fit at 360x740 with Extra large text', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript((key) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
    }, SETUP_KEY);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await expect(nav).toBeVisible();
    expect(VISIBLE_TAB_IDS).toHaveLength(4);
    const tabs = nav.locator('.tabbar__button');
    await expect(tabs).toHaveCount(4);
    for (let index = 0; index < VISIBLE_TAB_IDS.length; index += 1) {
      const tabId = VISIBLE_TAB_IDS[index];
      const button = tabs.nth(index);
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360.5);
      const label = button.locator('.tabbar__label');
      await expect(label).toHaveText(copy.tabs[tabId].shortLabel);
      const metrics = await label.evaluate((node) => {
        const style = getComputedStyle(node);
        const range = document.createRange();
        range.selectNodeContents(node);
        return {
          fontSize: parseFloat(style.fontSize),
          lines: range.getClientRects().length,
          scrollWidth: node.scrollWidth,
          clientWidth: node.clientWidth,
          left: node.getBoundingClientRect().left,
          right: node.getBoundingClientRect().right,
        };
      });
      expect(metrics.fontSize).toBeGreaterThanOrEqual(14);
      expect(metrics.lines).toBe(1);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
      expect(metrics.left).toBeGreaterThanOrEqual(-1);
      expect(metrics.right).toBeLessThanOrEqual(361);
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);

    // Top 10 content also fits the narrow xlarge screen without sideways page
    // scrolling, and every list and card still meets the 56px target.
    await nav.getByRole('button', { name: copy.tabs.top10.label }).click();
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    // Every list button scrolls into view in the sideways row and can be tapped.
    const xlargeLists = LISTS.map((list) => list.id);
    for (const id of xlargeLists) {
      const button = page.locator(`[data-top10-pick="${id}"]`);
      await button.scrollIntoViewIfNeeded();
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(361);
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
    }
    const firstCard = page.locator('[data-top10-card]').first();
    await expect(firstCard).toBeVisible();
    const xlargeCardIssues = await firstCard.evaluate((node) => {
      const found: string[] = [];
      const box = node.getBoundingClientRect();
      if (box.left < -1 || box.right > window.innerWidth + 1) {
        found.push('first card sits past the screen edge');
      }
      for (const part of [
        '[data-top10-what]',
        '[data-top10-value]',
        '.top10-card__rank',
      ]) {
        const partNode = node.querySelector<HTMLElement>(part)!;
        const partBox = partNode.getBoundingClientRect();
        if (partBox.left < box.left - 1 || partBox.right > box.right + 1) {
          found.push(`${part} crosses the card edge`);
        }
        if (partNode.scrollWidth > partNode.clientWidth + 1) {
          found.push(`${part} clips sideways`);
        }
        if (parseFloat(getComputedStyle(partNode).fontSize) < 14) {
          found.push(`${part} text is below 14px`);
        }
      }
      return found;
    });
    expect(xlargeCardIssues).toEqual([]);
    expect(PHONE.width).toBe(390);
  });
});
