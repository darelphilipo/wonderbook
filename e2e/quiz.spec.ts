/* Quick quiz. */
import { expect, test } from '@playwright/test';
import {
  FULL_STORIES,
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
} from './helpers';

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
        await wrongButton.evaluate((node) => getComputedStyle(node).color),
      ),
    ).toBe(normalizeCssColor(await computedToken(page, '--jewel-wonders-lip')));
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
    expect(quizReadBox!.height).toBeGreaterThanOrEqual(56);
    expect(quizReadBox!.y + quizReadBox!.height).toBeLessThanOrEqual(
      retryBox!.y + 1,
    );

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

  test('header level updates while the story is open', async ({ page }) => {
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
    await expect(trigger).toHaveAttribute('data-level', '2');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('2');
    await expect(trigger).toHaveAttribute('aria-label', 'Level 2');
    await expect(trigger).toHaveAccessibleName('Level 2');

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
    await reader.locator('[data-read-shorter="top"]').click();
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

  test('Play again shuffles answers, resets progress, keeps the star, and uses one row of 3 on tablet', async ({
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
    await expect(page.locator('[data-quiz-page]')).toBeHidden();
    await expect(reader).toBeVisible();
    await expect(starBadge).toBeVisible();
    await page.goBack();
    await expect(starBadge).toHaveCount(0);
    await expect(reader).toBeVisible();
    await page.goBack();
    await expect(reader).toBeHidden();
  });
});
