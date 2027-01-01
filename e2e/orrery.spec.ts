import { expect, test, type Page } from '@playwright/test';
import {
  ORRERY_PLANETS,
  RING_WIDTH,
  nearestPlanet,
  orbitPosition,
  planetReach,
} from '../src/content/orrery';
import {
  computedToken,
  copy,
  normalizeCssColor,
  relativeLuminance,
  seedKidMode,
  SETUP_KEY,
  pickShelf,
} from './helpers';

/** Pretend the page already loaded itself again, so the message shows. */
async function skipReload(page: Page): Promise<void> {
  await page.addInitScript(() =>
    window.sessionStorage.setItem('wonderbook.partReload', String(Date.now())),
  );
}

const ORRERY_REQUEST_RE = /Orrery|orrery\.ts|media\/planets\//;

async function openOrrery(page: Page): Promise<void> {
  await pickShelf(page, 'space');
  const entry = page.locator('[data-orrery-entry]');
  await expect(entry).toBeVisible();
  await page.locator('[data-orrery-open]').click();
  await expect(page.locator('[data-orrery]')).toBeVisible();
}

async function centerDistance(
  page: Page,
  stageSelector: string,
  itemSelector: string,
): Promise<number> {
  return page.locator(itemSelector).evaluate((node, stageSel) => {
    const stage = document.querySelector(stageSel);
    if (!stage) return 9999;
    const s = stage.getBoundingClientRect();
    const b = node.getBoundingClientRect();
    return Math.max(
      Math.abs(s.x + s.width / 2 - (b.x + b.width / 2)),
      Math.abs(s.y + s.height / 2 - (b.y + b.height / 2)),
    );
  }, stageSelector);
}

async function expectStillSun(page: Page): Promise<void> {
  for (const part of ['[data-orrery-planet="sun"]', '.orrery__orbits']) {
    expect(
      await centerDistance(page, '[data-orrery-stage]', part),
    ).toBeLessThan(1.5);
  }
}

test.describe('Solar System Orrery', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('Space shelf opens the lazy orrery with moving planets, speeds, pause and hidden-tab pause', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const requested: string[] = [];
    page.on('request', (request) => requested.push(request.url()));

    await page.goto('/');
    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    await expect(page.locator('[data-orrery-entry]')).toHaveCount(0);
    expect(requested.filter((url) => ORRERY_REQUEST_RE.test(url))).toEqual([]);

    await pickShelf(page, 'space');
    const entry = page.locator('[data-orrery-entry]');
    await expect(entry).toBeVisible();
    await expect(entry.locator('.orrery-entry__title')).toHaveText(
      copy.orrery.title,
    );
    await expect(entry.locator('.orrery-entry__line')).toHaveText(
      copy.orrery.entryLine,
    );

    // The count still sits directly above the story grid, with the doorway
    // above the count.
    const order = await page.evaluate(() => {
      const results = document.querySelector('[data-shelf-results]');
      const grid = document.querySelector('.shelf__grid');
      const doorway = document.querySelector('[data-orrery-entry]');
      return {
        nextIsGrid: results?.nextElementSibling === grid,
        doorwayBeforeCount:
          !!doorway &&
          !!results &&
          Boolean(
            doorway.compareDocumentPosition(results) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ),
      };
    });
    expect(order).toEqual({ nextIsGrid: true, doorwayBeforeCount: true });

    const openButton = page.locator('[data-orrery-open]');
    const openBox = (await openButton.boundingBox())!;
    expect(openBox.width).toBeGreaterThanOrEqual(56);
    expect(openBox.height).toBeGreaterThanOrEqual(56);

    // Only the Space shelf page shows the doorway; Explore home never does.
    await pickShelf(page, 'animals');
    await expect(page.locator('[data-orrery-entry]')).toHaveCount(0);
    await page.locator('[data-shelf-back]').click();
    await expect(page.locator('[data-shelf-page]')).toHaveCount(0);
    await expect(page.locator('[data-orrery-entry]')).toHaveCount(0);
    await page.locator('.shelf-cat[data-category="space"]').click();
    await expect(entry).toBeVisible();

    // The lazy chunk is not requested until the kid opens the orrery.
    expect(requested.filter((url) => ORRERY_REQUEST_RE.test(url))).toEqual([]);
    await openButton.click();
    await expect(page.locator('[data-orrery]')).toBeVisible();
    await expect
      .poll(
        () => requested.filter((url) => ORRERY_REQUEST_RE.test(url)).length,
      )
      .toBeGreaterThan(0);

    const stage = page.locator('[data-orrery-stage]');
    const stageBox = (await stage.boundingBox())!;
    expect(stageBox.width).toBeGreaterThan(280);
    expect(Math.abs(stageBox.width - stageBox.height)).toBeLessThan(2);

    const planets = page.locator('[data-orrery-planet]');
    await expect(planets).toHaveCount(ORRERY_PLANETS.length);
    for (const planet of ORRERY_PLANETS) {
      const button = page.locator(`[data-orrery-planet="${planet.id}"]`);
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute(
        'aria-label',
        copy.orrery.planetAria.replace('{name}', planet.name),
      );
      const box = (await button.boundingBox())!;
      // A moving button measures 55.99998 at some places.
      expect(box.width).toBeGreaterThan(55.99);
      expect(box.height).toBeGreaterThan(55.99);
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      expect(cx).toBeGreaterThan(stageBox.x);
      expect(cx).toBeLessThan(stageBox.x + stageBox.width);
      expect(cy).toBeGreaterThan(stageBox.y);
      expect(cy).toBeLessThan(stageBox.y + stageBox.height);
    }

    // Dwarf planets are small dots past Neptune, still with 56px tap circles.
    const dwarfInfo = await page.evaluate(() => {
      const stageEl = document.querySelector<HTMLElement>(
        '[data-orrery-stage]',
      )!;
      const s = stageEl.getBoundingClientRect();
      const info = (id: string) => {
        const button = document.querySelector<HTMLElement>(
          `[data-orrery-planet="${id}"]`,
        )!;
        const b = button.getBoundingClientRect();
        const body = button.querySelector<HTMLElement>('.orrery__body')!;
        return {
          radius: Math.hypot(
            b.x + b.width / 2 - (s.x + s.width / 2),
            b.y + b.height / 2 - (s.y + s.height / 2),
          ),
          bodySize: body.getBoundingClientRect().width,
          kind: button.dataset.kind,
        };
      };
      return {
        neptune: info('neptune'),
        pluto: info('pluto'),
        eris: info('eris'),
      };
    });
    expect(dwarfInfo.pluto.kind).toBe('dwarf');
    expect(dwarfInfo.eris.kind).toBe('dwarf');
    expect(dwarfInfo.pluto.radius).toBeGreaterThan(dwarfInfo.neptune.radius);
    expect(dwarfInfo.eris.radius).toBeGreaterThan(dwarfInfo.pluto.radius);
    expect(dwarfInfo.pluto.bodySize).toBeLessThan(22);
    expect(dwarfInfo.eris.bodySize).toBeLessThan(22);

    const playButton = page.locator('[data-orrery-play]');
    const playBox = (await playButton.boundingBox())!;
    expect(playBox.width).toBeGreaterThanOrEqual(56);
    expect(playBox.height).toBeGreaterThanOrEqual(56);
    await expect(playButton).toContainText(copy.orrery.pause);
    await expect(stage).toHaveAttribute('data-orrery-playing', 'true');

    const speeds = page.locator('[data-speed-step]');
    await expect(speeds).toHaveCount(3);
    for (const step of [1, 2, 3]) {
      const button = page.locator(`[data-speed-step="${step}"]`);
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(56);
      expect(box.height).toBeGreaterThanOrEqual(56);
      await expect(button).toHaveAttribute(
        'aria-label',
        copy.orrery.speedAria.replace('{step}', String(step)),
      );
      await expect(button).toHaveAttribute(
        'aria-pressed',
        step === 1 ? 'true' : 'false',
      );
    }
    const activeLook = await page
      .locator('[data-speed-step="1"]')
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.backgroundColor, style.borderTopColor];
      });
    const idleLook = await page
      .locator('[data-speed-step="2"]')
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.backgroundColor, style.borderTopColor];
      });
    expect(activeLook).not.toEqual(idleLook);

    // Orbits move on their own.
    const earth = page.locator('[data-orrery-planet="earth"]');
    const earthStart = (await earth.boundingBox())!;
    await expect
      .poll(async () => {
        const box = (await earth.boundingBox())!;
        return Math.hypot(box.x - earthStart.x, box.y - earthStart.y);
      })
      .toBeGreaterThan(4);

    const measureRate = async (step: number): Promise<number> => {
      await page.locator(`[data-speed-step="${step}"]`).click();
      await expect(
        page.locator(`[data-speed-step="${step}"]`),
      ).toHaveAttribute('aria-pressed', 'true');
      await expect(stage).toHaveAttribute('data-orrery-speed', String(step));
      return page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const el = document.querySelector<HTMLElement>(
              '[data-orrery-stage]',
            )!;
            const started = performance.now();
            const startElapsed = Number(el.dataset.orreryElapsed ?? '0');
            const tick = () => {
              const now = performance.now();
              if (now - started >= 320) {
                const endElapsed = Number(el.dataset.orreryElapsed ?? '0');
                resolve((endElapsed - startElapsed) / ((now - started) / 1000));
              } else {
                requestAnimationFrame(tick);
              }
            };
            requestAnimationFrame(tick);
          }),
      );
    };
    const rateOne = await measureRate(1);
    const rateThree = await measureRate(3);
    expect(rateOne).toBeGreaterThan(0.55);
    expect(rateOne).toBeLessThan(1.6);
    expect(rateThree / rateOne).toBeGreaterThan(2.1);

    // Pause stops the orbits and shows the Play label.
    await playButton.click();
    await expect(playButton).toContainText(copy.orrery.play);
    await expect(playButton).toHaveAttribute('aria-pressed', 'false');
    await expect(stage).toHaveAttribute('data-orrery-playing', 'false');
    const pausedAt = Number(await stage.getAttribute('data-orrery-elapsed'));
    await page.waitForTimeout(260);
    expect(
      Math.abs(
        Number(await stage.getAttribute('data-orrery-elapsed')) - pausedAt,
      ),
    ).toBeLessThan(0.001);

    // Play starts the orbits again.
    await playButton.click();
    await expect(playButton).toContainText(copy.orrery.pause);
    await expect
      .poll(
        async () =>
          Number(await stage.getAttribute('data-orrery-elapsed')) - pausedAt,
      )
      .toBeGreaterThan(0.1);

    // A hidden tab pauses the orrery.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => true,
      });
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(stage).toHaveAttribute('data-orrery-playing', 'false');
    await expect(playButton).toContainText(copy.orrery.play);
    const hiddenAt = Number(await stage.getAttribute('data-orrery-elapsed'));
    await page.waitForTimeout(260);
    expect(
      Math.abs(
        Number(await stage.getAttribute('data-orrery-elapsed')) - hiddenAt,
      ),
    ).toBeLessThan(0.001);

    // Coming back stays paused until the kid taps Play.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => false,
      });
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(180);
    expect(
      Math.abs(
        Number(await stage.getAttribute('data-orrery-elapsed')) - hiddenAt,
      ),
    ).toBeLessThan(0.001);
    await playButton.click();
    await expect(stage).toHaveAttribute('data-orrery-playing', 'true');
    await expect
      .poll(
        async () =>
          Number(await stage.getAttribute('data-orrery-elapsed')) - hiddenAt,
      )
      .toBeGreaterThan(0.08);

    await page.locator('[data-orrery-back]').click();
    await expect(page.locator('[data-orrery]')).toHaveCount(0);
    await expect(entry).toBeVisible();
  });

  test('reduced motion starts paused and keeps the orrery still until Play', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await openOrrery(page);
    const stage = page.locator('[data-orrery-stage]');
    const playButton = page.locator('[data-orrery-play]');
    await expect(stage).toHaveAttribute('data-orrery-playing', 'false');
    await expect(playButton).toContainText(copy.orrery.play);
    await expect(stage).toHaveAttribute('data-orrery-elapsed', '0.000');
    await page.waitForTimeout(220);
    await expect(stage).toHaveAttribute('data-orrery-elapsed', '0.000');

    await playButton.click();
    await expect(stage).toHaveAttribute('data-orrery-playing', 'true');
    await expect(playButton).toContainText(copy.orrery.pause);
    await expect
      .poll(async () =>
        Number(await stage.getAttribute('data-orrery-elapsed')),
      )
      .toBeGreaterThan(0.12);

    const sun = await centerDistance(
      page,
      '[data-orrery-stage]',
      '[data-orrery-planet="sun"]',
    );
    expect(sun).toBeLessThan(3);
  });

  test('every planet opens its photo, three stats and story; UI Back closes the card then the orrery', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await openOrrery(page);
    const stage = page.locator('[data-orrery-stage]');

    for (const planet of ORRERY_PLANETS) {
      const button = page.locator(`[data-orrery-planet="${planet.id}"]`);
      await button.click();
      const card = page.locator(`[data-orrery-card="${planet.id}"]`);
      await expect(card).toBeVisible();
      await expect(card.locator('#orrery-planet-title')).toHaveText(
        planet.name,
      );
      await expect(card.locator(`[data-orrery-kind]`)).toContainText(
        planet.kind === 'star'
          ? copy.orrery.star
          : planet.kind === 'dwarf'
            ? copy.orrery.dwarf
            : copy.orrery.planet,
      );

      const photo = card.locator(`[data-orrery-photo="${planet.id}"]`);
      await expect(photo).toBeVisible();
      await expect(photo).toHaveAttribute('alt', planet.photoAlt);
      expect(await photo.getAttribute('src')).toContain(planet.photo);
      await expect
        .poll(() =>
          photo.evaluate((img) => (img as HTMLImageElement).naturalWidth),
        )
        .toBeGreaterThan(0);

      const look = await card.evaluate((node) => {
        const head = node.querySelector<HTMLElement>('.reader__head')!;
        const hero = node.querySelector<HTMLElement>('.reader__hero')!;
        const photoNode = node.querySelector<HTMLElement>('.reader__photo')!;
        const title = node.querySelector<HTMLElement>('.reader__title')!;
        const sheet = node.querySelector<HTMLElement>('.reader__sheet')!;
        const headRect = head.getBoundingClientRect();
        const heroRect = hero.getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          headBg: getComputedStyle(head).backgroundColor,
          titleColor: getComputedStyle(title).color,
          sheetBg: getComputedStyle(sheet).backgroundColor,
          headWidth: headRect.width,
          headLeft: headRect.left,
          heroWidth: heroRect.width,
          heroLeft: heroRect.left,
          photoWidth: photoNode.getBoundingClientRect().width,
        };
      });
      expect(look.overflow).toBeLessThanOrEqual(1);
      expect(normalizeCssColor(look.headBg)).toBe(
        normalizeCssColor(await computedToken(page, '--jewel-notebook-dark')),
      );
      expect(normalizeCssColor(look.titleColor)).toBe(
        normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
      );
      expect(normalizeCssColor(look.sheetBg)).toBe(
        normalizeCssColor(await computedToken(page, '--surface-card')),
      );
      expect(Math.abs(look.heroWidth - look.headWidth)).toBeLessThanOrEqual(1);
      expect(Math.abs(look.heroLeft - look.headLeft)).toBeLessThanOrEqual(1);
      expect(Math.abs(look.photoWidth - look.headWidth)).toBeLessThanOrEqual(1);

      await expect(card.locator('[data-orrery-stat]')).toHaveCount(3);
      await expect(card.locator('[data-orrery-stat="size"]')).toContainText(
        planet.stats.size,
      );
      await expect(card.locator('[data-orrery-stat="day"]')).toContainText(
        planet.stats.day,
      );
      await expect(card.locator('[data-orrery-stat="year"]')).toContainText(
        planet.stats.year,
      );

      const paragraphs = card.locator('[data-orrery-story] p');
      await expect(paragraphs).toHaveCount(planet.story.length);
      for (let index = 0; index < planet.story.length; index += 1) {
        await expect(paragraphs.nth(index)).toHaveText(planet.story[index]);
      }
      const credit = card.locator('[data-orrery-credit]');
      await expect(credit).toContainText(planet.photoAuthor);
      await expect(credit).toContainText(planet.photoLicense);

      await page.locator('[data-orrery-card-back]').click();
      await expect(card).toHaveCount(0);
      await expect(page.locator('[data-orrery]')).toBeVisible();
      await expect(stage).toHaveAttribute('data-orrery-focused', planet.id);
      // The Sun and its rings stay put; only the planets ever move.
      await expectStillSun(page);
    }

    await page.locator('[data-orrery-back]').click();
    await expect(page.locator('[data-orrery]')).toHaveCount(0);
    await expect(page.locator('[data-orrery-entry]')).toBeVisible();
  });

  test('planets can never touch each other, whatever the time', () => {
    for (let i = 1; i < ORRERY_PLANETS.length; i += 1) {
      const inner = ORRERY_PLANETS[i - 1];
      const outer = ORRERY_PLANETS[i];
      expect(
        outer.orbit - inner.orbit,
        `${inner.id} and ${outer.id}`,
      ).toBeGreaterThan(planetReach(inner) + planetReach(outer));
    }
    const last = ORRERY_PLANETS[ORRERY_PLANETS.length - 1];
    expect(last.orbit + planetReach(last)).toBeLessThanOrEqual(1);
  });

  for (const [width, height] of [
    [360, 740],
    [390, 844],
    [1200, 640],
    [950, 1500],
  ]) {
    test(`planets are drawn clear of each other and on their orbits at ${width}x${height}`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'phone', 'sets its own size');
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await openOrrery(page);
      const drawn = await page.locator('[data-orrery-stage]').evaluate((stage) => {
        const s = stage.getBoundingClientRect();
        return {
          half: s.width / 2,
          planets: [
            ...stage.querySelectorAll<HTMLElement>('[data-orrery-planet]'),
          ].map((node) => {
            const b = node.querySelector('.orrery__body')!.getBoundingClientRect();
            const ring = node.querySelector<HTMLElement>('.orrery__ring');
            return {
              id: node.dataset.orreryPlanet!,
              x: b.x + b.width / 2 - s.x - s.width / 2,
              y: b.y + b.height / 2 - s.y - s.height / 2,
              ball: b.width,
              reach: Math.max(b.width, ring?.offsetWidth ?? 0) / 2,
            };
          }),
        };
      });
      for (const [i, planet] of ORRERY_PLANETS.entries()) {
        const seen = drawn.planets[i];
        const place = orbitPosition(planet, 0, drawn.half * 2);
        expect(Math.hypot(seen.x - place.x, seen.y - place.y), planet.id).toBeLessThan(1.5);
        expect(seen.reach, planet.id).toBeLessThan(planetReach(planet) * drawn.half + 1);
        if (planet.ring) expect(seen.reach / (seen.ball / 2)).toBeCloseTo(RING_WIDTH, 1);
        for (const other of drawn.planets.slice(0, i)) {
          expect(
            Math.hypot(seen.x - other.x, seen.y - other.y),
            `${planet.id} and ${other.id}`,
          ).toBeGreaterThan(seen.reach + other.reach);
        }
      }
    });
  }

  test('planet maps have a full address, so the built app finds them too', async ({
    page,
  }) => {
    // A relative address in a CSS variable is read from the CSS file's folder.
    // It worked in the test server and showed plain balls in the real app.
    await seedKidMode(page);
    await page.goto('/');
    await openOrrery(page);
    const addresses = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('*')]
        .map((node) => node.style.getPropertyValue('--planet-map'))
        .filter(Boolean),
    );
    expect(addresses.length).toBeGreaterThan(8);
    for (const address of addresses) {
      expect(address).toMatch(/^url\("https?:\/\//);
    }
  });

  test('a planet page on a phone uses its whole height, with no blank strip', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout');
    await seedKidMode(page);
    await page.goto('/');
    await openOrrery(page);
    await page.locator('[data-orrery-name="uranus"]').click();
    const body = page.locator('.orrery-card-page > .modal__body');
    await expect(body).toBeVisible();
    const gap = () =>
      body.evaluate((node) =>
        Math.round(innerHeight - node.getBoundingClientRect().bottom),
      );
    await expect.poll(gap).toBe(0);
    // The loading words of the photo are never white on the pale box.
    const photo = page.locator('[data-orrery-photo]');
    expect(await photo.evaluate((node) => getComputedStyle(node).color)).toBe(
      await computedToken(page, '--ink-secondary'),
    );
  });

  // On December 31 a narrow photo strip cut off Saturn's rings on real tablets.
  for (const size of [
    { width: 1500, height: 844 },
    { width: 1024, height: 700 },
    { width: 950, height: 1404 },
    { width: 750, height: 1130 },
  ]) {
    test(`a planet is never cut on a tablet of ${size.width}x${size.height}, and its page has no gaps`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'tablet', 'tablet pages only');
      await page.setViewportSize(size);
      await page.goto('/');
      await openOrrery(page);
      if (size.width >= 1500) {
        const row = page.locator('.orrery__names');
        expect(
          await row.evaluate((node) => node.scrollWidth - node.clientWidth),
          'all names fit at once',
        ).toBeLessThanOrEqual(1);
      }
      for (const planet of ORRERY_PLANETS) {
        await page.locator(`[data-orrery-name="${planet.id}"]`).click();
        const card = page.locator(`[data-orrery-card="${planet.id}"]`);
        await expect(card).toBeVisible();
        const drawn = await card.evaluate((node) => {
          const photo = node.querySelector('[data-orrery-photo]')!;
          const sheet = node.querySelector('.reader__sheet')!;
          const page = node.closest('.modal__body')!;
          return {
            fit: getComputedStyle(photo).objectFit,
            gap:
              page.getBoundingClientRect().bottom -
              sheet.getBoundingClientRect().bottom,
            tops: [...node.querySelectorAll('.story__fact')].map((fact) =>
              Math.round(fact.getBoundingClientRect().top),
            ),
          };
        });
        expect(drawn.fit, planet.id).toBe(planet.photoFills ? 'cover' : 'contain');
        // Under 900px the page is one column that scrolls, like on a phone.
        if (size.width >= 900) {
          expect(drawn.gap, planet.id).toBeLessThanOrEqual(1);
          expect(new Set(drawn.tops).size, `${planet.id} facts in one row`).toBe(1);
        }
        await page.goBack();
        await expect(card).toHaveCount(0);
      }
    });
  }

  test('a planet page on a phone ends above the Android buttons', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout');
    await seedKidMode(page);
    await page.goto('/');
    await page.evaluate(() =>
      document.documentElement.style.setProperty('--safe-area-inset-bottom', '48px'),
    );
    await openOrrery(page);
    await page.locator('[data-orrery-name="uranus"]').click();
    const body = page.locator('.orrery-card-page > .modal__body');
    await expect(body).toBeVisible();
    await expect
      .poll(() =>
        body.evaluate((node) => Math.round(innerHeight - node.getBoundingClientRect().bottom)),
      )
      .toBe(48);
  });

  test('planets show their real maps and turn only while playing', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await openOrrery(page);
    const mapped = ORRERY_PLANETS.filter((planet) => planet.spin);
    await expect(page.locator('.orrery__map')).toHaveCount(mapped.length);
    for (const { id } of mapped) {
      const width = await page
        .locator(`[data-orrery-planet="${id}"] .orrery__map`)
        .evaluate(async (node) => {
          const image = new Image();
          image.src = getComputedStyle(node).backgroundImage.slice(5, -2);
          await image.decode();
          return image.naturalWidth;
        });
      expect(width, id).toBeGreaterThan(300);
    }
    const turn = () =>
      page
        .locator('[data-orrery-planet="jupiter"] .orrery__map')
        .evaluate((node) => getComputedStyle(node).transform);
    const start = await turn();
    await expect.poll(turn).not.toBe(start);
    await page.locator('[data-orrery-play]').click();
    await expect(page.locator('[data-orrery-stage]')).toHaveAttribute(
      'data-orrery-spinning',
      'false',
    );
    // Let the paused animation paint once before taking the held angle.
    await page.waitForTimeout(100);
    const held = await turn();
    await page.waitForTimeout(300);
    expect(await turn()).toBe(held);
  });

  test('a tap in the middle of any planet opens that planet, not its neighbour', async ({
    page,
  }) => {
    const misses: string[] = [];
    for (let step = 0; step < 400; step += 1) {
      const centers = ORRERY_PLANETS.map((planet) => ({
        id: planet.id,
        ...orbitPosition(planet, step * 1.7, 326),
      }));
      for (const { id, x, y } of centers) {
        if (nearestPlanet(centers, x, y, 28) !== id) misses.push(`${step} ${id}`);
      }
    }
    expect(misses).toEqual([]);
    const sun = [{ id: 'sun', x: 0, y: 0 }];
    expect(nearestPlanet(sun, 28, 0, 28)).toBe('sun');
    expect(nearestPlanet(sun, 29, 0, 28)).toBeUndefined();
    // The edge of the Sun is the Sun, even when Mercury's center is nearer.
    const close = [
      { id: 'sun', x: 0, y: 0, radius: 13 },
      { id: 'mercury', x: 19, y: 0, radius: 4 },
    ];
    expect(nearestPlanet(close, 12, 0, 28)).toBe('sun');
    expect(nearestPlanet(close, 16, 0, 28)).toBe('mercury');

    await page.goto('/');
    await openOrrery(page);
    // Let the inner planets bunch up, then hold them still.
    await page.locator('[data-orrery-play]').click();
    await page.waitForTimeout(2500);
    await page.locator('[data-orrery-play]').click();
    for (const id of ['mercury', 'venus', 'earth', 'mars']) {
      const box = await page
        .locator(`[data-orrery-planet="${id}"] .orrery__body`)
        .boundingBox();
      if (!box) throw new Error(`${id} has no box`);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.locator(`[data-orrery-card="${id}"]`)).toBeVisible();
      await page.goBack();
      await expect(page.locator('[data-orrery-card]')).toHaveCount(0);
    }
  });

  test('a tap beside a tiny planet still opens it, and empty sky opens nothing', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await openOrrery(page);
    const box = (await page
      .locator('[data-orrery-planet="eris"] .orrery__body')
      .boundingBox())!;
    const stage = (await page.locator('[data-orrery-stage]').boundingBox())!;
    await page.mouse.click(stage.x + stage.width - 4, stage.y + stage.height - 4);
    await expect(page.locator('[data-orrery-card]')).toHaveCount(0);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + 24);
    await expect(page.locator('[data-orrery-card="eris"]')).toBeVisible();
  });

  test('Back from a planet card returns to the moving planets with the speed kept', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await openOrrery(page);
    const stage = page.locator('[data-orrery-stage]');
    await page.locator('[data-speed-step="3"]').click();
    await expect(page.locator('[data-speed-step="3"]')).toHaveAttribute(
      'data-active',
      'true',
    );
    await expect(stage).toHaveAttribute('data-orrery-speed', '3');
    await expect(page.locator('[data-orrery-play]')).toContainText(
      copy.orrery.pause,
    );
    await expect
      .poll(async () => Number(await stage.getAttribute('data-orrery-elapsed')))
      .toBeGreaterThan(0.08);

    await page.locator('[data-orrery-name="jupiter"]').click();
    const card = page.locator('[data-orrery-card="jupiter"]');
    await expect(card).toBeVisible();
    await page.locator('[data-orrery-card-back]').click();
    await expect(card).toHaveCount(0);
    await expect(stage).toHaveAttribute('data-orrery-speed', '3');
    await expect(page.locator('[data-speed-step="3"]')).toHaveAttribute(
      'data-active',
      'true',
    );
    await expect(page.locator('[data-orrery-play]')).toContainText(
      copy.orrery.pause,
    );
    const before = Number(await stage.getAttribute('data-orrery-elapsed'));
    await expect
      .poll(async () => Number(await stage.getAttribute('data-orrery-elapsed')))
      .toBeGreaterThan(before + 0.08);
  });

  test('every planet card fits at 360x740 with Extra large text and the longest value is never cut', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone text size check');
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
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await openOrrery(page);

    const longestValue = ORRERY_PLANETS.flatMap((planet) =>
      Object.values(planet.stats),
    ).sort((a, b) => b.length - a.length)[0];
    expect(longestValue).toBe('No year. It is the center.');

    for (const planet of ORRERY_PLANETS) {
      await page.locator(`[data-orrery-name="${planet.id}"]`).click();
      const card = page.locator(`[data-orrery-card="${planet.id}"]`);
      await expect(card).toBeVisible();
      const layout = await card.evaluate((node) => {
        const body = node.closest<HTMLElement>('.modal__body')!;
        const stats = [
          ...node.querySelectorAll<HTMLElement>('[data-orrery-stat]'),
        ];
        const texts = [
          ...node.querySelectorAll<HTMLElement>(
            '.reader__hook, [data-orrery-stat], .orrery-card__story p, .orrery-card__credit',
          ),
        ];
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          bodyOverflow: body.scrollWidth - body.clientWidth,
          textsFit: texts.every((el) => el.scrollWidth <= el.clientWidth + 1),
          minFont: Math.min(
            ...texts.map((el) => parseFloat(getComputedStyle(el).fontSize)),
          ),
          stats: stats.map((el) => {
            const box = el.getBoundingClientRect();
            return {
              text: el.textContent ?? '',
              scrollWidth: el.scrollWidth,
              clientWidth: el.clientWidth,
              scrollHeight: el.scrollHeight,
              clientHeight: el.clientHeight,
              left: box.left,
              right: box.right,
            };
          }),
        };
      });
      expect(layout.overflow, planet.name).toBeLessThanOrEqual(1);
      expect(layout.bodyOverflow, planet.name).toBeLessThanOrEqual(1);
      expect(layout.textsFit, planet.name).toBe(true);
      expect(layout.minFont, planet.name).toBeGreaterThanOrEqual(14);
      expect(layout.stats, planet.name).toHaveLength(3);
      for (const stat of layout.stats) {
        expect(stat.scrollWidth, planet.name).toBeLessThanOrEqual(
          stat.clientWidth + 1,
        );
        expect(stat.scrollHeight, planet.name).toBeLessThanOrEqual(
          stat.clientHeight + 1,
        );
        expect(stat.left, planet.name).toBeGreaterThanOrEqual(-1);
        expect(stat.right, planet.name).toBeLessThanOrEqual(361);
      }
      if (planet.id === 'sun') {
        expect(
          layout.stats.map((stat) => stat.text).join(' '),
          planet.name,
        ).toContain(longestValue);
      }
      await page.locator('[data-orrery-card-back]').click();
      await expect(card).toHaveCount(0);
    }
  });

  test('every planet can also be picked by its name', async ({ page }) => {
    await page.goto('/');
    await openOrrery(page);
    const names = page.locator('[data-orrery-name]');
    await expect(names).toHaveText(ORRERY_PLANETS.map((planet) => planet.name));
    for (const id of ['neptune', 'eris']) {
      await page.locator(`[data-orrery-name="${id}"]`).click();
      await expect(page.locator(`[data-orrery-card="${id}"]`)).toBeVisible();
      await page.goBack();
      await expect(page.locator('[data-orrery-card]')).toHaveCount(0);
    }
  });

  test('still stars sit behind the planets and never take a tap', async ({
    page,
  }) => {
    await page.goto('/');
    await openOrrery(page);
    const stars = page.locator('.orrery__stars');
    await expect(stars).toHaveCount(1);
    expect(
      await stars.evaluate((node) => ({
        taps: getComputedStyle(node).pointerEvents,
        behind: Boolean(
          node.compareDocumentPosition(
            document.querySelector('[data-orrery-stage]')!,
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
        many: node.querySelectorAll('circle').length > 40,
      })),
    ).toEqual({ taps: 'none', behind: true, many: true });
  });

  test('Play stays in view on a short sideways tablet', async ({ page }) => {
    test.skip(test.info().project.name === 'phone', 'tablet sizes only');
    await page.setViewportSize({ width: 1200, height: 680 });
    await page.goto('/');
    await page.evaluate(() =>
      document.documentElement.style.setProperty(
        '--safe-area-inset-top',
        '36px',
      ),
    );
    await openOrrery(page);
    const play = await page.locator('[data-orrery-play]').boundingBox();
    if (!play) throw new Error('Play has no box');
    expect(play.y + play.height).toBeLessThanOrEqual(680);
  });

  test('the Sun and rings stay still while planets move after a planet was opened', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await openOrrery(page);
    await page.locator('[data-orrery-name="saturn"]').click();
    await page.locator('[data-orrery-card-back]').click();
    await page.locator('[data-speed-step="3"]').click();
    const saturn = page.locator('[data-orrery-planet="saturn"]');
    const start = (await saturn.boundingBox())!;
    for (let look = 0; look < 5; look += 1) {
      await expectStillSun(page);
      await page.waitForTimeout(150);
    }
    const end = (await saturn.boundingBox())!;
    expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeGreaterThan(8);
  });

  test('browser Back closes the planet card, then leaves the orrery', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await openOrrery(page);
    await page.locator('[data-orrery-planet="saturn"]').click();
    const card = page.locator('[data-orrery-card="saturn"]');
    await expect(card).toBeVisible();

    await page.goBack();
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-orrery]')).toBeVisible();
    await expect(page.locator('[data-orrery-stage]')).toHaveAttribute(
      'data-orrery-focused',
      'saturn',
    );

    await page.goBack();
    await expect(page.locator('[data-orrery]')).toHaveCount(0);
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-orrery-entry]')).toBeVisible();
  });

  test('doorway, orrery controls and planet card fit at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone text size check');
    await page.setViewportSize({ width: 360, height: 740 });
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
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await pickShelf(page, 'space');
    const entry = page.locator('[data-orrery-entry]');
    await expect(entry).toBeVisible();

    const noSideways = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
    expect(await noSideways()).toBeLessThanOrEqual(1);

    const banner = await entry.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const inside = (selector: string) => {
        const el = node.querySelector<HTMLElement>(selector)!;
        const r = el.getBoundingClientRect();
        return (
          r.left >= box.left - 1 &&
          r.right <= box.right + 1 &&
          el.scrollWidth <= el.clientWidth + 1
        );
      };
      const open = node.querySelector<HTMLElement>('[data-orrery-open]')!;
      return {
        title: inside('.orrery-entry__title'),
        line: inside('.orrery-entry__line'),
        openHeight: open.getBoundingClientRect().height,
        openInside: inside('[data-orrery-open]'),
      };
    });
    expect(banner).toEqual({
      title: true,
      line: true,
      openHeight: expect.any(Number),
      openInside: true,
    });
    expect(banner.openHeight).toBeGreaterThanOrEqual(56);

    await page.locator('[data-orrery-open]').click();
    await expect(page.locator('[data-orrery]')).toBeVisible();
    expect(await noSideways()).toBeLessThanOrEqual(1);

    const layout = await page.evaluate(() => {
      const body = document.querySelector<HTMLElement>(
        '[data-orrery]',
      )!.closest<HTMLElement>('.modal__body')!;
      const stage = document.querySelector<HTMLElement>(
        '[data-orrery-stage]',
      )!;
      const intro = document.querySelector<HTMLElement>('.orrery-page .orrery__intro')!;
      const controls = [
        ...document.querySelectorAll<HTMLElement>(
          '[data-orrery] button',
        ),
      ];
      return {
        bodyOverflow: body.scrollWidth - body.clientWidth,
        introFits: intro.scrollWidth <= intro.clientWidth + 1,
        stageWidth: stage.getBoundingClientRect().width,
        stageHeight: stage.getBoundingClientRect().height,
        controls: controls.map((button) => {
          const box = button.getBoundingClientRect();
          const text = button.querySelector<HTMLElement>(
            'span:not([aria-hidden])',
          );
          return {
            width: box.width,
            height: box.height,
            textFits: text ? text.scrollWidth <= text.clientWidth + 1 : true,
          };
        }),
      };
    });
    expect(layout.bodyOverflow).toBeLessThanOrEqual(1);
    expect(layout.introFits).toBe(true);
    expect(Math.abs(layout.stageWidth - layout.stageHeight)).toBeLessThan(2);
    expect(layout.stageWidth).toBeGreaterThan(280);
    for (const control of layout.controls) {
      expect(control.width).toBeGreaterThanOrEqual(56);
      expect(control.height).toBeGreaterThanOrEqual(56);
      expect(control.textFits).toBe(true);
    }

    await page.locator('[data-orrery-planet="eris"]').click();
    const card = page.locator('[data-orrery-card="eris"]');
    await expect(card).toBeVisible();
    expect(await noSideways()).toBeLessThanOrEqual(1);
    const cardLayout = await card.evaluate((node) => {
      const body = node.closest<HTMLElement>('.modal__body')!;
      const texts = [
        ...node.querySelectorAll<HTMLElement>(
          '.reader__hook, .story__fact, .orrery-card__story p, .orrery-card__credit',
        ),
      ];
      return {
        bodyOverflow: body.scrollWidth - body.clientWidth,
        textsFit: texts.every(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
        minFont: Math.min(
          ...texts.map((el) => parseFloat(getComputedStyle(el).fontSize)),
        ),
      };
    });
    expect(cardLayout.bodyOverflow).toBeLessThanOrEqual(1);
    expect(cardLayout.textsFit).toBe(true);
    expect(cardLayout.minFont).toBeGreaterThanOrEqual(14);
  });

  for (const size of [
    {
      name: 'phone',
      width: 390,
      height: 844,
      top: 28,
      bottom: 24,
      project: 'phone',
    },
    {
      name: 'short sideways tablet',
      width: 1200,
      height: 640,
      top: 36,
      bottom: 48,
      project: 'tablet',
    },
  ]) {
    test(`all planets and controls stay in view with no scrolling on a ${size.name}`, async ({
      page,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== size.project,
        'runs on its own viewport project',
      );
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.addInitScript(
        ({ top, bottom }) => {
          const write = () => {
            if (!document.documentElement) return false;
            document.documentElement.style.setProperty(
              '--safe-area-inset-top',
              `${top}px`,
            );
            document.documentElement.style.setProperty(
              '--safe-area-inset-bottom',
              `${bottom}px`,
            );
            return true;
          };
          if (write()) return;
          const observer = new MutationObserver(() => {
            if (write()) observer.disconnect();
          });
          observer.observe(document, { childList: true });
        },
        { top: size.top, bottom: size.bottom },
      );
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await openOrrery(page);

      const layout = await page.evaluate(() => {
        const body = document.querySelector<HTMLElement>(
          '[role="dialog"][aria-labelledby="orrery-title"] .modal__body',
        )!;
        const sheet = document.querySelector<HTMLElement>('.orrery__sheet')!;
        const bar = document.querySelector<HTMLElement>('.orrery-page__bar')!;
        const stage = document.querySelector<HTMLElement>(
          '[data-orrery-stage]',
        )!;
        const boxOf = (node: Element) => {
          const r = node.getBoundingClientRect();
          return {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
          };
        };
        return {
          bodyScroll: {
            x: body.scrollWidth - body.clientWidth,
            y: body.scrollHeight - body.clientHeight,
          },
          bar: boxOf(bar),
          stage: boxOf(stage),
          sheet: boxOf(sheet),
          namesWrap: boxOf(
            document.querySelector<HTMLElement>('.orrery__names-wrap')!,
          ),
          planets: [
            ...document.querySelectorAll<HTMLElement>('[data-orrery-planet]'),
          ].map((node) => ({
            id: node.dataset.orreryPlanet,
            // The whole ball stays in view. Its bigger tap circle may be cut
            // off at the edge of the stage.
            box: boxOf(node.querySelector('.orrery__body')!),
          })),
          controls: [
            ...document.querySelectorAll<HTMLElement>(
              '[data-orrery-play], [data-speed-step]',
            ),
          ].map((node) => ({
            label:
              node.hasAttribute('data-orrery-play')
                ? 'play'
                : node.getAttribute('data-speed-step'),
            box: boxOf(node),
          })),
        };
      });

      expect(layout.bodyScroll).toEqual({ x: 0, y: 0 });
      expect(layout.stage.width).toBeGreaterThan(280);
      expect(Math.abs(layout.stage.width - layout.stage.height)).toBeLessThan(
        2,
      );
      for (const planet of layout.planets) {
        expect(planet.box.left, planet.id).toBeGreaterThanOrEqual(0);
        expect(planet.box.top, planet.id).toBeGreaterThanOrEqual(
          layout.bar.bottom - 1,
        );
        expect(planet.box.right, planet.id).toBeLessThanOrEqual(
          size.width + 0.5,
        );
        expect(planet.box.bottom, planet.id).toBeLessThanOrEqual(
          layout.sheet.top + 1,
        );
      }
      for (const control of layout.controls) {
        const label = String(control.label);
        expect(control.box.width, label).toBeGreaterThanOrEqual(56);
        expect(control.box.height, label).toBeGreaterThanOrEqual(56);
        expect(control.box.left, label).toBeGreaterThanOrEqual(0);
        expect(control.box.top, label).toBeGreaterThanOrEqual(
          layout.sheet.top,
        );
        expect(control.box.right, label).toBeLessThanOrEqual(
          layout.sheet.right + 0.5,
        );
        expect(control.box.bottom, label).toBeLessThanOrEqual(
          size.height + 0.5,
        );
      }
      expect(layout.namesWrap.left).toBeGreaterThanOrEqual(0);
      expect(layout.namesWrap.right).toBeLessThanOrEqual(size.width + 0.5);
      expect(layout.namesWrap.bottom).toBeLessThanOrEqual(size.height + 0.5);
    });
  }

  test('every planet name can be reached at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone text size check');
    await page.setViewportSize({ width: 360, height: 740 });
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
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );
    await openOrrery(page);

    const row = page.locator('.orrery__names');
    const wrap = page.locator('.orrery__names-wrap');
    const wrapBox = (await wrap.boundingBox())!;
    for (const planet of ORRERY_PLANETS) {
      const name = page.locator(`[data-orrery-name="${planet.id}"]`);
      await name.scrollIntoViewIfNeeded();
      const box = (await name.boundingBox())!;
      expect(box.x, planet.name).toBeGreaterThanOrEqual(wrapBox.x - 1);
      expect(box.x + box.width, planet.name).toBeLessThanOrEqual(
        wrapBox.x + wrapBox.width + 1,
      );
      expect(box.y, planet.name).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, planet.name).toBeLessThanOrEqual(740);
      expect(box.height, planet.name).toBeGreaterThanOrEqual(56);
      const text = await name.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          whiteSpace: style.whiteSpace,
          scrollWidth: node.scrollWidth,
          clientWidth: node.clientWidth,
          scrollHeight: node.scrollHeight,
          clientHeight: node.clientHeight,
        };
      });
      expect(text.whiteSpace, planet.name).toBe('nowrap');
      expect(text.scrollWidth, planet.name).toBeLessThanOrEqual(
        text.clientWidth + 1,
      );
      expect(text.scrollHeight, planet.name).toBeLessThanOrEqual(
        text.clientHeight + 1,
      );
    }

    const metrics = await row.evaluate((node) => ({
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));
    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
    await row.evaluate((node) => {
      node.scrollLeft = 0;
    });
    await expect(wrap).toHaveAttribute('data-fade-right', 'true');
    await row.evaluate((node) => {
      node.scrollLeft = node.scrollWidth;
    });
    await expect(wrap).toHaveAttribute('data-fade-left', 'true');
  });

  for (const look of ['day', 'space'] as const) {
    test(`Android clock icons stay white on the Solar System in ${look}`, async ({
      page,
    }) => {
      await page.addInitScript(
        ({ key, theme }) => {
          window.localStorage.setItem(
            key,
            JSON.stringify(
              theme === 'space'
                ? {
                    readingLevel: 'explorer',
                    setupComplete: true,
                    theme,
                  }
                : { readingLevel: 'explorer', setupComplete: true },
            ),
          );
          const write = () => {
            if (!document.documentElement) return false;
            document.documentElement.style.setProperty(
              '--safe-area-inset-top',
              '36px',
            );
            return true;
          };
          if (write()) return;
          const observer = new MutationObserver(() => {
            if (write()) observer.disconnect();
          });
          observer.observe(document, { childList: true });
        },
        { key: SETUP_KEY, theme: look },
      );
      await page.addInitScript(() => {
        const sent: Record<string, string> = {};
        Object.assign(window, {
          __orreryBarStyles: sent,
          androidBridge: { postMessage() {} },
          Capacitor: {
            PluginHeaders: [
              {
                name: 'SystemBars',
                methods: [{ name: 'setStyle', rtype: 'promise' }],
              },
              { name: 'App', methods: [{ name: 'addListener', rtype: 'promise' }] },
            ],
            nativePromise: (
              _plugin: string,
              _method: string,
              options: { bar?: string; style?: string },
            ) => {
              if (options?.bar) sent[options.bar] = options.style ?? '';
              return Promise.resolve('callback-id');
            },
          },
        });
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      if (look === 'space') {
        await expect(page.locator('html')).toHaveAttribute(
          'data-theme',
          'space',
        );
      }
      await openOrrery(page);
      const bar = page.locator('.orrery-page__bar');
      const colors = await bar.evaluate((node) => {
        const r = node.getBoundingClientRect();
        return {
          background: getComputedStyle(node).backgroundColor,
          top: r.top,
          height: r.height,
        };
      });
      expect(colors.top).toBe(0);
      expect(colors.height).toBeGreaterThanOrEqual(56 + 36);
      expect(relativeLuminance(colors.background)).toBeLessThan(0.05);
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (
                window as unknown as {
                  __orreryBarStyles: Record<string, string>;
                }
              ).__orreryBarStyles.StatusBar,
          ),
        )
        .toBe('DARK');
      expect(
        await page
          .locator('.orrery__sheet')
          .evaluate((node) => getComputedStyle(node).backgroundColor),
      ).toBe('rgb(255, 255, 255)');
    });
  }
});

test('every tab opens with no blank page once the app is idle', async ({ page }) => {
  await seedKidMode(page);
  const wanted = ['SoundLab', 'Top10', 'FieldNotebook'];
  const loaded = Promise.all(
    wanted.map((name) => page.waitForResponse(new RegExp(`/${name}\\.tsx`))),
  );
  await page.goto('/');
  await loaded;
  await page.waitForLoadState('networkidle');
  for (const [tab, screen] of [
    ['sounds', '[data-sound-lab]'],
    ['top10', '[data-top10]'],
    ['notebook', '[data-notebook]'],
  ]) {
    // In the same moment as the tap: a page that waits is empty for 300ms.
    const shown = await page.evaluate(
      async ([id, selector]) => {
        document.querySelector<HTMLElement>(`[data-tab="${id}"]`)!.click();
        for (let frame = 0; frame < 3; frame += 1) {
          await new Promise((next) => requestAnimationFrame(next));
        }
        return document.querySelector(selector) !== null;
      },
      [tab, screen],
    );
    expect(shown, tab).toBe(true);
  }
});

test.describe('A screen whose file does not load', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('an old web page loads itself again once, then the tab opens', async ({
    page,
  }) => {
    await page.route('**/src/components/SoundLab.tsx*', (route) => route.abort());
    await page.goto('/');
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    const soundTab = page.locator('[data-tab="sounds"]');
    const again = page.waitForEvent('load');
    await soundTab.click();
    await expect(page.locator('[data-sound-lab]')).toHaveCount(0);
    await page.unroute('**/src/components/SoundLab.tsx*');
    await again;
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await soundTab.click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await expect(page.locator('[data-error-part]')).toHaveCount(0);
  });

  test('a tab that stays broken says so with a Try again button', async ({ page }) => {
    await skipReload(page);
    await page.route('**/src/components/SoundLab.tsx*', (route) => route.abort());
    await page.goto('/');
    await page.locator('[data-tab="sounds"]').click();
    await expect(page.locator('[data-error-part]')).toHaveText(
      copy.error.partMessage,
    );
    const button = page.locator('[data-error-action="part"]');
    await expect(button).toBeInViewport({ ratio: 1 });
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  });

  for (const part of ['Orrery', 'MyTrophies']) {
    test(`${part} shows its message over the page and Back closes it`, async ({
      page,
    }) => {
      await skipReload(page);
      await page.route(`**/src/components/${part}.tsx*`, (route) => route.abort());
      await page.goto('/');
      const opener = page.locator(
        part === 'Orrery' ? '[data-orrery-open]' : '[data-trophies-trigger]',
      );
      if (part === 'Orrery') {
        await pickShelf(page, 'space');
      }
      await opener.click();
      const sheet = page.getByRole('dialog', { name: copy.error.partMessage });
      await expect(sheet).toBeInViewport({ ratio: 1 });
      const button = sheet.locator('[data-error-action="part"]');
      await expect(button).toBeVisible();
      const close = (await sheet.locator('[data-overlay-close]').boundingBox())!;
      const words = (await sheet.locator('[data-error-part]').boundingBox())!;
      expect(words.y).toBeGreaterThanOrEqual(close.y + close.height);
      await page.goBack();
      await expect(sheet).toHaveCount(0);
      await expect(page.locator('[data-explore-shelf]')).toBeVisible();
      // The same button answers every tap, not only the first one.
      await opener.click();
      await expect(sheet).toBeVisible();
      await sheet.locator('[data-overlay-close]').click();
      await expect(sheet).toHaveCount(0);
    });
  }
});

test('the strip behind the clock starts where the planet photo ends', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'sets its own screen sizes');
  await page.addInitScript((key) => {
    window.localStorage.setItem(
      key,
      JSON.stringify({ readingLevel: 'explorer', setupComplete: true }),
    );
  }, SETUP_KEY);
  await page.setViewportSize({ width: 1500, height: 940 });
  await page.goto('/');
  await page.addStyleTag({
    content: ':root { --safe-area-inset-top: 32px; }',
  });
  await openOrrery(page);
  await page.locator('[data-orrery-name="saturn"]').click();
  const sheet = page.locator('.orrery-card-page .reader__sheet');
  await expect(sheet).toBeVisible();
  for (const width of [1500, 1200, 1024]) {
    await page.setViewportSize({ width, height: 704 });
    const edges = await sheet.evaluate((node) => ({
      strip: parseFloat(getComputedStyle(node, '::before').left),
      words: node.getBoundingClientRect().left,
      photo: document
        .querySelector('.orrery-card-page .reader__hero')!
        .getBoundingClientRect().right,
    }));
    expect(Math.abs(edges.strip - edges.words)).toBeLessThanOrEqual(1);
    expect(Math.abs(edges.strip - edges.photo)).toBeLessThanOrEqual(1);
  }
});
