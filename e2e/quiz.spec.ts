import { expect, test } from '@playwright/test';
import { STARTER_ARTICLES } from '../src/content/explore';
import { copy, seedKidMode } from './helpers';

const STARS_KEY = 'wonderbook.stars.v1';

function quizProgress(current: number): string {
  return copy.explore.quizProgress
    .replace('{current}', String(current))
    .replace('{total}', '3');
}

test.describe('WonderBook Quick Quiz (T6a)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('every Starter story ships three grounded kid-safe quiz questions', () => {
    for (const article of STARTER_ARTICLES) {
      const quiz = article.quiz ?? [];
      expect(quiz, article.id).toHaveLength(3);
      const storyText = [
        article.body,
        article.scholarBody,
        ...article.facts,
      ].join(' ');

      for (const question of quiz) {
        expect(question.prompt.trim(), article.id).not.toBe('');
        expect(question.choices, article.id).toHaveLength(3);
        expect(new Set(question.choices).size, question.prompt).toBe(3);
        expect(question.answer, question.prompt).toBeGreaterThanOrEqual(0);
        expect(question.answer, question.prompt).toBeLessThan(3);
        expect(question.because.trim(), question.prompt).not.toBe('');
        // The why line is an exact sentence from the story or its quick facts.
        expect(storyText, question.prompt).toContain(question.because);
        for (const text of [
          question.prompt,
          ...question.choices,
          question.because,
        ]) {
          expect(text, article.id).not.toContain('—');
          expect(text.trim(), article.id).not.toBe('');
        }
      }
    }
  });

  test('teaches a wrong pick, saves the star on the third pick, and Back still closes the reader', async ({
    page,
  }) => {
    const whale = STARTER_ARTICLES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const quizData = whale.quiz!;

    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    const quiz = reader.locator('[data-reader-quiz]');
    await expect(quiz).toBeVisible();
    await expect(quiz.locator('#reader-quiz-title')).toHaveText(
      copy.explore.quizTitle,
    );
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(1),
    );
    expect(await quiz.innerText()).not.toContain('—');

    // Every choice is a 56px target inside the quiz card.
    const choices = quiz.locator('[data-quiz-choice]');
    await expect(choices).toHaveCount(3);
    const quizBox = await quiz.boundingBox();
    expect(quizBox).not.toBeNull();
    for (const choice of await choices.all()) {
      const box = await choice.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
      expect(box!.x).toBeGreaterThanOrEqual(quizBox!.x - 1);
      expect(box!.x + box!.width).toBeLessThanOrEqual(
        quizBox!.x + quizBox!.width + 1,
      );
    }

    const choose = (text: string) =>
      quiz.getByRole('button', { name: text, exact: true });

    // Question 1: a wrong pick shows the right answer and the story sentence.
    const first = quizData[0];
    const wrongChoice = first.choices[(first.answer + 1) % 3];
    const correctText = first.choices[first.answer];
    await choose(wrongChoice).click();
    const feedback = quiz.locator('[data-quiz-feedback]');
    await expect(feedback).toBeVisible();
    await expect(quiz.locator('[data-quiz-result]')).toHaveText(
      copy.explore.quizWrong.replace('{answer}', correctText),
    );
    await expect(feedback).toContainText(first.because);
    await expect(choose(wrongChoice)).toHaveAttribute(
      'data-choice-state',
      'wrong',
    );
    await expect(choose(correctText)).toHaveAttribute(
      'data-choice-state',
      'correct',
    );
    for (const button of await choices.all()) {
      await expect(button).toBeDisabled();
    }
    expect(
      await page.evaluate((key) => localStorage.getItem(key), STARS_KEY),
    ).toBeNull();

    // Question 2: a right pick gives calm praise.
    await quiz.locator('[data-quiz-next]').click();
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(2),
    );
    const second = quizData[1];
    await choose(second.choices[second.answer]).click();
    await expect(quiz.locator('[data-quiz-feedback]')).toContainText(
      copy.explore.quizCorrect,
    );
    await expect(quiz.locator('[data-quiz-feedback]')).toContainText(
      second.because,
    );
    expect(
      await page.evaluate((key) => localStorage.getItem(key), STARS_KEY),
    ).toBeNull();

    // No celebrating Rex before the third answer unlocks the star.
    await expect(quiz.locator('[data-quiz-celebrate]')).toHaveCount(0);
    await expect(
      quiz.locator('[data-rex-pose="celebrating"]'),
    ).toHaveCount(0);

    // Question 3: the star is saved on the third pick and shown as earned.
    await quiz.locator('[data-quiz-next]').click();
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(3),
    );
    const third = quizData[2];
    await choose(third.choices[third.answer]).click();
    const stored = await page.evaluate(
      (key) => localStorage.getItem(key),
      STARS_KEY,
    );
    expect(stored).not.toBeNull();
    expect(JSON.parse(stored!)).toEqual({ version: 1, stars: ['blue-whale'] });
    const done = quiz.locator('[data-quiz-done]');
    await expect(done).toBeVisible();
    await expect(done.locator('[data-quiz-earned]')).toHaveText(
      copy.explore.quizEarned,
    );
    await expect(done).toContainText(copy.explore.quizEarnedNote);

    // T-MASCOT1c: celebrating Rex pops in beside the earned star, decorative
    // only, and fits inside the quiz card on both viewports.
    const celebrateRex = done.locator('[data-rex-pose="celebrating"]');
    await expect(celebrateRex).toHaveCount(1);
    await expect(celebrateRex).toBeVisible();
    await expect(celebrateRex).toHaveAttribute('alt', '');
    await expect(celebrateRex).toHaveAttribute('aria-hidden', 'true');
    // Let the one-shot pop-in settle before measuring the mascot box.
    await celebrateRex.evaluate(async (node) => {
      await Promise.all(
        node.getAnimations().map((animation) =>
          animation.finished.catch(() => undefined),
        ),
      );
    });
    const celebrateBox = await celebrateRex.boundingBox();
    const quizFrame = await quiz.boundingBox();
    expect(celebrateBox).not.toBeNull();
    expect(quizFrame).not.toBeNull();
    expect(celebrateBox!.width).toBeGreaterThanOrEqual(60);
    expect(celebrateBox!.x).toBeGreaterThanOrEqual(quizFrame!.x);
    expect(celebrateBox!.x + celebrateBox!.width).toBeLessThanOrEqual(
      quizFrame!.x + quizFrame!.width + 1,
    );
    const retry = quiz.locator('[data-quiz-retry]');
    const retryBox = await retry.boundingBox();
    expect(retryBox).not.toBeNull();
    expect(retryBox!.height).toBeGreaterThanOrEqual(56);

    // One Back closes the reader instead of leaving the app.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // Reopening the story remembers the saved star on the quiz header.
    await page.locator('[data-article-open="blue-whale"]').click();
    await expect(reader).toBeVisible();
    await expect(quiz.locator('[data-quiz-saved]')).toContainText(
      copy.explore.quizSaved,
    );
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(1),
    );
  });

  test('Try again shuffles answers, resets progress, keeps the star, and uses one row of 3 on tablet', async ({
    page,
  }, testInfo) => {
    const whale = STARTER_ARTICLES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const quizData = whale.quiz!;

    await page.goto('/');
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    const quiz = reader.locator('[data-reader-quiz]');
    await expect(quiz).toBeVisible();
    const choose = (text: string) =>
      quiz.getByRole('button', { name: text, exact: true });

    // Remember question 1's answer order before finishing and retrying.
    const readOrder = async () =>
      (await quiz.locator('[data-quiz-choice]').allInnerTexts()).map((text) =>
        text.trim(),
      );
    const before = await readOrder();
    expect(new Set(before)).toEqual(new Set(quizData[0].choices));

    // Finish the quiz correctly.
    for (let index = 0; index < quizData.length; index += 1) {
      const question = quizData[index];
      await choose(question.choices[question.answer]).click();
      if (index < quizData.length - 1) {
        await quiz.locator('[data-quiz-next]').click();
      }
    }
    await expect(quiz.locator('[data-quiz-done]')).toBeVisible();
    await expect(
      quiz.locator('[data-quiz-done] [data-rex-pose="celebrating"]'),
    ).toHaveCount(1);

    await quiz.locator('[data-quiz-retry]').click();
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(1),
    );
    await expect(quiz.locator('[data-quiz-done]')).toHaveCount(0);
    await expect(
      quiz.locator('[data-rex-pose="celebrating"]'),
    ).toHaveCount(0);
    await expect(quiz.locator('[data-quiz-saved]')).toContainText(
      copy.explore.quizSaved,
    );
    const after = await readOrder();
    expect(after).not.toEqual(before);
    expect(new Set(after)).toEqual(new Set(before));
    expect(
      await page.evaluate((key) => localStorage.getItem(key), STARS_KEY),
    ).not.toBeNull();

    // Choice layout: single full-width column on phone, 3 across on tablet.
    const buttons = quiz.locator('[data-quiz-choice]');
    await expect(buttons).toHaveCount(3);
    const boxes = await Promise.all(
      (await buttons.all()).map((button) => button.boundingBox()),
    );
    for (const box of boxes) {
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    const container = await quiz
      .locator('.reader__quiz-choices')
      .boundingBox();
    expect(container).not.toBeNull();
    if (testInfo.project.name === 'phone') {
      for (const box of boxes) {
        expect(box!.width).toBeGreaterThanOrEqual(container!.width - 2);
      }
      expect(boxes[1]!.y).toBeGreaterThanOrEqual(
        boxes[0]!.y + boxes[0]!.height - 1,
      );
    } else {
      for (const box of boxes) {
        expect(Math.abs(box!.y - boxes[0]!.y)).toBeLessThan(2);
      }
      expect(boxes[1]!.x).toBeGreaterThanOrEqual(
        boxes[0]!.x + boxes[0]!.width - 1,
      );
      expect(boxes[2]!.x).toBeGreaterThanOrEqual(
        boxes[1]!.x + boxes[1]!.width - 1,
      );
    }
    const overflow = await quiz.evaluate(
      (node) => node.scrollWidth - node.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    expect(await quiz.innerText()).not.toContain('—');

    await page.goBack();
    await expect(reader).toBeHidden();
  });
});
