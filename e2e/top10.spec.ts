import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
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

    // Phone cards stack in one column; tablets put rank 1 tall on the left
    // and ranks 2 to 10 in rows on the right.
    const firstBox = (await page.locator('[data-top10-card]').nth(0).boundingBox())!;
    const secondBox = (await page.locator('[data-top10-card]').nth(1).boundingBox())!;
    const thirdBox = (await page.locator('[data-top10-card]').nth(2).boundingBox())!;
    if (testInfo.project.name === 'phone') {
      // Rank 1 is the full-bleed photo; ranks 2 and 3 sit inside the sheet.
      expect(firstBox.x).toBeLessThan(2);
      expect(secondBox.x).toBeGreaterThan(firstBox.x + 10);
      expect(secondBox.y).toBeGreaterThan(firstBox.y + 20);
      expect(Math.abs(secondBox.x - thirdBox.x)).toBeLessThan(2);
    } else {
      expect(firstBox.width).toBeGreaterThanOrEqual(319);
      expect(secondBox.x).toBeGreaterThanOrEqual(
        firstBox.x + firstBox.width - 1,
      );
      expect(secondBox.y).toBeGreaterThan(firstBox.y + 20);
      expect(Math.abs(secondBox.x - thirdBox.x)).toBeLessThan(2);
      expect(thirdBox.y).toBeGreaterThan(secondBox.y);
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
    const side = page.locator('[data-top10-side]');
    const phone = testInfo.project.name === 'phone';

    const pickedList = LISTS[LISTS.length - 1];
    await page.locator(`[data-top10-pick="${pickedList.id}"]`).click();
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);

    // Scroll to a card low on the screen (or down the tablet's right side).
    const targetRecord = pickedList.records[7];
    const targetCard = page.locator(
      `[data-top10-card="${targetRecord.story}"]`,
    );
    await targetCard.scrollIntoViewIfNeeded();
    if (phone) {
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(0);
    } else {
      await expect
        .poll(() => side.evaluate((node) => node.scrollTop))
        .toBeGreaterThan(0);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    }
    const place = await page.evaluate(() => window.scrollY);
    const sidePlace = phone
      ? 0
      : await side.evaluate((node) => node.scrollTop);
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
    if (phone) {
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThanOrEqual(place - 2);
    } else {
      await expect
        .poll(() => side.evaluate((node) => node.scrollTop))
        .toBeGreaterThanOrEqual(sidePlace - 2);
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

  test('tablets show a tall rank 1 photo on the left and rows 2 to 10 on the right while phones show the hero and sheet', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await openTop10(page);

    const wrap = page.locator('[data-top10-row-wrap]');
    const cards = page.locator('[data-top10-card]');
    const side = page.locator('[data-top10-side]');
    const layout = await page.evaluate(() => {
      const boxes = [
        ...document.querySelectorAll<HTMLElement>('[data-top10-card]'),
      ].map((card) => card.getBoundingClientRect().toJSON());
      const side = document.querySelector<HTMLElement>('[data-top10-side]');
      return {
        boxes,
        side: side?.getBoundingClientRect().toJSON() ?? null,
        sideOverflow: side ? getComputedStyle(side).overflowY : null,
        heroClass:
          document
            .querySelector<HTMLElement>('[data-top10-card]')
            ?.className ?? '',
      };
    });

    if (testInfo.project.name === 'phone') {
      // Phones show the hero and sheet with no sideways fades.
      expect(layout.side).toBeNull();
      expect(layout.boxes[1].top).toBeGreaterThan(layout.boxes[0].top + 20);
      expect(
        Math.abs(layout.boxes[1].left - layout.boxes[2].left),
      ).toBeLessThan(2);
      await expect(wrap).toHaveAttribute('data-fade-left', 'false');
      await expect(wrap).toHaveAttribute('data-fade-right', 'false');
      return;
    }

    const hero = layout.boxes[0];
    const sideBox = layout.side!;
    expect(layout.heroClass).toContain('top10-card--tablet-hero');
    expect(layout.sideOverflow).toBe('auto');
    expect(hero.width).toBeGreaterThanOrEqual(319);
    expect(hero.width).toBeLessThanOrEqual(393);
    expect(hero.height).toBeGreaterThanOrEqual(767);
    expect(sideBox.x).toBeGreaterThanOrEqual(hero.x + hero.width - 1);
    expect(layout.boxes[1].top).toBeGreaterThan(hero.top);
    for (let index = 1; index < 10; index += 1) {
      expect(layout.boxes[index].x).toBeGreaterThanOrEqual(sideBox.x - 1);
    }

    // Only the right side scrolls; the tall photo stays in place.
    const scrollable = await side.evaluate((node) => ({
      height: node.scrollHeight,
      client: node.clientHeight,
    }));
    expect(scrollable.height).toBeGreaterThan(scrollable.client);
    await side.evaluate((node) => {
      node.scrollTop = 240;
    });
    await expect
      .poll(() => side.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(100);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const heroAfter = await cards
      .first()
      .evaluate((node) => node.getBoundingClientRect().toJSON());
    expect(Math.abs(heroAfter.top - hero.top)).toBeLessThan(1);
    expect(Math.abs(heroAfter.left - hero.x)).toBeLessThan(1);

    // Keyboard: Tab through ranks 2 to 10 and each one scrolls into view.
    await side.evaluate((node) => {
      node.scrollTop = 0;
    });
    await cards.nth(1).locator('[data-top10-open]').focus();
    for (let index = 1; index < 10; index += 1) {
      if (index > 1) await page.keyboard.press('Tab');
      const open = cards.nth(index).locator('[data-top10-open]');
      await expect(open).toBeFocused();
      const wholeInSide = await open.evaluate((node) => {
        const side = document.querySelector<HTMLElement>('[data-top10-side]')!;
        const sideBox = side.getBoundingClientRect();
        const box = node.getBoundingClientRect();
        return box.top >= sideBox.top - 1 && box.bottom <= sideBox.bottom + 1;
      });
      expect(wholeInSide, `card ${index + 1} in view`).toBe(true);
    }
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

  const PHONE_CASES = [
    { label: '390x844', width: 390, height: 844, xlarge: false },
    { label: '360x740 with Extra large text', width: 360, height: 740, xlarge: true },
  ];

  for (const phoneCase of PHONE_CASES) {
    test(`phones show every list at ${phoneCase.label} with nothing cut (T-NEW23a)`, async ({
      page,
    }) => {
      test.skip(
        test.info().project.name !== 'phone',
        'sets its own phone size',
      );
      await page.setViewportSize({
        width: phoneCase.width,
        height: phoneCase.height,
      });
      if (phoneCase.xlarge) {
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
      } else {
        await seedKidMode(page);
      }
      await page.goto('/');
      if (phoneCase.xlarge) {
        await expect(page.locator('html')).toHaveAttribute(
          'data-text-size',
          'xlarge',
        );
      }
      await openTop10(page);

      for (let listIndex = 0; listIndex < LISTS.length; listIndex += 1) {
        const list = LISTS[listIndex];
        const pick = page.locator(`[data-top10-pick="${list.id}"]`);
        await pick.scrollIntoViewIfNeeded();
        await pick.click();
        await expect(pick).toHaveAttribute('aria-pressed', 'true');

        const hero = page.locator('.top10-card--hero');
        await expect(hero).toHaveCount(1);
        await expect(hero).toContainText(list.records[0].what);
        await expect(hero).toContainText(list.records[0].value);
        const heroBox = (await hero.boundingBox())!;
        expect(heroBox.x).toBeGreaterThanOrEqual(-1);
        expect(heroBox.width).toBeGreaterThanOrEqual(phoneCase.width - 1);
        expect(heroBox.x + heroBox.width).toBeLessThanOrEqual(
          phoneCase.width + 1,
        );
        expect(heroBox.height).toBeGreaterThanOrEqual(330);
        const sheetBox = (await page.locator('.top10__sheet').boundingBox())!;
        const overlap = heroBox.y + heroBox.height - sheetBox.y;
        expect(overlap).toBeGreaterThanOrEqual(30);
        expect(overlap).toBeLessThanOrEqual(34);
        await expect(
          page.getByRole('heading', { level: 2, name: list.title }),
        ).toBeVisible();

        const cards = page.locator('[data-top10-card]');
        await expect(cards).toHaveCount(10);
        for (let index = 0; index < list.records.length; index += 1) {
          await expect(cards.nth(index)).toContainText(list.records[index].what);
          await expect(cards.nth(index)).toContainText(
            list.records[index].value,
          );
        }

        const issues = await page.evaluate(
          ({ width }) => {
            const found: string[] = [];
            if (document.documentElement.scrollWidth > window.innerWidth + 1) {
              found.push('page scrolls sideways');
            }
            const hero = document.querySelector<HTMLElement>(
              '.top10-card--hero',
            );
            if (!hero) return [...found, 'no hero card'];
            const heroBox = hero.getBoundingClientRect();
            if (
              Math.abs(heroBox.left) > 1 ||
              Math.abs(heroBox.right - width) > 1
            ) {
              found.push('hero is not edge to edge');
            }
            const cards = [
              ...document.querySelectorAll<HTMLElement>('[data-top10-card]'),
            ];
            for (const [index, card] of cards.entries()) {
              const cardBox = card.getBoundingClientRect();
              if (cardBox.left < -1 || cardBox.right > width + 1) {
                found.push(`card ${index + 1} sits past the screen edge`);
              }
              for (const selector of [
                '[data-top10-value]',
                '[data-top10-what]',
                '.top10-card__rank',
              ]) {
                const part = card.querySelector<HTMLElement>(selector);
                if (!part) {
                  found.push(`card ${index + 1} misses ${selector}`);
                  continue;
                }
                if (part.scrollWidth > part.clientWidth + 1) {
                  found.push(`card ${index + 1} ${selector} clips sideways`);
                }
                const range = document.createRange();
                range.selectNodeContents(part);
                for (const rect of [...range.getClientRects()]) {
                  if (
                    rect.left < cardBox.left - 1 ||
                    rect.right > cardBox.right + 1
                  ) {
                    found.push(`card ${index + 1} ${selector} crosses card`);
                  }
                  if (rect.left < -1 || rect.right > width + 1) {
                    found.push(`card ${index + 1} ${selector} crosses screen`);
                  }
                  if (
                    rect.top < cardBox.top - 1 ||
                    rect.bottom > cardBox.bottom + 1
                  ) {
                    found.push(`card ${index + 1} ${selector} is cut vertically`);
                  }
                }
              }
            }
            const picks = [
              ...document.querySelectorAll<HTMLElement>('[data-top10-pick]'),
            ];
            const firstTop = picks[0]?.getBoundingClientRect().top ?? 0;
            for (const [index, button] of picks.entries()) {
              const box = button.getBoundingClientRect();
              if (Math.abs(box.top - firstTop) > 2) {
                found.push(`pick ${index + 1} is not on one row`);
              }
              if (box.width < 56 || box.height < 56) {
                found.push(`pick ${index + 1} is under 56px`);
              }
              const range = document.createRange();
              range.selectNodeContents(button);
              const rects = [...range.getClientRects()];
              if (rects.length !== 1) {
                found.push(`pick ${index + 1} wraps to more than one line`);
              }
              for (const rect of rects) {
                if (
                  rect.left < box.left - 1 ||
                  rect.right > box.right + 1 ||
                  rect.top < box.top - 1 ||
                  rect.bottom > box.bottom + 1
                ) {
                  found.push(`pick ${index + 1} text is cut`);
                }
              }
            }
            return found;
          },
          { width: phoneCase.width },
        );
        expect(issues, `${list.title} at ${phoneCase.label}`).toEqual([]);
      }
    });
  }

  test('phone hero white words keep 4.5 to 1 contrast on every list photo (T-NEW23a)', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'phone hero layout only',
    );
    await page.goto('/');
    await openTop10(page);
    await page.addStyleTag({
      content: `.top10-card--hero [data-top10-value],
        .top10-card--hero [data-top10-what],
        .top10-card--hero .top10-card__rank { color: transparent !important; }`,
    });

    const toLinear = (value: number) =>
      value <= 0.03928
        ? value / 12.92
        : Math.pow((value + 0.055) / 1.055, 2.4);

    for (let listIndex = 0; listIndex < LISTS.length; listIndex += 1) {
      const list = LISTS[listIndex];
      const pick = page.locator(`[data-top10-pick="${list.id}"]`);
      await pick.scrollIntoViewIfNeeded();
      await pick.click();
      await expect(pick).toHaveAttribute('aria-pressed', 'true');

      const hero = page.locator('.top10-card--hero');
      await expect(hero).toHaveCount(1);
      const heroBox = (await hero.boundingBox())!;
      const png = await hero.screenshot({ type: 'png' });
      const boxes = await hero.evaluate((node) => {
        const heroRect = node.getBoundingClientRect();
        return [
          '[data-top10-value]',
          '[data-top10-what]',
          '.top10-card__rank',
        ].map((selector) => {
          const part = node.querySelector<HTMLElement>(selector)!;
          const rect = part.getBoundingClientRect();
          const left = Math.max(0, rect.left - heroRect.left);
          const top = Math.max(0, rect.top - heroRect.top);
          return {
            selector,
            left,
            top,
            width: Math.min(rect.width, heroRect.width - left),
            height: Math.min(rect.height, heroRect.height - top),
          };
        });
      });
      const { data, info } = await sharp(png)
        .raw()
        .toBuffer({ resolveWithObject: true });
      const scale = info.width / heroBox.width;
      for (const box of boxes) {
        const left = Math.floor(box.left * scale);
        const top = Math.floor(box.top * scale);
        const width = Math.max(1, Math.ceil(box.width * scale));
        const height = Math.max(1, Math.ceil(box.height * scale));
        let brightest = 0;
        for (
          let y = top;
          y < Math.min(info.height, top + height);
          y += 2
        ) {
          for (
            let x = left;
            x < Math.min(info.width, left + width);
            x += 2
          ) {
            const at = (y * info.width + x) * info.channels;
            const luminance =
              0.2126 * toLinear(data[at] / 255) +
              0.7152 * toLinear(data[at + 1] / 255) +
              0.0722 * toLinear(data[at + 2] / 255);
            if (luminance > brightest) brightest = luminance;
          }
        }
        const ratio = 1.05 / (brightest + 0.05);
        expect(
          ratio,
          `${list.title} ${box.selector} contrast`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test('a record can use another photo of its story, and the lightning really shows', async ({
    page,
  }) => {
    await page.goto('/');
    await openTop10(page);
    const record = LISTS[0].records[0];
    const shown = page.locator('.top10-card--hero [data-top10-photo]');
    await expect(shown).toHaveAttribute(
      'src',
      new RegExp(`${record.photo ?? record.story}-thumb\\.webp$`),
    );
    await expect
      .poll(() =>
        shown.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
  });

  test('a big tablet shows two roomy columns that fill the page', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'tablet',
      'sets its own tablet size',
    );
    await page.setViewportSize({ width: 1500, height: 940 });
    await page.goto('/');
    await openTop10(page);
    const boxes = await page
      .locator('.top10__rows--tablet > li')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return { left: Math.round(box.left), bottom: box.bottom };
        }),
      );
    expect(new Set(boxes.map((box) => box.left)).size).toBe(2);
    const lowest = Math.max(...boxes.map((box) => box.bottom));
    expect(lowest).toBeGreaterThan(940 * 0.75);
    expect(lowest).toBeLessThanOrEqual(940);
  });

  test('phone opens rank 1 and rank 10 stories and Back keeps the list and place (T-NEW23a)', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'phone hero layout only',
    );
    await page.goto('/');
    await openTop10(page);
    const list = LISTS[LISTS.length - 1];
    const pick = page.locator(`[data-top10-pick="${list.id}"]`);
    await pick.scrollIntoViewIfNeeded();
    await pick.click();
    await expect(pick).toHaveAttribute('aria-pressed', 'true');

    const firstRecord = list.records[0];
    const firstArticle = STARTER_ARTICLES.find(
      (item) => item.id === firstRecord.story,
    )!;
    await page
      .locator('[data-top10-card][data-top10-rank="1"] [data-top10-open]')
      .click();
    const firstDialog = page.getByRole('dialog', {
      name: firstArticle.title,
    });
    await expect(firstDialog).toBeVisible();
    await page.goBack();
    await expect(firstDialog).toBeHidden();
    await expect(page.locator('[data-top10]')).toBeVisible();
    await expect(pick).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);

    const lastRecord = list.records[9];
    const lastArticle = STARTER_ARTICLES.find(
      (item) => item.id === lastRecord.story,
    )!;
    const lastCard = page.locator(
      '[data-top10-card][data-top10-rank="10"]',
    );
    await lastCard.scrollIntoViewIfNeeded();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    const place = await page.evaluate(() => window.scrollY);
    const cardTop = await lastCard.evaluate(
      (node) => node.getBoundingClientRect().top,
    );
    await lastCard.locator('[data-top10-open]').click();
    const lastDialog = page.getByRole('dialog', { name: lastArticle.title });
    await expect(lastDialog).toBeVisible();
    await page.goBack();
    await expect(lastDialog).toBeHidden();
    await expect(page.locator('[data-top10]')).toBeVisible();
    await expect(pick).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThanOrEqual(place - 2);
    const backTop = await lastCard.evaluate(
      (node) => node.getBoundingClientRect().top,
    );
    expect(Math.abs(backTop - cardTop)).toBeLessThanOrEqual(2);
  });

  const TABLET_CASES = [
    { label: '1024x768', width: 1024, height: 768, xlarge: false },
    {
      label: '1200x640 with Extra large text',
      width: 1200,
      height: 640,
      xlarge: true,
    },
    { label: '1280x800', width: 1280, height: 800, xlarge: false },
  ] as const;

  for (const tabletCase of TABLET_CASES) {
    test(`tablets fit Top 10 at ${tabletCase.label} (T-NEW23b)`, async ({
      page,
    }) => {
      test.skip(
        test.info().project.name !== 'tablet',
        'sets its own tablet size',
      );
      await page.setViewportSize({
        width: tabletCase.width,
        height: tabletCase.height,
      });
      if (tabletCase.xlarge) {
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
      }
      await page.goto('/');
      if (tabletCase.xlarge) {
        await expect(page.locator('html')).toHaveAttribute(
          'data-text-size',
          'xlarge',
        );
      }
      await openTop10(page);

      const hero = page.locator('.top10-card--tablet-hero');
      await expect(hero).toHaveCount(1);
      const side = page.locator('[data-top10-side]');
      await expect(side).toBeVisible();
      const issues = await page.evaluate(
        ({ width, height, twoAcross }) => {
          const found: string[] = [];
          if (document.documentElement.scrollWidth > window.innerWidth + 1) {
            found.push('page scrolls sideways');
          }
          const hero = document.querySelector<HTMLElement>(
            '.top10-card--tablet-hero',
          );
          if (!hero) return [...found, 'no tablet hero'];
          const heroBox = hero.getBoundingClientRect();
          if (heroBox.width < 319 || heroBox.width > 393) {
            found.push(`hero width ${heroBox.width}`);
          }
          if (Math.abs(heroBox.height - height) > 1) {
            found.push(`hero height ${heroBox.height} at ${height}`);
          }
          for (const selector of [
            '[data-top10-value]',
            '[data-top10-what]',
            '.top10-card__rank',
          ]) {
            const part = hero.querySelector<HTMLElement>(selector);
            if (!part) {
              found.push(`hero misses ${selector}`);
              continue;
            }
            if (part.scrollWidth > part.clientWidth + 1) {
              found.push(`hero ${selector} clips sideways`);
            }
            const range = document.createRange();
            range.selectNodeContents(part);
            for (const rect of [...range.getClientRects()]) {
              if (
                rect.left < heroBox.left - 1 ||
                rect.right > heroBox.right + 1 ||
                rect.top < heroBox.top - 1 ||
                rect.bottom > heroBox.bottom + 1
              ) {
                found.push(`hero ${selector} is cut`);
              }
            }
          }
          const side = document.querySelector<HTMLElement>('[data-top10-side]')!;
          const sideBox = side.getBoundingClientRect();
          if (sideBox.right > window.innerWidth + 1) {
            found.push('right side crosses the screen edge');
          }
          if (side.scrollWidth > side.clientWidth + 1) {
            found.push('right side scrolls sideways');
          }
          const cards = [
            ...document.querySelectorAll<HTMLElement>('[data-top10-card]'),
          ];
          const boxes = cards.map((card) => card.getBoundingClientRect());
          for (let index = 1; index < cards.length; index += 1) {
            const box = boxes[index];
            if (box.left < sideBox.left - 1 || box.right > sideBox.right + 1) {
              found.push(`card ${index + 1} sits past the right side`);
            }
            for (const selector of [
              '[data-top10-value]',
              '[data-top10-what]',
              '.top10-card__rank',
            ]) {
              const part = cards[index].querySelector<HTMLElement>(selector);
              if (!part) {
                found.push(`card ${index + 1} misses ${selector}`);
                continue;
              }
              if (part.scrollWidth > part.clientWidth + 1) {
                found.push(`card ${index + 1} ${selector} clips sideways`);
              }
            }
          }
          const twoAcrossTop = boxes[1]?.top ?? 0;
          const twoAcrossLeft = boxes[1]?.left ?? 0;
          if (twoAcross) {
            if (Math.abs(boxes[2].top - twoAcrossTop) > 2) {
              found.push('ranks 2 and 3 are not side by side');
            }
            if (boxes[2].left <= twoAcrossLeft + 40) {
              found.push('rank 3 does not sit beside rank 2');
            }
          } else if (Math.abs(boxes[2].left - twoAcrossLeft) > 2) {
            found.push('ranks 2 and 3 spill sideways');
          }
          const picks = [
            ...document.querySelectorAll<HTMLElement>('[data-top10-pick]'),
          ];
          for (const button of picks) {
            const box = button.getBoundingClientRect();
            if (box.width < 56 || box.height < 56) {
              found.push('a list button is under 56px');
            }
            if (button.scrollWidth > button.clientWidth + 1) {
              found.push('a list button clips its words');
            }
          }
          if (width < 1200 && twoAcross) {
            found.push('unexpected two across below 1200');
          }
          return found;
        },
        {
          width: tabletCase.width,
          height: tabletCase.height,
          twoAcross: tabletCase.width >= 1200,
        },
      );
      expect(issues, tabletCase.label).toEqual([]);
    });
  }

  test('turning the tablet keeps the Top 10 list and place, and Back from a story returns to it (T-NEW23b)', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'tablet',
      'sets its own tablet size',
    );
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    await openTop10(page);
    const list = LISTS[LISTS.length - 1];
    const pick = page.locator(`[data-top10-pick="${list.id}"]`);
    await pick.scrollIntoViewIfNeeded();
    await pick.click();
    await expect(pick).toHaveAttribute('aria-pressed', 'true');

    const side = page.locator('[data-top10-side]');
    const targetRecord = list.records[8];
    const targetCard = page.locator(
      `[data-top10-card="${targetRecord.story}"]`,
    );
    await targetCard.scrollIntoViewIfNeeded();
    const place = await side.evaluate((node) => {
      node.scrollTop = Math.max(node.scrollTop, 180);
      return node.scrollTop;
    });
    expect(place).toBeGreaterThan(100);
    const cardTop = await targetCard.evaluate(
      (node) => node.getBoundingClientRect().top,
    );

    // Back from a story keeps the picked list and right-side place.
    await targetCard.locator('[data-top10-open]').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-top10]')).toBeVisible();
    await expect(pick).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
    await expect
      .poll(() => side.evaluate((node) => node.scrollTop))
      .toBeGreaterThanOrEqual(place - 2);
    const backTop = await targetCard.evaluate(
      (node) => node.getBoundingClientRect().top,
    );
    expect(Math.abs(backTop - cardTop)).toBeLessThanOrEqual(2);

    // Turn upright: the phone layout keeps the same list and a real place.
    await page.setViewportSize({ width: 750, height: 1130 });
    await expect(page.locator('[data-top10-side]')).toHaveCount(0);
    await expect(pick).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);

    // Turn back sideways: the tablet layout keeps the same list and place.
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator('[data-top10-side]')).toBeVisible();
    await expect(pick).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-top10-card]')).toHaveCount(10);
    await expect
      .poll(() => side.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(0);
  });
});
