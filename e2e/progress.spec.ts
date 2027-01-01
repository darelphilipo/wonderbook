/* Progress, stars and badges. */
import { expect, test, type Locator } from '@playwright/test';
import { EXPLORE_CATEGORIES, markStoryRead } from '../src/content/explore';
import {
  BADGES_KEY,
  BADGE_RULES,
  SHELF_BADGE_GOAL,
  badgeRulesForShelves,
  badgeWords,
  calculateProgress,
  evaluateBadges,
  growingBadgeRules,
  nextBadge,
  shelfBadgeGoal,
  uncelebratedBadges,
  visibleBadges,
  type ProgressReport,
  type ProgressSnapshot,
} from '../src/content/progress';
import { MIN_SHELF_STORIES, SHELVES, type ShelfDefinition } from '../src/content/shelves';
import { format } from '../src/i18n';
import { calculateLevel, xpFromRecords } from '../src/content/levels';
import {
  FULL_STORIES,
  computedToken,
  contrastRatio,
  copy,
  normalizeCssColor,
  reloadSettled,
  seedKidMode,
  showAllCards,
  openAllStories,
  openQuiz,
  seedSeenBadges,
  trophiesButton,
  openParentsGate,
  closeTrophies,
  searchBox,
  searchFor,
} from './helpers';

const EMPTY: ProgressSnapshot = {
  readIds: [],
  starIds: [],
  factCards: 0,
  drawings: 0,
  readingDays: [],
};

const animals = FULL_STORIES.filter(
  (article) => article.category === 'animals',
);

const space = FULL_STORIES.filter(
  (article) => article.category === 'space',
);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const seededPages = [
  {
    id: 'page-progress-1',
    createdAt: 1_700_000_000_000,
    paper: '#fffdf7',
    thumbnail: '',
    strokes: [
      {
        color: '#2b2118',
        width: 11,
        erase: false,
        points: [
          { x: 0.2, y: 0.2 },
          { x: 0.6, y: 0.5 },
        ],
      },
    ],
  },
  {
    id: 'page-progress-2',
    createdAt: 1_700_000_100_000,
    paper: '#fffdf7',
    thumbnail: '',
    strokes: [
      {
        color: '#2b2118',
        width: 11,
        erase: false,
        points: [{ x: 0.3, y: 0.3 }],
      },
    ],
  },
];

test.describe('WonderBook progress model', () => {
  test('counts stories per shelf, stars, cards, drawings and days', () => {
    const readIds = [
      animals[0].id,
      animals[1].id,
      space[0].id,
      'story-from-a-pack-not-loaded',
      animals[0].id,
    ];
    const stats = calculateProgress({
      readIds,
      starIds: [
        'blue-whale',
        'moon-footprints',
        'moon-footprints',
        '',
        'story-from-a-pack-not-loaded',
      ],
      factCards: 2,
      drawings: 3,
      readingDays: ['2026-12-15', '2026-12-16', '2026-12-16', ''],
    });

    expect(stats.stories.total).toBe(3);
    expect(stats.stories.byShelf.animals).toBe(2);
    expect(stats.stories.byShelf.space).toBe(1);
    expect(stats.stories.byShelf.history).toBe(0);
    expect(stats.stories.shelfTotals.animals).toBe(animals.length);
    expect(stats.quizStars).toBe(2);
    expect(stats.factCards).toBe(2);
    expect(stats.drawings).toBe(3);
    expect(stats.daysExplored).toBe(2);
  });

  test('a new shelf adds one expert badge and one progress row with no code change', () => {
    const testShelf: ShelfDefinition = {
      id: 'test-shelf',
      labelKey: 'test-shelf',
      colorToken: 'jewel-test',
      speed: false,
      searchAliases: ['test-shelf'],
      photoStory: 'lions',
    };
    const shelves = [...SHELVES, testShelf];

    const stats = calculateProgress(EMPTY, shelves);
    expect(stats.stories.byShelf['test-shelf']).toBe(0);
    expect(stats.stories.shelfTotals['test-shelf']).toBe(0);

    const badges = evaluateBadges(stats, {}, shelves);
    expect(badges).toHaveLength(BADGE_RULES.length + 1);
    expect(
      badges.filter((badge) => String(badge.id).endsWith('-expert')),
    ).toHaveLength(SHELVES.length + 1);
    const testBadge = badges.find(
      (badge) => String(badge.id) === 'test-shelf-expert',
    );
    expect(testBadge).toBeDefined();
    expect(testBadge?.goal).toBe(0);
    expect(testBadge?.earned).toBe(false);
  });

  test('new badges come by themselves as the library grows', () => {
    const ids = (total: number) =>
      growingBadgeRules(total).map((rule) => String(rule.id));
    expect(ids(199)).toEqual(['longer-100']);
    expect(ids(200)).toEqual(['stars-200', 'longer-100', 'longer-200']);
    expect(ids(300)).toContain('stories-300');

    // Whatever the size, a kid who does everything has a badge in the last
    // 100 stories, and no badge asks for more stories than the app has.
    for (const total of [300, 450, 1000]) {
      const rules = badgeRulesForShelves(SHELVES, total);
      expect(new Set(rules.map((rule) => rule.id)).size).toBe(rules.length);
      for (const metric of ['stories', 'stars', 'scholar']) {
        const goals = rules
          .filter((rule) => rule.metric === metric)
          .map((rule) => rule.goal ?? 0);
        expect(Math.max(...goals), metric).toBeGreaterThan(total - 100);
        expect(Math.max(...goals), metric).toBeLessThanOrEqual(total);
      }
    }
  });

  test('a badge with no words of its own still has a title, praise and unit', () => {
    expect(badgeWords('stories-300')).toEqual({
      title: '300 Stories',
      hint: 'Read 300 stories',
      praise: 'You read 300 stories!',
      unitOne: 'story',
      unitMany: 'stories',
    });
    expect(badgeWords('stars-200').title).toBe('200 Stars');
    expect(badgeWords('longer-100').title).toBe('100 Long Stories');
    for (const text of Object.values(badgeWords('test-shelf-expert'))) {
      expect(text.length).toBeGreaterThan(0);
    }
  });

  test('star and longer story badges wait until the app has enough stories', () => {
    const report = evaluateBadges(calculateProgress(EMPTY));
    const shown = visibleBadges(report, 40).badges.map((badge) => badge.id);
    expect(shown).toContain('stars-25');
    expect(shown).not.toContain('stars-50');
    expect(shown).toContain('longer-25');
    expect(shown).not.toContain('longer-50');
  });

  test('a saved star for an unknown story id does not count (T-FIX41a)', () => {
    const stats = calculateProgress({
      ...EMPTY,
      starIds: ['story-from-a-pack-not-loaded', 'blue-whale'],
    });
    expect(stats.quizStars).toBe(1);

    const unknownOnly = calculateProgress({
      ...EMPTY,
      starIds: ['story-from-a-pack-not-loaded'],
    });
    expect(unknownOnly.quizStars).toBe(0);
  });

  test('next badge gives a short kid line and skips empty shelves', () => {
    const first = nextBadge(evaluateBadges(calculateProgress(EMPTY)));
    expect(first?.id).toBe('first-story');
    expect(first?.message).toBe('Next: First Story. 1 more story to go.');

    // Two Animals stories, one star, one card, one drawing and three days
    // leave the 5-story badge as the nearest next step.
    const near = calculateProgress({
      readIds: [animals[0].id, animals[1].id],
      starIds: ['blue-whale'],
      factCards: 1,
      drawings: 1,
      readingDays: ['2026-12-15', '2026-12-16', '2026-12-17'],
    });
    const next = nextBadge(evaluateBadges(near));
    expect(next?.id).toBe('stories-5');
    expect(next?.message).toBe('Next: Five Stories. 3 more stories to go.');

    const dino = evaluateBadges(near).find(
      (badge) => badge.id === 'dinosaurs-expert',
    );
    expect(dino?.goal).toBe(SHELF_BADGE_GOAL);
    expect(dino?.earned).toBe(false);
    expect(next?.id).not.toBe('dinosaurs-expert');

    const allDone = nextBadge(
      evaluateBadges(
        calculateProgress(EMPTY),
        Object.fromEntries(BADGE_RULES.map((rule) => [rule.id, '2026-01-02'])),
      ),
    );
    expect(allDone).toBeNull();
  });

  test('saved badge dates keep a badge earned even when content changes', () => {
    const badges = evaluateBadges(calculateProgress(EMPTY), {
      'stories-50': '2026-01-02',
    });
    const saved = badges.find((badge) => badge.id === 'stories-50');
    expect(saved?.earned).toBe(true);
    expect(saved?.earnedDate).toBe('2026-01-02');
    expect(saved?.remaining).toBe(0);

    const next = nextBadge(badges);
    expect(next?.id).not.toBe('stories-50');
    expect(badges.some((badge) => badge.earned)).toBe(true);
  });

  test('story-count badges wait until the app ships enough stories', () => {
    const report = evaluateBadges(calculateProgress(EMPTY));

    // Only story-count tiers at or below the bundled story total are reachable
    // (T-SCALE4a), so the visible list grows as the pack grows.
    const storyRules = BADGE_RULES.filter((rule) => rule.metric === 'stories');
    const bundledCount = FULL_STORIES.length;
    const hiddenStoryRules = storyRules.filter(
      (rule) => (rule.goal ?? 0) > bundledCount,
    );
    // T-CU1: shelves below 10 bundled stories also hide their Expert badge.
    const hiddenShelfRules = BADGE_RULES.filter((rule) => {
      if (rule.metric !== 'shelf' || !rule.shelf) return false;
      const count = FULL_STORIES.filter(
        (article) => article.category === rule.shelf,
      ).length;
      return count < MIN_SHELF_STORIES;
    });
    const bundled = visibleBadges(report);
    for (const rule of storyRules) {
      expect(
        bundled.badges.some((badge) => badge.id === rule.id),
        rule.id,
      ).toBe((rule.goal ?? 0) <= bundledCount);
    }
    expect(bundled.total).toBe(
      BADGE_RULES.length -
        hiddenStoryRules.length -
        hiddenShelfRules.length,
    );
    expect(nextBadge(report)?.id).not.toBe('stories-50');

    // A 45-story pack hides only the 50 story badge, with no code change.
    const fortyFive = visibleBadges(report, 45);
    expect(fortyFive.badges.some((badge) => badge.id === 'stories-25')).toBe(
      true,
    );
    expect(fortyFive.badges.some((badge) => badge.id === 'stories-50')).toBe(
      false,
    );

    // A smaller 20-story pack hides both story-count badges.
    const twenty = visibleBadges(report, 20);
    expect(twenty.badges.some((badge) => badge.id === 'stories-25')).toBe(
      false,
    );
    expect(twenty.badges.some((badge) => badge.id === 'stories-50')).toBe(
      false,
    );

    // A bigger future pack shows them again with no code change.
    const hundred = visibleBadges(report, 100);
    expect(hundred.badges.some((badge) => badge.id === 'stories-25')).toBe(
      true,
    );
    expect(hundred.badges.some((badge) => badge.id === 'stories-50')).toBe(
      true,
    );
    expect(hundred.badges.some((badge) => badge.id === 'stories-100')).toBe(
      true,
    );
    expect(hundred.badges.some((badge) => badge.id === 'stories-250')).toBe(
      false,
    );
    const twoFifty = visibleBadges(report, 250);
    expect(twoFifty.badges.some((badge) => badge.id === 'stories-100')).toBe(
      true,
    );
    expect(twoFifty.badges.some((badge) => badge.id === 'stories-250')).toBe(
      true,
    );

    // A badge already earned never hides, even if the app ships fewer stories.
    const earned = evaluateBadges(calculateProgress(EMPTY), {
      'stories-50': '2026-01-02',
    });
    expect(
      visibleBadges(earned).badges.some((badge) => badge.id === 'stories-50'),
    ).toBe(true);
  });

  test('shelf badges ask for 10 stories and stay hidden below 10 (T-SCALE4a, T-CU1)', () => {
    for (const shelf of SHELVES) {
      if (!EXPLORE_CATEGORIES.includes(shelf.id)) continue;
      const ids = FULL_STORIES.filter(
        (article) => article.category === shelf.id,
      ).map((article) => article.id);
      expect(ids.length).toBeGreaterThan(SHELF_BADGE_GOAL);

      const nine = evaluateBadges(
        calculateProgress({ ...EMPTY, readIds: ids.slice(0, 9) }),
      ).find((badge) => badge.id === `${shelf.id}-expert`);
      expect(nine?.goal).toBe(SHELF_BADGE_GOAL);
      expect(nine?.current).toBe(9);
      expect(nine?.remaining).toBe(1);
      expect(nine?.earned).toBe(false);

      const ten = evaluateBadges(
        calculateProgress({ ...EMPTY, readIds: ids.slice(0, 10) }),
      ).find((badge) => badge.id === `${shelf.id}-expert`);
      expect(ten?.goal).toBe(SHELF_BADGE_GOAL);
      expect(ten?.current).toBe(10);
      expect(ten?.remaining).toBe(0);
      expect(ten?.earned).toBe(true);
    }
    expect(shelfBadgeGoal(0)).toBe(0);
    expect(shelfBadgeGoal(6)).toBe(0);
    expect(shelfBadgeGoal(9)).toBe(0);
    expect(shelfBadgeGoal(10)).toBe(SHELF_BADGE_GOAL);
    expect(shelfBadgeGoal(15)).toBe(SHELF_BADGE_GOAL);

    // A shelf with 6 stories stays hidden and can never earn its badge.
    const smallShelf: ShelfDefinition = {
      id: 'small-shelf',
      labelKey: 'small-shelf',
      colorToken: 'jewel-test',
      speed: false,
      searchAliases: ['small-shelf'],
      photoStory: 'lions',
    };
    const shelves = [...SHELVES, smallShelf];
    const base = calculateProgress(EMPTY, shelves);
    const statsWith = (readOnSmallShelf: number) => ({
      ...base,
      stories: {
        ...base.stories,
        byShelf: {
          ...base.stories.byShelf,
          'small-shelf': readOnSmallShelf,
        },
        shelfTotals: { ...base.stories.shelfTotals, 'small-shelf': 6 },
      },
    });
    const five = evaluateBadges(statsWith(5), {}, shelves).find(
      (badge) => String(badge.id) === 'small-shelf-expert',
    );
    expect(five?.goal).toBe(0);
    expect(five?.current).toBe(5);
    expect(five?.earned).toBe(false);
    const six = evaluateBadges(statsWith(6), {}, shelves).find(
      (badge) => String(badge.id) === 'small-shelf-expert',
    );
    expect(six?.goal).toBe(0);
    expect(six?.earned).toBe(false);
    expect(
      visibleBadges(evaluateBadges(statsWith(6), {}, shelves)).badges.some(
        (badge) => String(badge.id) === 'small-shelf-expert',
      ),
    ).toBe(false);
  });

  test('earned badges keep their dates after the shelf goal change (T-SCALE4a)', () => {
    const stats = calculateProgress(EMPTY);
    const badges = evaluateBadges(stats, {
      'animals-expert': '2026-01-03',
      'stories-100': '2026-01-04',
    });

    const animal = badges.find((badge) => badge.id === 'animals-expert');
    expect(animal?.earned).toBe(true);
    expect(animal?.earnedDate).toBe('2026-01-03');
    expect(animal?.remaining).toBe(0);
    expect(
      visibleBadges(badges).badges.some(
        (badge) => badge.id === 'animals-expert',
      ),
    ).toBe(true);

    const hundred = badges.find((badge) => badge.id === 'stories-100');
    expect(hundred?.earned).toBe(true);
    expect(hundred?.earnedDate).toBe('2026-01-04');
    expect(
      visibleBadges(badges).badges.some(
        (badge) => badge.id === 'stories-100',
      ),
    ).toBe(true);
  });

  test('every badge has a reachable next-step line with its own unit (T-SCALE4a)', () => {
    const badges = evaluateBadges(calculateProgress(EMPTY));
    for (const rule of BADGE_RULES) {
      const target = badges.find((badge) => badge.id === rule.id);
      expect(target, rule.id).toBeDefined();
      // Hidden shelves below 10 stories have goal 0 and stay out of next up.
      if (!target || target.goal <= 0) continue;
      const onlyTargetLeft = badges.map((badge) => ({
        ...badge,
        earned: badge.id === rule.id ? false : true,
        remaining: badge.id === rule.id ? target!.remaining : 0,
      }));
      const reachableTotal = Math.max(FULL_STORIES.length, target!.goal);
      const line = nextBadge(onlyTargetLeft, reachableTotal);
      expect(line?.id, rule.id).toBe(rule.id);
      const badgeCopy = badgeWords(rule.id);
      const unit =
        target!.remaining === 1 ? badgeCopy.unitOne : badgeCopy.unitMany;
      expect(line?.message).toBe(
        format(copy.progress.nextUp, {
          title: target!.title,
          message: format(copy.progress.moreToGo, {
            count: target!.remaining,
            unit,
          }),
        }),
      );
    }
  });

  test('loads seeded local records and saves badge dates on phone and tablet', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const readIds = [
      animals[0].id,
      animals[1].id,
      animals[2].id,
      space[0].id,
      space[1].id,
    ];
    const stars = ['blue-whale', 'moon-footprints'];
    const unknownStar = 'story-from-a-pack-not-loaded';
    const cards = [
      {
        id: 'card-progress-1',
        title: 'Blue Whale',
        speed: 3,
        size: 5,
        habitat: 'Ocean',
        funFact: 'Its heart is as big as a small car.',
        createdAt: 1_700_000_000_000,
      },
      {
        id: 'card-progress-2',
        title: 'Moon',
        speed: 4,
        size: 5,
        habitat: 'Space',
        funFact: 'It has no light of its own.',
        createdAt: 1_700_000_100_000,
      },
    ];
    const profiles = {
      default: {
        '2026-12-14': 60,
        '2026-12-15': 120,
        '2026-12-16': 300,
        '2026-12-17': 0,
      },
    };

    await page.evaluate(
      (seed) => {
        localStorage.removeItem('wonderbook.badges.v1');
        localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(seed.readIds),
        );
        localStorage.setItem(
          'wonderbook.stars.v1',
          JSON.stringify({ version: 1, stars: [...seed.stars, seed.unknownStar] }),
        );
        localStorage.setItem(
          'wonderbook.cards.v1',
          JSON.stringify({ version: 1, cards: seed.cards }),
        );
        localStorage.setItem(
          'wonderbook.readinglog.v1',
          JSON.stringify({ version: 1, profiles: seed.profiles }),
        );
      },
      { readIds, stars, unknownStar, cards, profiles },
    );

    await page.evaluate(async (pages) => {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('wonderbook-notebook', 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('pages')) {
            const store = db.createObjectStore('pages', { keyPath: 'id' });
            store.createIndex('createdAt', 'createdAt');
          }
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('pages', 'readwrite');
          for (const page of pages) tx.objectStore('pages').put(page);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      });
    }, seededPages);

    const modulePath = '/src/content/progress.ts';
    const report = (await page.evaluate(
      async ({ path, nowIso }) => {
        const mod = (await import(/* @vite-ignore */ path)) as {
          loadProgress: (now: Date) => Promise<unknown>;
        };
        return mod.loadProgress(new Date(nowIso));
      },
      { path: modulePath, nowIso: '2026-12-17T12:00:00' },
    )) as ProgressReport;

    expect(report.stats.stories.total).toBe(readIds.length);
    expect(report.stats.stories.byShelf.animals).toBe(3);
    expect(report.stats.stories.byShelf.space).toBe(2);
    expect(report.stats.quizStars).toBe(stars.length);
    expect(report.stats.factCards).toBe(cards.length);
    expect(report.stats.drawings).toBe(seededPages.length);
    expect(report.stats.daysExplored).toBe(3);

    const earnedIds = report.badges
      .filter((badge) => badge.earned)
      .map((badge) => badge.id);
    expect(earnedIds).toEqual(
      expect.arrayContaining([
        'first-story',
        'stories-5',
        'first-star',
        'first-drawing',
        'first-card',
        'days-3',
      ]),
    );
    expect(report.newlyEarned).toEqual(
      expect.arrayContaining(['first-story', 'stories-5']),
    );
    expect(report.nextBadge?.message).toContain('to go');

    const stored = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, BADGES_KEY);
    expect(stored?.version).toBe(1);
    expect(stored?.earned?.['first-story']).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(stored?.earned?.['stories-5']).toBe(
      report.badges.find((badge) => badge.id === 'stories-5')?.earnedDate,
    );

    // Clearing the source records never takes an earned badge away.
    await page.evaluate(() => {
      localStorage.removeItem('wonderbook.read.v1');
      localStorage.removeItem('wonderbook.stars.v1');
      localStorage.removeItem('wonderbook.cards.v1');
    });
    const again = (await page.evaluate(
      async ({ path, nowIso }) => {
        const mod = (await import(/* @vite-ignore */ path)) as {
          loadProgress: (now: Date) => Promise<unknown>;
        };
        return mod.loadProgress(new Date(nowIso));
      },
      { path: modulePath, nowIso: '2026-12-18T12:00:00' },
    )) as ProgressReport;

    expect(again.stats.stories.total).toBe(0);
    expect(again.stats.quizStars).toBe(0);
    for (const id of earnedIds) {
      expect(
        again.badges.find((badge) => badge.id === id)?.earned,
        `${id} stays earned`,
      ).toBe(true);
    }
  });

  test('explored days never drop after the reading log trims (T-FIX27)', async ({
    page,
  }) => {
    await page.goto('/');
    const result = await page.evaluate(
      async ({ logPath, progressPath }) => {
        const log = (await import(/* @vite-ignore */ logPath)) as {
          localDateKey: (date?: Date) => string;
          loadExploreDays: () => string[];
          addReadingSeconds: (
            seconds: number,
            profileId?: string,
            now?: Date,
          ) => unknown;
          loadReadingLog: () => {
            profiles: Record<string, Record<string, number>>;
          };
        };
        const progress = (await import(/* @vite-ignore */ progressPath)) as {
          calculateProgress: (snapshot: {
            readIds: string[];
            starIds: string[];
            factCards: number;
            drawings: number;
            readingDays: string[];
          }) => { daysExplored: number };
        };

        const now = new Date('2026-12-19T12:00:00');
        const profiles: Record<string, Record<string, number>> = {
          default: {},
        };
        // 14 days from 25 to 38 days ago: all older than the 30 day log trim.
        for (let offset = 25; offset <= 38; offset += 1) {
          const day = new Date(now);
          day.setDate(day.getDate() - offset);
          profiles.default[log.localDateKey(day)] = 120;
        }
        localStorage.removeItem('wonderbook.days.v1');
        localStorage.setItem(
          'wonderbook.readinglog.v1',
          JSON.stringify({ version: 1, profiles }),
        );

        // First load copies the days the old reading log still holds.
        const seeded = log.loadExploreDays().length;
        // A read today trims the log, but the permanent day list keeps all.
        log.addReadingSeconds(60, undefined, now);
        const days = log.loadExploreDays();
        const logDays = Object.keys(
          log.loadReadingLog().profiles.default ?? {},
        ).length;

        return {
          seeded,
          days: days.length,
          logDays,
          hasToday: days.includes(log.localDateKey(now)),
          daysExplored: progress.calculateProgress({
            readIds: [],
            starIds: [],
            factCards: 0,
            drawings: 0,
            readingDays: days,
          }).daysExplored,
        };
      },
      {
        logPath: '/src/storage/readingLog.ts',
        progressPath: '/src/content/progress.ts',
      },
    );

    expect(result.seeded).toBe(14);
    // The log drops the 8 days older than 30 days, the day list does not.
    expect(result.logDays).toBe(7);
    expect(result.hasToday).toBe(true);
    expect(result.days).toBe(15);
    expect(result.daysExplored).toBe(15);
  });

  test('My Trophies keeps the Days explored number after the log trims (T-FIX27)', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');
    // 14 days from 25 to 38 days ago, so the 30 day log trim would hide them.
    await page.evaluate((nowIso) => {
      const now = new Date(nowIso);
      const pad = (value: number) => String(value).padStart(2, '0');
      const key = (date: Date) =>
        `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      const days: Record<string, number> = {};
      for (let offset = 25; offset <= 38; offset += 1) {
        const day = new Date(now);
        day.setDate(day.getDate() - offset);
        days[key(day)] = 120;
      }
      localStorage.removeItem('wonderbook.days.v1');
      localStorage.setItem(
        'wonderbook.readinglog.v1',
        JSON.stringify({ version: 1, profiles: { default: days } }),
      );
    }, '2026-12-19T12:00:00');
    await reloadSettled(page);

    const trigger = trophiesButton(page);
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    const daysStat = dialog.locator('[data-trophy-stat="days"]');
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(daysStat).toContainText('14');
    // The 14 day badge counts from the same permanent list.
    await expect(
      dialog.locator('[data-trophy-badge="days-14"][data-earned="true"]'),
    ).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();

    // A later read trims the 30 day log, yet the number goes up, not down.
    await page.evaluate(async (nowIso) => {
      const logPath = '/src/storage/readingLog.ts';
      const log = (await import(/* @vite-ignore */ logPath)) as {
        addReadingSeconds: (
          seconds: number,
          profileId?: string,
          now?: Date,
        ) => unknown;
      };
      log.addReadingSeconds(60, undefined, new Date(nowIso));
    }, '2026-12-19T12:00:00');
    await reloadSettled(page);
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(daysStat).toContainText('15');
    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('every story ends with an I read it! button on phone and tablet', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const article = animals[0];
    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();

    // T-FIX13: no mid-story stamp and no automatic read mark.
    await expect(dialog.locator('[data-story-read-stamp]')).toHaveCount(0);
    const readIt = dialog.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();
    await expect(readIt).toBeVisible();
    await expect(readIt).toHaveAttribute('data-story-read', 'false');

    const button = readIt.locator('[data-read-it]');
    await expect(button).toBeVisible();
    await expect(button).toHaveText(copy.explore.readItButton);
    expect(copy.explore.readItButton).not.toContain('—');
    expect(copy.explore.readItDone).not.toContain('—');

    // The button is a full-width 60px flat green primary control with a check.
    const buttonBox = await button.boundingBox();
    const columnBox = await dialog.locator('.story-column').boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(columnBox).not.toBeNull();
    expect(buttonBox!.height).toBeGreaterThanOrEqual(56);
    expect(buttonBox!.width).toBeGreaterThanOrEqual(columnBox!.width - 2);
    const buttonStyle = await button.evaluate((node) => {
      const icon = node.querySelector('svg') as SVGElement;
      return {
        background: getComputedStyle(node).backgroundColor,
        iconColor: getComputedStyle(icon).color,
        iconWidth: icon.getBoundingClientRect().width,
      };
    });
    expect(normalizeCssColor(buttonStyle.background)).toBe(
      normalizeCssColor(await computedToken(page, '--jewel-explore-dark')),
    );
    expect(buttonStyle.iconWidth).toBeGreaterThanOrEqual(20);

    // The button sits after the Quick Quiz card and just above Keep exploring.
    const quiz = dialog.locator('[data-quiz-card]');
    const next = dialog.locator('[data-reader-next]');
    const readItBox = await readIt.boundingBox();
    expect(readItBox).not.toBeNull();
    if ((await quiz.count()) > 0) {
      const quizBox = await quiz.boundingBox();
      expect(quizBox).not.toBeNull();
      expect(readItBox!.y).toBeGreaterThanOrEqual(
        quizBox!.y + quizBox!.height - 1,
      );
    }
    if ((await next.count()) > 0) {
      const nextBox = await next.boundingBox();
      expect(nextBox).not.toBeNull();
      expect(readItBox!.y + readItBox!.height).toBeLessThanOrEqual(
        nextBox!.y + 1,
      );
    }

    // Opening a story does not count: the read list stays empty until tapped.
    expect(
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem('wonderbook.read.v1') ?? '[]'),
      ),
    ).toEqual([]);

    // Tapping the button marks the story read and swaps in the calm badge.
    await button.click();
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(readIt.locator('[data-read-it]')).toHaveCount(0);
    const done = readIt.locator('[data-read-it-done]');
    await expect(done).toBeVisible();
    await expect(done).toContainText(copy.explore.readItDone);
    const stamp = done.locator(`[data-read-it-stamp="${article.id}"]`);
    await expect(stamp).toBeVisible();
    await expect(stamp.locator('img')).toHaveAttribute(
      'src',
      /blue-whale-thumb\.webp$/,
    );
    await expect(done.locator('[data-read-it-stamp-name]')).toHaveText(
      format(copy.explore.readItStamp, { title: article.title }),
    );
    await expect.poll(() =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem('wonderbook.read.v1') ?? '[]'),
      ),
    ).toEqual([article.id]);

    // The badge text passes WCAG AA contrast on its parchment card.
    const colors = await done.evaluate((node) => ({
      color: getComputedStyle(node).color,
      background: getComputedStyle(node).backgroundColor,
    }));
    expect(
      contrastRatio(colors.color, colors.background),
    ).toBeGreaterThanOrEqual(4.5);

    // First Story shows over the open story; Got it leaves the reader open.
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await expect(dialog).toBeVisible();

    // Android Back still closes the story after scrolling to the button.
    await page.goBack();
    await expect(dialog).toBeHidden();

    // The badge stays done after a reload and there is no button to undo it.
    await reloadSettled(page);
    await openAllStories(page);
    await showAllCards(page.locator('[data-explore-shelf]'));
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const again = page.getByRole('dialog', { name: article.title });
    await expect(again).toBeVisible();
    const againReadIt = again.locator('[data-reader-read-it]');
    await againReadIt.scrollIntoViewIfNeeded();
    await expect(againReadIt).toHaveAttribute('data-story-read', 'true');
    await expect(againReadIt.locator('[data-read-it]')).toHaveCount(0);
    await expect(againReadIt.locator('[data-read-it-done]')).toContainText(
      copy.explore.readItDone,
    );
    await expect(
      againReadIt.locator(`[data-read-it-stamp="${article.id}"]`),
    ).toHaveAttribute('data-stamp-animate', 'false');
    await page.goBack();
    await expect(again).toBeHidden();
  });

  test('first read lands the story stamp, keeps it clear of a badge card, and reopens it still', async ({
    page,
  }) => {
    const article = FULL_STORIES.find(
      (entry) => entry.id === 'blue-whale',
    )!;
    await page.addInitScript(() => {
      const played: string[] = [];
      (window as unknown as { __soundsPlayed: string[] }).__soundsPlayed =
        played;
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function play(
        this: HTMLMediaElement,
      ) {
        played.push(this.src);
        return originalPlay.call(this);
      };
    });
    await seedKidMode(page);
    await page.goto('/');

    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const reader = page.getByRole('dialog', { name: article.title });
    await expect(reader).toBeVisible();
    await page.evaluate(() => {
      (
        window as unknown as { __soundsPlayed: string[] }
      ).__soundsPlayed.length = 0;
    });

    const readIt = reader.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();
    // Let the story-open earcon leave the short tap throttle before the read tap.
    await page.waitForTimeout(90);
    await readIt.locator('[data-read-it]').click();
    const done = readIt.locator('[data-read-it-done]');
    await expect(done).toBeVisible();
    const stamp = done.locator(`[data-read-it-stamp="${article.id}"]`);
    await expect(stamp).toBeVisible();
    await expect(stamp).toHaveAttribute('data-stamp-animate', 'true');
    await expect(stamp).toHaveCSS('border-radius', '50%');
    await expect(done.locator('[data-read-it-stamp-name]')).toHaveText(
      `You got the ${article.title} stamp!`,
    );
    const photo = stamp.locator('img');
    await expect(photo).toHaveAttribute('src', /blue-whale-thumb\.webp$/);
    expect(
      await photo.evaluate(
        (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
      ),
    ).toBe(true);

    // With reduced motion it is a plain fade, and the stamp lands with one
    // soft existing app sound.
    const reduced = await stamp.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        name: style.animationName,
        duration: parseFloat(style.animationDuration),
      };
    });
    expect(reduced.name).toBe('reader-stamp-fade');
    expect(reduced.duration).toBeGreaterThan(0);
    expect(reduced.duration).toBeLessThanOrEqual(0.25);
    const played = await page.evaluate(
      () =>
        (window as unknown as { __soundsPlayed: string[] }).__soundsPlayed,
    );
    expect(
      played.filter((src) => /\/tap(?:-\d)?\.mp3$/.test(src)),
    ).toHaveLength(1);
    expect(played.every((src) => src.includes('/media/sfx/'))).toBe(true);

    // The First Story badge card shows at the same time. The stamp stays in
    // the page, so scrolling the read-it line clear shows both without the
    // badge card covering the stamp.
    const badge = page.locator('[data-badge-celebration="first-story"]');
    await expect(badge).toBeVisible();
    await reader.locator('[data-modal-body]').evaluate((node) => {
      const target = node.querySelector('[data-read-it-stamp]');
      if (!target) return;
      const top =
        target.getBoundingClientRect().top -
        node.getBoundingClientRect().top +
        node.scrollTop;
      node.scrollTop = Math.max(0, top - 16);
    });
    const stampBox = await stamp.boundingBox();
    const badgeBox = await badge.boundingBox();
    expect(stampBox).not.toBeNull();
    expect(badgeBox).not.toBeNull();
    await expect(stamp).toBeInViewport();
    await expect(badge).toBeInViewport();
    expect(stampBox!.y + stampBox!.height).toBeLessThanOrEqual(
      badgeBox!.y + 1,
    );

    await badge.locator('[data-badge-dismiss]').click();
    await expect(badge).toHaveCount(0);
    await expect(stamp).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();

    // Reopening the read story shows the same stamp quietly: no move and no
    // stamp sound.
    await page.evaluate(() => {
      (
        window as unknown as { __soundsPlayed: string[] }
      ).__soundsPlayed.length = 0;
    });
    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const again = page.getByRole('dialog', { name: article.title });
    await expect(again).toBeVisible();
    const againReadIt = again.locator('[data-reader-read-it]');
    await againReadIt.scrollIntoViewIfNeeded();
    const stillStamp = againReadIt.locator(
      `[data-read-it-stamp="${article.id}"]`,
    );
    await expect(stillStamp).toBeVisible();
    await expect(stillStamp).toHaveAttribute('data-stamp-animate', 'false');
    await expect(stillStamp).toHaveCSS('animation-name', 'none');
    await expect(
      againReadIt.locator('[data-read-it-stamp-name]'),
    ).toHaveText(`You got the ${article.title} stamp!`);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              window as unknown as { __soundsPlayed: string[] }
            ).__soundsPlayed.some((src) => src.includes('/tap.mp3')),
        ),
      )
      .toBe(false);
    await page.goBack();
    await expect(again).toBeHidden();
  });

  test('Explore shelf buttons show read progress on phone and tablet', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    const space = FULL_STORIES.filter(
      (article) => article.category === 'space',
    );
    const history = FULL_STORIES.filter(
      (article) => article.category === 'history',
    );
    const dinosaurs = FULL_STORIES.filter(
      (article) => article.category === 'dinosaurs',
    );
    const seeded = [animals[0].id, animals[1].id, space[0].id];

    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(ids),
      );
    }, seeded);
    await seedKidMode(page);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const progress = (category: string) =>
      shelf.locator(`[data-shelf-read-progress="${category}"]`);

    await expect(progress('all')).toHaveText(
      `3 of ${FULL_STORIES.length}`,
    );
    await expect(progress('animals')).toHaveText(`2 of ${animals.length}`);
    await expect(progress('space')).toHaveText(`1 of ${space.length}`);
    // T-POLISH16b: once anything is read, every chip uses the same read
    // count, so empty shelves show `0 of the shelf size` instead of a shelf
    // size.
    await expect(progress('history')).toHaveText(`0 of ${history.length}`);
    await expect(progress('dinosaurs')).toHaveText(
      `0 of ${dinosaurs.length}`,
    );

    // The label and `2 of 6` count fit inside every tile, and every tile is
    // at least 160px high on a 390px phone and a 1024px tablet.
    for (const category of EXPLORE_CATEGORIES) {
      const tile = shelf.locator(
        `.shelf-tiles .shelf-cat[data-category="${category}"]`,
      );
      const fit = await tile.evaluate((node) => {
        const label = node.querySelector('.shelf-cat__label') as HTMLElement;
        const count = node.querySelector('.shelf-cat__count') as HTMLElement;
        const tileBox = node.getBoundingClientRect();
        const countBox = count.getBoundingClientRect();
        const ringBox = node
          .querySelector('[data-ring-photo]')!
          .getBoundingClientRect();
        return {
          labelClipped: label.scrollWidth > label.clientWidth + 1,
          countInside:
            countBox.left >= tileBox.left - 0.5 &&
            countBox.right <= tileBox.right + 0.5 &&
            countBox.bottom <= tileBox.bottom + 0.5,
          ringInside:
            ringBox.right <= tileBox.right + 0.5 &&
            ringBox.bottom <= tileBox.bottom + 0.5,
          tileHeight: tileBox.height,
        };
      });
      expect(fit.labelClipped, `${category} label fits`).toBe(false);
      expect(fit.countInside, `${category} progress fits`).toBe(true);
      expect(fit.ringInside, `${category} ring fits`).toBe(true);
      expect(fit.tileHeight, `${category} tile height`).toBeGreaterThanOrEqual(
        160,
      );
    }

    // Finishing a new Animals story raises its shelf count, and Android Back
    // returns to Explore one level at a time.
    const fresh = animals[2];
    await openAllStories(page);
    await page.locator(`[data-article-open="${fresh.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: fresh.title });
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-read-it]').click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem('wonderbook.read.v1') ?? '[]',
            ) as string[],
        ),
      )
      .toContain(fresh.id);
    // The fourth story is also a level up, so Back closes that card first.
    const levelCard = page.locator('[data-level-celebration]');
    await expect(levelCard).toBeVisible();
    await page.goBack();
    await expect(levelCard).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(progress('animals')).toHaveText(`3 of ${animals.length}`);
    await expect(progress('all')).toHaveText(
      `4 of ${FULL_STORIES.length}`,
    );

    expect(copy.explore.shelfReadProgress).toBe('{current} of {total}');
    expect(copy.explore.shelfReadProgress).not.toContain('—');
  });

  test('open, close or wait 20s is not read, while tapping I read it! is', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.clock.install({ time: new Date('2026-12-17T09:00:00') });
    await page.goto('/');

    const article = animals[0];
    const shelf = page.locator('[data-explore-shelf]');
    const progress = (category: string) =>
      shelf.locator(`[data-shelf-read-progress="${category}"]`);
    const storedRead = () =>
      page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem('wonderbook.read.v1') ?? '[]',
          ) as string[],
      );

    // Open and close at once: the story is not counted as read.
    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();
    const readIt = dialog.locator('[data-reader-read-it]');
    await expect(readIt).toHaveAttribute('data-story-read', 'false');
    await page.goBack();
    await expect(dialog).toBeHidden();
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(progress('animals')).toHaveText(`${animals.length} stories`);
    expect(await storedRead()).toEqual([]);

    // Open again, wait 20 seconds and scroll to the button: still not read
    // until the kid taps it.
    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    await expect(dialog).toBeVisible();
    await expect(readIt).toHaveAttribute('data-story-read', 'false');
    await page.clock.fastForward(20_000);
    await readIt.scrollIntoViewIfNeeded();
    await expect(readIt).toHaveAttribute('data-story-read', 'false');
    await expect(dialog.locator('[data-read-it]')).toBeVisible();
    expect(await storedRead()).toEqual([]);

    // One tap on I read it! marks the story read and shows the calm badge.
    await dialog.locator('[data-read-it]').click();
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(readIt.locator('[data-read-it-done]')).toBeVisible();
    await expect.poll(storedRead).toEqual([article.id]);

    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);

    await page.goBack();
    await expect(dialog).toBeHidden();
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(progress('animals')).toHaveText(`1 of ${animals.length}`);

    // The badge stays done for that story after a reload.
    await reloadSettled(page);
    await openAllStories(page);
    await showAllCards(shelf);
    await openAllStories(page);
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const again = page.getByRole('dialog', { name: article.title });
    await expect(again).toBeVisible();
    await expect(again.locator('[data-reader-read-it]')).toHaveAttribute(
      'data-story-read',
      'true',
    );
    await expect(again.locator('[data-read-it]')).toHaveCount(0);
    await expect(again.locator('[data-read-it-done]')).toBeVisible();
  });

  test('the read list only grows when every story is finished', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    // Pure check: finishing all stories keeps every id and never resets.
    const allIds = FULL_STORIES.map((article) => article.id);
    let running: string[] = [];
    for (const id of allIds) running = markStoryRead(running, id);
    expect(running).toEqual(allIds);
    expect(markStoryRead(running, allIds[0])).toEqual(allIds);

    // UI check: finish the last unread story with a quiz answer.
    const last = FULL_STORIES[FULL_STORIES.length - 1];
    const seeded = allIds.filter((id) => id !== last.id);
    // Finishing the last story can cross a level, which would put its own
    // Back-aware card over the reader. This test checks the read list, so
    // mark every level already seen whatever the current story total is.
    const allLevel = calculateLevel(xpFromRecords({ readIds: allIds })).level;
    await page.addInitScript(
      ({ ids, level }) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
        window.localStorage.setItem(
          'wonderbook.level.v1',
          JSON.stringify({ version: 2, highest: level, celebrated: level }),
        );
      },
      { ids: seeded, level: allLevel },
    );
    await seedKidMode(page);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(`${FULL_STORIES.length - 1} of ${FULL_STORIES.length}`);

    await openAllStories(page);
    await page.locator(`[data-article-open="${last.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: last.title });
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-read-it]').click();
    await expect(dialog.locator('[data-reader-read-it]')).toHaveAttribute(
      'data-story-read',
      'true',
    );
    await expect(dialog.locator('[data-read-it-done]')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (JSON.parse(
              localStorage.getItem('wonderbook.read.v1') ?? '[]',
            ) as string[]).length,
        ),
      )
      .toBe(FULL_STORIES.length);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(
      `${FULL_STORIES.length} of ${FULL_STORIES.length}`,
    );

    // Reopening an already-read story shows the calm badge with no way back.
    const again = FULL_STORIES[0];
    await openAllStories(page);
    await page.locator(`[data-article-open="${again.id}"]`).click();
    const againDialog = page.getByRole('dialog', { name: again.title });
    await expect(againDialog).toBeVisible();
    await expect(againDialog.locator('[data-read-it]')).toHaveCount(0);
    await expect(againDialog.locator('[data-read-it-done]')).toBeVisible();
    await page.goBack();
    await expect(againDialog).toBeHidden();
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(
      `${FULL_STORIES.length} of ${FULL_STORIES.length}`,
    );
    const stored = await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem('wonderbook.read.v1') ?? '[]',
        ) as string[],
    );
    expect(new Set(stored)).toEqual(new Set(allIds));
    expect(stored).toHaveLength(allIds.length);
  });

  test('a new badge shows one celebration card with praise and celebrating Rex', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const probe = window as unknown as { __badgePlays: string[] };
      probe.__badgePlays = [];
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__badgePlays.push(this.src);
        return originalPlay.call(this);
      };
    });
    const seededRead = [
      animals[0].id,
      animals[1].id,
      animals[2].id,
      space[0].id,
      space[1].id,
    ];
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, seededRead);
    await seedKidMode(page);
    await page.goto('/');

    const first = page.locator('[data-badge-celebration="first-story"]');
    await expect(first).toBeVisible();
    await expect(first.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['first-story'].praise,
    );
    await expect(
      first.getByRole('heading', { level: 2, name: copy.progress.badges['first-story'].title }),
    ).toBeVisible();
    const rex = first.locator('[data-rex-pose="celebrating"]');
    await expect(rex).toBeVisible();
    await expect(rex).toHaveAttribute('alt', '');
    await expect(rex).toHaveAttribute('aria-hidden', 'true');

    // It is a calm non-blocking card, never a modal dialog, with a 56px
    // one-tap button and no em dash.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const dismiss = first.locator('[data-badge-dismiss]');
    expect((await dismiss.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    expect(await first.innerText()).not.toContain('—');

    const celebrationPlays = () =>
      page.evaluate(
        () =>
          (
            window as unknown as { __badgePlays: string[] }
          ).__badgePlays.filter((src) => src.includes('/media/sfx/badge.mp3'))
            .length,
      );
    await expect.poll(celebrationPlays).toBeGreaterThanOrEqual(1);

    // T-FIX40: the card is not marked as seen just by appearing, so a restart
    // or a covering pop-up brings it back. One tap closes it, records it as
    // celebrated and shows the next queued badge with its own praise line.
    await expect
      .poll(() =>
        page.evaluate((key) => {
          const raw = localStorage.getItem(key);
          return raw ? (JSON.parse(raw).celebrated ?? []) : [];
        }, BADGES_KEY),
      )
      .not.toContain('first-story');
    await dismiss.click();
    await expect(first).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate((key) => {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw).celebrated : null;
        }, BADGES_KEY),
      )
      .toContain('first-story');
    const second = page.locator('[data-badge-celebration="stories-5"]');
    await expect(second).toBeVisible();
    await expect(second.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['stories-5'].praise,
    );
    await expect.poll(celebrationPlays).toBeGreaterThanOrEqual(2);

    await second.locator('[data-badge-dismiss]').click();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    // Each badge stays celebrated after a cold reload, and earned dates remain.
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    const stored = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, BADGES_KEY);
    expect(stored?.version).toBe(1);
    expect(stored?.celebrated).toEqual(
      expect.arrayContaining(['first-story', 'stories-5']),
    );
    expect(stored?.earned?.['first-story']).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('new badge card gives long names and praise room at 360x740 with Extra large text (T-NEW17a)', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    const readIds = FULL_STORIES.slice(0, 100).map((story) => story.id);
    const days = Array.from(
      { length: 14 },
      (_, index) => `2026-11-${String(index + 1).padStart(2, '0')}`,
    );
    const celebrated = BADGE_RULES.map((rule) => rule.id).filter(
      (id) => id !== 'stories-100' && id !== 'days-14',
    );
    await seedKidMode(page);
    await page.addInitScript(
      ({ ids, dayKeys, shown, badgesKey, prefsKey, daysKey }) => {
        localStorage.setItem(
          prefsKey,
          JSON.stringify({
            readingLevel: 'explorer',
            textSize: 'xlarge',
            setupComplete: true,
          }),
        );
        localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
        localStorage.setItem(daysKey, JSON.stringify({ version: 1, days: dayKeys }));
        localStorage.setItem(
          badgesKey,
          JSON.stringify({ version: 1, earned: {}, celebrated: shown }),
        );
      },
      {
        ids: readIds,
        dayKeys: days,
        shown: celebrated,
        badgesKey: BADGES_KEY,
        prefsKey: 'wonderbook.preferences.v1',
        daysKey: 'wonderbook.days.v1',
      },
    );
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await page.evaluate(() => document.fonts?.ready);

    const surface = await computedToken(page, '--surface-card');
    const tintWord = await computedToken(page, '--tint-word');
    const radius = await page.evaluate(
      () =>
        getComputedStyle(document.documentElement)
          .getPropertyValue('--radius-lg')
          .trim(),
    );
    const badgeTextSize = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.fontSize = 'var(--text-lg)';
      document.body.append(probe);
      const size = getComputedStyle(probe).fontSize;
      probe.remove();
      return size;
    });

    const checkCard = async (
      card: Locator,
      badgeId: keyof typeof copy.progress.badges,
    ) => {
      await expect(card).toBeVisible();
      await expect(card.locator('.badge-card__eyebrow')).toHaveText(
        copy.progress.celebration.eyebrow,
      );
      await expect(card.locator('.badge-card__eyebrow')).toHaveCSS(
        'text-transform',
        'none',
      );
      const title = card.locator('.badge-card__title');
      const praise = card.locator('[data-badge-praise]');
      await expect(title).toHaveText(copy.progress.badges[badgeId].title);
      await expect(praise).toHaveText(copy.progress.badges[badgeId].praise);

      // T-NEW17a: flat white card, no gold frame or gradient, one soft float.
      await expect(card).toHaveCSS('background-color', surface);
      await expect(card).toHaveCSS('background-image', 'none');
      await expect(card).toHaveCSS('border-top-width', '0px');
      await expect(card).toHaveCSS('border-top-left-radius', radius);
      const shadow = await card.evaluate(
        (node) => getComputedStyle(node).boxShadow,
      );
      expect(shadow).not.toBe('none');
      expect(shadow).not.toContain('inset');

      // Rex cheers on a soft yellow circle, and the title uses the larger size.
      const rex = card.locator('[data-rex-pose="celebrating"]');
      await expect(rex).toBeVisible();
      await expect(rex).toHaveCSS('background-color', tintWord);
      const rexRadius = await rex.evaluate(
        (node) => getComputedStyle(node).borderRadius,
      );
      expect(rexRadius).toBe('50%');
      await expect(title).toHaveCSS('font-size', badgeTextSize);
      await expect(title).toHaveCSS('overflow-wrap', 'normal');

      // No word splits in the middle, and nothing is clipped on the phone.
      for (const line of [title, praise]) {
        const report = await line.evaluate((node) => {
          const text = node.textContent ?? '';
          const textNode = node.firstChild;
          const words: { word: string; lines: number }[] = [];
          if (textNode && textNode.nodeType === Node.TEXT_NODE) {
            let index = 0;
            for (const part of text.match(/\S+|\s+/g) ?? []) {
              if (part.trim()) {
                const range = document.createRange();
                range.setStart(textNode, index);
                range.setEnd(textNode, index + part.length);
                const tops = new Set(
                  [...range.getClientRects()].map((rect) =>
                    Math.round(rect.top),
                  ),
                );
                words.push({ word: part, lines: tops.size });
              }
              index += part.length;
            }
          }
          const style = getComputedStyle(node);
          return {
            words,
            overflowWrap: style.overflowWrap,
            clipped: node.scrollWidth > node.clientWidth + 1,
          };
        });
        expect(report.words.length).toBeGreaterThan(0);
        expect(report.words.every((word) => word.lines === 1)).toBe(true);
        expect(report.overflowWrap).not.toBe('anywhere');
        expect(report.clipped).toBe(false);
      }
      const box = (await card.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360);
      expect(box.y + box.height).toBeLessThanOrEqual(740);
      const scrollsInside = await card.evaluate(
        (node) => node.scrollHeight > node.clientHeight + 1,
      );
      expect(scrollsInside).toBe(false);
      const dismiss = card.locator('[data-badge-dismiss]');
      await expect(dismiss).toBeVisible();
      const button = (await dismiss.boundingBox())!;
      expect(button.height).toBeGreaterThanOrEqual(56);
      expect(button.y + button.height).toBeLessThanOrEqual(740);
    };

    const longestName = page.locator('[data-badge-celebration="stories-100"]');
    await checkCard(longestName, 'stories-100');
    await longestName.locator('[data-badge-dismiss]').click();
    await expect(longestName).toHaveCount(0);

    const longestPraise = page.locator('[data-badge-celebration="days-14"]');
    await checkCard(longestPraise, 'days-14');
  });

  test('Back closes the badge card one level and it never blocks a story', async ({
    page,
  }) => {
    const seededRead = [animals[0].id];
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, seededRead);
    await seedKidMode(page);
    await page.goto('/');

    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();
    // Wait for the card's history entry to be in place before pressing Back.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const state = window.history.state as Record<string, unknown> | null;
          return Boolean(state && typeof state.wonderbookOverlay === 'string');
        }),
      )
      .toBe(true);

    // T-ARCH5: a real blocking dialog marks the card inert from Modal's open
    // stack, and closing it restores the card without using up its Back step.
    await openParentsGate(page);
    const gate = page.getByRole('dialog', { name: copy.parents.title });
    await expect(gate).toBeVisible();
    await expect(card).toHaveAttribute('inert', '');
    await expect(card).toHaveAttribute('aria-hidden', 'true');
    await page.goBack();
    await expect(gate).toBeHidden();
    await closeTrophies(page);
    await expect(card).not.toHaveAttribute('inert', '');
    await expect(card).not.toHaveAttribute('aria-hidden', 'true');
    await expect(card).toBeVisible();

    // A story still opens above the non-blocking card, and Back closes only
    // the story first.
    const fresh = animals[1];
    await openAllStories(page);
    await page.locator(`[data-article-open="${fresh.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: fresh.title });
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(card).toBeVisible();
    await expect(page.locator('[data-shelf-page]')).toBeVisible();

    // Back closes the shelf page, then closes only the card and keeps the kid
    // on Explore with no exit request.
    await page.goBack();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(card).toBeVisible();
    await page.goBack();
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
  });

  test('Got it and a tab tap in the same step still removes the closed card', async ({
    page,
  }) => {
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [animals[0].id]);
    await seedKidMode(page);
    await page.goto('/');
    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();

    // Tap Got it and the Notebook tab in one step, so the tab's badge check
    // starts while the close is still checking for the next card.
    await page.evaluate(() => {
      document
        .querySelector<HTMLButtonElement>('[data-badge-dismiss]')
        ?.click();
      document
        .querySelector<HTMLButtonElement>('.tabbar [data-tab="notebook"]')
        ?.click();
    });
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await page.waitForTimeout(150);

    await page.locator('.tabbar [data-tab="explore"]').click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    await expect(card).toHaveCount(0);
  });

  test('two level-up cards in one session each play the level-up sound once', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const probe = window as unknown as { __celebrationPlays: string[] };
      probe.__celebrationPlays = [];
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        probe.__celebrationPlays.push(this.src);
        return originalPlay.call(this);
      };
    });
    await seedKidMode(page);
    await page.addInitScript((badgesKey) => {
      if (window.localStorage.getItem(badgesKey)) return;
      window.localStorage.setItem(
        badgesKey,
        JSON.stringify({
          version: 1,
          earned: {},
          celebrated: ['first-story'],
        }),
      );
    }, BADGES_KEY);
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-level-celebration]')).toHaveCount(0);

    const celebrationPlays = () =>
      page.evaluate(
        () =>
          (
            window as unknown as { __celebrationPlays: string[] }
          ).__celebrationPlays.filter((src) =>
            src.includes('/media/sfx/level-up.mp3'),
          ).length,
      );
    const setReads = async (ids: string[]) => {
      await page.evaluate((readIds) => {
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(readIds),
        );
      }, ids);
      // A tab tap runs the same badge and level check as a new story.
      await page.locator('.tabbar [data-tab="notebook"]').click();
      await expect(page.locator('[data-notebook]')).toBeVisible();
      await page.locator('.tabbar [data-tab="explore"]').click();
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    };

    // Two reads = 20 XP reaches Level 2.
    await setReads(FULL_STORIES.slice(0, 2).map((story) => story.id));
    const level2 = page.locator('[data-level-celebration="2"]');
    await expect(level2).toBeVisible();
    await expect.poll(celebrationPlays).toBe(1);
    await level2.locator('[data-badge-dismiss]').click();
    await expect(level2).toHaveCount(0);

    // Four reads = 40 XP reaches Level 3 in the same session.
    await setReads(FULL_STORIES.slice(0, 4).map((story) => story.id));
    const level3 = page.locator('[data-level-celebration="3"]');
    await expect(level3).toBeVisible();
    await expect.poll(celebrationPlays).toBe(2);
  });

  test('a badge card the kid never closed comes back after a restart', async ({
    page,
  }) => {
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, [animals[0].id]);
    await seedKidMode(page);
    await page.goto('/');

    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();

    // T-FIX40: closing the app without tapping Got it does not use the card up.
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(card).toBeVisible();
    const stored = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, BADGES_KEY);
    expect(stored?.celebrated ?? []).not.toContain('first-story');

    // Once the kid closes it, the card stays gone on the next cold start.
    await card.locator('[data-badge-dismiss]').click();
    await expect(card).toHaveCount(0);
    await reloadSettled(page);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(card).toHaveCount(0);
  });

  for (const firstClose of ['Back', 'Got it'])
  test(`each of two badge cards has its own Back step (first closed with ${firstClose})`, async ({
    page,
  }) => {
    // First Story and Five Stories both wait, so one card follows the other.
    const read = FULL_STORIES.slice(0, 5).map((article) => article.id);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, read);
    await seedKidMode(page);
    await page.goto('/');

    const first = page.locator('[data-badge-celebration="first-story"]');
    const second = page.locator('[data-badge-celebration="stories-5"]');
    const topEntry = () =>
      page.evaluate(() => Object.keys(window.history.state ?? {})[0] ?? 'none');
    await expect(first).toBeVisible();
    await expect.poll(topEntry).toBe('wonderbookOverlay');

    if (firstClose === 'Back') await page.evaluate(() => window.history.back());
    else await first.locator('[data-badge-dismiss]').click();
    await expect(second).toBeVisible();
    await expect(first).toHaveCount(0);
    await expect.poll(topEntry).toBe('wonderbookOverlay');

    // Without its own step, closing this card used up the step that keeps a
    // kid in the app, and the next Back left without the hint.
    await page.evaluate(() => window.history.back());
    await expect(second).toHaveCount(0);
    await expect.poll(topEntry).toBe('wonderbookExitGuard');
  });

  test('badge card over a story is tappable, queues the next badge, and Back closes the card, then the story', async ({
    page,
  }) => {
    const seededRead = FULL_STORIES.slice(0, 4).map(
      (article) => article.id,
    );
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, seededRead);
    await seedKidMode(page);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    // First Story waits to be celebrated from the 4 stories already read.
    const first = page.locator('[data-badge-celebration="first-story"]');
    await expect(first).toBeVisible();

    const fifth = FULL_STORIES[4];
    await openAllStories(page);
    await page.locator(`[data-article-open="${fifth.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: fifth.title });
    await expect(dialog).toBeVisible();

    // T-FIX35: the card is portaled outside inert main, so its Got it button
    // is the top element and the story page does not block the tap.
    await expect(first).toBeVisible();
    const topLayer = await first
      .locator('[data-badge-dismiss]')
      .evaluate((button) => {
        const card = document.querySelector('.badge-card');
        const rect = button.getBoundingClientRect();
        const hit = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
        return {
          inCard: Boolean(
            card && hit && (hit === button || card.contains(hit)),
          ),
          inert: card?.hasAttribute('inert') ?? true,
          insideMain: card?.closest('main') !== null,
        };
      });
    expect(topLayer).toEqual({
      inCard: true,
      inert: false,
      insideMain: false,
    });

    await dialog.locator('[data-read-it]').click();
    await expect(dialog.locator('[data-read-it-done]')).toBeVisible();
    await expect(first).toBeVisible();

    // Scroll so the Keep exploring cards sit under the floating Got it button.
    await dialog.locator('[data-modal-body]').evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });

    await first.locator('[data-badge-dismiss]').click();
    // Got it dismisses the badge card only: the same story stays open.
    await expect(first).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(
      page.getByRole('dialog', { name: fifth.title }),
    ).toBeVisible();

    // Five Stories was earned by tapping I read it, so it shows right away.
    const next = page.locator('[data-badge-celebration="stories-5"]');
    await expect(next).toBeVisible();
    await expect(next.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['stories-5'].praise,
    );
    await expect(dialog).toBeVisible();

    // This card came up over the story, so Back closes the card first, like
    // every other card, and the next Back closes the story.
    await page.goBack();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(shelf).toBeVisible();
  });

  test('a day counts when a story is open, and the third one shows its badge', async ({
    page,
  }) => {
    expect(copy.progress.badges['days-3'].hint).toBe('Read on 3 different days');
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.days.v1')) return;
      window.localStorage.setItem(
        'wonderbook.days.v1',
        JSON.stringify({ version: 1, days: ['2026-01-01', '2026-01-02'] }),
      );
    });
    await page.goto('/');
    const card = page.locator('[data-badge-celebration="days-3"]');
    await expect(page.locator('[data-discovery-hero]')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(card).toHaveCount(0);
    await page
      .locator('[data-discovery-hero]')
      .click({ position: { x: 60, y: 160 } });
    await expect(page.locator('.reader')).toBeVisible();
    await page.waitForTimeout(500);
    await page.goBack();
    await expect(card).toBeVisible();
  });

  test('badge card stays fixed in view and First Drawing and First Card show in the Notebook (T-FIX26b/T-FIX59)', async ({
    page,
  }, testInfo) => {
    const seededRead = FULL_STORIES.slice(0, 4).map(
      (article) => article.id,
    );
    const fifth = FULL_STORIES[4];
    await page.addInitScript(
      ({ ids, badgesKey }) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
        if (!window.localStorage.getItem(badgesKey)) {
          window.localStorage.setItem(
            badgesKey,
            JSON.stringify({
              version: 1,
              earned: {},
              celebrated: ['first-story'],
            }),
          );
        }
      },
      { ids: seededRead, badgesKey: BADGES_KEY },
    );
    await seedKidMode(page);
    await page.goto('/');
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    // Scroll Explore down before reading the 5th story, so the old in-flow card
    // would have been far above the screen when Back returns.
    await openAllStories(page);
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    const fifthCard = page.locator(`[data-article-card="${fifth.id}"]`);
    await fifthCard.scrollIntoViewIfNeeded();
    await openAllStories(page);
    await fifthCard.locator('[data-article-open]').click();
    const dialog = page.getByRole('dialog', { name: fifth.title });
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-read-it]').click();
    await expect(dialog.locator('[data-read-it-done]')).toBeVisible();

    const viewport = page.viewportSize()!;
    const tabbar = page.getByRole('navigation', { name: copy.tabs.label });
    const card = page.locator('[data-badge-celebration="stories-5"]');
    await expect(card).toBeVisible();
    await expect(card.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['stories-5'].praise,
    );
    const box = await card.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 0.5);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 0.5);

    // Phone: clear of the story bar that replaces the tab bar. Tablet: bottom
    // center, clear of the rail.
    if (testInfo.project.name === 'tablet') {
      const tabBox = await tabbar.boundingBox();
      expect(tabBox).not.toBeNull();
      const center = box!.x + box!.width / 2;
      expect(Math.abs(center - (viewport.width / 2 + 74))).toBeLessThanOrEqual(
        2,
      );
      expect(box!.x).toBeGreaterThanOrEqual(tabBox!.x + tabBox!.width);
    } else {
      const storyBar = page.locator('[data-story-bar]');
      await expect(storyBar).toBeVisible();
      const storyBarBox = await storyBar.boundingBox();
      expect(storyBarBox).not.toBeNull();
      expect(box!.y + box!.height).toBeLessThanOrEqual(storyBarBox!.y);
    }

    // Got it closes only the card; Back then closes the story.
    await card.locator('[data-badge-dismiss]').click();
    await expect(card).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // T-FIX59: First Drawing shows right after New page in the Notebook tab.
    await tabbar
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(page.locator('[data-notebook]')).toHaveAttribute(
      'data-notebook-migrated',
      'true',
    );
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    const canvas = page.locator('[data-notebook-canvas]');
    await canvas.scrollIntoViewIfNeeded();
    const canvasBox = await canvas.boundingBox();
    expect(canvasBox).not.toBeNull();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.3,
      canvasBox!.y + canvasBox!.height * 0.3,
    );
    await page.mouse.down();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.6,
      canvasBox!.y + canvasBox!.height * 0.55,
      { steps: 6 },
    );
    await page.mouse.up();
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '1',
    );
    await page.locator('[data-notebook-new]').click();
    await expect(page.locator('[data-notebook-board]')).toHaveAttribute(
      'data-notebook-strokes',
      '0',
    );

    const drawingCard = page.locator(
      '[data-badge-celebration="first-drawing"]',
    );
    await expect(drawingCard).toBeVisible();
    await expect(drawingCard.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['first-drawing'].praise,
    );
    const drawingBox = await drawingCard.boundingBox();
    expect(drawingBox).not.toBeNull();
    expect(drawingBox!.x).toBeGreaterThanOrEqual(0);
    expect(drawingBox!.y).toBeGreaterThanOrEqual(0);
    expect(drawingBox!.x + drawingBox!.width).toBeLessThanOrEqual(
      viewport.width + 0.5,
    );
    expect(drawingBox!.y + drawingBox!.height).toBeLessThanOrEqual(
      viewport.height + 0.5,
    );

    // Back closes only the card; the Notebook stays open with no exit request.
    await page.goBack();
    await expect(drawingCard).toHaveCount(0);
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );

    // Saving a first fact card also shows First Card right in the Notebook.
    await page.locator('[data-notebook-card-open]').click();
    const cardForm = page.getByRole('dialog', {
      name: copy.notebook.cardTitle,
    });
    await expect(cardForm).toBeVisible();
    await page.locator('[data-notebook-card-name]').fill('Snow Leopard');
    await page.locator('[data-notebook-card-fact]').fill('It leaps on rocks.');
    await page.locator('[data-notebook-card-save]').click();
    await expect(cardForm).toBeHidden();
    const factCardBadge = page.locator(
      '[data-badge-celebration="first-card"]',
    );
    await expect(factCardBadge).toBeVisible();
    await page.goBack();
    await expect(factCardBadge).toHaveCount(0);
    await expect(page.locator('[data-notebook-canvas]')).toBeVisible();

    // Explore has no extra card waiting once both were closed.
    await tabbar
      .getByRole('button', { name: copy.tabs.explore.label })
      .click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
  });

  test('switching tabs and back with an open badge card does not replay confetti (T-FIX67)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await page.goto('/');
    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();
    await expect(page.locator('canvas[data-confetti]')).toHaveCount(1);
    // Let the first burst finish before watching for a replay.
    await expect(page.locator('canvas[data-confetti]')).toHaveCount(0, {
      timeout: 3000,
    });
    await page.evaluate(() => {
      const w = window as Window & { __confettiAdded?: number };
      w.__confettiAdded = 0;
      new MutationObserver((records) => {
        for (const record of records) {
          for (const node of Array.from(record.addedNodes)) {
            if (
              node instanceof HTMLCanvasElement &&
              node.hasAttribute('data-confetti')
            ) {
              w.__confettiAdded = (w.__confettiAdded ?? 0) + 1;
            }
          }
        }
      }).observe(document.body, { childList: true });
    });

    const tabbar = page.getByRole('navigation', { name: copy.tabs.label });
    await tabbar
      .getByRole('button', { name: copy.tabs.notebook.label })
      .click();
    await expect(page.locator('[data-notebook]')).toBeVisible();
    await expect(card).toHaveCount(0);

    await tabbar
      .getByRole('button', { name: copy.tabs.explore.label })
      .click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(card).toBeVisible();
    await page.waitForTimeout(600);
    expect(
      await page.evaluate(
        () => (window as Window & { __confettiAdded?: number }).__confettiAdded,
      ),
    ).toBe(0);
    await expect(page.locator('canvas[data-confetti]')).toHaveCount(0);
  });

  test('First Star card shows over the story right after the quiz and Back keeps the story open', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await seedKidMode(page);
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const quiz = await openQuiz(page);
    const badge = page.locator('[data-badge-celebration="first-star"]');
    const questions = whale.quiz!;

    for (let index = 0; index < questions.length; index += 1) {
      // No badge card shows while a question is still waiting for an answer.
      await expect(badge).toHaveCount(0);
      const question = questions[index];
      await quiz
        .getByRole('button', {
          name: question.choices[question.answer],
          exact: true,
        })
        .click();
      if (index < questions.length - 1) {
        await expect(badge).toHaveCount(0);
        await quiz.locator('[data-quiz-next]').click();
      }
    }

    await expect(quiz.locator('[data-quiz-done]')).toBeVisible();
    // T-FIX38c: the First Star card waits while the full-page quiz is open.
    await expect(badge).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(badge).toBeVisible();

    // Back closes only the First Star card and leaves the story open.
    await page.goBack();
    await expect(badge).toHaveCount(0);
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('First Card badge waits for the story fact card form to close and Back keeps the story open', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await seedKidMode(page);
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    await reader.locator('[data-make-fact-card]').click();
    const cardDialog = page.getByRole('dialog', {
      name: copy.explore.factCardTitle,
    });
    await expect(cardDialog).toBeVisible();
    const badge = page.locator('[data-badge-celebration="first-card"]');
    await expect(badge).toHaveCount(0);

    await cardDialog.locator('[data-story-fact-card-save]').click();
    await expect(cardDialog).toBeHidden();
    await expect(badge).toBeVisible();
    await expect(reader).toBeVisible();

    // Back closes only the badge card and leaves the story open.
    await page.goBack();
    await expect(badge).toHaveCount(0);
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('First Story card shows over the story right after I read it! and Back closes one layer at a time', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await seedKidMode(page);
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const readIt = reader.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();
    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toHaveCount(0);

    await readIt.locator('[data-read-it]').click();
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(card).toBeVisible();
    await expect(card.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['first-story'].praise,
    );
    await expect(reader).toBeVisible();

    // Back closes only the card and keeps the story open.
    await page.goBack();
    await expect(card).toHaveCount(0);
    await expect(reader).toBeVisible();

    // The next Back closes the story and returns to Explore.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('Got it keeps the story open and an already read story shows no new card', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await seedKidMode(page);
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const readIt = reader.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();
    await readIt.locator('[data-read-it]').click();
    const card = page.locator('[data-badge-celebration="first-story"]');
    await expect(card).toBeVisible();

    // Got it closes only the card, leaving the open story in place.
    await card.locator('[data-badge-dismiss]').click();
    await expect(card).toHaveCount(0);
    await expect(reader).toBeVisible();
    await expect(readIt.locator('[data-read-it-done]')).toBeVisible();

    // Reopening the read story offers no button and shows no second card.
    await page.goBack();
    await expect(reader).toBeHidden();
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const again = page.getByRole('dialog', { name: whale.title });
    await expect(again).toBeVisible();
    await expect(again.locator('[data-read-it]')).toHaveCount(0);
    await expect(again.locator('[data-read-it-done]')).toBeVisible();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);
  });

  test('the longer story I read it! shows its own badge over the open story and Back closes one layer', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const seededRead = FULL_STORIES.find(
      (article) => article.id !== whale.id,
    )!;
    const seededScholar = FULL_STORIES.filter(
      (article) =>
        article.id !== whale.id && article.id !== seededRead.id,
    )
      .slice(0, 2)
      .map((article) => article.id);
    await page.addInitScript(
      ({ readId, scholarIds }) => {
        if (window.localStorage.getItem('wonderbook.read.v1')) return;
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify([readId]),
        );
        window.localStorage.setItem(
          'wonderbook.scholar.v1',
          JSON.stringify(scholarIds),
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
          JSON.stringify({ version: 2, highest: 2, celebrated: 2 }),
        );
      },
      { readId: seededRead.id, scholarIds: seededScholar },
    );
    await seedKidMode(page);
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const readIt = reader.locator('[data-reader-read-it]');
    await readIt.scrollIntoViewIfNeeded();

    // The shorter read earns nothing new, so no card appears yet.
    await readIt.locator('[data-read-it]').click();
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    // The longer story earns Deep Diver only when its own button is tapped.
    await reader.locator('[data-try-scholar]').click();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    await expect(readIt).toHaveAttribute('data-scholar-read', 'false');
    await readIt.locator('[data-read-it]').click();
    await expect(readIt).toHaveAttribute('data-scholar-read', 'true');
    const card = page.locator('[data-badge-celebration="deep-diver"]');
    await expect(card).toBeVisible();
    await expect(reader).toBeVisible();

    // Back closes only the card; the next Back closes the story.
    await page.goBack();
    await expect(card).toHaveCount(0);
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('only uncelebrated earned badges wait for a card', () => {
    const report = evaluateBadges(
      calculateProgress({
        ...EMPTY,
        readIds: [animals[0].id],
        starIds: ['blue-whale'],
      }),
    );
    const pending = uncelebratedBadges(report, ['first-story']);
    expect(pending.map((badge) => badge.id)).toEqual(['first-star']);
    expect(uncelebratedBadges(report, ['first-story', 'first-star'])).toEqual(
      [],
    );
  });

  test('Scholar-version reads count toward the Deep Diver badge', () => {
    const ids = [animals[0].id, animals[1].id, animals[2].id];
    const three = calculateProgress({ ...EMPTY, scholarReadIds: ids });
    expect(three.scholarStories).toBe(3);
    const earned = evaluateBadges(three).find(
      (badge) => badge.id === 'deep-diver',
    );
    expect(earned?.goal).toBe(3);
    expect(earned?.earned).toBe(true);
    expect(earned?.remaining).toBe(0);

    const two = calculateProgress({
      ...EMPTY,
      readIds: [ids[0], ids[1]],
      scholarReadIds: ids.slice(0, 2),
    });
    const notYet = evaluateBadges(two).find(
      (badge) => badge.id === 'deep-diver',
    );
    expect(notYet?.earned).toBe(false);
    expect(notYet?.remaining).toBe(1);

    // Unknown story ids never count toward the badge.
    const ghost = calculateProgress({
      ...EMPTY,
      scholarReadIds: ['not-a-story', '', ids[0]],
    });
    expect(ghost.scholarStories).toBe(1);
  });

  test('badge copy is short, simple and free of em dashes', () => {
    for (const rule of BADGE_RULES) {
      const badge = badgeWords(rule.id);
      expect(badge.title.length).toBeGreaterThan(0);
      expect(badge.hint.length).toBeGreaterThan(0);
      expect(badge.praise.length).toBeGreaterThan(0);
      expect(badge.title).not.toContain('—');
      expect(badge.hint).not.toContain('—');
      expect(badge.praise).not.toContain('—');
      expect(badge.title.length).toBeLessThanOrEqual(20);
      expect(badge.hint.length).toBeLessThanOrEqual(32);
      expect(badge.praise.length).toBeLessThanOrEqual(40);
    }
    expect(copy.progress.moreToGo).not.toContain('—');
    expect(copy.progress.celebration.eyebrow).not.toContain('—');
    expect(copy.progress.celebration.dismiss).not.toContain('—');
  });

  test('a returning kid sees Discovery and picks on the first screen (T-NEW6)', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    const readIds = EXPLORE_CATEGORIES.flatMap((category) =>
      FULL_STORIES.filter((story) => story.category === category)
        .slice(0, 2)
        .map((story) => story.id),
    );
    await page.addInitScript((ids) => {
      localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
      // Older versions saved this day and showed a greeting above the stories.
      localStorage.setItem(
        'wonderbook.welcome.v1',
        JSON.stringify({ version: 1, seenDay: '2026-01-01' }),
      );
    }, readIds);
    await page.goto('/');

    const isPhone = page.viewportSize()!.width < 900;
    const pick = page.locator('.shelf-trail img').first();
    await expect(pick).toBeVisible();
    await expect(page.locator('[data-article-card]')).toHaveCount(0);
    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();
    const sizes = isPhone ? [[360, 740], [390, 844]] : [[1024, 768]];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const pickBox = (await pick.boundingBox())!;
      if (isPhone) {
        const floor = (await page
          .locator('[data-tab="explore"]')
          .last()
          .boundingBox())!.y;
        const ctaBox = (await page
          .locator('.discovery-hero__cta')
          .boundingBox())!;
        const searchRowBox = (await page
          .locator('[data-discovery-hero] [data-search-open]')
          .boundingBox())!;
        const sheetBox = (await page
          .locator('[data-explore-shelf]')
          .boundingBox())!;
        // T-NEW6: Read story and the search row clear the bottom bar.
        expect(ctaBox.y + ctaBox.height).toBeLessThanOrEqual(floor);
        expect(searchRowBox.y + searchRowBox.height).toBeLessThanOrEqual(floor);
        // Picked for you stays right below the hero sheet, never moved above it.
        expect(pickBox.y).toBeGreaterThanOrEqual(sheetBox.y);
      } else {
        // T-NEW8c: the shelf tiles sit above Picked for you and the row spans
        // the page with no sideways overflow. T-NEW11 moves picks beside them.
        const sheetBox = (await page
          .locator('[data-explore-shelf]')
          .boundingBox())!;
        expect(pickBox.y).toBeGreaterThanOrEqual(sheetBox.y);
        expect(pickBox.x).toBeGreaterThanOrEqual(0);
        expect(pickBox.x + pickBox.width).toBeLessThanOrEqual(width);
        await pick.scrollIntoViewIfNeeded();
        await expect(pick).toBeInViewport();
      }
    }
  });

  test('search opens its own page and Back brings Today\'s Discovery back', async ({
    page,
  }) => {
    await seedSeenBadges(page);
    await seedKidMode(page);
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    const searchOpen = page.locator('[data-search-open]');
    await expect(hero).toBeVisible();
    const heroBox = await hero.boundingBox();
    expect(heroBox).not.toBeNull();

    // Tapping the round Search stories button on the photo opens a white
    // search page with the box focused and the photo gone.
    await searchOpen.click();
    const searchPage = page.locator('[data-search-page]');
    await expect(searchPage).toBeVisible();
    await expect(page.locator('#explore-search')).toBeFocused();
    await expect(hero).toHaveCount(0);
    await expect(searchPage.locator('[data-surprise-card]')).toBeVisible();

    const search = await searchBox(page);
    await search.fill('whale');
    await expect(searchPage.locator('[data-shelf-results]')).toBeVisible();
    await expect(searchPage.locator('[data-shelf-empty]')).toHaveCount(0);

    // Clearing words leaves only the yellow card; Back returns home and
    // clears the words.
    await searchPage
      .getByRole('button', { name: copy.explore.clearSearch })
      .click();
    await expect(searchPage.locator('[data-article-card]')).toHaveCount(0);
    await expect(searchPage.locator('[data-surprise-card]')).toBeVisible();
    await page.locator('[data-search-back]').click();
    await expect(hero).toBeVisible();
    await expect(searchPage).toHaveCount(0);
  });

  test('read stories keep full colour and show a Read stamp on every card', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const article = animals[0];
    const shelf = page.locator('[data-explore-shelf]');
    const card = shelf.locator(`[data-article-card="${article.id}"]`);
    const openButton = card.locator(`[data-article-open="${article.id}"]`);
    await expect(shelf.locator('[data-read-stamp]')).toHaveCount(0);

    // The kid taps I read it! in the story reader, then comes back.
    await openAllStories(page);
    await openButton.click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-read-it]').click();
    await expect(dialog.locator('[data-reader-read-it]')).toHaveAttribute(
      'data-story-read',
      'true',
    );
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-shelf-page]')).toBeVisible();

    const stamp = card.locator(`[data-read-stamp="${article.id}"]`);
    await expect(stamp).toBeVisible();
    await expect(stamp).toHaveText(copy.explore.readStamp);
    expect(copy.explore.readStamp).toBe('Read');
    await expect(stamp).toHaveCSS('font-size', '14px');

    // T-NEW5: yellow stamp top-left with dark ink, and a check mark.
    const stampStyles = await stamp.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        color: style.color,
        background: style.backgroundColor,
        radius: parseFloat(style.borderTopLeftRadius),
      };
    });
    expect(
      normalizeCssColor(stampStyles.background),
    ).toBe(normalizeCssColor(await computedToken(page, '--accent-gold')));
    expect(
      normalizeCssColor(stampStyles.color),
    ).toBe(normalizeCssColor(await computedToken(page, '--ink-on-gold')));
    expect(stampStyles.radius).toBeGreaterThan(100);
    expect(
      contrastRatio(stampStyles.color, stampStyles.background),
    ).toBeGreaterThanOrEqual(4.5);
    await expect(stamp.locator('svg')).toBeVisible();

    // Stamp sits on the top-left of the photo; the heart is top-right.
    const stampBox = await stamp.boundingBox();
    const photo = card.locator(`[data-article-photo="${article.id}"]`);
    const photoBox = await photo.boundingBox();
    const heartBox = await card
      .locator(`[data-favorite-toggle="${article.id}"]`)
      .boundingBox();
    expect(stampBox).not.toBeNull();
    expect(photoBox).not.toBeNull();
    expect(heartBox).not.toBeNull();
    expect(stampBox!.x).toBeGreaterThanOrEqual(photoBox!.x);
    expect(stampBox!.y).toBeGreaterThanOrEqual(photoBox!.y);
    expect(stampBox!.x + stampBox!.width / 2).toBeLessThan(
      photoBox!.x + photoBox!.width / 2,
    );
    expect(heartBox!.x + heartBox!.width / 2).toBeGreaterThan(
      photoBox!.x + photoBox!.width / 2,
    );
    expect(stampBox!.y).toBeLessThan(photoBox!.y + 30);
    expect(heartBox!.y).toBeLessThan(photoBox!.y + 30);
    expect(stampBox!.x + stampBox!.width).toBeLessThanOrEqual(heartBox!.x);
    expect(stampBox!.y + stampBox!.height).toBeLessThanOrEqual(
      photoBox!.y + photoBox!.height + 1,
    );

    // Full colour: no grey filter, fade or reorder.
    await expect(photo).toHaveCSS('opacity', '1');
    await expect(photo).toHaveCSS('filter', 'none');
    await expect(card).toHaveCSS('opacity', '1');
    await expect(card).toHaveCSS('filter', 'none');

    // Visible text stays in the button name; screen readers hear ", read".
    expect(await openButton.getAttribute('aria-label')).toBeNull();
    await expect(openButton).toHaveAccessibleName(
      new RegExp(
        `${escapeRegExp(article.title)}.*${escapeRegExp(
          article.hook,
        )}\\s*,\\s*read$`,
      ),
    );

    // Search results keep the same stamp on the read story.
    await shelf.locator('[data-shelf-back]').click();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await searchFor(page, article.title);
    await expect(card).toBeVisible();
    await expect(
      card.locator(`[data-read-stamp="${article.id}"]`),
    ).toBeVisible();
  });

  test('Picked for you cards show the Read stamp and keep their reason', async ({
    page,
  }) => {
    // A kid who has finished every story still gets picks, all stamped.
    const allIds = FULL_STORIES.map((article) => article.id);
    const celebrated = BADGE_RULES.map((rule) => rule.id);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, allIds);
    await page.addInitScript(
      ({ key, badgeIds }) => {
        if (window.localStorage.getItem(key)) return;
        window.localStorage.setItem(
          key,
          JSON.stringify({ earned: {}, celebrated: badgeIds }),
        );
      },
      { key: BADGES_KEY, badgeIds: celebrated },
    );
    await seedKidMode(page);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const picks = shelf.locator('[data-trail-card]');
    await expect(picks).toHaveCount(3);
    for (let index = 0; index < 3; index += 1) {
      const pick = picks.nth(index);
      const id = await pick.getAttribute('data-trail-card');
      expect(id).not.toBeNull();
      const stamp = pick.locator(`[data-read-stamp="${id}"]`);
      await expect(stamp).toBeVisible();
      await expect(stamp).toHaveText(copy.explore.readStamp);

      const button = pick.locator('[data-trail-open]');
      expect(await button.getAttribute('aria-label')).toBeNull();
      const reason = (
        await pick.locator('[data-trail-reason]').innerText()
      ).trim();
      expect(reason.length).toBeGreaterThan(0);
      await expect(button).toHaveAccessibleName(
        new RegExp(`${escapeRegExp(reason)}\\s*,\\s*read$`),
      );

      // Full colour photo and text, never greyed out.
      const photo = pick.locator(`[data-trail-photo="${id}"]`);
      await expect(photo).toHaveCSS('opacity', '1');
      await expect(photo).toHaveCSS('filter', 'none');
      await expect(pick).toHaveCSS('opacity', '1');
      await expect(pick).toHaveCSS('filter', 'none');
    }
  });

  for (const [width, height, textSize] of [
    [390, 844, 'regular'],
    [360, 740, 'xlarge'],
    [1024, 768, 'regular'],
    [1200, 640, 'xlarge'],
  ] as const) {
    test(`the end of each page scrolls clear of a badge card at ${width}x${height} with ${textSize} text`, async ({
      page,
    }) => {
      test.skip(
        test.info().project.name !== (width < 900 ? 'phone' : 'tablet'),
        'sets its own size, so once is enough',
      );
      await page.addInitScript((size) => {
        window.localStorage.setItem(
          'wonderbook.preferences.v1',
          JSON.stringify({
            readingLevel: 'explorer',
            textSize: size,
            setupComplete: true,
          }),
        );
        window.localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(['blue-whale']),
        );
      }, textSize);
      await page.setViewportSize({ width, height });
      await page.goto('/');
      const card = page.locator('[data-badge-celebration]');
      await expect(card).toBeVisible();
      await page.evaluate(() => document.fonts?.ready);

      for (const tab of ['sounds', 'top10', 'explore']) {
        await page.locator(`[data-tab="${tab}"]`).last().click();
        // The lowest button of the page, once it is scrolled to the end, ends
        // above the card.
        await expect
          .poll(() =>
            page.evaluate(() => {
              window.scrollTo(0, document.documentElement.scrollHeight);
              const side = document.querySelector<HTMLElement>(
                '[data-top10-side]',
              );
              if (side) side.scrollTop = side.scrollHeight;
              const top = document
                .querySelector('.badge-card')!
                .getBoundingClientRect().top;
              const ends = [...document.querySelectorAll('.content button')]
                .map((node) => node.getBoundingClientRect())
                .filter((box) => box.width > 0 && box.height > 0)
                .map((box) => box.bottom);
              return ends.length > 0 && Math.max(...ends) <= top;
            }),
          )
          .toBe(true);
      }

      // The extra room goes away with the last card.
      const gotIt = page.locator('[data-badge-dismiss]');
      await expect
        .poll(async () => {
          if (await gotIt.isVisible()) await gotIt.click();
          return card.count();
        })
        .toBe(0);
      await expect(page.locator('body')).toHaveCSS('padding-bottom', '0px');
    });
  }
});
