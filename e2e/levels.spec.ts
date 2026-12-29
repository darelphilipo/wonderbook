import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Medal } from '@phosphor-icons/react';
import { expect, test, type Page } from '@playwright/test';
import { STARTER_ARTICLES } from '../src/content/explore';
import {
  MAX_LEVEL,
  calculateLevel,
  levelForXp,
  levelTitle,
  remainingFromRecords,
  xpForLevel,
  xpFromRecords,
  XP_PER_LONGER_STORY,
  XP_PER_STAR,
} from '../src/content/levels';
import { BADGE_IDS } from '../src/content/progress';
import {
  FULL_STORIES,
  copy,
  reloadSettled,
  seedKidMode,
  showAllCards,
  seedSeenBadges,
  trophiesButton,
  goToTrophies,
  openAllStories,
  openQuiz,
  pickShelf,
} from './helpers';

const STORY_IDS = STARTER_ARTICLES.map((article) => article.id);
const ALL_STORY_XP = STORY_IDS.length * 20;
const ALL_STORY_LEVEL = levelForXp(ALL_STORY_XP);
const ALL_STORY_TITLE = levelTitle(ALL_STORY_LEVEL);
const TITLES = [
  'Curious Cub',
  'Trail Finder',
  'Fact Hunter',
  'Nature Detective',
  'Map Maker',
  'Star Gazer',
  'Wise Owl',
  'Expedition Leader',
  'Grand Discoverer',
  'WonderBook Legend',
];

test.describe('WonderBook level model (T-LEVEL1a)', () => {
  test('uses the XP curve and caps at Level 100', () => {
    expect(MAX_LEVEL).toBe(100);
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(15);
    expect(xpForLevel(10)).toBe(325);
    expect(xpForLevel(99)).toBe(9200);
    expect(xpForLevel(100)).toBe(9332);
    expect(xpForLevel(101)).toBe(9332);

    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(14)).toBe(1);
    expect(levelForXp(15)).toBe(2);
    expect(levelForXp(324)).toBe(9);
    expect(levelForXp(325)).toBe(10);
    expect(levelForXp(600)).toBe(14);
    expect(levelForXp(1200)).toBe(23);
    expect(levelForXp(9331)).toBe(99);
    expect(levelForXp(9332)).toBe(100);
    expect(levelForXp(999999)).toBe(100);
    expect(levelForXp(-50)).toBe(1);
    expect(levelForXp(Number.NaN)).toBe(1);
  });

  test('counts XP once per existing story: 10 read, 5 star, 5 longer', () => {
    expect(
      xpFromRecords({
        readIds: [STORY_IDS[0], STORY_IDS[0], 'story-from-a-pack-not-loaded'],
        starIds: [STORY_IDS[0], STORY_IDS[1], '', 42],
        scholarReadIds: [STORY_IDS[2], STORY_IDS[2], 'gone'],
      }),
    ).toBe(25);

    // One fully done story earns 10 + 5 + 5 = 20 XP; all bundled stories
    // earn STORY_IDS.length * 20.
    const allDone = xpFromRecords({
      readIds: STORY_IDS,
      starIds: STORY_IDS,
      scholarReadIds: STORY_IDS,
    });
    expect(allDone).toBe(ALL_STORY_XP);
    const allDoneProgress = calculateLevel(allDone);
    expect(allDoneProgress.level).toBe(ALL_STORY_LEVEL);
    expect(allDoneProgress.title).toBe(ALL_STORY_TITLE);

    // A removed story no longer counts toward new XP.
    expect(
      xpFromRecords(
        { readIds: ['removed-story'] },
        new Set(STORY_IDS),
      ),
    ).toBe(0);
  });

  test('gives the right title for each ten-level band', () => {
    expect(copy.levels.titles).toEqual(TITLES);
    expect(TITLES.join(' ')).not.toMatch(/Explorer|Scholar|\u2014/);

    TITLES.forEach((title, index) => {
      const first = index * 10 + 1;
      const last = first + 9;
      expect(levelTitle(first)).toBe(title);
      expect(levelTitle(last)).toBe(title);
      if (index > 0) expect(levelTitle(first - 1)).toBe(TITLES[index - 1]);
    });
    expect(levelTitle(0)).toBe(TITLES[0]);
    expect(levelTitle(150)).toBe(TITLES[9]);
  });

  test('reports XP into this level, next level XP and stories to next', () => {
    const start = calculateLevel(0);
    expect(start.level).toBe(1);
    expect(start.xpIntoLevel).toBe(0);
    expect(start.xpForNextLevel).toBe(15);
    expect(start.xpToNextLevel).toBe(15);
    expect(start.storiesToNext).toBe(2);

    // Reading one story gives 10 XP: still Level 1, 1 more story to Level 2.
    const firstRead = calculateLevel(10);
    expect(firstRead.level).toBe(1);
    expect(firstRead.xpIntoLevel).toBe(10);
    expect(firstRead.xpForNextLevel).toBe(15);
    expect(firstRead.xpToNextLevel).toBe(5);
    expect(firstRead.storiesToNext).toBe(1);

    // Read plus star (15 XP) reaches Level 2 after the first full story.
    expect(calculateLevel(15).level).toBe(2);

    const levelTen = calculateLevel(325);
    expect(levelTen.level).toBe(10);
    expect(levelTen.title).toBe('Curious Cub');
    expect(levelTen.xpIntoLevel).toBe(0);
    expect(levelTen.xpForNextLevel).toBe(377);
    expect(levelTen.xpToNextLevel).toBe(52);
    expect(levelTen.storiesToNext).toBe(6);

    const levelTenMore = calculateLevel(330);
    expect(levelTenMore.xpIntoLevel).toBe(5);
    expect(levelTenMore.xpToNextLevel).toBe(47);
    expect(levelTenMore.storiesToNext).toBe(5);

    const maxed = calculateLevel(9332);
    expect(maxed.level).toBe(100);
    expect(maxed.title).toBe('WonderBook Legend');
    expect(maxed.xpIntoLevel).toBe(0);
    expect(maxed.xpForNextLevel).toBe(9332);
    expect(maxed.xpToNextLevel).toBe(0);
    expect(maxed.storiesToNext).toBe(0);
  });

  test('works out what is really left in the bundled stories (T-LEVEL2)', () => {
    const allReadRecords = { readIds: STORY_IDS };
    const allReadLeft = remainingFromRecords(allReadRecords);
    expect(allReadLeft).toEqual({
      unreadStories: 0,
      unearnedStars: STORY_IDS.length,
      unreadLongerStories: STORY_IDS.length,
      remainingXp: STORY_IDS.length * (XP_PER_STAR + XP_PER_LONGER_STORY),
    });
    const allRead = calculateLevel(
      xpFromRecords(allReadRecords),
      1,
      allReadRecords,
    );
    expect(allRead.unreadStories).toBe(0);
    expect(allRead.unearnedStars).toBe(STORY_IDS.length);
    expect(allRead.unreadLongerStories).toBe(STORY_IDS.length);
    expect(allRead.remainingXp).toBe(allReadLeft.remainingXp);
    expect(allRead.nextGoal).toBe('more');

    const allDoneRecords = {
      readIds: STORY_IDS,
      starIds: STORY_IDS,
      scholarReadIds: STORY_IDS,
    };
    const allDone = calculateLevel(
      xpFromRecords(allDoneRecords),
      1,
      allDoneRecords,
    );
    expect(allDone.remainingXp).toBe(0);
    expect(allDone.nextGoal).toBe('finished');

    const normalRecords = { readIds: STORY_IDS.slice(0, 5) };
    const normal = calculateLevel(
      xpFromRecords(normalRecords),
      1,
      normalRecords,
    );
    expect(normal.unreadStories).toBe(STORY_IDS.length - 5);
    expect(normal.nextGoal).toBe('stories');

    // New bundled stories bring the normal line back by themselves.
    const newIds = new Set([
      ...STORY_IDS,
      ...Array.from({ length: 10 }, (_, index) => `new-story-${index}`),
    ]);
    const withNewStories = calculateLevel(
      xpFromRecords(allDoneRecords),
      1,
      allDoneRecords,
      newIds,
    );
    expect(withNewStories.unreadStories).toBe(10);
    expect(withNewStories.nextGoal).toBe('stories');
  });

  test('a seeded 200-step run only grows XP and never drops the level', () => {
    let seed = 20261222;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const read = new Set<string>();
    const stars = new Set<string>();
    const longer = new Set<string>();
    let previousXp = 0;
    let previousLevel = 1;

    for (let step = 0; step < 200; step += 1) {
      const id = STORY_IDS[Math.floor(random() * STORY_IDS.length)];
      const kind = Math.floor(random() * 3);
      if (kind === 0) read.add(id);
      else if (kind === 1) stars.add(id);
      else longer.add(id);

      const xp = xpFromRecords({
        readIds: [...read],
        starIds: [...stars],
        scholarReadIds: [...longer],
      });
      const progress = calculateLevel(xp, previousLevel);
      expect(xp).toBeGreaterThanOrEqual(previousXp);
      expect(progress.level).toBeGreaterThanOrEqual(previousLevel);
      previousXp = xp;
      previousLevel = progress.level;
    }

    expect(previousLevel).toBeGreaterThan(1);
    expect(previousLevel).toBe(levelForXp(previousXp));
  });

  test('a removed story never lowers the shown level', () => {
    const before = calculateLevel(ALL_STORY_XP);
    expect(before.level).toBe(ALL_STORY_LEVEL);

    const after = calculateLevel(0, before.level);
    expect(after.level).toBe(before.level);
    expect(after.title).toBe(levelTitle(before.level));
    expect(after.xpIntoLevel).toBe(0);
    expect(after.storiesToNext).toBe(
      Math.ceil(
        (xpForLevel(before.level + 1) - xpForLevel(before.level)) / 10,
      ),
    );
  });

  test('loads a level from saved stories and keeps the highest level saved', async ({
    page,
  }) => {
    await page.goto('/');
    const result = (await page.evaluate(
      async ({ modulePath, ids }) => {
        const mod = (await import(/* @vite-ignore */ modulePath)) as {
          loadLevelProgress: () => {
            level: number;
            title: string;
            xp: number;
            xpIntoLevel: number;
            storiesToNext: number;
          };
        };

        localStorage.clear();
        localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
        localStorage.setItem(
          'wonderbook.stars.v1',
          JSON.stringify({ version: 1, stars: ids }),
        );
        localStorage.setItem('wonderbook.scholar.v1', JSON.stringify(ids));

        // Existing kid with no level store gets level from saved records.
        const first = mod.loadLevelProgress();
        const firstSaved = JSON.parse(
          localStorage.getItem('wonderbook.level.v1') ?? 'null',
        );

        // Removing stories from the records keeps the saved highest level.
        localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(ids.slice(0, 5)),
        );
        localStorage.removeItem('wonderbook.stars.v1');
        localStorage.removeItem('wonderbook.scholar.v1');
        const second = mod.loadLevelProgress();
        const secondSaved = JSON.parse(
          localStorage.getItem('wonderbook.level.v1') ?? 'null',
        );

        return { first, firstSaved, second, secondSaved };
      },
      { modulePath: '/src/storage/levels.ts', ids: STORY_IDS },
    )) as {
      first: {
        level: number;
        title: string;
        xp: number;
        xpIntoLevel: number;
        storiesToNext: number;
      };
      firstSaved: { version: number; highest: number; celebrated: number };
      second: {
        level: number;
        title: string;
        xp: number;
        xpIntoLevel: number;
        storiesToNext: number;
      };
      secondSaved: { version: number; highest: number; celebrated: number };
    };

    const allStoryProgress = calculateLevel(ALL_STORY_XP);
    const droppedXp = STORY_IDS.slice(0, 5).length * 10;
    const droppedProgress = calculateLevel(droppedXp, ALL_STORY_LEVEL);

    expect(result.first).toMatchObject({
      level: ALL_STORY_LEVEL,
      title: ALL_STORY_TITLE,
      xp: ALL_STORY_XP,
      xpIntoLevel: allStoryProgress.xpIntoLevel,
      storiesToNext: allStoryProgress.storiesToNext,
    });
    expect(result.firstSaved).toEqual({
      version: 2,
      highest: ALL_STORY_LEVEL,
      celebrated: ALL_STORY_LEVEL,
    });

    expect(result.second).toMatchObject({
      level: ALL_STORY_LEVEL,
      title: ALL_STORY_TITLE,
      xp: droppedXp,
      xpIntoLevel: droppedProgress.xpIntoLevel,
      storiesToNext: droppedProgress.storiesToNext,
    });
    expect(result.secondSaved).toEqual({
      version: 2,
      highest: ALL_STORY_LEVEL,
      celebrated: ALL_STORY_LEVEL,
    });
  });

  test('one story passing several levels waits as one card for the highest (T-LEVEL1c)', async ({
    page,
  }) => {
    await page.goto('/');
    const result = (await page.evaluate(
      async ({ modulePath, ids }) => {
        const mod = (await import(/* @vite-ignore */ modulePath)) as {
          loadLevelState: () => {
            progress: { level: number };
            pendingCelebration: number | null;
          };
          markLevelCelebrated: (level: number) => boolean;
        };
        localStorage.clear();
        localStorage.setItem(
          'wonderbook.level.v1',
          JSON.stringify({ version: 2, highest: 1, celebrated: 1 }),
        );
        localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
        localStorage.setItem(
          'wonderbook.stars.v1',
          JSON.stringify({ version: 1, stars: ids }),
        );
        localStorage.setItem('wonderbook.scholar.v1', JSON.stringify(ids));

        const first = mod.loadLevelState();
        const savedBefore = JSON.parse(
          localStorage.getItem('wonderbook.level.v1') ?? 'null',
        );
        mod.markLevelCelebrated(first.pendingCelebration ?? 0);
        const savedAfter = JSON.parse(
          localStorage.getItem('wonderbook.level.v1') ?? 'null',
        );
        const next = mod.loadLevelState();
        return { first, savedBefore, savedAfter, next };
      },
      { modulePath: '/src/storage/levels.ts', ids: STORY_IDS },
    )) as {
      first: { progress: { level: number }; pendingCelebration: number | null };
      savedBefore: { version: number; highest: number; celebrated: number };
      savedAfter: { version: number; highest: number; celebrated: number };
      next: { progress: { level: number }; pendingCelebration: number | null };
    };

    expect(result.first.progress.level).toBe(ALL_STORY_LEVEL);
    expect(result.first.pendingCelebration).toBe(ALL_STORY_LEVEL);
    expect(result.savedBefore).toEqual({
      version: 2,
      highest: ALL_STORY_LEVEL,
      celebrated: 1,
    });
    expect(result.savedAfter).toEqual({
      version: 2,
      highest: ALL_STORY_LEVEL,
      celebrated: ALL_STORY_LEVEL,
    });
    expect(result.next.pendingCelebration).toBeNull();
  });
});

async function seedLevelPage(
  page: Page,
  seed: {
    readIds: string[];
    starIds?: string[];
    scholarReadIds?: string[];
  },
): Promise<void> {
  await seedKidMode(page);
  await page.addInitScript(
    ({ readIds, starIds, scholarReadIds, badgeIds }) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(readIds),
      );
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: starIds }),
      );
      window.localStorage.setItem(
        'wonderbook.scholar.v1',
        JSON.stringify(scholarReadIds),
      );
      const earned: Record<string, string> = {};
      for (const id of badgeIds) earned[id] = '2026-12-20';
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned,
          celebrated: badgeIds,
        }),
      );
    },
    {
      readIds: seed.readIds,
      starIds: seed.starIds ?? [],
      scholarReadIds: seed.scholarReadIds ?? [],
      badgeIds: [...BADGE_IDS],
    },
  );
}

test.describe('Badges show the way (T-LEVEL1d)', () => {
  test('unearned badges open their place and Back never reopens My Trophies', async ({
    page,
  }) => {
    await seedKidMode(page);
    const animal = FULL_STORIES.find((story) => story.category === 'animals')!;
    const spaceStory = FULL_STORIES.find((story) => story.category === 'space')!;
    await page.addInitScript(
      ({ readIds }) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(readIds),
        );
        window.localStorage.setItem(
          'wonderbook.badges.v1',
          JSON.stringify({
            version: 1,
            earned: { 'first-story': '2026-12-20' },
            celebrated: ['first-story'],
          }),
        );
      },
      { readIds: [animal.id] },
    );
    await page.goto('/');

    const overlayTrimmed = () =>
      expect
        .poll(() =>
          page.evaluate(
            () =>
              typeof (
                window.history.state as Record<string, unknown> | null
              )?.wonderbookOverlay === 'string',
          ),
        )
        .toBe(false);

    const trigger = trophiesButton(page);
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    // Earned badges are not buttons and show no arrow.
    const earned = dialog.locator(
      '[data-trophy-badge="first-story"][data-earned="true"]',
    );
    await expect(earned).toBeVisible();
    await expect(earned.locator('button')).toHaveCount(0);
    await expect(earned.locator('[data-trophy-arrow]')).toHaveCount(0);

    // A not-yet Space badge keeps its hint, shows an arrow and is 56px+.
    const spaceBadge = dialog.locator(
      '[data-trophy-badge="space-expert"][data-earned="false"]',
    );
    await expect(spaceBadge).toBeVisible();
    await expect(
      spaceBadge.locator('[data-trophy-left="space-expert"]'),
    ).toHaveText('10 more stories to go');
    const spaceButton = spaceBadge.locator(
      '[data-trophy-open="space-expert"]',
    );
    await expect(spaceButton).toBeVisible();
    await expect(spaceButton.locator('[data-trophy-arrow]')).toBeVisible();
    const spaceBox = (await spaceButton.boundingBox())!;
    expect(spaceBox.width).toBeGreaterThanOrEqual(56);
    expect(spaceBox.height).toBeGreaterThanOrEqual(56);

    await spaceButton.click();
    await expect(dialog).toBeHidden();
    // The kid lands on the Space shelf page at the top, with its title and
    // only its stories, however far down the home shelf was before.
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    const spacePage = page.locator('[data-shelf-page]');
    await expect(spacePage).toBeVisible();
    await expect(spacePage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.categories.space,
    );
    await expect(
      spacePage.locator(`[data-article-open="${spaceStory.id}"]`),
    ).toBeVisible();
    await expect(
      spacePage.locator(`[data-article-open="${animal.id}"]`),
    ).toHaveCount(0);

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(spacePage).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // A drawing badge opens the Field Notebook.
    await trigger.click();
    const drawingDialog = page.getByRole('dialog', {
      name: copy.trophies.title,
    });
    await expect(drawingDialog).toBeVisible();
    const drawingButton = drawingDialog.locator(
      '[data-trophy-badge="first-drawing"][data-earned="false"] [data-trophy-open="first-drawing"]',
    );
    await expect(drawingButton.locator('[data-trophy-arrow]')).toBeVisible();
    await drawingButton.click();
    await expect(drawingDialog).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(
      page.locator('.tabbar [data-tab="notebook"][aria-current="page"]'),
    ).toBeVisible();
    await overlayTrimmed();
    await page.goBack();
    await expect(drawingDialog).toBeHidden();
    await expect(page.locator('[data-notebook]')).toBeVisible();

    // A reading badge opens Explore on All.
    await trigger.click();
    const readingDialog = page.getByRole('dialog', {
      name: copy.trophies.title,
    });
    await expect(readingDialog).toBeVisible();
    await readingDialog
      .locator(
        '[data-trophy-badge="stories-5"][data-earned="false"] [data-trophy-open="stories-5"]',
      )
      .click();
    await expect(readingDialog).toBeHidden();
    const allPage = page.locator('[data-shelf-page]');
    await expect(allPage).toBeVisible();
    await expect(allPage.locator('[data-shelf-page-title]')).toHaveText(
      copy.explore.allStories,
    );
    await showAllCards(allPage);
    await expect(
      allPage.locator(`[data-article-open="${animal.id}"]`),
    ).toBeVisible();
    await page.goBack();
    await expect(readingDialog).toBeHidden();
    await expect(allPage).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });
});

test.describe('Level card in My Trophies (T-LEVEL1b)', () => {
  test('shows the seeded level, title and stories to next in one and many forms', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedLevelPage(page, {
      readIds: STORY_IDS.slice(0, 5),
      starIds: STORY_IDS.slice(0, 2),
    });
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    const card = dialog.locator('[data-level-card]');
    await expect(card).toBeVisible();
    await expect(card.locator('[data-level-medallion]')).toHaveAttribute(
      'aria-label',
      'Level 3',
    );
    await expect(card.locator('[data-level-number]')).toHaveText('3');
    await expect(card.locator('[data-level-title]')).toHaveText('Curious Cub');
    await expect(card.locator('[data-level-next]')).toHaveText(
      '1 more story to Level 4',
    );
    const bar = card.getByRole('progressbar');
    await expect(bar).toHaveAttribute('aria-valuenow', '20');
    await expect(bar).toHaveAttribute('aria-valuemax', '30');
    await expect(card.locator('[data-level-bar]')).toHaveAttribute(
      'style',
      /width:\s*67%/,
    );
    await expect(dialog).not.toContainText('—');
    await expect(dialog.locator('[data-star-chart]')).toHaveCount(0);

    await page.goBack();
    await expect(dialog).toBeHidden();

    // The many form: two reads put a new explorer at Level 2 with 2 to go.
    await page.evaluate((ids) => {
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(ids),
      );
      window.localStorage.removeItem('wonderbook.stars.v1');
      window.localStorage.removeItem('wonderbook.level.v1');
    }, STORY_IDS.slice(0, 2));

    await goToTrophies(page);
    const reopened = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(reopened).toBeVisible();
    await expect(reopened.locator('[data-level-number]')).toHaveText('2');
    await expect(reopened.locator('[data-level-title]')).toHaveText(
      'Curious Cub',
    );
    await expect(reopened.locator('[data-level-next]')).toHaveText(
      '2 more stories to Level 3',
    );
    await expect(reopened.locator('[data-level-bar]')).toHaveAttribute(
      'style',
      /width:\s*20%/,
    );

    await page.goBack();
    await expect(reopened).toBeHidden();
  });

  test('bar fills after reading a story with a short animation', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await seedLevelPage(page, { readIds: STORY_IDS.slice(0, 2) });
    await page.goto('/');

    await goToTrophies(page);
    const before = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(before).toBeVisible();
    await expect(before.locator('[data-level-next]')).toHaveText(
      '2 more stories to Level 3',
    );
    await expect(before.locator('[data-level-bar]')).toHaveAttribute(
      'style',
      /width:\s*20%/,
    );
    await page.goBack();
    await expect(before).toBeHidden();

    await openAllStories(page);
    await page.locator(`[data-article-open="${STORY_IDS[2]}"]`).click();
    const reader = page.locator('.reader');
    await expect(reader).toBeVisible();
    await reader.locator('[data-read-it]').click();
    await expect(reader.locator('[data-read-it-done]')).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();

    await goToTrophies(page);
    const after = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(after).toBeVisible();
    await expect(after.locator('[data-level-number]')).toHaveText('2');
    await expect(after.locator('[data-level-next]')).toHaveText(
      '1 more story to Level 3',
    );
    const fill = after.locator('[data-level-bar]');
    await expect(fill).toHaveAttribute('style', /width:\s*60%/);
    await expect(fill).toHaveAttribute('data-animate', 'true');
    const animation = await fill.evaluate((node) => {
      const style = window.getComputedStyle(node);
      return { name: style.animationName, duration: style.animationDuration };
    });
    expect(animation.name).toBe('level-bar-fill');
    expect(parseFloat(animation.duration)).toBeGreaterThan(0);

    await page.goBack();
    await expect(after).toBeHidden();
  });

  test('reduced motion shows the bar filled with no animation', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedLevelPage(page, {
      readIds: STORY_IDS.slice(0, 5),
      starIds: STORY_IDS.slice(0, 2),
    });
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    const fill = dialog.locator('[data-level-bar]');
    await expect(fill).toHaveAttribute('data-animate', 'false');
    await expect(fill).toHaveAttribute('style', /width:\s*67%/);
    const motion = await fill.evaluate((node) => {
      const style = window.getComputedStyle(node);
      return {
        name: style.animationName,
        running: node.getAnimations().length,
      };
    });
    expect(motion.name).toBe('none');
    expect(motion.running).toBe(0);

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('read-all with no stars asks for quiz stars and longer reads', async ({
    page,
  }) => {
    await seedLevelPage(page, { readIds: STORY_IDS });
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    const card = dialog.locator('[data-level-card]');
    await expect(card.locator('[data-level-next]')).toHaveText(
      copy.levels.card.moreWays,
    );
    await expect(card.locator('[data-level-next]')).toHaveAttribute(
      'data-level-next-kind',
      'more',
    );
    await expect(card.locator('[data-level-next]')).not.toContainText(
      'more stories to Level',
    );
    const barWidth = await card
      .locator('[data-level-bar]')
      .getAttribute('style');
    expect(barWidth).toMatch(/width:\s*\d+%/);
    expect(barWidth).not.toMatch(/width:\s*100%/);

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('everything done fills the bar and says all learning is finished', async ({
    page,
  }) => {
    await seedLevelPage(page, {
      readIds: STORY_IDS,
      starIds: STORY_IDS,
      scholarReadIds: STORY_IDS,
    });
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    const card = dialog.locator('[data-level-card]');
    await expect(card.locator('[data-level-number]')).toHaveText(
      String(ALL_STORY_LEVEL),
    );
    await expect(card.locator('[data-level-next]')).toHaveText(
      copy.levels.card.finished,
    );
    await expect(card.locator('[data-level-next]')).toHaveAttribute(
      'data-level-next-kind',
      'finished',
    );
    const bar = card.getByRole('progressbar');
    await expect(bar).toHaveAttribute('aria-valuenow', '100');
    await expect(bar).toHaveAttribute('aria-valuemax', '100');
    await expect(card.locator('[data-level-bar]')).toHaveAttribute(
      'style',
      /width:\s*100%/,
    );

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('a normal kid keeps the stories to next line', async ({ page }) => {
    await seedLevelPage(page, {
      readIds: STORY_IDS.slice(0, 5),
      starIds: STORY_IDS.slice(0, 2),
    });
    await page.goto('/');

    await goToTrophies(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    const card = dialog.locator('[data-level-card]');
    await expect(card.locator('[data-level-next]')).toHaveText(
      '1 more story to Level 4',
    );
    await expect(card.locator('[data-level-next]')).toHaveAttribute(
      'data-level-next-kind',
      'stories',
    );

    await page.goBack();
    await expect(dialog).toBeHidden();
  });
});

test.describe('Level up card and header level (T-LEVEL1c)', () => {
  test('shows the level in the header and seeded old progress opens with no level card', async ({
    page,
  }) => {
    await seedLevelPage(page, {
      readIds: STORY_IDS.slice(0, 5),
      starIds: STORY_IDS.slice(0, 2),
    });
    // An old pre-T-LEVEL1c level store never triggers cards for old levels.
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.level.v1')) return;
      window.localStorage.setItem(
        'wonderbook.level.v1',
        JSON.stringify({ highest: 2, celebrated: 2 }),
      );
    });
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', '3');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 3');
    await expect(trigger).toHaveAccessibleName('Level 3');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('3');
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);

    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('wonderbook.level.v1') ?? 'null'),
    );
    expect(saved).toEqual({ version: 2, highest: 3, celebrated: 3 });

    await reloadSettled(page);
    await expect(trigger).toHaveAttribute('data-level', '3');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 3');
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);
  });

  test('header shows a Medal icon and Star Collector has its own unique badge icon', async ({
    page,
  }) => {
    await seedLevelPage(page, {
      readIds: STORY_IDS.slice(0, 5),
      starIds: STORY_IDS.slice(0, 2),
    });
    await page.goto('/');

    // The header level button uses a Medal icon, not a quiz Star.
    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('aria-label', 'Level 3');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('3');
    const headerIcon = trigger.locator('svg');
    await expect(headerIcon).toHaveAttribute('data-icon', 'medal');
    const headerIconBox = (await headerIcon.boundingBox())!;
    expect(Math.round(headerIconBox.width)).toBe(26);
    expect(Math.round(headerIconBox.height)).toBe(26);

    await trigger.click();
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    // Star Collector has a star icon no other badge shares.
    const starCollector = dialog.locator(
      '[data-trophy-medallion="stars-10"]',
    );
    await expect(starCollector).toBeVisible();
    const icons = await dialog
      .locator('[data-trophy-medallion]')
      .evaluateAll((nodes) => nodes.map((node) => node.innerHTML));
    expect(new Set(icons).size).toBe(icons.length);
    const starCollectorIcon = await starCollector.evaluate(
      (node) => node.innerHTML,
    );
    const firstStarIcon = await dialog
      .locator('[data-trophy-medallion="first-star"]')
      .evaluate((node) => node.innerHTML);
    expect(starCollectorIcon).not.toBe(firstStarIcon);
    const medalPaths = (markup: string) =>
      [...markup.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]);
    const medalMarkup = renderToStaticMarkup(
      createElement(Medal, { weight: 'duotone', focusable: 'false' }),
    );
    expect(medalPaths(starCollectorIcon)).not.toEqual(medalPaths(medalMarkup));

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('a level up and a new badge show one after the other, and Back closes only the level page', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.badges.v1')) return;
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: { 'first-story': '2026-12-20' },
          celebrated: ['first-story'],
        }),
      );
    });
    await page.goto('/');

    const trigger = trophiesButton(page);
    await expect(trigger).toHaveAttribute('data-level', '1');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('1');
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await reader.locator('[data-read-it]').click();
    await expect(reader.locator('[data-read-it-done]')).toBeVisible();

    const quiz = await openQuiz(page);
    const questions = whale.quiz!;
    for (let index = 0; index < questions.length; index += 1) {
      const question = questions[index];
      await quiz
        .getByRole('button', {
          name: question.choices[question.answer],
          exact: true,
        })
        .click();
      if (index < questions.length - 1) {
        await quiz.locator('[data-quiz-next]').click();
      }
    }
    await expect(quiz.locator('[data-quiz-done]')).toBeVisible();

    // T-FIX38c: cards wait while the full-page quiz is open. Once it closes,
    // the First Star badge shows first, then the Level 2 card waits its turn.
    const firstStar = page.locator('[data-badge-celebration="first-star"]');
    await expect(firstStar).toHaveCount(0);
    const savedLevel = () =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem('wonderbook.level.v1') ?? 'null'),
      );
    await expect.poll(savedLevel).toMatchObject({
      version: 2,
      highest: 2,
      celebrated: 1,
    });
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(firstStar).toBeVisible();
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);

    await firstStar.locator('[data-badge-dismiss]').click();
    await expect(firstStar).toHaveCount(0);
    const levelCard = page.locator('[data-level-celebration="2"]');
    await expect(levelCard).toBeVisible();
    await expect(
      page.locator('[role="dialog"] [data-level-celebration="2"]'),
    ).toBeVisible();
    await expect(levelCard.locator('.level-page__title')).toHaveText(
      'Level 2!',
    );
    await expect(levelCard.locator('[data-level-praise]')).toHaveText(
      'You are a Curious Cub now.',
    );
    await expect(levelCard).not.toContainText('\u2014');
    await expect(levelCard.locator('button')).toHaveCount(1);
    await expect(
      levelCard.locator('[data-badge-dismiss]'),
    ).toHaveText(copy.progress.celebration.dismiss);
    await expect(page.locator('[data-overlay-close]')).toHaveCount(0);
    await expect(trigger).toHaveAttribute('data-level', '2');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 2');

    // The level is only saved as celebrated when its page is dismissed.
    await expect.poll(savedLevel).toMatchObject({
      version: 2,
      highest: 2,
      celebrated: 1,
    });
    await page.goBack();
    await expect(levelCard).toHaveCount(0);
    // Back returns to the same place in the story.
    await expect(reader).toBeVisible();
    await expect.poll(savedLevel).toMatchObject({
      version: 2,
      highest: 2,
      celebrated: 2,
    });

    await page.goBack();
    await expect(reader).toBeHidden();
    await reloadSettled(page);
    await expect(trigger).toHaveAttribute('data-level', '2');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 2');
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);
  });

  test('two badges and a level earned in one tap show both badges first, then the level page', async ({
    page,
  }) => {
    const dinosaurs = STARTER_ARTICLES.filter(
      (article) => article.category === 'dinosaurs',
    );
    const seeded = dinosaurs.slice(0, 9);
    const tenth = dinosaurs[9];
    await seedKidMode(page);
    await page.addInitScript(
      ({ readIds, starIds }) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(readIds),
        );
        window.localStorage.setItem(
          'wonderbook.stars.v1',
          JSON.stringify({ version: 1, stars: starIds }),
        );
        window.localStorage.setItem(
          'wonderbook.badges.v1',
          JSON.stringify({
            version: 1,
            earned: {
              'first-story': '2026-12-20',
              'stories-5': '2026-12-20',
              'first-star': '2026-12-20',
            },
            celebrated: ['first-story', 'stories-5', 'first-star'],
          }),
        );
        window.localStorage.setItem(
          'wonderbook.level.v1',
          JSON.stringify({ version: 2, highest: 4, celebrated: 4 }),
        );
      },
      {
        readIds: seeded.map((article) => article.id),
        starIds: seeded.slice(0, 2).map((article) => article.id),
      },
    );
    await page.goto('/');

    // 9 reads + 2 stars = 100 XP (Level 4). One more read reaches Level 5 and
    // finishes both the 10-story tier and the Dinosaurs Expert shelf.
    await pickShelf(page, 'dinosaurs');
    await page.locator(`[data-article-open="${tenth.id}"]`).click();
    const reader = page.getByRole('dialog', { name: tenth.title });
    await expect(reader).toBeVisible();
    await reader.locator('[data-read-it]').click();
    await expect(reader.locator('[data-read-it-done]')).toBeVisible();

    const firstBadge = page.locator(
      '[data-badge-celebration="stories-10"]',
    );
    await expect(firstBadge).toBeVisible();
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);
    await firstBadge.locator('[data-badge-dismiss]').click();
    await expect(firstBadge).toHaveCount(0);

    const secondBadge = page.locator(
      '[data-badge-celebration="dinosaurs-expert"]',
    );
    await expect(secondBadge).toBeVisible();
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);
    await secondBadge.locator('[data-badge-dismiss]').click();
    await expect(secondBadge).toHaveCount(0);

    const levelPage = page.locator('[data-level-celebration="5"]');
    await expect(levelPage).toBeVisible();
    await expect(levelPage.locator('.level-page__title')).toHaveText(
      'Level 5!',
    );
    await expect(levelPage.locator('button')).toHaveCount(1);
    // The full page does not reserve floating badge card space.
    const cardSpace = await page.evaluate(() =>
      document.documentElement.style.getPropertyValue('--badge-card-space'),
    );
    expect(cardSpace).toBe('');
    await levelPage.locator('[data-badge-dismiss]').click();
    await expect(levelPage).toHaveCount(0);
    await expect(reader).toBeVisible();
    await expect(reader.locator('[data-read-it-done]')).toBeVisible();
  });

  test('the level ring fills once with --move-win and stays still with reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await seedKidMode(page);
    await page.addInitScript(
      ({ readIds }) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(readIds),
        );
        window.localStorage.setItem(
          'wonderbook.badges.v1',
          JSON.stringify({
            version: 1,
            earned: { 'first-story': '2026-12-20' },
            celebrated: ['first-story'],
          }),
        );
        window.localStorage.setItem(
          'wonderbook.level.v1',
          JSON.stringify({ version: 2, highest: 2, celebrated: 1 }),
        );
      },
      { readIds: STORY_IDS.slice(0, 2) },
    );
    await page.goto('/');
    const levelPage = page.locator('[data-level-celebration="2"]');
    await expect(levelPage).toBeVisible();
    const ring = levelPage.locator('.level-page__ring-done');
    const moving = await ring.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        name: style.animationName,
        duration: style.animationDuration,
      };
    });
    expect(moving.name).toContain('level-ring-fill');
    expect(moving.duration).toBe('0.6s');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const still = await ring.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        name: style.animationName,
        offset: Number.parseFloat(style.strokeDashoffset),
      };
    });
    expect(still.name).toBe('none');
    expect(still.offset).toBe(0);
  });
});

test.describe('Small calming confetti for badge and level cards (T-JOY1)', () => {
  async function seedBadgeOnOpen(page: Page): Promise<void> {
    await seedKidMode(page);
    await page.addInitScript((readIds) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(readIds),
      );
    }, STORY_IDS.slice(0, 1));
  }

  test('earning a badge adds one non-blocking confetti canvas that is gone within 3 seconds', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await seedBadgeOnOpen(page);
    await page.goto('/');

    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();
    const confetti = page.locator('canvas[data-confetti]');
    await expect(confetti).toHaveCount(1);
    await expect(card).toBeVisible();
    const pointerEvents = await confetti.evaluate(
      (node) => window.getComputedStyle(node).pointerEvents,
    );
    expect(pointerEvents).toBe('none');
    await expect(confetti).toHaveCount(0, { timeout: 3000 });
    await expect(card).toBeVisible();
  });

  test('reaching a new level adds one confetti canvas that is gone within 3 seconds', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await seedKidMode(page);
    await page.addInitScript((readIds) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(readIds),
      );
      window.localStorage.setItem(
        'wonderbook.badges.v1',
        JSON.stringify({
          version: 1,
          earned: { 'first-story': '2026-12-20' },
          celebrated: ['first-story'],
        }),
      );
      window.localStorage.setItem(
        'wonderbook.level.v1',
        JSON.stringify({ version: 2, highest: 1, celebrated: 1 }),
      );
    }, STORY_IDS.slice(0, 2));
    await page.goto('/');

    const card = page.locator('[data-level-celebration="2"]');
    await expect(card).toBeVisible();
    const confetti = page.locator('canvas[data-confetti]');
    await expect(confetti).toHaveCount(1);
    await expect(card).toBeVisible();
    const pointerEvents = await confetti.evaluate(
      (node) => window.getComputedStyle(node).pointerEvents,
    );
    expect(pointerEvents).toBe('none');
    await expect(confetti).toHaveCount(0, { timeout: 3000 });
    await expect(card).toBeVisible();
  });

  test('reduced motion shows badge and level cards with no confetti canvas', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedKidMode(page);
    await page.addInitScript((readIds) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(readIds),
      );
      window.localStorage.setItem(
        'wonderbook.level.v1',
        JSON.stringify({ version: 2, highest: 1, celebrated: 1 }),
      );
    }, STORY_IDS.slice(0, 2));
    await page.goto('/');

    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page.locator('canvas[data-confetti]')).toHaveCount(0);

    await badge.locator('[data-badge-dismiss]').click();
    const level = page.locator('[data-level-celebration="2"]');
    await expect(level).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page.locator('canvas[data-confetti]')).toHaveCount(0);
  });
});
