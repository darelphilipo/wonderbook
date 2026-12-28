/* Days Old. */
import { expect, test } from '@playwright/test';
import {
  birthdayInfo,
  daysBetween,
  daysInMonth,
  factForDate,
} from '../src/content/daysOld';
import { copy, seedKidMode, goToTrophies } from './helpers';

test.describe('WonderBook Days Old activity', () => {
  test('counts local calendar days without DST or leap-year drift', () => {
    // Spring forward and fall back days still count as one calendar day each.
    expect(
      daysBetween({ year: 2026, month: 3, day: 7 }, { year: 2026, month: 3, day: 9 }),
    ).toBe(2);
    expect(
      daysBetween({ year: 2026, month: 10, day: 31 }, { year: 2026, month: 11, day: 2 }),
    ).toBe(2);

    // Leap day 2024 to leap day 2028 is four years with one leap day inside.
    expect(
      daysBetween({ year: 2024, month: 2, day: 28 }, { year: 2024, month: 3, day: 1 }),
    ).toBe(2);
    expect(
      daysBetween({ year: 2024, month: 2, day: 29 }, { year: 2028, month: 2, day: 29 }),
    ).toBe(1461);
  });

  test('handles Feb 29 birthdays, born today, future days and every date fact', () => {
    const leapBirth = { year: 2016, month: 2, day: 29 };
    const feb28 = birthdayInfo(leapBirth, new Date(2027, 1, 28, 12));
    expect(feb28.status).toBe('ok');
    if (feb28.status === 'ok') {
      expect(feb28.isBirthdayToday).toBe(false);
      expect(feb28.nextBirthdayIn).toBe(1);
    }

    const mar1 = birthdayInfo(leapBirth, new Date(2027, 2, 1, 12));
    expect(mar1.status).toBe('ok');
    if (mar1.status === 'ok') expect(mar1.isBirthdayToday).toBe(true);

    const leapDay = birthdayInfo(leapBirth, new Date(2028, 1, 29, 12));
    expect(leapDay.status).toBe('ok');
    if (leapDay.status === 'ok') {
      expect(leapDay.isBirthdayToday).toBe(true);
      expect(leapDay.daysOld).toBe(
        daysBetween(leapBirth, { year: 2028, month: 2, day: 29 }),
      );
    }

    const bornToday = birthdayInfo(
      { year: 2026, month: 12, day: 16 },
      new Date(2026, 11, 16, 12),
    );
    expect(bornToday.status).toBe('ok');
    if (bornToday.status === 'ok') {
      expect(bornToday.daysOld).toBe(0);
      expect(bornToday.isBirthdayToday).toBe(true);
      expect(bornToday.nextBirthdayIn).toBe(365);
    }

    expect(
      birthdayInfo(
        { year: 2026, month: 12, day: 17 },
        new Date(2026, 11, 16, 12),
      ).status,
    ).toBe('future');

    for (let month = 1; month <= 12; month += 1) {
      for (let day = 1; day <= daysInMonth(2024, month); day += 1) {
        const fact = factForDate(month, day);
        expect(fact.length).toBeGreaterThan(10);
        expect(fact).not.toContain('—');
      }
    }
    expect(factForDate(1, 1)).not.toBe(factForDate(1, 2));
  });

  test('short Days Old copy fits at 360x740 without sideways scroll', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'phone',
      'sets its own size, so once is enough',
    );
    const fixedToday = new Date(2026, 11, 16, 12, 0, 0);
    await seedKidMode(page);
    await page.clock.setFixedTime(fixedToday);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    expect(copy.daysOld.subtitle).toBe('Pick your birthday.');
    expect(copy.daysOld.holdHint).toBe('Hold a button to go faster.');
    expect(copy.daysOld.future).toBe('That day has not come yet.');
    expect(copy.daysOld.close).toBe('Back');

    await goToTrophies(page);
    await page.locator('[data-days-old-open]').click();
    const dialog = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(dialog).toBeVisible();

    await expect(dialog.locator('.days-old__eyebrow')).toHaveCount(0);
    await expect(dialog.locator('.days-old__subtitle')).toHaveText(
      copy.daysOld.subtitle,
    );
    await expect(dialog.locator('[data-days-old-hold-hint]')).toHaveText(
      copy.daysOld.holdHint,
    );
    await expect(dialog.locator('[data-days-old-result-line]')).toHaveText(
      /^You are .+ days old!$/,
    );

    const cutOff = await dialog.evaluate((root) => {
      const viewport = window.innerWidth;
      const bad: string[] = [];
      for (const el of root.querySelectorAll(
        '.days-old__title, .days-old__subtitle, .days-old__hold-hint, .days-old__days, .days-old__next, .days-old__fact-label, .days-old__fact-text, .days-old__unit-label, .days-old__value',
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
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await dialog.locator('[data-days-old-back]').click();
    await expect(dialog).toBeHidden();
  });

  test('phone and tablet activity steps dates, resets on leave and closes with Back', async ({
    page,
  }) => {
    const fixedToday = new Date(2026, 11, 16, 12, 0, 0);
    const defaultBirth = { year: 2018, month: 1, day: 1 };
    const expectedDefault = birthdayInfo(defaultBirth, fixedToday);
    expect(expectedDefault.status).toBe('ok');

    await seedKidMode(page);
    await page.clock.setFixedTime(fixedToday);
    await page.goto('/');

    // Days Old now opens from the All about me card in My Trophies.
    await goToTrophies(page);
    const trophies = page.getByRole('dialog', { name: copy.trophies.title });
    await expect(trophies).toBeVisible();
    await expect(trophies.locator('[data-level-card]')).toBeVisible();
    const keysBefore = await page.evaluate(() =>
      Object.keys(localStorage).sort(),
    );
    const opener = trophies.locator('[data-days-old-open]');
    await expect(opener).toBeVisible();
    const openerBox = await opener.boundingBox();
    expect(openerBox).not.toBeNull();
    expect(openerBox!.height).toBeGreaterThanOrEqual(56);

    await opener.click();

    const dialog = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(dialog).toBeVisible();
    expect(await dialog.innerText()).not.toContain('—');
    await expect(dialog).not.toContainText('Nothing is saved');
    await expect(dialog).not.toContainText('on this device');
    await expect(dialog.locator('.days-old__note')).toHaveCount(0);

    // Default birthday starts at Jan 1 eight years back.
    await expect(dialog.locator('[data-days-value="month"]')).toHaveText(
      copy.daysOld.months[0],
    );
    await expect(dialog.locator('[data-days-value="day"]')).toHaveText('1');
    await expect(dialog.locator('[data-days-value="year"]')).toHaveText('2018');

    const resultLine = dialog.locator('[data-days-old-result-line]');
    const expectedDays =
      expectedDefault.status === 'ok' ? expectedDefault.daysOld : 0;
    await expect(resultLine).toHaveAttribute(
      'data-days-old-count',
      String(expectedDays),
    );
    await expect(resultLine).toHaveText(
      copy.daysOld.result.replace(
        '{days}',
        expectedDays.toLocaleString('en-US'),
      ),
    );
    await expect(dialog).toContainText(copy.daysOld.subtitle);
    await expect(dialog.locator('[data-days-old-next]')).toHaveText(
      copy.daysOld.nextBirthday.replace(
        '{days}',
        String(
          expectedDefault.status === 'ok'
            ? expectedDefault.nextBirthdayIn
            : 0,
        ),
      ),
    );
    await expect(dialog.locator('[data-days-old-fact-text]')).toHaveText(
      factForDate(1, 1),
    );

    // All six steppers are 56px touch targets; day 1 cannot go lower.
    const steps = dialog.locator('[data-days-step]');
    await expect(steps).toHaveCount(6);
    for (let i = 0; i < 6; i += 1) {
      const box = await steps.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    // T-FIX28: in every column the plus button sits above the value and the
    // minus button below it, so up means more.
    for (const unit of ['month', 'day', 'year']) {
      const column = dialog.locator(`[data-days-unit="${unit}"]`);
      const plusBox = await column
        .locator(`[data-days-step="${unit}-after"]`)
        .boundingBox();
      const valueBox = await column
        .locator(`[data-days-value="${unit}"]`)
        .boundingBox();
      const minusBox = await column
        .locator(`[data-days-step="${unit}-before"]`)
        .boundingBox();
      expect(plusBox).not.toBeNull();
      expect(valueBox).not.toBeNull();
      expect(minusBox).not.toBeNull();
      expect(plusBox!.y + plusBox!.height).toBeLessThanOrEqual(valueBox!.y + 1);
      expect(valueBox!.y + valueBox!.height).toBeLessThanOrEqual(minusBox!.y + 1);
    }
    const titleWrap = await dialog
      .locator('.days-old__title')
      .evaluate((el) => getComputedStyle(el).textWrap);
    expect(titleWrap).toBe('balance');
    await expect(dialog.locator('[data-days-step="day-before"]')).toBeDisabled();

    // Day stepper changes the count immediately with no save.
    await dialog.locator('[data-days-step="day-after"]').click();
    await expect(dialog.locator('[data-days-value="day"]')).toHaveText('2');
    const afterDay = birthdayInfo({ ...defaultBirth, day: 2 }, fixedToday);
    await expect(resultLine).toHaveAttribute(
      'data-days-old-count',
      String(afterDay.status === 'ok' ? afterDay.daysOld : 0),
    );

    // Month and year steppers keep working after the first change.
    await dialog.locator('[data-days-step="month-after"]').click();
    await expect(dialog.locator('[data-days-value="month"]')).toHaveText(
      copy.daysOld.months[1],
    );
    await dialog.locator('[data-days-step="year-before"]').click();
    await expect(dialog.locator('[data-days-value="year"]')).toHaveText('2017');
    const afterYear = birthdayInfo(
      { year: 2017, month: 2, day: 2 },
      fixedToday,
    );
    await expect(resultLine).toHaveAttribute(
      'data-days-old-count',
      String(afterYear.status === 'ok' ? afterYear.daysOld : 0),
    );

    // Android / browser Back closes one level and leaves My Trophies open.
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(trophies).toBeVisible();

    // Nothing is saved: reopening starts fresh and storage keys are unchanged.
    await opener.click();
    const reopened = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(reopened).toBeVisible();
    await expect(reopened.locator('[data-days-value="month"]')).toHaveText(
      copy.daysOld.months[0],
    );
    await expect(reopened.locator('[data-days-value="day"]')).toHaveText('1');
    await expect(reopened.locator('[data-days-value="year"]')).toHaveText('2018');
    await reopened.locator('[data-days-old-back]').click();
    await expect(reopened).toBeHidden();
    await expect(trophies).toBeVisible();

    const keysAfter = await page.evaluate(() =>
      Object.keys(localStorage).sort(),
    );
    expect(keysAfter).toEqual(keysBefore);
  });

  test('holding a stepper repeats faster, stops on release, leaving and at the last day', async ({
    page,
  }) => {
    const fixedToday = new Date(2026, 11, 16, 12, 0, 0);
    await seedKidMode(page);
    await page.clock.setFixedTime(fixedToday);
    await page.goto('/');

    await goToTrophies(page);
    await page.locator('[data-days-old-open]').click();
    const dialog = page.getByRole('dialog', { name: copy.daysOld.title });
    await expect(dialog).toBeVisible();

    const yearValue = dialog.locator('[data-days-value="year"]');
    const dayValue = dialog.locator('[data-days-value="day"]');
    const yearAfter = dialog.locator('[data-days-step="year-after"]');
    const yearBefore = dialog.locator('[data-days-step="year-before"]');
    const dayAfter = dialog.locator('[data-days-step="day-after"]');

    // One real tap still moves exactly one step.
    await expect(yearValue).toHaveText('2018');
    await yearAfter.click();
    await expect(yearValue).toHaveText('2019');

    const pointer = {
      pointerId: 11,
      pointerType: 'touch',
      button: 0,
      isPrimary: true,
      clientX: 40,
      clientY: 40,
    };

    // Hold year minus for 1 second: more than 3 years, then stops on release.
    await yearBefore.dispatchEvent('pointerdown', pointer);
    await page.waitForTimeout(1000);
    await yearBefore.dispatchEvent('pointerup', pointer);
    const afterHold = Number(await yearValue.textContent());
    expect(2019 - afterHold).toBeGreaterThan(3);
    await page.waitForTimeout(450);
    await expect(yearValue).toHaveText(String(afterHold));

    // Sliding the finger off the button stops the hold too.
    await yearAfter.dispatchEvent('pointerdown', pointer);
    await expect(yearValue).toHaveText(String(afterHold + 1));
    await yearAfter.dispatchEvent('pointermove', {
      ...pointer,
      clientX: -20,
      clientY: -20,
    });
    await page.waitForTimeout(450);
    await expect(yearValue).toHaveText(String(afterHold + 1));

    // Hold day plus until the month ends: it stops at Jan 31 and never wraps.
    await dayAfter.dispatchEvent('pointerdown', pointer);
    await page.waitForTimeout(3400);
    await dayAfter.dispatchEvent('pointerup', pointer);
    await expect(dayValue).toHaveText('31');
    await expect(dayAfter).toBeDisabled();
    await page.waitForTimeout(300);
    await expect(dayValue).toHaveText('31');

    await dialog.locator('[data-days-old-back]').click();
    await expect(dialog).toBeHidden();
  });
});
