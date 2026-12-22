import { expect, test } from '@playwright/test';
import { STARTER_ARTICLES } from '../src/content/explore';
import {
  MAX_LEVEL,
  calculateLevel,
  levelForXp,
  levelTitle,
  xpForLevel,
  xpFromRecords,
} from '../src/content/levels';
import { copy } from './helpers';

const STORY_IDS = STARTER_ARTICLES.map((article) => article.id);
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

    // One fully done story earns 10 + 5 + 5 = 20 XP; all 60 earn 1,200.
    const allDone = xpFromRecords({
      readIds: STORY_IDS,
      starIds: STORY_IDS,
      scholarReadIds: STORY_IDS,
    });
    expect(allDone).toBe(1200);
    expect(calculateLevel(allDone).level).toBe(23);
    expect(calculateLevel(allDone).title).toBe('Fact Hunter');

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
    const before = calculateLevel(1200);
    expect(before.level).toBe(23);

    const after = calculateLevel(0, before.level);
    expect(after.level).toBe(23);
    expect(after.title).toBe('Fact Hunter');
    expect(after.xpIntoLevel).toBe(0);
    expect(after.storiesToNext).toBe(8);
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
      firstSaved: { highest: number; celebrated: number };
      second: {
        level: number;
        title: string;
        xp: number;
        xpIntoLevel: number;
        storiesToNext: number;
      };
      secondSaved: { highest: number; celebrated: number };
    };

    expect(result.first).toMatchObject({
      level: 23,
      title: 'Fact Hunter',
      xp: 1200,
      xpIntoLevel: 64,
      storiesToNext: 1,
    });
    expect(result.firstSaved).toEqual({ highest: 23, celebrated: 23 });

    expect(result.second).toMatchObject({
      level: 23,
      title: 'Fact Hunter',
      xp: 50,
      xpIntoLevel: 0,
      storiesToNext: 8,
    });
    expect(result.secondSaved).toEqual({ highest: 23, celebrated: 23 });
  });
});
