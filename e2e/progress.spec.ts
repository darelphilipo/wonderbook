import { expect, test } from '@playwright/test';
import { STARTER_ARTICLES, markStoryRead } from '../src/content/explore';
import {
  BADGES_KEY,
  BADGE_RULES,
  WELCOME_KEY,
  buildStarChart,
  calculateProgress,
  evaluateBadges,
  nextBadge,
  uncelebratedBadges,
  welcomeForDay,
  type ProgressReport,
  type ProgressSnapshot,
} from '../src/content/progress';
import { contrastRatio, copy, seedKidMode } from './helpers';

const EMPTY: ProgressSnapshot = {
  readIds: [],
  starIds: [],
  factCards: 0,
  drawings: 0,
  readingDays: [],
};

const animals = STARTER_ARTICLES.filter(
  (article) => article.category === 'animals',
);
const space = STARTER_ARTICLES.filter(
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
      starIds: ['blue-whale', 'moon', 'moon', ''],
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

  test('builds the star chart from quiz stars and unlocks the Wonder Star', () => {
    const partial = buildStarChart(['blue-whale', 'moon', 'blue-whale', '']);
    expect(partial.constellations).toHaveLength(4);
    const animalsChart = partial.constellations.find(
      (constellation) => constellation.shelf === 'animals',
    );
    expect(animalsChart?.lit).toBe(1);
    expect(animalsChart?.total).toBe(animals.length);
    // Unknown story ids stay out of the chart, so `moon` lights nothing.
    expect(
      partial.constellations.find(
        (constellation) => constellation.shelf === 'space',
      )?.lit,
    ).toBe(0);
    expect(
      partial.constellations.find(
        (constellation) => constellation.shelf === 'dinosaurs',
      )?.total,
    ).toBe(0);
    expect(partial.totalStars).toBe(STARTER_ARTICLES.length);
    expect(partial.litStars).toBe(1);
    expect(partial.wonderStarUnlocked).toBe(false);

    const allIds = STARTER_ARTICLES.map((article) => article.id);
    const complete = buildStarChart(allIds);
    expect(complete.litStars).toBe(STARTER_ARTICLES.length);
    expect(complete.wonderStarUnlocked).toBe(true);
  });

  test('next badge gives a short kid line and skips empty shelves', () => {
    const first = nextBadge(evaluateBadges(calculateProgress(EMPTY)));
    expect(first?.id).toBe('first-story');
    expect(first?.message).toBe('1 more story to go');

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
    expect(next?.message).toBe('3 more stories to go');

    const dino = evaluateBadges(near).find(
      (badge) => badge.id === 'dinosaurs-expert',
    );
    expect(dino?.goal).toBe(0);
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
    const stars = ['blue-whale', 'moon'];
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
          JSON.stringify({ version: 1, stars: seed.stars }),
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
      { readIds, stars, cards, profiles },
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

  test('every story ends with an I read it! button on phone and tablet', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const article = animals[0];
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

    // The button is a full-width 56px gold primary control with a green check.
    const buttonBox = await button.boundingBox();
    const columnBox = await dialog.locator('.story-column').boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(columnBox).not.toBeNull();
    expect(buttonBox!.height).toBeGreaterThanOrEqual(56);
    expect(buttonBox!.width).toBeGreaterThanOrEqual(columnBox!.width - 2);
    const buttonStyle = await button.evaluate((node) => {
      const icon = node.querySelector('svg') as SVGElement;
      return {
        background: getComputedStyle(node).backgroundImage,
        iconColor: getComputedStyle(icon).color,
        iconWidth: icon.getBoundingClientRect().width,
      };
    });
    expect(buttonStyle.background).toContain('linear-gradient');
    expect(buttonStyle.iconWidth).toBeGreaterThanOrEqual(20);

    // The button sits after the Quick Quiz and just above Keep exploring.
    const quiz = dialog.locator('[data-reader-quiz]');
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
    await expect(done).toHaveText(copy.explore.readItDone);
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

    // Android Back still closes the story after scrolling to the button.
    await page.goBack();
    await expect(dialog).toBeHidden();

    // The badge stays done after a reload and there is no button to undo it.
    await page.reload();
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const again = page.getByRole('dialog', { name: article.title });
    await expect(again).toBeVisible();
    const againReadIt = again.locator('[data-reader-read-it]');
    await againReadIt.scrollIntoViewIfNeeded();
    await expect(againReadIt).toHaveAttribute('data-story-read', 'true');
    await expect(againReadIt.locator('[data-read-it]')).toHaveCount(0);
    await expect(againReadIt.locator('[data-read-it-done]')).toHaveText(
      copy.explore.readItDone,
    );
    await page.goBack();
    await expect(again).toBeHidden();
  });

  test('Explore shelf buttons show read progress on phone and tablet', async ({
    page,
  }) => {
    const space = STARTER_ARTICLES.filter(
      (article) => article.category === 'space',
    );
    const history = STARTER_ARTICLES.filter(
      (article) => article.category === 'history',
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
      `3 of ${STARTER_ARTICLES.length}`,
    );
    await expect(progress('animals')).toHaveText(`2 of ${animals.length}`);
    await expect(progress('space')).toHaveText(`1 of ${space.length}`);
    await expect(progress('history')).toHaveText(`${history.length} stories`);

    // The stacked label and `2 of 6` pill fit inside every tile on a 390px
    // phone and a 1024px tablet, and the tile stays a compact 56px target.
    for (const category of ['all', 'animals', 'space', 'history']) {
      const tile = shelf.locator(`.shelf-cat[data-category="${category}"]`);
      const fit = await tile.evaluate((node) => {
        const label = node.querySelector('.shelf-cat__label') as HTMLElement;
        const pill = node.querySelector('.shelf-cat__count') as HTMLElement;
        const tileBox = node.getBoundingClientRect();
        const pillBox = pill.getBoundingClientRect();
        return {
          labelClipped: label.scrollWidth > label.clientWidth + 1,
          pillInside:
            pillBox.left >= tileBox.left - 0.5 &&
            pillBox.right <= tileBox.right + 0.5,
          tileHeight: tileBox.height,
        };
      });
      expect(fit.labelClipped, `${category} label fits`).toBe(false);
      expect(fit.pillInside, `${category} progress fits`).toBe(true);
      expect(fit.tileHeight, `${category} tile height`).toBeLessThanOrEqual(60);
    }

    // Finishing a new Animals story raises its shelf count, and Android Back
    // returns to Explore one level at a time.
    const fresh = animals[2];
    await page.locator(`[data-article-open="${fresh.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: fresh.title });
    await expect(dialog).toBeVisible();
    await expect(progress('animals')).toHaveText(`2 of ${animals.length}`);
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
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(progress('animals')).toHaveText(`3 of ${animals.length}`);
    await expect(progress('all')).toHaveText(
      `4 of ${STARTER_ARTICLES.length}`,
    );

    expect(copy.explore.shelfReadProgress).toBe('{current} of {total}');
    expect(copy.explore.shelfReadProgress).not.toContain('—');
  });

  test('open, close or wait 20s is not read, while tapping I read it! is', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.clock.install();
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
    await page.locator(`[data-article-open="${article.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();
    const readIt = dialog.locator('[data-reader-read-it]');
    await expect(readIt).toHaveAttribute('data-story-read', 'false');
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(progress('animals')).toHaveText(`${animals.length} stories`);
    expect(await storedRead()).toEqual([]);

    // Open again, wait 20 seconds and scroll to the button: still not read
    // until the kid taps it.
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

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(progress('animals')).toHaveText(`1 of ${animals.length}`);

    // The badge stays done for that story after a reload.
    await page.reload();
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
    // Pure check: finishing all stories keeps every id and never resets.
    const allIds = STARTER_ARTICLES.map((article) => article.id);
    let running: string[] = [];
    for (const id of allIds) running = markStoryRead(running, id);
    expect(running).toEqual(allIds);
    expect(markStoryRead(running, allIds[0])).toEqual(allIds);

    // UI check: finish the last unread story with a quiz answer.
    const last = STARTER_ARTICLES[STARTER_ARTICLES.length - 1];
    const seeded = allIds.filter((id) => id !== last.id);
    await page.addInitScript((ids) => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem('wonderbook.read.v1', JSON.stringify(ids));
    }, seeded);
    await seedKidMode(page);
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(`11 of ${STARTER_ARTICLES.length}`);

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
      .toBe(STARTER_ARTICLES.length);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(
      `${STARTER_ARTICLES.length} of ${STARTER_ARTICLES.length}`,
    );

    // Reopening an already-read story shows the calm badge with no way back.
    const again = STARTER_ARTICLES[0];
    await page.locator(`[data-article-open="${again.id}"]`).click();
    const againDialog = page.getByRole('dialog', { name: again.title });
    await expect(againDialog).toBeVisible();
    await expect(againDialog.locator('[data-read-it]')).toHaveCount(0);
    await expect(againDialog.locator('[data-read-it-done]')).toBeVisible();
    await page.goBack();
    await expect(againDialog).toBeHidden();
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(
      `${STARTER_ARTICLES.length} of ${STARTER_ARTICLES.length}`,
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
          ).__badgePlays.filter((src) => src.includes('/media/sfx/celebration.mp3'))
            .length,
      );
    await expect.poll(celebrationPlays).toBeGreaterThanOrEqual(1);

    // The badge is recorded as celebrated, and one tap shows the next queued
    // badge with its own praise line and earcon.
    await expect
      .poll(() =>
        page.evaluate((key) => {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw).celebrated : null;
        }, BADGES_KEY),
      )
      .toContain('first-story');
    await dismiss.click();
    await expect(first).toHaveCount(0);
    const second = page.locator('[data-badge-celebration="stories-5"]');
    await expect(second).toBeVisible();
    await expect(second.locator('[data-badge-praise]')).toHaveText(
      copy.progress.badges['stories-5'].praise,
    );
    await expect.poll(celebrationPlays).toBeGreaterThanOrEqual(2);

    await second.locator('[data-badge-dismiss]').click();
    await expect(page.locator('[data-badge-celebration]')).toHaveCount(0);

    // Each badge stays celebrated after a cold reload, and earned dates remain.
    await page.reload();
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
        page.evaluate((key) => {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw).celebrated : null;
        }, BADGES_KEY),
      )
      .toContain('first-story');

    // A story still opens above the non-blocking card, and Back closes only
    // the story first.
    const fresh = animals[1];
    await page.locator(`[data-article-open="${fresh.id}"]`).click();
    const dialog = page.getByRole('dialog', { name: fresh.title });
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(card).toBeVisible();

    // Back dismisses the card and keeps the kid on Explore with no exit request.
    await page.goBack();
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-exit-requested',
      'true',
    );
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
      const badge = copy.progress.badges[rule.id];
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

  test('welcome day helper marks first open, returning day and seen today', () => {
    expect(welcomeForDay('', '2026-12-17')).toBe('first');
    expect(welcomeForDay('2026-12-16', '2026-12-17')).toBe('show');
    expect(welcomeForDay('2026-12-17', '2026-12-17')).toBe('seen');
    expect(copy.explore.welcome.title).not.toContain('—');
    expect(copy.explore.welcome.storiesRead).not.toContain('—');
    expect(copy.explore.welcome.title.length).toBeLessThanOrEqual(20);
  });

  test('Welcome Back card shows once a day, dismisses and stays gone on phone and tablet', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const dates = await page.evaluate(() => {
      const pad = (value: number) => String(value).padStart(2, '0');
      const key = (date: Date) =>
        `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
          date.getDate(),
        )}`;
      const now = new Date();
      const yesterday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - 1,
      );
      return { today: key(now), yesterday: key(yesterday) };
    });

    const readIds = [animals[0].id, animals[1].id];
    await page.evaluate(
      (seed) => {
        localStorage.setItem(
          'wonderbook.read.v1',
          JSON.stringify(seed.readIds),
        );
        localStorage.removeItem('wonderbook.stars.v1');
        localStorage.setItem(
          'wonderbook.badges.v1',
          JSON.stringify({
            version: 1,
            earned: { 'first-story': '2026-01-01' },
            celebrated: ['first-story'],
          }),
        );
        localStorage.setItem(
          seed.welcomeKey,
          JSON.stringify({ version: 1, seenDay: seed.yesterday }),
        );
      },
      { readIds, yesterday: dates.yesterday, welcomeKey: WELCOME_KEY },
    );
    await page.reload();

    const card = page.locator('[data-shelf-welcome]');
    await expect(card).toBeVisible();
    await expect(card.getByText(copy.explore.welcome.title)).toBeVisible();
    await expect(card.locator('[data-welcome-stories]')).toHaveText(
      '2 stories read.',
    );

    const expectedNext = nextBadge(
      evaluateBadges(
        calculateProgress({
          readIds,
          starIds: [],
          factCards: 0,
          drawings: 0,
          readingDays: [],
        }),
      ),
    );
    await expect(card.locator('[data-welcome-next]')).toHaveText(
      expectedNext!.message,
    );

    // The card sits at the top, inside the viewport, above the search bar.
    const cardBox = await card.boundingBox();
    const searchBox = await page.locator('.shelf__search').boundingBox();
    expect(cardBox).not.toBeNull();
    expect(searchBox).not.toBeNull();
    expect(cardBox!.y).toBeLessThan(searchBox!.y);
    expect(cardBox!.x).toBeGreaterThanOrEqual(0);
    expect(cardBox!.x + cardBox!.width).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );

    const dismiss = card.locator('[data-welcome-dismiss]');
    const dismissBox = await dismiss.boundingBox();
    expect(dismissBox!.width).toBeGreaterThanOrEqual(56);
    expect(dismissBox!.height).toBeGreaterThanOrEqual(56);

    await dismiss.click();
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // Same local day: no card again after a reload.
    await page.reload();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-shelf-welcome]')).toHaveCount(0);
  });

  test('Welcome Back card stays hidden on a first ever open or with no stories', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    // Brand-new device: the first open saves today without showing a card.
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-shelf-welcome]')).toHaveCount(0);
    const firstSeen = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as { seenDay?: string }).seenDay : '';
    }, WELCOME_KEY);
    expect(firstSeen).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Returning kid with zero stories read sees no welcome card either.
    await page.evaluate((key) => {
      localStorage.setItem(
        key,
        JSON.stringify({ version: 1, seenDay: '2020-01-01' }),
      );
      localStorage.removeItem('wonderbook.read.v1');
    }, WELCOME_KEY);
    await page.reload();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-shelf-welcome]')).toHaveCount(0);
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
    await openButton.click();
    const dialog = page.getByRole('dialog', { name: article.title });
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-read-it]').click();
    await expect(dialog.locator('[data-reader-read-it]')).toHaveAttribute(
      'data-story-read',
      'true',
    );
    await page.goBack();
    await expect(dialog).toBeHidden();

    const stamp = card.locator(`[data-read-stamp="${article.id}"]`);
    await expect(stamp).toBeVisible();
    await expect(stamp).toHaveText(copy.explore.readStamp);
    expect(copy.explore.readStamp).toBe('Read');
    await expect(stamp).toHaveCSS('font-size', '14px');

    // Green stamp with AA contrast for its light text.
    const stampStyles = await stamp.evaluate((node) => {
      const style = getComputedStyle(node);
      return { color: style.color, background: style.backgroundColor };
    });
    expect(
      contrastRatio(stampStyles.color, stampStyles.background),
    ).toBeGreaterThanOrEqual(4.5);

    // Stamp sits on the bottom-left of the photo; the heart stays top-right.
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
    expect(stampBox!.x + stampBox!.width / 2).toBeLessThan(
      photoBox!.x + photoBox!.width / 2,
    );
    expect(stampBox!.y + stampBox!.height).toBeLessThanOrEqual(
      photoBox!.y + photoBox!.height + 1,
    );
    expect(heartBox!.y + heartBox!.height / 2).toBeLessThan(stampBox!.y);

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
    await shelf.getByRole('searchbox').fill(article.title);
    await expect(card).toBeVisible();
    await expect(
      card.locator(`[data-read-stamp="${article.id}"]`),
    ).toBeVisible();
  });

  test('Picked for you cards show the Read stamp and keep their reason', async ({
    page,
  }) => {
    // A kid who has finished every story still gets picks, all stamped.
    const allIds = STARTER_ARTICLES.map((article) => article.id);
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
});
