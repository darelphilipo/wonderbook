import { expect, test, type Page } from '@playwright/test';
import { STARTER_ARTICLES } from '../src/content/explore';
import { BADGES_KEY } from '../src/content/progress';
import { copy, seedKidMode } from './helpers';

const animals = STARTER_ARTICLES.filter(
  (article) => article.category === 'animals',
);
const space = STARTER_ARTICLES.filter(
  (article) => article.category === 'space',
);

const seededRead = [
  animals[0].id,
  animals[1].id,
  animals[2].id,
  space[0].id,
  space[1].id,
];
const seededStars = ['blue-whale', 'moon'];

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

test.describe('My Trophies (T-PROG2)', () => {
  test('header star button opens My Trophies with stats, shelves and badges', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');

    const trigger = page.locator('[data-trophies-trigger]');
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('data-star-count', '2');
    await expect(trigger).toHaveAttribute(
      'aria-label',
      copy.trophies.open.replace('{count}', '2'),
    );

    // The gold star button is a chunky 56px target beside sound and lock.
    const triggerBox = (await trigger.boundingBox())!;
    expect(triggerBox.width).toBeGreaterThanOrEqual(56);
    expect(triggerBox.height).toBeGreaterThanOrEqual(56);
    const lockBox = (await page.locator('[data-parents-trigger]').boundingBox())!;
    expect(Math.abs(lockBox.y - triggerBox.y)).toBeLessThan(4);
    expect(triggerBox.x + triggerBox.width).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );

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

    // Shelf progress bars read like `3 of 5 Animals stories`.
    const animalShelf = dialog.locator('[data-trophy-shelf="animals"]');
    await expect(animalShelf).toContainText(
      `3 of ${animals.length} Animals stories`,
    );
    const animalBar = animalShelf.getByRole('progressbar');
    await expect(animalBar).toHaveAttribute('aria-valuenow', '3');
    await expect(animalBar).toHaveAttribute(
      'aria-valuemax',
      String(animals.length),
    );
    const spaceShelf = dialog.locator('[data-trophy-shelf="space"]');
    await expect(spaceShelf).toContainText(
      `2 of ${space.length} Space stories`,
    );

    // Earned badges are glossy medallions with a date; not-yet badges are
    // soft outlines with a short hint and never a padlock.
    const earned = dialog.locator(
      '[data-trophy-badge="first-story"][data-earned="true"]',
    );
    await expect(earned).toBeVisible();
    await expect(earned).toContainText('Earned');
    const notYet = dialog.locator(
      '[data-trophy-badge="stories-50"][data-earned="false"]',
    );
    await expect(notYet).toBeVisible();
    await expect(notYet.locator('[data-trophy-left="stories-50"]')).toHaveText(
      '45 more stories to go',
    );
    await expect(dialog).not.toContainText('Lock');
    await expect(dialog).not.toContainText('—');
    await expect(dialog.locator('[data-trophy-earned-count]')).toContainText(
      'badges earned',
    );

    // Phone stacks the shelves above the badge grid; tablet puts the badge
    // grid to the right of the stats and shelf bars.
    const statsBox = (await dialog.locator('.trophies__stats').boundingBox())!;
    const gridBox = (await dialog.locator('.trophies__grid').boundingBox())!;
    if (testInfo.project.name === 'phone') {
      expect(gridBox.y).toBeGreaterThanOrEqual(statsBox.y + statsBox.height - 1);
    } else {
      expect(gridBox.x).toBeGreaterThanOrEqual(statsBox.x + statsBox.width - 1);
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

  test('All about me card opens Days Old and Back returns to My Trophies', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    await page.locator('[data-trophies-trigger]').click();
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();

    // All about me card sits at the top with a 56px Days Old button.
    const card = dialog.locator('[data-trophies-about]');
    await expect(card).toBeVisible();
    await expect(card).toContainText(copy.trophies.allAboutMe);
    const stats = dialog.locator('.trophies__stats');
    const cardBox = (await card.boundingBox())!;
    const statsBox = (await stats.boundingBox())!;
    expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(statsBox.y + 1);
    const daysButton = card.locator('[data-days-old-open]');
    await expect(daysButton).toHaveText(copy.daysOld.open);
    const daysBox = (await daysButton.boundingBox())!;
    expect(daysBox.height).toBeGreaterThanOrEqual(56);

    await daysButton.click();
    const days = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(days).toBeVisible();

    // One Back closes Days Old only and leaves My Trophies open.
    await page.goBack();
    await expect(days).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(card).toBeVisible();

    // The in-view Back button also closes Days Old back to the trophies.
    await daysButton.click();
    await expect(days).toBeVisible();
    await days.locator('[data-days-old-back]').click();
    await expect(days).toBeHidden();
    await expect(dialog).toBeVisible();

    await page.goBack();
    await expect(dialog).toBeHidden();
  });

  test('header star count refreshes when a new quiz star is saved', async ({
    page,
  }) => {
    await seedKidMode(page);
    await seedTrophies(page);
    await page.goto('/');

    const trigger = page.locator('[data-trophies-trigger]');
    await expect(trigger).toHaveAttribute('data-star-count', '2');

    await page.evaluate(() => {
      localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({ version: 1, stars: ['blue-whale', 'moon', 'bees'] }),
      );
    });

    await trigger.click();
    const dialog = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-trophy-stat="stars"]')).toContainText(
      '3',
    );
    await expect(trigger).toHaveAttribute('data-star-count', '3');
    await expect(trigger).toHaveAttribute(
      'aria-label',
      copy.trophies.open.replace('{count}', '3'),
    );

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trigger).toHaveAttribute('data-star-count', '3');
  });

  test('a brand new explorer sees zero stats and soft badge outlines', async ({
    page,
  }) => {
    await seedKidMode(page);
    await page.goto('/');

    const trigger = page.locator('[data-trophies-trigger]');
    await expect(trigger).toHaveAttribute('data-star-count', '0');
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
    await expect(dialog.locator('[data-trophy-shelf="animals"]')).toContainText(
      `0 of ${animals.length} Animals stories`,
    );
    // No Dinosaur badge until that shelf ships.
    await expect(
      dialog.locator('[data-trophy-badge="dinosaurs-expert"]'),
    ).toHaveCount(0);

    await page.goBack();
    await expect(dialog).toBeHidden();
  });
});
