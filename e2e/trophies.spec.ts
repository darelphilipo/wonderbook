/* My Trophies. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
  EXPLORE_CATEGORIES,
  STARTER_ARTICLES,
  todaysDiscovery,
} from '../src/content/explore';
import {
  BADGES_KEY,
  SHELF_BADGE_GOAL,
  badgeWords,
  type BadgeId,
} from '../src/content/progress';
import { TrophyBadges } from '../src/components/TrophyBadges';
import { SHELVES } from '../src/content/shelves';
import {
  ALL_BADGE_IDS,
  ownBadgeIcons,
  FULL_STORIES,
  copy,
  seedKidMode,
  expectBalancedLastRow,
  seedSeenBadges,
  trophiesButton,
  goToTrophies,
  openAllStories,
  reloadSettled,
  trophiesSoundButton,
  trophiesParentsButton,
  trophiesReadersButton,
  unlockParents,
  openParentsRow,
} from './helpers';

const animals = FULL_STORIES.filter(
  (article) => article.category === 'animals',
);

const space = FULL_STORIES.filter(
  (article) => article.category === 'space',
);

const dinosaurArticles = FULL_STORIES.filter(
  (article) => article.category === 'dinosaurs',
);

const seededRead = [
  animals[0].id,
  animals[1].id,
  animals[2].id,
  space[0].id,
  space[1].id,
];

const seededStars = ['blue-whale', 'moon-footprints'];

async function seedTrophies(page: Page, stars: string[] = seededStars) {
  await page.addInitScript(
    (seed) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(seed.readIds),
      );
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: seed.stars }),
      );
      window.localStorage.setItem(
        'wonderbook.readinglog.v1',
        JSON.stringify({ version: 1, profiles: seed.profiles }),
      );
    },
    {
      readIds: seededRead,
      stars,
      profiles: {
        default: {
          '2026-12-14': 60,
          '2026-12-15': 120,
          '2026-12-16': 300,
        },
      },
    },
  );
}


async function addReader(page: Page, name: string, avatar: string) {
  const added = await page.evaluate(
    async (arg) => {
      const path = '/src/storage/profiles.ts';
      const api = (await import(/* @vite-ignore */ path)) as {
        addProfile: (name: string, avatar: string, level: string) => unknown;
      };
      return Boolean(api.addProfile(arg.name, arg.avatar, 'explorer'));
    },
    { name, avatar },
  );
  expect(added).toBe(true);
  await reloadSettled(page);
}

function relativeLuminance(rgb: readonly number[]): number {
  const [r, g, b] = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function rgbContrast(a: readonly number[], b: readonly number[]): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

test.describe('My Trophies (T-PROG2)', () => {
  test('T-NEW21a: the reader picture button sits on Explore or the rail and opens My Trophies', async ({
    page,
  }, testInfo) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveCount(1);
    await expect(trigger.locator('.trophies-trigger__picture')).toHaveClass(
      /reader-picture--paw/,
    );
    await expect(trigger.locator('[data-ring-photo]')).toHaveCount(1);
    await expect(trigger.locator('.ring-photo__done')).toHaveCount(1);

    const box = (await trigger.boundingBox())!;
    expect(Math.round(box.width)).toBe(64);
    expect(Math.round(box.height)).toBe(64);
    if (testInfo.project.name === 'phone') {
      const hero = (await page.locator('[data-discovery-hero]').boundingBox())!;
      const search = (await page.locator('[data-search-open]').boundingBox())!;
      expect(box.x).toBeLessThan(hero.x + hero.width / 2);
      expect(Math.abs(box.y - search.y)).toBeLessThanOrEqual(6);
      // Never covers the longest Discovery title.
      const title = (await page.locator('[data-discovery-title]').boundingBox())!;
      expect(box.y + box.height).toBeLessThan(title.y + 1);
    } else {
      const rail = (await page.locator('.tabbar').boundingBox())!;
      await expect(
        page.locator('.tabbar [data-trophies-trigger]'),
      ).toBeVisible();
      expect(box.x).toBeGreaterThanOrEqual(rail.x);
      expect(box.x + box.width).toBeLessThanOrEqual(rail.x + rail.width);
      expect(box.y).toBeLessThan(rail.y + 60);
    }

    await trigger.click();
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('T-NEW21a: the level number changes on the button when a level is reached', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    const discovery = todaysDiscovery();
    const seededRead =
      animals[0].id === discovery.id ? animals[1].id : animals[0].id;
    await page.addInitScript((id) => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify([id]));
    }, seededRead);
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', '1');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('1');

    // Opening Today's Discovery keeps the button in the page underneath, so
    // both phone and tablet see the new number as soon as the read is saved.
    await page.locator('[data-discovery-trigger]').click();
    const reader = page.getByRole('dialog', { name: discovery.title });
    await expect(reader).toBeVisible();
    await reader.locator('[data-read-it]').click();

    await expect(trigger).toHaveAttribute('data-level', '2');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('2');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 2');
  });

  for (const size of [
    { width: 390, height: 844, text: 'regular' },
    { width: 360, height: 740, text: 'xlarge' },
  ] as const) {
    test(`T-NEW21a: the button never covers the longest Discovery title at ${size.width}x${size.height}`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'phone hero only');
      let longest = '';
      let longestDate = new Date(2026, 0, 1, 12);
      for (let day = 0; day < 800; day += 1) {
        const date = new Date(2026, 0, 1 + day, 12);
        const pick = todaysDiscovery(date);
        if (pick.title.length > longest.length) {
          longest = pick.title;
          longestDate = date;
        }
      }
      await seedKidMode(page);
      if (size.text === 'xlarge') {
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
      await page.clock.setFixedTime(longestDate);
      await page.goto('/');

      await expect(page.locator('[data-discovery-title]')).toHaveText(longest);
      const button = (await trophiesButton(page).boundingBox())!;
      const badge = (await page
        .locator('.trophies-trigger__count')
        .boundingBox())!;
      const title = (await page.locator('[data-discovery-title]').boundingBox())!;
      expect(button.y + button.height).toBeLessThan(title.y + 1);
      expect(badge.y + badge.height).toBeLessThan(title.y + 1);
      const search = (await page.locator('[data-search-open]').boundingBox())!;
      expect(Math.abs(button.y - search.y)).toBeLessThanOrEqual(6);
    });
  }

  test('T-NEW21a: the button keeps the reader picture with 1 and 4 readers', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger.locator('.trophies-trigger__picture')).toHaveClass(
      /reader-picture--paw/,
    );

    await addReader(page, 'Mia', 'fish');
    await addReader(page, 'Leo', 'rocket');
    await addReader(page, 'Zoe', 'bird');
    const switched = await page.evaluate(async () => {
      const path = '/src/storage/profiles.ts';
      const api = (await import(/* @vite-ignore */ path)) as {
        loadProfiles: () => { profiles: { id: string; name: string }[] };
        chooseProfile: (id: string) => boolean;
      };
      const mia = api
        .loadProfiles()
        .profiles.find((kid) => kid.name === 'Mia');
      return Boolean(mia && api.chooseProfile(mia.id));
    });
    expect(switched).toBe(true);
    await reloadSettled(page);

    await expect(trophiesButton(page)).toHaveAttribute('data-level', '1');
    await expect(trophiesButton(page).locator('.trophies-trigger__picture'))
      .toHaveClass(/reader-picture--fish/);
  });

  test('T-NEW21a: the button stays easy to see on a light and a dark photo', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');
    const trigger = trophiesButton(page);
    await expect(trigger).toBeVisible();

    const surface = testInfo.project.name === 'phone' ? '.discovery-hero' : '.tabbar';
    await page.addStyleTag({
      content: `
        .discovery-hero__photo { visibility: hidden !important; }
        .discovery-hero__fade { display: none !important; }
        ${surface} { background: transparent !important; }
      `,
    });
    for (const bg of [
      { label: 'light', rgb: [244, 241, 232] },
      { label: 'dark', rgb: [8, 16, 36] },
    ] as const) {
      await page.evaluate(
        ({ selector, rgb }) => {
          const node = document.querySelector(selector) as HTMLElement;
          node.style.background = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
        },
        { selector: surface, rgb: bg.rgb },
      );
      const png = await trigger.screenshot();
      const { data, info } = await sharp(png).raw().toBuffer({
        resolveWithObject: true,
      });
      let visible = 0;
      for (let at = 0; at + 2 < data.length; at += info.channels) {
        const ratio = rgbContrast([data[at], data[at + 1], data[at + 2]], bg.rgb);
        if (ratio >= 3) visible += 1;
      }
      expect(visible, bg.label).toBeGreaterThan(120);
    }
  });

  test('header star button opens My Trophies with stats, shelves and badges', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('data-level', '3');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 3');

    // T-NEW21a: a 64px round picture button on Today's Discovery on phones
    // and at the top of the rail on tablets. It never leaves the screen.
    const triggerBox = (await trigger.boundingBox())!;
    expect(Math.round(triggerBox.width)).toBe(64);
    expect(Math.round(triggerBox.height)).toBe(64);
    expect(triggerBox.x).toBeGreaterThanOrEqual(0);
    expect(triggerBox.x + triggerBox.width).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
    if (testInfo.project.name === 'phone') {
      const searchBox = (await page.locator('[data-search-open]').boundingBox())!;
      expect(Math.abs(triggerBox.y - searchBox.y)).toBeLessThanOrEqual(6);
      expect(triggerBox.x).toBeLessThan(searchBox.x);
    } else {
      const rail = (await page.locator('.tabbar').boundingBox())!;
      expect(triggerBox.x).toBeGreaterThanOrEqual(rail.x);
      expect(triggerBox.y).toBeLessThan(rail.y + 60);
    }

    await trigger.click();
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-trophy-stat="stories"]')).toContainText(
      '5',
    );
    await expect(dialog.locator('[data-trophy-stat="stars"]')).toContainText(
      '2',
    );
    await expect(dialog.locator('[data-trophy-stat="days"]')).toContainText(
      '3',
    );

    // Shelf progress bars show the shelf name beside `3 of 5`.
    const animalShelf = dialog.locator('[data-trophy-shelf="animals"]');
    await expect(animalShelf.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves.animals,
    );
    await expect(animalShelf.locator('.trophies__shelf-count')).toHaveText(
      `3 of ${animals.length}`,
    );
    const animalBar = animalShelf.getByRole('progressbar');
    await expect(animalBar).toHaveAttribute('aria-valuenow', '3');
    await expect(animalBar).toHaveAttribute(
      'aria-valuemax',
      String(animals.length),
    );
    const spaceShelf = dialog.locator('[data-trophy-shelf="space"]');
    await expect(spaceShelf.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves.space,
    );
    await expect(spaceShelf.locator('.trophies__shelf-count')).toHaveText(
      `2 of ${space.length}`,
    );

    // Earned badges are glossy medallions with a date; not-yet badges are
    // soft outlines with a short hint and never a padlock.
    const earned = dialog.locator(
      '[data-trophy-badge="first-story"][data-earned="true"]',
    );
    await expect(earned).toBeVisible();
    await expect(earned).toContainText('Earned');
    const notYet = dialog.locator(
      '[data-trophy-badge="first-drawing"][data-earned="false"]',
    );
    await expect(notYet).toBeVisible();
    await expect(
      notYet.locator('[data-trophy-left="first-drawing"]'),
    ).toHaveText('1 more drawing to go');

    // T-POLISH15: story badges the bundled pack can reach show in My Trophies.
    await expect(
      dialog.locator('[data-trophy-badge="stories-25"]'),
    ).toHaveCount(FULL_STORIES.length >= 25 ? 1 : 0);
    await expect(
      dialog.locator('[data-trophy-badge="stories-50"]'),
    ).toHaveCount(FULL_STORIES.length >= 50 ? 1 : 0);

    // The next badge line names the badge, not just the count.
    const nextText = (
      await dialog.locator('[data-trophy-next]').innerText()
    ).trim();
    expect(nextText).toMatch(/^Next: .+\. \d+ more .+ to go\.$/);
    const nextTitle = nextText.replace(/^Next: /, '').split('. ')[0];
    expect(
      Object.values(copy.progress.badges).map((badge) => badge.title),
    ).toContain(nextTitle);

    // Every visible badge has its own icon, so Star Collector and Two Weeks
    // no longer share one medal.
    const icons = await ownBadgeIcons(dialog);
    expect(new Set(icons).size).toBe(icons.length);

    await expect(dialog).not.toContainText('Lock');
    await expect(dialog).not.toContainText('—');
    await expect(dialog.locator('[data-trophy-earned-count]')).toHaveText(
      /^\d+ of \d+$/,
    );

    // Phone stacks the numbers and shelves above a 3-across badge grid.
    // Tablet puts the numbers and shelf bars in one full-width row above a
    // 5-across badge grid, so no empty column sits beside the badges.
    const statsBox = (await dialog.locator('.trophies__stats').boundingBox())!;
    const gridBox = (await dialog.locator('.trophies__grid').boundingBox())!;
    const gridColumns = await dialog
      .locator('.trophies__grid')
      .evaluate(
        (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
      );
    expect(gridBox.y).toBeGreaterThanOrEqual(statsBox.y + statsBox.height - 1);
    if (testInfo.project.name === 'phone') {
      expect(gridColumns).toBe(3);
    } else {
      expect(gridColumns).toBe(5);
      const shelfListBox = (await dialog
        .locator('.trophies__shelf-list')
        .boundingBox())!;
      expect(Math.abs(statsBox.width - gridBox.width)).toBeLessThanOrEqual(2);
      expect(
        Math.abs(shelfListBox.width - gridBox.width),
      ).toBeLessThanOrEqual(2);
      expect(shelfListBox.y + shelfListBox.height).toBeLessThanOrEqual(
        gridBox.y + 1,
      );
    }

    // Opening saves earned badge dates locally, never removing any.
    const stored = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, BADGES_KEY);
    expect(stored?.earned?.['first-story']).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(stored?.earned?.['stories-5']).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Android/Browser Back closes one level instead of leaving the app.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeVisible();

    // The left Back button is the one full-screen exit.
    await trigger.click();
    await expect(dialog).toBeVisible();
    const back = dialog.locator('[data-trophies-back]');
    const backBox = (await back.boundingBox())!;
    expect(backBox.height).toBeGreaterThanOrEqual(56);
    await back.click();
    await expect(dialog).toBeHidden();
  });

  test('one-count labels, long story units and a filled last badge row (T-POLISH18)', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: ['blue-whale'] }),
      );
      window.localStorage.setItem(
        'wonderbook.days.v1',
        JSON.stringify({ version: 1, days: ['2026-12-20'] }),
      );
      window.localStorage.removeItem('wonderbook.badges.v1');
    });
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    const stories = dialog.locator('[data-trophy-stat="stories"]');
    const stars = dialog.locator('[data-trophy-stat="stars"]');
    const days = dialog.locator('[data-trophy-stat="days"]');
    await expect(stories.locator('.trophies__stat-value')).toHaveText('1');
    await expect(stories.locator('.trophies__stat-label')).toHaveText(
      copy.trophies.stats.storiesOne,
    );
    await expect(stars.locator('.trophies__stat-value')).toHaveText('1');
    await expect(stars.locator('.trophies__stat-label')).toHaveText(
      copy.trophies.stats.starsOne,
    );
    await expect(days.locator('.trophies__stat-value')).toHaveText('1');
    await expect(days.locator('.trophies__stat-label')).toHaveText(
      copy.trophies.stats.daysOne,
    );
    expect(copy.trophies.stats.storiesOne).toBe('Story read');
    expect(copy.trophies.stats.starsOne).toBe('Quiz star');
    expect(copy.trophies.stats.daysOne).toBe('Day explored');

    // Deep Diver reads as a plain count of long stories.
    await expect(dialog.locator('[data-trophy-left="deep-diver"]')).toHaveText(
      '3 more long stories to go',
    );
    expect(copy.progress.badges['deep-diver'].unitOne).toBe('long story');
    expect(copy.progress.badges['deep-diver'].unitMany).toBe('long stories');

    // T-KID2: a lone last badge keeps the normal width and centers in its row.
    await expectBalancedLastRow(
      dialog.locator('.trophies__grid'),
      testInfo.project.name === 'phone' ? 3 : 5,
    );

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('earned badges show first with jewel colors and equal widths (T-KID2)', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await page.addInitScript((ids) => {
      if (!window.localStorage.getItem('wonderbook.read.v1')) {
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(ids),
        );
      }
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: ['blue-whale'] }),
      );
      window.localStorage.setItem(
        'wonderbook.days.v1',
        JSON.stringify({
          version: 1,
          days: ['2026-12-18', '2026-12-19', '2026-12-20'],
        }),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: {
            'first-story': '2026-12-01',
            'stories-5': '2026-12-20',
            'first-star': '2026-12-10',
            'days-3': '2026-12-15',
          },
          celebrated: [
            'first-story',
            'stories-5',
            'first-star',
            'days-3',
          ],
        }),
      );
    }, seededRead);
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    const badges = await dialog.locator('[data-trophy-badge]').evaluateAll(
      (nodes) =>
        nodes.map((node) => {
          const cell = node as HTMLElement;
          const left = cell.querySelector('[data-trophy-left]');
          return {
            id: cell.getAttribute('data-trophy-badge'),
            earned: cell.getAttribute('data-earned') === 'true',
            group: cell.getAttribute('data-badge-group'),
            remaining: left
              ? Number((left.textContent ?? '').match(/^(\d+)/)?.[1] ?? 0)
              : 0,
            width: cell.getBoundingClientRect().width,
          };
        }),
    );
    const earnedIds = badges.filter((b) => b.earned).map((b) => b.id);
    expect(earnedIds).toEqual([
      'stories-5',
      'days-3',
      'first-star',
      'first-story',
    ]);
    const firstNotEarned = badges.findIndex((b) => !b.earned);
    expect(firstNotEarned).toBe(earnedIds.length);
    expect(badges.slice(firstNotEarned).every((b) => !b.earned)).toBe(true);
    for (let index = firstNotEarned + 1; index < badges.length; index += 1) {
      expect(badges[index].remaining).toBeGreaterThanOrEqual(
        badges[index - 1].remaining,
      );
    }

    const groups = Object.fromEntries(
      badges.map((badge) => [badge.id, badge.group]),
    );
    expect(groups['stories-5']).toBe('reading');
    expect(groups['first-star']).toBe('quiz');
    expect(groups['days-3']).toBe('day');
    const colorOf = (id: string) =>
      dialog
        .locator(`[data-trophy-badge="${id}"] .trophies__medallion`)
        .evaluate((node) => {
          const style = getComputedStyle(node);
          return `${style.backgroundImage}|${style.backgroundColor}`;
        });
    const reading = await colorOf('stories-5');
    const quiz = await colorOf('first-star');
    const day = await colorOf('days-3');
    const grey = await colorOf('first-drawing');
    expect(new Set([reading, quiz, day]).size).toBe(3);
    expect(grey).not.toBe(reading);
    expect(grey).not.toBe(quiz);
    expect(grey).not.toBe(day);

    // Every badge cell keeps the same width on arbitrary row counts.
    const widths = badges.map((badge) => badge.width);
    expect(widths.length).toBeGreaterThan(4);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
    const columns = await dialog
      .locator('.trophies__grid')
      .evaluate(
        (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
      );
    expect(columns).toBe(testInfo.project.name === 'phone' ? 3 : 5);

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Days Old sits at the end of My Trophies and Back returns to it', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    // The three counts sit at the top of the white sheet, then Pick a look.
    await expect(dialog).not.toContainText('All about me');
    const stats = dialog.locator('.trophies__stats');
    const picker = dialog.locator('[data-theme-picker]');
    await expect(picker).toBeVisible();
    const statsBox = (await stats.boundingBox())!;
    const pickerBox = (await picker.boundingBox())!;
    expect(statsBox.y + statsBox.height).toBeLessThanOrEqual(
      pickerBox.y + 1,
    );

    // Days Old waits as a plain 60px button at the end of the page.
    const foot = dialog.locator('[data-trophies-about]');
    const layout = dialog.locator('.trophies__layout');
    await expect(layout).toBeVisible();
    const footBox = (await foot.boundingBox())!;
    const layoutBox = (await layout.boundingBox())!;
    expect(footBox.y).toBeGreaterThanOrEqual(layoutBox.y + layoutBox.height - 1);
    const daysButton = dialog.locator('[data-days-old-open]');
    await expect(daysButton).toHaveText(copy.daysOld.open);
    const daysBox = (await daysButton.boundingBox())!;
    expect(daysBox.height).toBeGreaterThanOrEqual(56);

    await daysButton.click();
    const days = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(days).toBeVisible();
    await expect(days.locator('[data-days-old-hold-hint]')).toHaveText(
      copy.daysOld.holdHint,
    );
    expect(copy.daysOld.holdHint).toBe('Hold a button to go faster.');

    // One Back closes Days Old only and leaves My Trophies open.
    await page.goBack();
    await expect(days).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(foot).toBeVisible();

    // The in-view Back button also closes Days Old back to the trophies.
    await daysButton.click();
    await expect(days).toBeVisible();
    await days.locator('[data-days-old-back]').click();
    await expect(days).toBeHidden();
    await expect(dialog).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('Back steps out of Days Old, My Trophies and a story one level at a time while a new badge waits (T-FIX38c)', async ({
    page,
  }, testInfo) => {
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [animals[0].id]);
    await seedKidMode(page);
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();

    const story = animals[1];
    await openAllStories(page);
    await page.locator(`[data-article-open="${story.id}"]`).click();
    // A covered page is aria-hidden, so keep the reader by its stable class.
    const reader = page.locator('.reader');
    await expect(reader).toBeVisible();

    if (testInfo.project.name === 'phone') {
      // T-NEW21a: the phone button lives on Explore home, so the story closes
      // before My Trophies opens. Each Back still closes one layer only and
      // the new badge waits until the kid dismisses it.
      await page.goBack();
      await expect(reader).toBeHidden();
      await expect(badge).toBeVisible();
      await page.locator('[data-shelf-back]').click();
      await expect(page.locator('[data-explore-home]')).toBeVisible();
      await goToTrophies(page);
      const trophies = page.locator('[data-trophies-panel]');
      await expect(trophies).toBeVisible();
      await trophies.locator('[data-days-old-open]').click();
      const days = page.locator('[data-days-old]');
      await expect(days).toBeVisible();

      await page.goBack();
      await expect(days).toBeHidden();
      await expect(trophies).toBeVisible();
      await expect(badge).toBeVisible();

      await page.goBack();
      await expect(trophies).toBeHidden();
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
      await expect(badge).toBeVisible();
      await expect(page.locator('html')).not.toHaveAttribute(
        'data-exit-requested',
        'true',
      );
      return;
    }

    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await trophies.locator('[data-days-old-open]').click();
    const days = page.locator('[data-days-old]');
    await expect(days).toBeVisible();

    // One Back closes only Days Old; My Trophies and the story stay.
    await page.goBack();
    await expect(days).toBeHidden();
    await expect(trophies).toBeVisible();
    await expect(reader).toBeVisible();

    // The next Back closes only My Trophies; the story and badge stay.
    await page.goBack();
    await expect(trophies).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(badge).toBeVisible();

    // The third Back closes the story and lands back on Explore.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(badge).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('header level refreshes when reading progress changes', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', '3');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 3');

    await page.evaluate((extraIds) => {
      const current = JSON.parse(
        localStorage.getItem('wonderbook.read.v1') ?? '[]',
      ) as string[];
      localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify([...current, ...extraIds]),
      );
    }, ['honeybee-dance', 'axolotl', 'olympus-mons']);

    await trigger.click();
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-level-number]')).toHaveText('4');
    await expect(trigger).toHaveAttribute('data-level', '4');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 4');

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trigger).toHaveAttribute('data-level', '4');
  });

  test('a brand new explorer sees zero stats and soft badge outlines', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', '1');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 1');
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-trophy-stat="stories"]')).toContainText(
      '0',
    );
    await expect(dialog.locator('[data-trophy-stat="stars"]')).toContainText(
      '0',
    );
    await expect(dialog.locator('[data-trophy-stat="days"]')).toContainText(
      '0',
    );
    await expect(
      dialog.locator('[data-trophy-badge][data-earned="true"]'),
    ).toHaveCount(0);
    await expect(
      dialog.locator('[data-trophy-left="first-story"]'),
    ).toHaveText('1 more story to go');
    const animalShelf = dialog.locator('[data-trophy-shelf="animals"]');
    await expect(animalShelf.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves.animals,
    );
    await expect(animalShelf.locator('.trophies__shelf-count')).toHaveText(
      `0 of ${animals.length}`,
    );
    const dinoShelf = dialog.locator('[data-trophy-shelf="dinosaurs"]');
    await expect(dinoShelf.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves.dinosaurs,
    );
    await expect(dinoShelf.locator('.trophies__shelf-count')).toHaveText(
      `0 of ${dinosaurArticles.length}`,
    );
    await expect(
      dialog.locator('[data-trophy-badge="dinosaurs-expert"]'),
    ).toHaveCount(1);
    await expect(
      dialog.locator('[data-trophy-left="dinosaurs-expert"]'),
    ).toHaveText(`${SHELF_BADGE_GOAL} more stories to go`);

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('short trophy copy fits at 360x740 without cut off words', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await seedKidMode(page);
    await seedTrophies(page);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    const panel = dialog.locator('[data-trophies-panel]');
    await expect(panel.locator('.overlay__eyebrow')).toHaveCount(0);
    await expect(panel.locator('h2')).toHaveText(copy.trophies.title);
    await expect(
      panel.getByRole('heading', { name: copy.trophies.shelvesTitle }),
    ).toBeVisible();
    await expect(
      panel.getByRole('heading', { name: copy.trophies.badgesTitle }),
    ).toBeVisible();
    await expect(panel.locator('.trophies__shelf-count').first()).toHaveText(
      /^\d+ of \d+$/,
    );
    await expect(panel.locator('[data-trophy-earned-count]')).toHaveText(
      /^\d+ of \d+$/,
    );
    await expect(panel.locator('[data-level-card]')).toBeVisible();
    await expect(panel.locator('[data-level-title]')).toHaveText(
      copy.levels.titles[0],
    );

    const cutOff = await panel.evaluate((root) => {
      const viewport = window.innerWidth;
      const bad: string[] = [];
      for (const el of root.querySelectorAll(
        '.trophies__shelf-line, .trophies__shelf-count, .trophies__section-title, .trophies__count, .trophies__stat-label, .level-card__title, .level-card__next, .trophies__badge-title, .trophies__badge-left',
      )) {
        const box = el.getBoundingClientRect();
        if (box.width <= 0 || box.height <= 0) continue;
        if (
          box.left < -1 ||
          box.right > viewport + 1 ||
          el.scrollWidth > el.clientWidth + 1
        ) {
          bad.push(`${el.className}: ${(el.textContent ?? '').trim()}`);
        }
      }
      return bad;
    });
    expect(cutOff).toEqual([]);
    // Headings add no room of their own, so lines in a card sit close together.
    const looseHeadings = await panel.evaluate((root) =>
      [...root.querySelectorAll('h3, h4')]
        .filter((node) => {
          const style = getComputedStyle(node);
          return (
            parseFloat(style.marginTop) > 8 || parseFloat(style.marginBottom) > 8
          );
        })
        .map((node) => node.className),
    );
    expect(looseHeadings).toEqual([]);
    // T-KID2: at 360px a lone last badge keeps its normal width and centers.
    await expectBalancedLastRow(panel.locator('.trophies__grid'));
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('My stamps card sits under the level card and opens the full stamps page', async ({
    page,
  }, testInfo) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale', 'cheetah']),
      );
    });
    await page.goto('/');

    await goToTrophies(page);
    const trophies = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(trophies).toBeVisible();

    // The My stamps card sits right under the level card.
    const card = trophies.locator('[data-trophies-stamps]');
    await expect(card).toBeVisible();
    const levelBox = (await trophies.locator('[data-level-card]').boundingBox())!;
    const cardBox = (await card.boundingBox())!;
    expect(cardBox.y).toBeGreaterThanOrEqual(levelBox.y + levelBox.height - 1);
    await expect(card.locator('[data-trophies-stamps-count]')).toHaveText(
      `2 of ${STARTER_ARTICLES.length} stamps`,
    );
    // Up to 4 newest earned stamps, newest read first.
    const newest = card.locator('[data-trophies-stamp]');
    await expect(newest).toHaveCount(2);
    await expect(newest.nth(0)).toHaveAttribute('data-trophies-stamp', 'cheetah');
    await expect(newest.nth(1)).toHaveAttribute('data-trophies-stamp', 'blue-whale');
    for (const photo of await newest.locator('img').all()) {
      expect(await photo.getAttribute('src')).toMatch(/-thumb\.webp$/);
    }

    // The 56px See all button opens the full My stamps page.
    const seeAll = card.locator('[data-trophies-stamps-see-all]');
    await expect(seeAll).toHaveText(copy.trophies.stampsSeeAll);
    const seeAllBox = (await seeAll.boundingBox())!;
    expect(seeAllBox.height).toBeGreaterThanOrEqual(56);
    await seeAll.click();

    const dialog = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-story-stamps-count]')).toHaveText(
      `2 of ${STARTER_ARTICLES.length} stamps`,
    );

    // One stamp for every Starter story, newest read or not.
    const items = dialog.locator('.stamps__item');
    await expect(items).toHaveCount(STARTER_ARTICLES.length);
    await expect(dialog.locator('[data-stamp-earned="true"]')).toHaveCount(2);
    await expect(
      dialog.locator('[data-stamp-earned="false"]'),
    ).toHaveCount(STARTER_ARTICLES.length - 2);

    // Stamps are grouped by active shelf in order, each with its own read count.
    const openShelves = SHELVES.filter((shelf) =>
      EXPLORE_CATEGORIES.includes(shelf.id),
    );
    await expect(dialog.locator('.stamps__shelf-title')).toHaveText(
      openShelves.map((shelf) => copy.explore.categories[shelf.labelKey]),
    );
    for (const shelf of openShelves) {
      const group = dialog.locator(`[data-stamp-shelf="${shelf.id}"]`);
      const shelfArticles = STARTER_ARTICLES.filter(
        (article) => article.category === shelf.id,
      );
      const earnedHere = shelfArticles.filter((article) =>
        ['blue-whale', 'cheetah'].includes(article.id),
      ).length;
      await expect(
        group.getByRole('heading', {
          level: 3,
          name: copy.explore.categories[shelf.labelKey],
        }),
      ).toBeVisible();
      await expect(group.locator('[data-stamp-shelf-count]')).toHaveText(
        `${earnedHere} of ${shelfArticles.length}`,
      );
      await expect(group.locator('.stamps__item')).toHaveCount(
        shelfArticles.length,
      );
    }

    // Earned stamps show the round story photo, cut from the story plate.
    const whale = dialog.locator('[data-stamp-id="blue-whale"]');
    await expect(whale).toHaveAttribute('data-stamp-earned', 'true');
    const photo = whale.locator('img');
    await expect(photo).toHaveAttribute('src', /blue-whale-thumb\.webp$/);
    for (const stampPhoto of await dialog
      .locator('[data-stamp-earned="true"] img')
      .all()) {
      expect(await stampPhoto.getAttribute('src')).toMatch(/-thumb\.webp$/);
    }
    await expect(whale.locator('.ring-photo__img')).toHaveCSS(
      'border-radius',
      '50%',
    );
    await expect(whale.locator('[data-ring-done="1"]')).toBeVisible();
    // Unearned stamps stay a soft outline with the plain hint, never a lock.
    const axolotl = dialog.locator('[data-stamp-id="axolotl"]');
    await expect(axolotl).toHaveAttribute('data-stamp-earned', 'false');
    await expect(axolotl.locator('img')).toHaveCount(0);
    await expect(axolotl).toContainText(copy.trophies.stampsLocked);
    await expect(dialog).toContainText(copy.trophies.stampsHint);

    // Each viewport keeps a tidy multi-column grid with zero sideways scroll.
    const columns = await dialog
      .locator('.stamps__list')
      .first()
      .evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(' ').length);
    expect(columns).toBeGreaterThanOrEqual(
      testInfo.project.name === 'phone' ? 3 : 4,
    );
    const noSidewaysScroll = await dialog.evaluate((node) => {
      const panel = node.querySelector('.overlay__panel') ?? node;
      return panel.scrollWidth <= panel.clientWidth + 1;
    });
    expect(noSidewaysScroll).toBe(true);

    // Back steps out one level at a time: stamps, then My Trophies.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trophies).toBeVisible();
    await page.goBack();
    await expect(trophies).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('My stamps card shows four newest stamps in one row with See all at the heading (T-POLISH25b)', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    const readIds = [
      'blue-whale',
      'cheetah',
      'axolotl',
      'tyrannosaurus-rex',
    ];
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, readIds);
    await page.goto('/');
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    const card = trophies.locator('[data-trophies-stamps]');
    const stamps = card.locator('[data-trophies-stamp]');
    await expect(stamps).toHaveCount(4);
    const seeAll = card.locator('[data-trophies-stamps-see-all]');
    const title = card.locator('#trophies-stamps-title');
    const count = card.locator('[data-trophies-stamps-count]');

    // Each stamp keeps its whole name for screen readers, never under it.
    await expect(card.locator('.trophies__stamp-name')).toHaveCount(0);
    for (const id of [...readIds].reverse()) {
      const article = STARTER_ARTICLES.find((entry) => entry.id === id)!;
      const button = card.locator(`[data-trophies-stamp="${id}"]`);
      await expect(button).toHaveAccessibleName(article.title);
      const nameBox = (await button.locator('.sr-only').boundingBox())!;
      expect(nameBox.width).toBeLessThanOrEqual(2);
      expect(nameBox.height).toBeLessThanOrEqual(2);
    }

    for (const viewport of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(trophies).toBeVisible();
      const boxes = await Promise.all(
        [0, 1, 2, 3].map(async (index) => (await stamps.nth(index).boundingBox())!),
      );
      for (const box of boxes) {
        expect(Math.abs(box.y - boxes[0].y)).toBeLessThanOrEqual(1);
        expect(Math.abs(box.height - boxes[0].height)).toBeLessThanOrEqual(1);
      }
      const cardBox = (await card.boundingBox())!;
      for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(cardBox.x);
        expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
      }
      const noSidewaysScroll = await card.evaluate(
        (node) => node.scrollWidth <= node.clientWidth + 1,
      );
      expect(noSidewaysScroll).toBe(true);

      // See all sits at the right of the heading. On a phone the count drops
      // under the title, so the button never does.
      const titleBox = (await title.boundingBox())!;
      const countBox = (await count.boundingBox())!;
      const seeAllBox = (await seeAll.boundingBox())!;
      expect(Math.abs(countBox.x - titleBox.x)).toBeLessThanOrEqual(1);
      expect(countBox.y).toBeGreaterThanOrEqual(
        titleBox.y + titleBox.height - 1,
      );
      expect(seeAllBox.y).toBeLessThan(titleBox.y + titleBox.height);
      expect(seeAllBox.height).toBeGreaterThanOrEqual(56);
      expect(seeAllBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width);
      expect(seeAllBox.x + seeAllBox.width).toBeLessThanOrEqual(
        cardBox.x + cardBox.width,
      );
      expect(seeAllBox.x + seeAllBox.width).toBeGreaterThan(
        cardBox.x + cardBox.width - 24,
      );
    }

    // The full My stamps page keeps its names under every stamp, and Back
    // returns to the same place in My Trophies.
    const scroller = page.locator('.trophies-page > .modal__body');
    await seeAll.scrollIntoViewIfNeeded();
    const scrollBefore = await scroller.evaluate((node) => node.scrollTop);
    await seeAll.click();
    const dialog = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.locator('[data-stamp-id="tyrannosaurus-rex"] .stamps__name'),
    ).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trophies).toBeVisible();
    const scrollAfter = await scroller.evaluate((node) => node.scrollTop);
    expect(Math.abs(scrollAfter - scrollBefore)).toBeLessThanOrEqual(1);
    await page.goBack();
    await expect(trophies).toBeHidden();
  });

  test('one stamp and the longest shelf name fit at 360x740 with Extra large text (T-NEW19a)', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await seedSeenBadges(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();

    // One earned stamp shows as one round photo with its yellow ring.
    const newest = trophies.locator('[data-trophies-stamp]');
    await expect(newest).toHaveCount(1);
    await expect(newest.first().locator('.ring-photo')).toBeVisible();
    await expect(newest.first().locator('.ring-photo__done')).toBeVisible();
    await expect(trophies.locator('[data-trophies-stamps-count]')).toHaveText(
      `1 of ${STARTER_ARTICLES.length} stamps`,
    );

    // The longest shelf name and its count stay whole on the page.
    const longest = [...SHELVES].sort(
      (a, b) =>
        copy.trophies.shelves[b.id].length - copy.trophies.shelves[a.id].length,
    )[0];
    const row = trophies.locator(`[data-trophy-shelf="${longest.id}"]`);
    await expect(row.locator('.trophies__shelf-name')).toHaveText(
      copy.trophies.shelves[longest.id],
    );
    await expect(row.locator('.trophies__shelf-count')).toHaveText(
      /^\d+ of \d+$/,
    );
    const fits = await row.evaluate((node) => {
      const viewport = window.innerWidth;
      return [
        ...node.querySelectorAll(
          '.trophies__shelf-line, .trophies__shelf-name, .trophies__shelf-count',
        ),
      ].map((el) => {
        const box = el.getBoundingClientRect();
        return (
          box.left >= -1 &&
          box.right <= viewport + 1 &&
          el.scrollWidth <= el.clientWidth + 1
        );
      });
    });
    expect(fits.every(Boolean)).toBe(true);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('badge names wrap only between words at 360x740 with Extra large text (T-NEW19b)', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    await seedSeenBadges(page);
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
    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    const columns = await dialog
      .locator('.trophies__grid')
      .evaluate(
        (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
      );
    expect(columns).toBe(2);

    const longestTitle = Object.values(copy.progress.badges).sort(
      (a, b) => b.title.length - a.title.length,
    )[0].title;
    await expect(
      dialog.locator('.trophies__badge-title', { hasText: longestTitle }),
    ).toBeVisible();

    const titles = await dialog
      .locator('.trophies__badge-title')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const style = getComputedStyle(node);
          const box = node.getBoundingClientRect();
          return {
            text: (node.textContent ?? '').trim(),
            wordBreak: style.wordBreak,
            overflowWrap: style.overflowWrap,
            hyphens: style.hyphens,
            left: box.left,
            right: box.right,
            scrollWidth: node.scrollWidth,
            clientWidth: node.clientWidth,
          };
        }),
      );
    for (const title of titles) {
      expect(title.wordBreak, title.text).toBe('normal');
      expect(title.overflowWrap, title.text).toBe('normal');
      expect(title.hyphens, title.text).toBe('none');
      expect(title.scrollWidth, title.text).toBeLessThanOrEqual(
        title.clientWidth + 1,
      );
      expect(title.left, title.text).toBeGreaterThanOrEqual(-1);
      expect(title.right, title.text).toBeLessThanOrEqual(361);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('a kid with every badge sees all earned and no next badge left (T-NEW19b)', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await page.addInitScript((ids) => {
      const earned = Object.fromEntries(
        ids.map((id) => [id, '2026-12-20']),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({ version: 1, earned, celebrated: ids }),
      );
    }, ALL_BADGE_IDS);
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    const badges = dialog.locator('[data-trophy-badge]');
    await expect(badges).toHaveCount(ALL_BADGE_IDS.length);
    await expect(
      dialog.locator('[data-trophy-badge][data-earned="true"]'),
    ).toHaveCount(ALL_BADGE_IDS.length);
    await expect(dialog.locator('[data-trophy-earned-count]')).toHaveText(
      `${ALL_BADGE_IDS.length} of ${ALL_BADGE_IDS.length}`,
    );
    await expect(dialog.locator('[data-trophy-next]')).toHaveCount(0);
    await expect(dialog.locator('[data-trophy-open]')).toHaveCount(0);
    await expect(dialog.locator('[data-trophy-arrow]')).toHaveCount(0);
    await expectBalancedLastRow(
      dialog.locator('.trophies__grid'),
      testInfo.project.name === 'phone' ? 3 : 5,
    );

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('a badge with no icon or words of its own still shows (new shelf, 300 stories)', () => {
    const badges = ['test-shelf-expert', 'stories-300'].map((id) => ({
      id: id as BadgeId,
      title: badgeWords(id).title,
      hint: '',
      current: 0,
      goal: 10,
      remaining: 10,
      earned: false,
      earnedDate: null,
    }));
    const markup = renderToStaticMarkup(
      createElement(TrophyBadges, {
        badges,
        earnedCount: 0,
        nextBadge: null,
        onOpenTarget: () => {},
      }),
    );
    expect(markup.match(/<svg/g)?.length).toBeGreaterThanOrEqual(2);
    expect(markup).toContain('300 Stories');
    expect(markup).toContain('10 more stories to go');
  });

  test('every stamp opens its story, earned or not, and closes My Trophies', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');
    const whale = STARTER_ARTICLES.find((article) => article.id === 'blue-whale')!;
    const axolotl = STARTER_ARTICLES.find((article) => article.id === 'axolotl')!;

    // A newest-stamp button on the Trophies card opens its story.
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await page.locator('[data-trophies-stamp="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await expect(trophies).toBeHidden();
    await page.goBack();
    await expect(reader).toBeHidden();

    // An earned and a not-yet stamp on the full stamps page both open theirs.
    for (const [id, title] of [
      ['blue-whale', whale.title],
      ['axolotl', axolotl.title],
    ] as const) {
      await goToTrophies(page);
      await expect(trophies).toBeVisible();
      await page.locator('[data-trophies-stamps-see-all]').click();
      const stamps = page.getByRole('dialog', {
        name: copy.trophies.stampsTitle,
      });
      await expect(stamps).toBeVisible();
      const stamp = page.locator(`[data-stamp-open="${id}"]`);
      await expect(stamp).toBeEnabled();
      await stamp.click();
      const story = page.getByRole('dialog', { name: title });
      await expect(story).toBeVisible();
      await expect(trophies).toBeHidden();
      await expect(stamps).toBeHidden();
      await page.goBack();
      await expect(story).toBeHidden();
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    }
  });

  test('My stamps closes on Back one level at a time while a new badge waits (T-FIX38c)', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, ['blue-whale']);
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await page.locator('[data-trophies-stamps-see-all]').click();
    const stamps = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(stamps).toBeVisible();

    await page.goBack();
    await expect(stamps).toBeHidden();
    await expect(trophies).toBeVisible();

    await page.goBack();
    await expect(trophies).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(badge).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('See all stays beside My stamps on every phone width, for a new kid too', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'sets its own widths');
    await seedKidMode(page);
    await page.goto('/');
    await goToTrophies(page);
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 844 });
      const gap = await page
        .locator('.trophies__stamps-head')
        .evaluate((head) => {
          const [words, button] = [...head.children].map((node) =>
            node.getBoundingClientRect(),
          );
          return {
            aside: button.left >= words.right,
            level: Math.abs(
              button.top + button.height / 2 - (words.top + words.height / 2),
            ),
          };
        });
      expect(gap.aside, `${width}`).toBe(true);
      expect(gap.level, `${width}`).toBeLessThanOrEqual(2);
    }
  });

  test('with no finished stories every stamp is a soft outline', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();
    await expect(trophies.locator('[data-trophies-stamps-empty]')).toHaveText(
      copy.trophies.stampsEmpty,
    );
    await expect(trophies.locator('[data-trophies-stamp]')).toHaveCount(0);
    await page.locator('[data-trophies-stamps-see-all]').click();
    const dialog = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-story-stamps-count]')).toHaveText(
      `0 of ${STARTER_ARTICLES.length} stamps`,
    );
    await expect(dialog.locator('[data-stamp-earned="true"]')).toHaveCount(0);
    await expect(
      dialog.locator('[data-stamp-earned="false"]'),
    ).toHaveCount(STARTER_ARTICLES.length);
    await expect(dialog.locator('.stamps__item img')).toHaveCount(0);
    await expect(dialog).toContainText(copy.trophies.stampsHint);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trophies).toBeVisible();
    await page.goBack();
    await expect(trophies).toBeHidden();
  });

  test('My stamps loads first-shelf photos at once and later shelves as they scroll', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    const openShelves = SHELVES.filter((shelf) =>
      EXPLORE_CATEGORIES.includes(shelf.id),
    );
    const onePerShelf = openShelves.map((shelf) => {
      const article = STARTER_ARTICLES.find(
        (entry) => entry.category === shelf.id,
      );
      expect(article).toBeTruthy();
      return article!.id;
    });
    await seedKidMode(page);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1') !== null) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, onePerShelf);
    await page.goto('/');
    await goToTrophies(page);
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
    await page.locator('[data-trophies-stamps-see-all]').click();
    const dialog = page.getByRole('dialog', {
      name: copy.trophies.stampsTitle,
    });
    await expect(dialog).toBeVisible();

    // The first shelf loads at once, with no lazy photos in its group.
    const firstShelf = openShelves[0];
    const firstGroup = dialog.locator(`[data-stamp-shelf="${firstShelf.id}"]`);
    const firstGroupsLazy = await firstGroup.locator('img').evaluateAll(
      (nodes) =>
        nodes.filter((node) => node.getAttribute('loading') === 'lazy').length,
    );
    expect(firstGroupsLazy).toBe(0);
    const firstPhoto = firstGroup.locator(
      `[data-stamp-id="${onePerShelf[0]}"] img`,
    );
    await expect(firstPhoto).toBeVisible();
    await expect(firstPhoto).toHaveAttribute('decoding', 'async');
    await expect
      .poll(() =>
        firstPhoto.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);

    // Later shelves wait until the kid scrolls to them.
    for (let i = 1; i < openShelves.length; i += 1) {
      const laterPhoto = dialog.locator(
        `[data-stamp-id="${onePerShelf[i]}"] img`,
      );
      await expect(laterPhoto).toHaveAttribute('loading', 'lazy');
    }

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-trophies-panel]')).toBeVisible();
  });


  test('T-NEW20: sound, lock and reader buttons sit in My Trophies and open their own layers', async ({
    page,
  }) => {
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');
    await addReader(page, 'Mia', 'fish');

    // Pretend Android draws a 40px status bar over the top of the page.
    await page.addStyleTag({
      content: ':root { --safe-area-inset-top: 40px; }',
    });
    await goToTrophies(page);
    const panel = page.locator('[data-trophies-panel]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-level-card]')).toBeVisible();

    const back = page.locator('[data-trophies-back]');
    const sound = trophiesSoundButton(page);
    const lock = trophiesParentsButton(page);
    const readers = trophiesReadersButton(page);
    for (const button of [back, sound, lock]) {
      await expect(button).toBeVisible();
      const box = (await button.boundingBox())!;
      expect(Math.round(box.width)).toBe(56);
      expect(Math.round(box.height)).toBe(56);
      expect(box.y, 'top button clears the clock').toBeGreaterThanOrEqual(40);
    }
    const soundBox = (await sound.boundingBox())!;
    const lockBox = (await lock.boundingBox())!;
    expect(Math.abs(soundBox.y - lockBox.y)).toBeLessThan(2);
    expect(soundBox.x + soundBox.width).toBeLessThan(lockBox.x);

    // "Who is reading?" sits under the level picture.
    await expect(readers).toBeVisible();
    await expect(readers).toHaveText(copy.readers.title);
    const levelBox = (await panel.locator('[data-level-card]').boundingBox())!;
    const readersBox = (await readers.boundingBox())!;
    expect(readersBox.y).toBeGreaterThanOrEqual(
      levelBox.y + levelBox.height - 1,
    );
    expect(readersBox.height).toBeGreaterThanOrEqual(56);

    // Reader picker opens over My Trophies and Back returns to it.
    await readers.click();
    await expect(page.locator('[data-reader-switcher]')).toBeVisible();
    await expect(page.locator('[data-reader-tile]')).toHaveCount(2);
    await page.goBack();
    await expect(page.locator('[data-reader-switcher]')).toBeHidden();
    await expect(panel).toBeVisible();

    // Lock opens Parents' Corner behind the Parent Gate and Back returns.
    await lock.click();
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();
    await page.goBack();
    await expect(gate).toBeHidden();
    await expect(panel).toBeVisible();

    // Sound switch is the one shared app switch.
    await expect(sound).toHaveAttribute('data-sound-state', 'on');
    await sound.click();
    await expect(sound).toHaveAttribute('data-sound-state', 'muted');
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    await sound.click();
    await expect(sound).toHaveAttribute('data-sound-state', 'on');
  });

  test('T-NEW20: sound switched off in My Trophies stays off after a reload', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    await goToTrophies(page);
    const sound = trophiesSoundButton(page);
    await expect(sound).toHaveAttribute('data-sound-state', 'on');
    await sound.click();
    await expect(sound).toHaveAttribute('data-sound-state', 'muted');

    await reloadSettled(page);
    await goToTrophies(page);
    await expect(trophiesSoundButton(page)).toHaveAttribute(
      'data-sound-state',
      'muted',
    );
  });

  test('T-NEW20: changing reader in My Trophies shows the new reader numbers', async ({
    page,
  }) => {
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');
    await addReader(page, 'Mia', 'fish');
    await goToTrophies(page);
    let panel = page.locator('[data-trophies-panel]');
    await expect(panel.locator('[data-trophy-stat="stories"]')).toContainText(
      '5',
    );

    await trophiesReadersButton(page).click();
    await expect(page.locator('[data-reader-switcher]')).toBeVisible();
    await page.locator('[data-reader-tile="p2"]').click();

    // Switching reloads onto the new reader, with My Trophies open again.
    panel = page.locator('[data-trophies-panel]');
    await expect(panel).toBeVisible({ timeout: 10000 });
    await expect(panel.locator('[data-trophy-stat="stories"]')).toContainText(
      '0',
    );
    await expect(panel.locator('[data-trophy-stat="stars"]')).toContainText(
      '0',
    );
  });

  test('T-NEW20: Back closes Privacy, Parents Corner and My Trophies while a badge waits', async ({
    page,
  }) => {
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [animals[0].id]);
    await seedKidMode(page);
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await goToTrophies(page);
    const trophies = page.locator('[data-trophies-panel]');
    await expect(trophies).toBeVisible();

    await trophiesParentsButton(page).click();
    await unlockParents(page, { gateOpen: true });
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    const privacyRow = await openParentsRow(page, 'privacy');
    await privacyRow.locator('[data-parents-privacy-button]').click();
    const privacy = page.getByRole('dialog', { name: copy.parents.privacyTitle });
    await expect(privacy).toBeVisible();

    // Layer 4 closes: Privacy back to the privacy row page.
    await page.goBack();
    await expect(privacy).toBeHidden();
    await expect(privacyRow).toBeVisible();
    await expect(trophies).toBeVisible();

    // Layer 3 closes: privacy row page back to Parents' Corner.
    await page.goBack();
    await expect(privacyRow).toBeHidden();
    await expect(page.locator('[data-parents-rows]')).toBeVisible();
    await expect(trophies).toBeVisible();

    // Layer 2 closes: Parents' Corner back to My Trophies.
    await page.goBack();
    await expect(page.locator('[data-parents-rows]')).toBeHidden();
    await expect(trophies).toBeVisible();

    // Layer 1 closes: My Trophies back to Explore, badge still waiting.
    await page.goBack();
    await expect(trophies).toBeHidden();
    await expect(badge).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

});
