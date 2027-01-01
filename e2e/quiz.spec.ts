/* Quick quiz. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
  FULL_STORIES,
  SETUP_KEY,
  computedToken,
  contrastRatio,
  copy,
  normalizeCssColor,
  reloadSettled,
  seedKidMode,
  showAllCards,
  trophiesButton,
  openAllStories,
  openQuiz,
  searchFor,
} from './helpers';

const STARS_KEY = 'wonderbook.stars.v1';

function quizProgress(current: number): string {
  return copy.explore.quizProgress
    .replace('{current}', String(current))
    .replace('{total}', '3');
}

/** Real-pixel contrast for one text element: hides text, samples its box. */
async function pixelTextContrast(page: Page, target: Locator): Promise<number> {
  await target.scrollIntoViewIfNeeded();
  const color = await target.evaluate((node) => getComputedStyle(node).color);
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.id = 't-new15b-hide-text';
    style.textContent = `
      *, *::before, *::after {
        color: transparent !important;
        -webkit-text-fill-color: transparent !important;
        text-shadow: none !important;
      }
    `;
    document.head.appendChild(style);
  });
  try {
    const shot = await target.screenshot({ type: 'png' });
    const stats = await sharp(shot).stats();
    const background = `rgb(${stats.channels
      .slice(0, 3)
      .map((channel) => Math.round(channel.mean))
      .join(', ')})`;
    return contrastRatio(color, background);
  } finally {
    await page.evaluate(() => {
      document.getElementById('t-new15b-hide-text')?.remove();
    });
  }
}

test.describe('WonderBook Quick Quiz (T6a)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('every Starter story ships three grounded kid-safe quiz questions', () => {
    const checkQuestions = (
      articleId: string,
      questions: { prompt: string; choices: string[]; answer: number; because: string }[],
    ) => {
      expect(questions, articleId).toHaveLength(3);
      for (const question of questions) {
        expect(question.prompt.trim(), articleId).not.toBe('');
        expect(question.choices, articleId).toHaveLength(3);
        expect(new Set(question.choices).size, question.prompt).toBe(3);
        expect(question.answer, question.prompt).toBeGreaterThanOrEqual(0);
        expect(question.answer, question.prompt).toBeLessThan(3);
        expect(question.because.trim(), question.prompt).not.toBe('');
        for (const text of [
          question.prompt,
          ...question.choices,
          question.because,
        ]) {
          expect(text, articleId).not.toContain('—');
          expect(text.trim(), articleId).not.toBe('');
        }
      }
    };

    for (const article of FULL_STORIES) {
      // Starter pack stories ship one quiz, used for both reading levels.
      expect(article.scholarQuiz, article.id).toBeUndefined();
      checkQuestions(article.id, article.quiz ?? []);
    }
  });

  test('Dinosaur shelf stories say they were not dinosaurs at both levels', () => {
    for (const id of ['megalodon', 'woolly-mammoth', 'saber-toothed-cat']) {
      const article = FULL_STORIES.find((item) => item.id === id)!;
      expect(article.body, id).toContain('not a dinosaur');
      expect(article.scholarBody, id).toContain('not a dinosaur');
    }
  });

  test('teaches a wrong pick, saves the star on the third pick, and Back still closes the reader', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const quizData = whale.quiz!;

    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();

    // T-NEW15a: the story holds one yellow quiz card that opens the quiz page.
    const card = page.locator('[data-quiz-card]');
    await expect(card).toContainText(copy.explore.quizTitle);
    await expect(card.locator('[data-quiz-card-line]')).toHaveText(
      copy.explore.quizBoxLine.replace('{count}', '3'),
    );
    const openButton = card.locator('[data-quiz-open]');
    await expect(openButton).toHaveText(copy.explore.quizStart);
    const openBox = await openButton.boundingBox();
    expect(openBox).not.toBeNull();
    expect(openBox!.height).toBeGreaterThanOrEqual(56);
    const cardStyle = await card.evaluate((node) => {
      const style = getComputedStyle(node);
      return { background: style.backgroundColor, color: style.color };
    });
    expect(normalizeCssColor(cardStyle.background)).toBe(
      normalizeCssColor(await computedToken(page, '--accent-gold')),
    );
    expect(cardStyle.color).toBe(
      await computedToken(page, '--ink-on-gold'),
    );

    const quiz = await openQuiz(page);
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
      expect(box!.height).toBeGreaterThanOrEqual(72);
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
    // Sit the answer choices near the bottom edge, as when a kid scrolls down.
    await choose(wrongChoice).evaluate((node) => {
      const scroller = node.closest<HTMLElement>('[data-modal-body]');
      if (!scroller) return;
      const tabbar = document.querySelector<HTMLElement>('.tabbar');
      const fixedBar =
        tabbar && getComputedStyle(tabbar).position === 'fixed' ? tabbar : null;
      const limit = fixedBar
        ? fixedBar.getBoundingClientRect().top
        : window.innerHeight;
      const rect = node.getBoundingClientRect();
      scroller.scrollTop += rect.bottom - limit + 12;
    });
    await choose(wrongChoice).click();
    const feedback = quiz.locator('[data-quiz-feedback]');
    await expect(feedback).toBeVisible();
    await expect(quiz.locator('[data-quiz-result]')).toHaveText(
      copy.explore.quizWrong.replace('{answer}', correctText),
    );
    await expect(feedback).toContainText(first.because);
    // T-POLISH14: a wrong pick carries a `Your pick` tag, never colour alone.
    const wrongButton = quiz.locator('[data-choice-state="wrong"]');
    await expect(wrongButton).toHaveAttribute(
      'data-choice-state',
      'wrong',
    );
    const pickTag = wrongButton.locator('[data-quiz-pick]');
    await expect(pickTag).toBeVisible();
    await expect(pickTag).toHaveText(copy.explore.quizYourPick);
    await expect(pickTag.locator('svg')).toHaveCount(1);
    await expect(quiz.locator('[data-quiz-pick]')).toHaveCount(1);
    await expect(choose(correctText)).toHaveAttribute(
      'data-choice-state',
      'correct',
    );
    await expect(
      quiz.locator('[data-choice-state="correct"] [data-quiz-pick]'),
    ).toHaveCount(0);
    // T-POLISH16a: the untouched option fades a little but stays 4.5:1,
    // while the picked wrong option and the right answer stay full.
    const untouchedIndex = [0, 1, 2].find(
      (index) => index !== first.answer && first.choices[index] !== wrongChoice,
    )!;
    const untouched = choose(first.choices[untouchedIndex]);
    const fadedStyle = await untouched.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        color: style.color,
        borderColor: style.borderTopColor,
        background: style.backgroundColor,
      };
    });
    expect(
      await untouched.getAttribute('data-choice-faded'),
    ).toBe('true');
    expect(fadedStyle.color).not.toBe(
      await computedToken(page, '--ink-primary'),
    );
    expect(fadedStyle.borderColor).not.toBe(
      await computedToken(page, '--border-card'),
    );
    expect(
      contrastRatio(fadedStyle.color, fadedStyle.background),
    ).toBeGreaterThanOrEqual(4.5);
    await expect(wrongButton).not.toHaveAttribute('data-choice-faded', 'true');
    await expect(choose(correctText)).not.toHaveAttribute(
      'data-choice-faded',
      'true',
    );
    expect(
      normalizeCssColor(
        await wrongButton.evaluate(
          (node) => getComputedStyle(node).borderTopColor,
        ),
      ),
    ).toBe(
      normalizeCssColor(await computedToken(page, '--jewel-wonders-ink')),
    );
    expect(
      normalizeCssColor(
        await choose(correctText).evaluate(
          (node) => getComputedStyle(node).borderTopColor,
        ),
      ),
    ).toBe(
      normalizeCssColor(await computedToken(page, '--jewel-explore-ink')),
    );
    // T-NEW15b: the sheet rises from the bottom and the choices scroll clear.
    const sheet = quiz.locator('[data-quiz-sheet]');
    await expect(sheet).toBeVisible();
    await expect
      .poll(async () => {
        const sheetBox = await sheet.boundingBox();
        if (!sheetBox) return false;
        const choiceBoxes = await Promise.all(
          (await choices.all()).map((choice) => choice.boundingBox()),
        );
        if (choiceBoxes.some((box) => !box)) return false;
        return choiceBoxes.every(
          (box) => box!.y + box!.height <= sheetBox.y + 1,
        );
      })
      .toBe(true);
    for (const button of await choices.all()) {
      await expect(button).toBeDisabled();
    }
    expect(
      await page.evaluate((key) => localStorage.getItem(key), STARS_KEY),
    ).toBeNull();

    // T-POLISH19: the answer note and Next button are in view above the phone
    // tab bar, so Next can be tapped right away without more scrolling.
    const nextButton = quiz.locator('[data-quiz-next]');
    await expect(nextButton).toBeVisible();
    await expect
      .poll(async () => {
        const nextBox = await nextButton.boundingBox();
        const noteBox = await feedback.boundingBox();
        if (!nextBox || !noteBox) return false;
        const viewport = page.viewportSize()!;
        const limit = viewport.height;
        // 1px tolerance for subpixel scroll rounding at the page edge.
        return (
          nextBox.y >= 0 &&
          nextBox.y + nextBox.height <= limit + 1 &&
          noteBox.y >= 0 &&
          noteBox.y + noteBox.height <= limit + 1
        );
      })
      .toBe(true);
    const nextBox = (await nextButton.boundingBox())!;
    await page.touchscreen.tap(
      nextBox.x + nextBox.width / 2,
      nextBox.y + nextBox.height / 2,
    );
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
    // T-POLISH16a: the picked right choice stays full; the other two fade.
    await expect(
      choose(second.choices[second.answer]),
    ).not.toHaveAttribute('data-choice-faded', 'true');
    await expect(quiz.locator('[data-choice-faded="true"]')).toHaveCount(2);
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
    await expect(done).not.toContainText('on this device');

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
    await expect(retry).toContainText(copy.explore.quizTryAgain);
    const retryBox = await retry.boundingBox();
    expect(retryBox).not.toBeNull();
    expect(retryBox!.height).toBeGreaterThanOrEqual(56);

    // T-FIX38c: First Star waits while the full-page quiz is open. Back closes
    // only the quiz, then First Star shows over the story, then Back closes it.
    const starBadge = page.locator('[data-badge-celebration="first-star"]');
    await expect(starBadge).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(starBadge).toBeVisible();
    await page.goBack();
    await expect(starBadge).toHaveCount(0);
    await expect(reader).toBeVisible();

    // The next Back closes the reader instead of leaving the app.
    await page.goBack();
    await expect(reader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();

    // Reopening the story shows the saved star line and Play again button.
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    await expect(reader).toBeVisible();
    await expect(card.locator('[data-quiz-card-saved]')).toContainText(
      copy.explore.quizSaved,
    );
    await expect(card.locator('[data-quiz-open]')).toHaveText(
      copy.explore.quizTryAgain,
    );
    const reopenQuiz = await openQuiz(page);
    await expect(reopenQuiz.locator('[data-quiz-saved]')).toContainText(
      copy.explore.quizSaved,
    );
    await expect(reopenQuiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(1),
    );
  });

  test('quiz end shows I read it! in view, stamps the story, and hides it when already read', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const storyRead = reader.locator('[data-read-it]');
    await expect(storyRead).toBeVisible();
    const storyReadLook = await storyRead.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        background: style.backgroundColor,
        color: style.color,
        radius: style.borderRadius,
      };
    });
    const storyReadBox = await storyRead.boundingBox();
    expect(storyReadBox).not.toBeNull();
    expect(storyReadBox!.height).toBeGreaterThanOrEqual(60);
    expect(normalizeCssColor(storyReadLook.background)).toBe(
      normalizeCssColor(await computedToken(page, '--jewel-explore-dark')),
    );
    expect(normalizeCssColor(storyReadLook.color)).toBe(
      normalizeCssColor(await computedToken(page, '--ink-on-jewel')),
    );
    expect(
      contrastRatio(storyReadLook.color, storyReadLook.background),
    ).toBeGreaterThanOrEqual(4.5);
    const quiz = await openQuiz(page);
    const answerAll = async () => {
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
    };

    await answerAll();
    const done = quiz.locator('[data-quiz-done]');
    await expect(done).toBeVisible();

    // A finished quiz never marks the story read by itself.
    expect(
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem('wonderbook.read.v1') ?? '[]'),
      ),
    ).toEqual([]);

    // New cards wait while the full-page quiz is open (T-FIX38c).
    const firstStar = page.locator('[data-badge-celebration="first-star"]');
    await expect(firstStar).toHaveCount(0);

    const quizRead = quiz.locator('[data-quiz-read-it]');
    await expect(quizRead).toBeVisible();
    await expect(quizRead).toHaveText(copy.explore.readItButton);
    const retry = quiz.locator('[data-quiz-retry]');
    const quizReadBox = await quizRead.boundingBox();
    const retryBox = await retry.boundingBox();
    expect(quizReadBox).not.toBeNull();
    expect(retryBox).not.toBeNull();
    expect(quizReadBox!.height).toBeGreaterThanOrEqual(60);
    // The story and quiz I read it! buttons share one green class and look.
    const quizReadLook = await quizRead.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        background: style.backgroundColor,
        color: style.color,
        radius: style.borderRadius,
      };
    });
    expect(normalizeCssColor(quizReadLook.background)).toBe(
      normalizeCssColor(storyReadLook.background),
    );
    expect(normalizeCssColor(quizReadLook.color)).toBe(
      normalizeCssColor(storyReadLook.color),
    );
    expect(quizReadLook.radius).toBe(storyReadLook.radius);
    expect(Math.abs(quizReadBox!.height - storyReadBox!.height)).toBeLessThanOrEqual(
      1,
    );
    // First on phones, on the left on tablets. Never on top of Play again.
    if ((page.viewportSize()?.width ?? 0) >= 900) {
      expect(Math.abs(quizReadBox!.y - retryBox!.y)).toBeLessThanOrEqual(1);
      expect(quizReadBox!.x + quizReadBox!.width).toBeLessThanOrEqual(
        retryBox!.x + 1,
      );
    } else {
      expect(quizReadBox!.y + quizReadBox!.height).toBeLessThanOrEqual(
        retryBox!.y + 1,
      );
    }

    // It sits fully in view without scrolling on the quiz page.
    const viewport = page.viewportSize()!;
    const limit = viewport.height;
    expect(quizReadBox!.y).toBeGreaterThanOrEqual(0);
    expect(quizReadBox!.y + quizReadBox!.height).toBeLessThanOrEqual(
      limit + 1,
    );

    // Tapping it stamps the story in both places and updates the saved read.
    await quizRead.click();
    await expect(quiz.locator('[data-quiz-read-it]')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() =>
          JSON.parse(localStorage.getItem('wonderbook.read.v1') ?? '[]'),
        ),
      )
      .toEqual([whale.id]);
    await expect(firstStar).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();
    const readIt = reader.locator('[data-reader-read-it]');
    await expect(readIt).toHaveAttribute('data-story-read', 'true');
    await expect(readIt.locator('[data-read-it]')).toHaveCount(0);
    const stamp = readIt.locator('[data-read-it-done]');
    await expect(stamp).toBeVisible();
    await expect(
      stamp.locator(`[data-read-it-stamp="${whale.id}"]`),
    ).toBeVisible();
    await expect(firstStar).toBeVisible();
    await firstStar.locator('[data-badge-dismiss]').click();
    await expect(firstStar).toHaveCount(0);
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    const levelCard = page.locator('[data-level-celebration="2"]');
    await expect(levelCard).toBeVisible();
    await page.goBack();
    await expect(levelCard).toHaveCount(0);
    await expect(reader).toBeVisible();

    // Once the story is already read, the quiz end has no read button.
    await page.goBack();
    await expect(reader).toBeHidden();
    await reloadSettled(page);
    await openAllStories(page);
    await showAllCards(page.locator('[data-explore-shelf]'));
    await page.locator('[data-article-open="blue-whale"]').click();
    const again = page.getByRole('dialog', { name: whale.title });
    await expect(again).toBeVisible();
    const againQuiz = await openQuiz(page);
    const questions = whale.quiz!;
    for (let index = 0; index < questions.length; index += 1) {
      const question = questions[index];
      await againQuiz
        .getByRole('button', {
          name: question.choices[question.answer],
          exact: true,
        })
        .click();
      if (index < questions.length - 1) {
        await againQuiz.locator('[data-quiz-next]').click();
      }
    }
    await expect(againQuiz.locator('[data-quiz-done]')).toBeVisible();
    await expect(againQuiz.locator('[data-quiz-read-it]')).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(again).toBeVisible();
    await expect(again.locator('[data-read-it]')).toHaveCount(0);
    await expect(again.locator('[data-read-it-done]')).toBeVisible();
  });

  test('header level updates while the story is open', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.read.v1')) return;
      window.localStorage.setItem(
        'wonderbook.read.v1',
        JSON.stringify(['emperor-penguin']),
      );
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
    await expect(trigger).toHaveAttribute('aria-label', 'Level 1');

    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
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

    // One read + one star = 15 XP reaches Level 2 while the story stays open.
    // T-NEW21a: on phones the button lives on Explore home, so the saved
    // level shows there once the story and shelf page close.
    if (testInfo.project.name !== 'phone') {
      await expect(trigger).toHaveAttribute('data-level', '2');
      await expect(trigger.locator('.trophies-trigger__count')).toHaveText(
        '2',
      );
      await expect(trigger).toHaveAttribute('aria-label', 'Level 2');
      await expect(trigger).toHaveAccessibleName('Level 2');
    } else {
      await expect
        .poll(() =>
          page.evaluate(() =>
            JSON.parse(
              localStorage.getItem('wonderbook.level.v1') ?? 'null',
            ),
          ),
        )
        .toMatchObject({ version: 2, highest: 2 });
    }

    const firstStar = page.locator('[data-badge-celebration="first-star"]');
    await expect(firstStar).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(firstStar).toBeVisible();
    await firstStar.locator('[data-badge-dismiss]').click();
    await expect(firstStar).toHaveCount(0);
    const levelCard = page.locator('[data-level-celebration="2"]');
    await expect(levelCard).toBeVisible();
    await page.goBack();
    await expect(levelCard).toHaveCount(0);
    await expect(reader).toBeVisible();

    if (testInfo.project.name === 'phone') {
      await page.goBack();
      await expect(reader).toBeHidden();
      await page.locator('[data-shelf-back]').click();
      await expect(page.locator('[data-explore-home]')).toBeVisible();
      await expect(trigger).toHaveAttribute('data-level', '2');
      await expect(trigger.locator('.trophies-trigger__count')).toHaveText(
        '2',
      );
      await expect(trigger).toHaveAttribute('aria-label', 'Level 2');
      await expect(trigger).toHaveAccessibleName('Level 2');
    }
  });

  test('Scholar kids and Try-the-Scholar use the same quiz and Deep Diver reads are saved', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const cheetah = FULL_STORIES.find(
      (article) => article.id === 'cheetah',
    )!;
    const scholarKey = 'wonderbook.scholar.v1';
    const storedScholar = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? '[]'),
        scholarKey,
      );

    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    let quiz = await openQuiz(page);
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      whale.quiz![0].prompt,
    );
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();

    // Explorer kids finish the story then try the Scholar version. Opening the
    // longer story does not count it until the kid taps I read it! there.
    await reader.locator('[data-read-it]').click();
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    await reader.locator('[data-try-scholar]').click();
    quiz = await openQuiz(page);
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      whale.quiz![0].prompt,
    );
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    expect(await storedScholar()).toEqual([]);
    await reader.locator('[data-read-it]').click();
    await expect.poll(storedScholar).toEqual(['blue-whale']);
    const levelCard = page.locator('[data-level-celebration="2"]');
    await expect(levelCard).toBeVisible();
    await levelCard.locator('[data-badge-dismiss]').click();
    await expect(levelCard).toHaveCount(0);

    // One Back closes the reader instead of leaving the app.
    await page.goBack();
    await expect(reader).toBeHidden();

    // Scholar-level kids open straight into the Scholar quiz, and finishing a
    // story in Scholar mode records another Deep Diver read.
    await page.evaluate(() =>
      localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({ readingLevel: 'scholar', setupComplete: true }),
      ),
    );
    await reloadSettled(page);
    await openAllStories(page);
    await page.locator('[data-article-open="cheetah"]').click();
    const scholarReader = page.getByRole('dialog', { name: cheetah.title });
    const scholarQuiz = await openQuiz(page);
    await expect(scholarQuiz.locator('[data-quiz-question]')).toHaveText(
      cheetah.quiz![0].prompt,
    );
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(scholarReader).toBeVisible();
    await scholarReader.locator('[data-read-it]').click();
    await expect.poll(storedScholar).toEqual(['blue-whale', 'cheetah']);
    await page.goBack();
    await expect(scholarReader).toBeHidden();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
  });

  test('Switching between the shorter and longer story keeps the quiz question and answer', async ({
    page,
  }) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const quizData = whale.quiz!;

    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    let quiz = await openQuiz(page);
    const choose = (text: string) =>
      quiz.getByRole('button', { name: text, exact: true });

    // Move to question 2 and pick a wrong answer so feedback is showing.
    const first = quizData[0];
    await choose(first.choices[first.answer]).click();
    await quiz.locator('[data-quiz-next]').click();
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(2),
    );
    const second = quizData[1];
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      second.prompt,
    );
    const secondWrong = second.choices[(second.answer + 1) % 3];
    await choose(secondWrong).click();
    const wrongNote = copy.explore.quizWrong.replace(
      '{answer}',
      second.choices[second.answer],
    );
    await expect(quiz.locator('[data-quiz-result]')).toHaveText(wrongNote);

    // Back closes only the quiz; marking the shorter story read comes next.
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();
    await reader.locator('[data-read-it]').click();
    const firstStory = page.locator(
      '[data-badge-celebration="first-story"]',
    );
    await expect(firstStory).toBeVisible();
    await firstStory.locator('[data-badge-dismiss]').click();
    await expect(firstStory).toHaveCount(0);
    const offer = reader.locator('[data-try-scholar]');
    await expect(offer).toBeVisible();
    await offer.click();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'scholar',
    );
    quiz = await openQuiz(page);
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(2),
    );
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      second.prompt,
    );
    await expect(quiz.locator('[data-quiz-result]')).toHaveText(wrongNote);
    await expect(quiz.locator('[data-choice-state="wrong"]')).toContainText(
      secondWrong,
    );
    await expect(quiz.locator('[data-quiz-next]')).toBeVisible();

    // Swap back to the shorter story: still on question 2, answer kept.
    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await reader.locator('.story-bar [data-read-shorter="bar"]').click();
    await expect(reader.locator('[data-reader-tier]')).toHaveAttribute(
      'data-reader-tier',
      'explorer',
    );
    quiz = await openQuiz(page);
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(2),
    );
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      second.prompt,
    );
    await expect(quiz.locator('[data-quiz-result]')).toHaveText(wrongNote);

    // Next moves on to question 3, not back to question 1.
    await quiz.locator('[data-quiz-next]').click();
    await expect(quiz.locator('[data-quiz-progress]')).toHaveText(
      quizProgress(3),
    );
    await expect(quiz.locator('[data-quiz-question]')).toHaveText(
      quizData[2].prompt,
    );

    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await page.goBack();
    await expect(reader).toBeHidden();
  });

  test('Play again shuffles answers, resets progress, keeps the star, and keeps the photo beside the answers on tablet', async ({
    page,
  }, testInfo) => {
    const whale = FULL_STORIES.find(
      (article) => article.id === 'blue-whale',
    )!;
    const quizData = whale.quiz!;

    await page.goto('/');
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    const quiz = await openQuiz(page);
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

    // T-FIX38c: First Star waits while the full-page quiz is open, so Play
    // again works right away and the card shows once the quiz closes.
    const starBadge = page.locator('[data-badge-celebration="first-star"]');
    await expect(starBadge).toHaveCount(0);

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

    // Choice layout: one full-width stack on phone, beside the photo on tablet.
    const buttons = quiz.locator('[data-quiz-choice]');
    await expect(buttons).toHaveCount(3);
    const boxes = await Promise.all(
      (await buttons.all()).map((button) => button.boundingBox()),
    );
    for (const box of boxes) {
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(72);
    }
    const container = await quiz
      .locator('.reader__quiz-choices')
      .boundingBox();
    expect(container).not.toBeNull();
    const photoBox = await quiz.locator('[data-quiz-photo]').boundingBox();
    expect(photoBox).not.toBeNull();
    for (const box of boxes) {
      expect(box!.width).toBeGreaterThanOrEqual(container!.width - 2);
    }
    expect(boxes[1]!.y).toBeGreaterThanOrEqual(
      boxes[0]!.y + boxes[0]!.height - 1,
    );
    expect(boxes[2]!.y).toBeGreaterThanOrEqual(
      boxes[1]!.y + boxes[1]!.height - 1,
    );

    // The star is already there, so the end of a replay never gives it again.
    for (let index = 0; index < quizData.length; index += 1) {
      const question = quizData[index];
      await choose(question.choices[question.answer]).click();
      if (index < quizData.length - 1) {
        await quiz.locator('[data-quiz-next]').click();
      }
    }
    await expect(quiz.locator('[data-quiz-earned]')).toHaveText(
      copy.explore.quizSaved,
    );
    await expect(
      quiz.locator('[data-rex-pose="celebrating"]'),
    ).toHaveCount(0);
    if (testInfo.project.name === 'phone') {
      expect(boxes[0]!.y).toBeGreaterThanOrEqual(
        photoBox!.y + photoBox!.height - 1,
      );
    } else {
      for (const box of boxes) {
        expect(box!.x).toBeGreaterThanOrEqual(
          photoBox!.x + photoBox!.width - 1,
        );
      }
    }
    const overflow = await quiz.evaluate(
      (node) => node.scrollWidth - node.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    expect(await quiz.innerText()).not.toContain('—');

    await page.goBack();
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(starBadge).toBeVisible();
    await page.goBack();
    await expect(starBadge).toHaveCount(0);
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
  });

test('quiz page uses the shelf dark color, top bars, photo ring and rising answer sheet', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
  await page.goto('/');
  await openAllStories(page);
  await page.locator('[data-article-open="blue-whale"]').click();
  const reader = page.getByRole('dialog', { name: whale.title });
  await expect(reader).toBeVisible();
  const quiz = await openQuiz(page);

  const shelfDark = normalizeCssColor(
    await computedToken(page, '--jewel-explore-dark'),
  );
  const panel = page.locator('.quiz-page__panel');
  expect(
    normalizeCssColor(
      await panel.evaluate((node) => getComputedStyle(node).backgroundColor),
    ),
  ).toBe(shelfDark);
  const topBar = page.locator('.quiz-page__bar');
  expect(
    normalizeCssColor(
      await topBar.evaluate((node) => getComputedStyle(node).backgroundColor),
    ),
  ).toBe(shelfDark);

  const close = topBar.locator('[data-overlay-close]');
  const closeBox = await close.boundingBox();
  expect(closeBox).not.toBeNull();
  expect(closeBox!.width).toBeGreaterThanOrEqual(56);
  expect(closeBox!.height).toBeGreaterThanOrEqual(56);
  expect(
    normalizeCssColor(
      await close.evaluate((node) => getComputedStyle(node).backgroundColor),
    ),
  ).toBe(normalizeCssColor(await computedToken(page, '--ink-on-header')));
  expect(
    normalizeCssColor(
      await close.evaluate((node) => getComputedStyle(node).color),
    ),
  ).toBe(normalizeCssColor(await computedToken(page, '--bg-header')));

  const bars = topBar.locator('[data-quiz-bar]');
  await expect(bars).toHaveCount(3);
  await expect(topBar.locator('[data-quiz-bar][data-reached="true"]')).toHaveCount(1);
  expect(
    normalizeCssColor(
      await bars.first().evaluate((node) => getComputedStyle(node).backgroundColor),
    ),
  ).toBe(normalizeCssColor(await computedToken(page, '--accent-gold')));
  await expect(topBar.locator('.quiz-page__star')).toHaveCount(1);

  await expect(quiz.locator('[data-quiz-photo] img')).toHaveAttribute(
    'src',
    /blue-whale/,
  );
  const photoBox = await quiz.locator('[data-quiz-photo]').boundingBox();
  expect(photoBox).not.toBeNull();
  expect(photoBox!.width).toBe(176);
  expect(photoBox!.height).toBe(176);
  await expect(quiz.locator('[data-rex-pose="thinking"]')).toBeVisible();

  const question = quiz.locator('[data-quiz-question]');
  expect(
    normalizeCssColor(
      await question.evaluate((node) => getComputedStyle(node).color),
    ),
  ).toBe(normalizeCssColor(await computedToken(page, '--ink-on-header')));
  expect(
    await question.evaluate((node) => getComputedStyle(node).textAlign),
  ).toBe('center');

  const choice = quiz.locator('[data-quiz-choice]').first();
  expect(
    normalizeCssColor(
      await choice.evaluate((node) => getComputedStyle(node).backgroundColor),
    ),
  ).toBe(normalizeCssColor(await computedToken(page, '--surface-card')));
  const radiusLg = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue('--radius-lg')
      .trim(),
  );
  expect(
    await choice.evaluate((node) => getComputedStyle(node).borderRadius),
  ).toBe(radiusLg);

  const first = whale.quiz![0];
  const wrong = first.choices[(first.answer + 1) % 3];
  await quiz.getByRole('button', { name: wrong, exact: true }).click();
  const sheet = quiz.locator('[data-quiz-sheet]');
  await expect(sheet).toBeVisible();
  const radiusSheet = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue('--radius-sheet')
      .trim(),
  );
  const sheetLook = await sheet.evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      background: style.backgroundColor,
      radius: style.borderTopLeftRadius,
      animation: style.animationName,
    };
  });
  expect(normalizeCssColor(sheetLook.background)).toBe(
    normalizeCssColor(await computedToken(page, '--surface-card')),
  );
  expect(sheetLook.radius).toBe(radiusSheet);
  expect(sheetLook.animation).toBe('quiz-sheet-up');
  expect(
    await quiz
      .locator('[data-choice-state="correct"]')
      .evaluate((node) => getComputedStyle(node).animationName),
  ).toBe('quiz-answer-pop');
  expect(
    await quiz
      .locator('[data-choice-state="wrong"]')
      .evaluate((node) => getComputedStyle(node).animationName),
  ).toBe('none');

  await sheet.locator('[data-quiz-next]').click();
  await expect(quiz.locator('[data-quiz-progress]')).toHaveText(quizProgress(2));
  await expect(topBar.locator('[data-quiz-bar][data-reached="true"]')).toHaveCount(2);
});

test('reduced motion turns off the right answer pop and the sheet rise', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
  await page.goto('/');
  await openAllStories(page);
  await page.locator('[data-article-open="blue-whale"]').click();
  const reader = page.getByRole('dialog', { name: whale.title });
  await expect(reader).toBeVisible();
  const quiz = await openQuiz(page);
  const first = whale.quiz![0];
  await quiz
    .getByRole('button', {
      name: first.choices[(first.answer + 1) % 3],
      exact: true,
    })
    .click();
  await expect(quiz.locator('[data-quiz-sheet]')).toBeVisible();
  expect(
    await quiz
      .locator('[data-choice-state="correct"]')
      .evaluate((node) => getComputedStyle(node).animationName),
  ).toBe('none');
  expect(
    await quiz
      .locator('[data-quiz-sheet]')
      .evaluate((node) => getComputedStyle(node).animationName),
  ).toBe('none');
});

test('every quiz answer sheet keeps its buttons above the Android buttons', async ({
  page,
}) => {
  await page.goto('/');
  await page.addStyleTag({
    content:
      ':root { --safe-area-inset-top: 32px; --safe-area-inset-bottom: 64px; }',
  });
  await searchFor(page, 'Blue Whale');
  await page.locator('[data-article-open="blue-whale"]').first().click();
  const quiz = await openQuiz(page);
  const sheet = quiz.locator('[data-quiz-sheet]');
  for (let index = 0; index < 3; index += 1) {
    await quiz.locator('[data-quiz-choice]').nth(index).click();
    await expect(sheet).toBeVisible();
    const free = await page.evaluate(() => window.innerHeight - 64);
    // The rise takes a moment, so wait until every button is clear.
    await expect
      .poll(() =>
        sheet
          .locator('button')
          .evaluateAll((nodes) =>
            Math.max(...nodes.map((node) => node.getBoundingClientRect().bottom)),
          ),
      )
      .toBeLessThanOrEqual(free);
    if (index < 2) await quiz.locator('[data-quiz-next]').click();
  }
  expect(await sheet.locator('button').count()).toBeGreaterThanOrEqual(1);
});

test('quiz stage centers on a sideways tablet with Android safe areas, leaving no blank lower half', async ({
  page,
}) => {
  await page.goto('/');
  await page.addStyleTag({
    content:
      ':root { --safe-area-inset-top: 24px; --safe-area-inset-bottom: 48px; }',
  });
  await searchFor(page, 'Blue Whale');
  await page.locator('[data-article-open="blue-whale"]').first().click();
  const quiz = await openQuiz(page);
  const geometry = await page.evaluate(() => {
    const body = document
      .querySelector('.quiz-page__panel [data-modal-body]')
      ?.getBoundingClientRect();
    const stage = document
      .querySelector('[data-quiz-page] .reader__quiz-stage')
      ?.getBoundingClientRect();
    if (!body || !stage) return null;
    return {
      body: { top: body.top, bottom: body.bottom, height: body.height },
      stage: { top: stage.top, bottom: stage.bottom },
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      width: window.innerWidth,
    };
  });
  expect(geometry).not.toBeNull();
  expect(geometry!.overflow).toBeLessThanOrEqual(1);
  if (geometry!.width >= 900) {
    expect(geometry!.stage.top).toBeGreaterThanOrEqual(geometry!.body.top - 1);
    expect(geometry!.stage.bottom).toBeLessThanOrEqual(
      geometry!.body.bottom + 1,
    );
    const stageCenter = (geometry!.stage.top + geometry!.stage.bottom) / 2;
    const bodyCenter = (geometry!.body.top + geometry!.body.bottom) / 2;
    expect(Math.abs(stageCenter - bodyCenter)).toBeLessThanOrEqual(4);
    const blankBelow = geometry!.body.bottom - geometry!.stage.bottom;
    expect(blankBelow).toBeLessThanOrEqual(geometry!.body.height * 0.35);
  }
  await expect(quiz.locator('[data-quiz-choice]')).toHaveCount(3);
});

async function checkQuizFit(
  page: Page,
  quiz: Locator,
  width: number,
): Promise<void> {
  const question = quiz.locator('[data-quiz-question]');
  await expect(question).toBeVisible();
  const questionFit = await question.evaluate((node) => ({
    overflow: node.scrollWidth - node.clientWidth,
    wrap: getComputedStyle(node).overflowWrap,
    size: parseFloat(getComputedStyle(node).fontSize),
  }));
  expect(questionFit.overflow).toBeLessThanOrEqual(1);
  expect(questionFit.wrap).not.toBe('anywhere');
  expect(questionFit.size).toBeGreaterThanOrEqual(14);

  for (const choice of await quiz.locator('[data-quiz-choice]').all()) {
    await choice.scrollIntoViewIfNeeded();
    const box = await choice.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(-1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    const fit = await choice.evaluate((node) => ({
      overflow: node.scrollWidth - node.clientWidth,
      height: node.getBoundingClientRect().height,
      wrap: getComputedStyle(node).overflowWrap,
    }));
    expect(fit.overflow).toBeLessThanOrEqual(1);
    expect(fit.height).toBeGreaterThanOrEqual(72);
    expect(fit.wrap).not.toBe('anywhere');
  }

  const pageOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(pageOverflow).toBeLessThanOrEqual(1);
  const scrollerOverflow = await quiz.evaluate((node) => {
    const scroller = node.closest('[data-modal-body]');
    return scroller ? scroller.scrollWidth - scroller.clientWidth : 0;
  });
  expect(scrollerOverflow).toBeLessThanOrEqual(1);
}

async function expectControlInView(
  page: Page,
  control: Locator,
  width: number,
): Promise<void> {
  await control.scrollIntoViewIfNeeded();
  const box = await control.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
  const height = await page.evaluate(() => window.innerHeight);
  expect(box!.y).toBeGreaterThanOrEqual(-1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(height + 1);
}

for (const size of [
  { label: '360x740', width: 360, height: 740 },
  { label: '1200x640', width: 1200, height: 640 },
]) {
  test(`every answer shows at first and the kid's own pick stays clear of the top bar at ${size.label}`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'custom viewport runs once');
    await page.setViewportSize({ width: size.width, height: size.height });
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
    await searchFor(page, 'Blue Whale');
    await page.locator('[data-article-open="blue-whale"]').first().click();
    const quiz = await openQuiz(page);
    const questions = FULL_STORIES.find((item) => item.id === 'blue-whale')!
      .quiz!;
    // Nothing pushes an answer under the edge before the kid has tapped.
    const lastAnswer = (await quiz
      .locator('[data-quiz-choice]')
      .last()
      .boundingBox())!;
    expect(lastAnswer.y + lastAnswer.height).toBeLessThanOrEqual(size.height);

    for (const [index, question] of questions.entries()) {
      // The top answer is the first to slide under the bar.
      await quiz.locator('[data-quiz-choice]').first().click();
      const sheet = quiz.locator('[data-quiz-sheet]');
      await expect(sheet).toContainText(question.because);
      await expect
        .poll(async () => {
          const bar = (await page.locator('.quiz-page__bar').boundingBox())!;
          const box = (await quiz
            .locator('[data-quiz-choice]')
            .first()
            .boundingBox())!;
          const last = (await quiz
            .locator('[data-quiz-choice]')
            .last()
            .boundingBox())!;
          const cover = (await sheet.boundingBox())!;
          return (
            box.y >= bar.y + bar.height && last.y + last.height <= cover.y + 1
          );
        })
        .toBe(true);
      if (index < questions.length - 1) {
        await quiz.locator('[data-quiz-next]').click();
      }
    }
  });

  test(`the longest quiz question and answers can all be reached at ${size.label} with Extra large text`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'custom viewport runs once');
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.addInitScript((key) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
          theme: 'storybook',
        }),
      );
    }, SETUP_KEY);

    const longestQuestion = FULL_STORIES.flatMap((article) =>
      (article.quiz ?? []).map((question) => ({ article, question })),
    ).sort((a, b) => b.question.prompt.length - a.question.prompt.length)[0];
    const longestAnswer = FULL_STORIES.flatMap((article) =>
      (article.quiz ?? []).flatMap((question) =>
        question.choices.map((text) => ({ article, text })),
      ),
    ).sort((a, b) => b.text.length - a.text.length)[0];

    const openStoryQuiz = async (articleId: string) => {
      const story = FULL_STORIES.find((item) => item.id === articleId)!;
      await searchFor(page, story.title);
      const card = page.locator(`[data-article-open="${articleId}"]`).first();
      await expect(card).toBeVisible();
      await card.click();
      await expect(
        page.getByRole('dialog', { name: story.title }),
      ).toBeVisible();
      return openQuiz(page);
    };

    await page.goto('/');
    const questionQuiz = await openStoryQuiz(longestQuestion.article.id);
    const questions = longestQuestion.article.quiz!;
    for (let index = 0; index < questions.length; index += 1) {
      await checkQuizFit(page, questionQuiz, size.width);
      const question = questions[index];
      await questionQuiz
        .getByRole('button', {
          name: question.choices[question.answer],
          exact: true,
        })
        .click();
      const sheet = questionQuiz.locator('[data-quiz-sheet]');
      await expect(sheet).toBeVisible();
      await expect
        .poll(async () => {
          const sheetBox = await sheet.boundingBox();
          if (!sheetBox) return false;
          const boxes = await Promise.all(
            (
              await questionQuiz.locator('[data-quiz-choice]').all()
            ).map((choice) => choice.boundingBox()),
          );
          return boxes.every(
            (box) => box && box.y + box.height <= sheetBox.y + 1,
          );
        })
        .toBe(true);
      if (index < questions.length - 1) {
        const next = questionQuiz.locator('[data-quiz-next]');
        await expectControlInView(page, next, size.width);
        await next.click();
      } else {
        const done = questionQuiz.locator('[data-quiz-done]');
        await expect(done).toBeVisible();
        await expectControlInView(
          page,
          done.locator('[data-quiz-read-it]'),
          size.width,
        );
        await expectControlInView(
          page,
          done.locator('[data-quiz-retry]'),
          size.width,
        );
      }
    }

    await page.goto('/');
    const answerQuiz = await openStoryQuiz(longestAnswer.article.id);
    const answerQuestions = longestAnswer.article.quiz!;
    const answerQuestionIndex = answerQuestions.findIndex((question) =>
      question.choices.includes(longestAnswer.text),
    );
    expect(answerQuestionIndex).toBeGreaterThanOrEqual(0);
    for (let index = 0; index < answerQuestions.length; index += 1) {
      await checkQuizFit(page, answerQuiz, size.width);
      const question = answerQuestions[index];
      const hasLongest = question.choices.includes(longestAnswer.text);
      if (hasLongest) {
        const choice = answerQuiz.getByRole('button', {
          name: longestAnswer.text,
          exact: true,
        });
        await choice.scrollIntoViewIfNeeded();
        const box = await choice.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(-1);
        expect(box!.x + box!.width).toBeLessThanOrEqual(size.width + 1);
      }
      if (index >= answerQuestionIndex) break;
      await answerQuiz
        .getByRole('button', {
          name: question.choices[question.answer],
          exact: true,
        })
        .click();
      await answerQuiz.locator('[data-quiz-next]').click();
    }
  });
}

for (const look of ['day', 'space'] as const) {
  test(`${look === 'day' ? 'Day' : 'Space'} quiz page text keeps 4.5 to 1 pixel contrast`, async ({
    page,
  }) => {
    const whale = FULL_STORIES.find((article) => article.id === 'blue-whale')!;
    await page.goto('/');
    if (look === 'space') {
      await page.evaluate(() =>
        document.documentElement.setAttribute('data-theme', 'space'),
      );
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
    }
    await openAllStories(page);
    await page.locator('[data-article-open="blue-whale"]').click();
    const reader = page.getByRole('dialog', { name: whale.title });
    await expect(reader).toBeVisible();
    const quiz = await openQuiz(page);

    expect(
      await pixelTextContrast(page, quiz.locator('[data-quiz-question]')),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      await pixelTextContrast(
        page,
        quiz.locator('[data-quiz-choice]').first(),
      ),
    ).toBeGreaterThanOrEqual(4.5);

    const first = whale.quiz![0];
    await quiz
      .getByRole('button', {
        name: first.choices[(first.answer + 1) % 3],
        exact: true,
      })
      .click();
    await expect(quiz.locator('[data-quiz-sheet]')).toBeVisible();
    for (const target of [
      quiz.locator('[data-quiz-result]'),
      quiz.locator('.reader__quiz-why'),
      quiz.locator('[data-quiz-next]'),
    ]) {
      expect(await pixelTextContrast(page, target)).toBeGreaterThanOrEqual(4.5);
    }
  });
}

  test('a starred quiz replay keeps Star earned! and all answers whole above the answer sheet on a phone with Android safe areas', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'custom phone viewport runs once');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((starsKey) => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
      window.localStorage.setItem(
        starsKey,
        JSON.stringify({ version: 1, stars: ['blue-whale'] }),
      );
    }, STARS_KEY);
    await page.goto('/');
    await page.addStyleTag({
      content:
        ':root { --safe-area-inset-top: 24px; --safe-area-inset-bottom: 48px; }',
    });
    await searchFor(page, 'Blue Whale');
    await page.locator('[data-article-open="blue-whale"]').first().click();
    const quiz = await openQuiz(page);
    const saved = quiz.locator('[data-quiz-saved]');
    await expect(saved).toBeVisible();
    await quiz.locator('[data-quiz-choice]').first().click();
    const sheet = quiz.locator('[data-quiz-sheet]');
    await expect(sheet).toBeVisible();
    await expect
      .poll(async () => {
        const bar = (await page.locator('.quiz-page__bar').boundingBox())!;
        const cover = (await sheet.boundingBox())!;
        const boxes = await Promise.all(
          (await quiz.locator('[data-quiz-choice]').all()).map((choice) =>
            choice.boundingBox(),
          ),
        );
        return (
          boxes.every(
            (box) =>
              box &&
              box.y >= bar.y + bar.height - 1 &&
              box.y + box.height <= cover.y + 1,
          ) && (await saved.isVisible())
        );
      })
      .toBe(true);
    const geometry = await page.evaluate(() => {
      const scroller = document
        .querySelector('.quiz-page__panel > .modal__body')!
        .getBoundingClientRect();
      const star = document.querySelector('[data-quiz-saved]')!.getBoundingClientRect();
      const cover = document.querySelector('[data-quiz-sheet]')!.getBoundingClientRect();
      return { scrollerTop: scroller.top, starTop: star.top, starBottom: star.bottom, coverTop: cover.top };
    });
    expect(geometry.starTop).toBeGreaterThanOrEqual(geometry.scrollerTop - 1);
    expect(geometry.starBottom).toBeLessThanOrEqual(geometry.coverTop - 1);
    // The cut photo ring and peeking thinking Rex are gone once the sheet rises.
    await expect(quiz.locator('[data-quiz-photo]')).toBeHidden();
    await expect(quiz.locator('[data-rex-pose="thinking"]')).toBeHidden();
  });
});

test('a starred quiz answer on a large sideways tablet keeps Star earned! and the choices clear of the Android bars', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'custom tablet viewport runs once');
  await page.setViewportSize({ width: 1500, height: 940 });
  await page.addInitScript((starsKey) => {
    window.localStorage.setItem(
      'wonderbook.preferences.v1',
      JSON.stringify({
        readingLevel: 'explorer',
        textSize: 'xlarge',
        setupComplete: true,
      }),
    );
    window.localStorage.setItem(
      starsKey,
      JSON.stringify({ version: 1, stars: ['blue-whale'] }),
    );
  }, STARS_KEY);
  await page.goto('/');
  await page.addStyleTag({
    content:
      ':root { --safe-area-inset-top: 32px; --safe-area-inset-bottom: 64px; }',
  });
  await searchFor(page, 'Blue Whale');
  await page.locator('[data-article-open="blue-whale"]').first().click();
  const quiz = await openQuiz(page);
  const saved = quiz.locator('[data-quiz-saved]');
  await expect(saved).toContainText(copy.explore.quizSaved);
  await quiz.locator('[data-quiz-choice]').first().click();
  const sheet = quiz.locator('[data-quiz-sheet]');
  await expect(sheet).toBeVisible();
  await expect
    .poll(async () => {
      const bar = (await page.locator('.quiz-page__bar').boundingBox())!;
      const star = (await saved.boundingBox())!;
      const cover = (await sheet.boundingBox())!;
      const boxes = await Promise.all(
        (await quiz.locator('[data-quiz-choice]').all()).map((choice) =>
          choice.boundingBox(),
        ),
      );
      return (
        star.y >= bar.y + bar.height - 1 &&
        boxes.every(
          (box) =>
            box &&
            box.y >= star.y + star.height - 1 &&
            box.y + box.height <= cover.y + 1,
        )
      );
    })
    .toBe(true);
  const bottoms = await sheet.locator('button').evaluateAll((nodes) =>
    Math.max(...nodes.map((node) => node.getBoundingClientRect().bottom)),
  );
  expect(bottoms).toBeLessThanOrEqual(940 - 64 + 1);
});

test('a double tap on Next never picks an answer on the next question', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'sets its own screen size');
  await page.addInitScript((key) => {
    window.localStorage.setItem(
      key,
      JSON.stringify({ readingLevel: 'explorer', setupComplete: true }),
    );
  }, SETUP_KEY);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.addStyleTag({
    content:
      ':root { --safe-area-inset-top: 32px; --safe-area-inset-bottom: 48px; }',
  });
  await searchFor(page, 'Maglev Trains');
  await page.locator('[data-article-open="maglev-trains"]').first().click();
  const quiz = await openQuiz(page);
  const choices = quiz.locator('[data-quiz-choice]');
  await choices.first().click();
  const next = (await quiz.locator('[data-quiz-next]').boundingBox())!;
  const x = next.x + next.width / 2;
  const y = next.y + next.height / 2;
  await page.mouse.click(x, y, { clickCount: 2, delay: 20 });
  await expect(quiz.locator('[data-quiz-progress]')).toContainText('2');
  // The tap really landed on an answer, and it did not count.
  const onAnswer = await page.evaluate(
    (point) =>
      document
        .elementFromPoint(point.x, point.y)
        ?.closest('[data-quiz-choice]') != null,
    { x, y },
  );
  expect(onAnswer).toBe(true);
  await expect(quiz.locator('[data-quiz-sheet]')).toHaveCount(0);
  // A moment later the same spot answers as usual.
  await page.waitForTimeout(450);
  await page.mouse.click(x, y);
  await expect(quiz.locator('[data-quiz-sheet]')).toBeVisible();
});
