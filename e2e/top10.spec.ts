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

  test('loads its own chunk, shows 5 to 9 lists and 10 ranked photo cards in data order, and switches lists', async ({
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

    // The Top 10 screen is its own file, loaded early while the app is idle.
    await expect(page.locator('[data-top10]')).toHaveCount(0);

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

    expect(LISTS.length).toBeGreaterThanOrEqual(5);
    expect(LISTS.length).toBeLessThanOrEqual(9);
    const pickButtons = page.locator('[data-top10-pick]');
    await expect(pickButtons).toHaveCount(LISTS.length);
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
    // All list buttons share one sideways row at the default size.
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

    // Phone cards stack in one column; tablet cards sit in one sideways row.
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
      expect(Math.abs(thirdBox.y - firstBox.y)).toBeLessThan(2);
      expect(thirdBox.x).toBeGreaterThan(secondBox.x + 40);
    }

    // Picking every other list swaps all 10 cards in data order.
    for (let listIndex = 1; listIndex < LISTS.length; listIndex += 1) {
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
  }, testInfo) => {
    await page.goto('/');
    await openTop10(page);
    const row = page.locator('[data-top10-grid]');

    const pickedList = LISTS[LISTS.length - 1];
    await page.locator(`[data-top10-pick="${pickedList.id}"]`).click();
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);

    // Scroll to a card low on the screen (or off the sideways row) and open it.
    const targetRecord = pickedList.records[7];
    const targetCard = page.locator(
      `[data-top10-card="${targetRecord.story}"]`,
    );
    await targetCard.scrollIntoViewIfNeeded();
    if (testInfo.project.name === 'phone') {
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(0);
    } else {
      // Tablets keep rank 8 inside the sideways row instead of the page.
      await expect
        .poll(() => row.evaluate((node) => node.scrollLeft))
        .toBeGreaterThan(0);
    }
    const place = await page.evaluate(() => window.scrollY);
    const rowPlace = await row.evaluate((node) => node.scrollLeft);
    expect(rowPlace).toBeGreaterThanOrEqual(0);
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
      page.locator(`[data-top10-pick="${pickedList.id}"]`),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
    expect(
      await page.locator('[data-top10-card]').evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-top10-card')),
      ),
    ).toEqual(pickedList.records.map((record) => record.story));
    if (testInfo.project.name === 'phone') {
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThanOrEqual(place - 2);
    } else {
      await expect
        .poll(() => row.evaluate((node) => node.scrollLeft))
        .toBeGreaterThanOrEqual(rowPlace - 2);
    }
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
      page.locator(`[data-top10-pick="${pickedList.id}"]`),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
  });

  test('the list buttons fade where more is hidden and the picked one stays in view', async ({
    page,
  }) => {
    await page.goto('/');
    await openTop10(page);
    const wrap = page.locator('[data-top10-lists-wrap]');
    await expect(wrap).toHaveAttribute('data-fade-left', 'false');
    await expect(wrap).toHaveAttribute('data-fade-right', 'true');
    const last = wrap.locator('[data-top10-pick]').last();
    await last.click();
    await page
      .getByRole('navigation', { name: copy.tabs.label })
      .getByRole('button', { name: copy.tabs.explore.label })
      .click();
    await openTop10(page);
    await expect(last).toHaveAttribute('aria-pressed', 'true');
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(wrap).toHaveAttribute('data-fade-left', 'true');
    await expect(wrap).toHaveAttribute('data-fade-right', 'false');
  });

  test('tablets show one sideways row of large cards with the shared fade and keyboard reach while phones stay stacked', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await openTop10(page);

    const row = page.locator('[data-top10-grid]');
    const wrap = page.locator('[data-top10-row-wrap]');
    const cards = page.locator('[data-top10-card]');
    const layout = await page.evaluate(() => {
      const row = document.querySelector<HTMLElement>('[data-top10-grid]')!;
      const rowBox = row.getBoundingClientRect();
      const items = [...document.querySelectorAll<HTMLElement>('[data-top10-card]')];
      const boxes = items.map((card) => card.getBoundingClientRect());
      const first = boxes[0];
      const second = boxes[1];
      const whole = boxes.filter(
        (box) =>
          box.left >= rowBox.left - 1 &&
          box.right <= rowBox.right + 1 &&
          box.top >= rowBox.top - 1 &&
          box.bottom <= rowBox.bottom + 1 &&
          box.bottom <= window.innerHeight,
      ).length;
      return {
        overflow: row.scrollWidth > row.clientWidth + 1,
        sameTop: Math.abs(second.top - first.top) <= 2,
        cardWidth: first.width,
        whole,
      };
    });

    if (testInfo.project.name === 'phone') {
      // Phones keep the one-column stack and never show sideways fades.
      expect(layout.overflow).toBe(false);
      expect(layout.sameTop).toBe(false);
      await expect(wrap).toHaveAttribute('data-fade-left', 'false');
      await expect(wrap).toHaveAttribute('data-fade-right', 'false');
      return;
    }

    // Tablet: one row of large cards, at least 3 whole cards in view at 1024.
    expect(layout.overflow).toBe(true);
    expect(layout.sameTop).toBe(true);
    expect(layout.cardWidth).toBeGreaterThanOrEqual(220);
    expect(layout.whole).toBeGreaterThanOrEqual(3);
    await expect(wrap).toHaveAttribute('data-fade-left', 'false');
    await expect(wrap).toHaveAttribute('data-fade-right', 'true');

    // Swiping moves the fade to the side that still has cards past it.
    await row.evaluate((node) => {
      node.scrollLeft = Math.round((node.scrollWidth - node.clientWidth) / 2);
    });
    await expect(wrap).toHaveAttribute('data-fade-left', 'true');
    await expect(wrap).toHaveAttribute('data-fade-right', 'true');
    await row.evaluate((node) => {
      node.scrollLeft = node.scrollWidth;
    });
    await expect(wrap).toHaveAttribute('data-fade-left', 'true');
    await expect(wrap).toHaveAttribute('data-fade-right', 'false');
    const lastWhole = await cards.last().evaluate((node) => {
      const row = node.closest<HTMLElement>('[data-top10-grid]')!;
      const rowBox = row.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      return box.left >= rowBox.left - 1 && box.right <= rowBox.right + 1;
    });
    expect(lastWhole).toBe(true);

    // Keyboard: Tab through every card and each focused card sits whole in view.
    await row.evaluate((node) => {
      node.scrollLeft = 0;
    });
    await expect(wrap).toHaveAttribute('data-fade-left', 'false');
    const firstList = LISTS[0];
    await cards.nth(0).locator('[data-top10-open]').focus();
    for (let index = 0; index < firstList.records.length; index += 1) {
      if (index > 0) await page.keyboard.press('Tab');
      const open = cards.nth(index).locator('[data-top10-open]');
      await expect(open).toBeFocused();
      const wholeInRow = await open.evaluate((node) => {
        const row = node.closest<HTMLElement>('[data-top10-grid]')!;
        const rowBox = row.getBoundingClientRect();
        const box = node.getBoundingClientRect();
        return box.left >= rowBox.left - 1 && box.right <= rowBox.right + 1;
      });
      expect(wholeInRow, `card ${index + 1} in view`).toBe(true);
    }
    await expect(wrap).toHaveAttribute('data-fade-left', 'true');
    await expect(wrap).toHaveAttribute('data-fade-right', 'false');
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
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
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
    let previousLabelRight = 0;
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
      expect(metrics.left).toBeGreaterThanOrEqual(box.x - 1);
      expect(metrics.right).toBeLessThanOrEqual(box.x + box.width + 1);
      if (index > 0) {
        expect(metrics.left).toBeGreaterThanOrEqual(previousLabelRight);
      }
      previousLabelRight = metrics.right;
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
    // The list row fits or scrolls sideways without pushing the page wider.
    const listRow = await page.locator('.top10__lists').evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        overflowX: style.overflowX,
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      };
    });
    if (listRow.scrollWidth > listRow.clientWidth + 1) {
      expect(['auto', 'scroll']).toContain(listRow.overflowX);
    }
    // Every list button scrolls into view in the sideways row, keeps every
    // word whole and can be tapped.
    const xlargeLists = LISTS.map((list) => list.id);
    for (const id of xlargeLists) {
      const button = page.locator(`[data-top10-pick="${id}"]`);
      await button.scrollIntoViewIfNeeded();
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(361);
      const buttonText = await button.evaluate((node) => {
        const style = getComputedStyle(node);
        const range = document.createRange();
        range.selectNodeContents(node);
        const rects = [...range.getClientRects()];
        const boxRect = node.getBoundingClientRect();
        return {
          fontSize: parseFloat(style.fontSize),
          scrollWidth: node.scrollWidth,
          clientWidth: node.clientWidth,
          scrollHeight: node.scrollHeight,
          clientHeight: node.clientHeight,
          lines: rects.length,
          boxLeft: boxRect.left,
          boxRight: boxRect.right,
          textLeft: Math.min(...rects.map((rect) => rect.left)),
          textRight: Math.max(...rects.map((rect) => rect.right)),
        };
      });
      expect(buttonText.fontSize).toBeGreaterThanOrEqual(14);
      expect(buttonText.lines).toBe(1);
      expect(buttonText.scrollWidth).toBeLessThanOrEqual(
        buttonText.clientWidth + 1,
      );
      expect(buttonText.scrollHeight).toBeLessThanOrEqual(
        buttonText.clientHeight + 1,
      );
      expect(buttonText.textLeft).toBeGreaterThanOrEqual(
        buttonText.boxLeft - 1,
      );
      expect(buttonText.textRight).toBeLessThanOrEqual(
        buttonText.boxRight + 1,
      );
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
