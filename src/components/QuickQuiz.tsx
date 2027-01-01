/**
 * T-ARCH3b: Quick Quiz at the end of a story, moved out of ExploreShelf
 * without changing copy, markup or behavior.
 * T-NEW15a: the quiz now opens in its own full page; its place is kept above
 * the page so closing it, Back or switching reading levels keeps progress.
 * T-NEW15b: the quiz page takes the shelf dark color, shows the story photo in
 * a ring, and reads answers on a white sheet rising from the bottom.
 */
import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import {
  ArrowClockwise,
  ArrowRight,
  CheckCircle,
  CursorClick,
  Star,
} from '@phosphor-icons/react';
import {
  articlePhotoAlt,
  articleThumbSrc,
  earnStar,
  type QuizQuestion,
  type StoryIndexEntry,
} from '../content/explore';
import { photoFocusStyle } from '../content/articleText';
import { useSecondTap } from '../hooks/useSecondTap';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { RexMascot } from './RexMascot';

/** Quiz place kept above the quiz page (T-NEW15a). */
export type QuizState = {
  questionIndex: number;
  picked: number | null;
  orders: number[][];
  earnedNow: boolean;
  starSaved: boolean;
};

/** One retry always changes the order so a kid never just replays positions. */
export function shuffleChoices(previous: number[]): number[] {
  const next = [...previous];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [next[index], next[swap]] = [next[swap], next[index]];
  }
  if (
    next.length > 1 &&
    next.every((value, index) => value === previous[index])
  ) {
    return [...next.slice(1), next[0]];
  }
  return next;
}

/**
 * Quick Quiz page (T6a / T-NEW15a / T-NEW15b). Three calm questions, no timer
 * and no lost stars: a wrong pick shows the right answer plus a line from the
 * story, and the story star is saved the moment the last answer is picked.
 */
export function QuickQuiz({
  articleId,
  article,
  questions,
  readDone = false,
  state,
  setState,
  onReadIt,
  onStarEarned,
  onQuizFinished,
}: {
  articleId: string;
  article: StoryIndexEntry;
  questions: QuizQuestion[];
  /** T-POLISH27a: hide the read button once the story already has its stamp. */
  readDone?: boolean;
  state: QuizState;
  setState: Dispatch<SetStateAction<QuizState>>;
  /** Same mark-read handler as the story's main I read it! button. */
  onReadIt?: () => void;
  onStarEarned?: () => void;
  /** T-FIX54a: check for earned badges right after the last answer. */
  onQuizFinished?: () => void;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const secondTap = useSecondTap();

  const total = questions.length;
  const safeIndex = Math.min(Math.max(state.questionIndex, 0), total - 1);
  const questionIndex = safeIndex;
  const picked = state.picked;
  const question = questions[questionIndex];
  const isLast = questionIndex === total - 1;
  const order =
    state.orders[questionIndex] ??
    question.choices.map((_, index) => index);
  const answered = picked !== null;
  const correctOriginal = question.answer;
  const correctText = question.choices[correctOriginal];
  const pickedCorrect = answered && picked === correctOriginal;
  const { earnedNow, starSaved } = state;

  const choose = (originalIndex: number) => {
    if (answered) return;
    // Save on the third pick before any state change or animation can freeze.
    if (isLast) {
      earnStar(articleId);
      // T-FIX22: refresh the header star right away, while the story is open.
      onStarEarned?.();
      // T-FIX54a: check badges right after the last answer is done.
      onQuizFinished?.();
    }
    // The star unlock is the one big win in a story, so play the star tune.
    // Playing again for a star the kid already has sounds like any answer.
    if (isLast && !starSaved) {
      playSound('star');
    } else {
      playSound(
        originalIndex === correctOriginal ? 'right' : 'gentle-try-again',
      );
    }
    void hapticTap();
    setState((current) => ({
      ...current,
      picked: originalIndex,
      starSaved: isLast ? true : current.starSaved,
      earnedNow: current.earnedNow || (isLast && !current.starSaved),
    }));
  };

  // T-NEW15b: after an answer the sheet rises from the bottom. Keep the right
  // answer and the kid's pick scrolled clear of it, and start each new question
  // at the top with the photo in view.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const root = rootRef.current;
      const scroller = root?.closest<HTMLElement>('[data-modal-body]');
      if (!root || !scroller) return;
      if (!answered) {
        root.style.paddingBottom = '';
        scroller.scrollTop = 0;
        return;
      }
      const sheet = sheetRef.current;
      if (!sheet) return;
      // Leave enough scroll room below the choices for the full sheet.
      root.style.paddingBottom = `${sheet.offsetHeight + 16}px`;
      const reduced = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      const sheetBottom = parseFloat(getComputedStyle(sheet).bottom) || 0;
      const sheetTop = window.innerHeight - sheetBottom - sheet.offsetHeight;
      const targets = root.querySelectorAll<HTMLElement>(
        '[data-quiz-choice]',
      );
      if (targets.length === 0) return;
      const lowest = Math.max(
        ...Array.from(targets, (node) => node.getBoundingClientRect().bottom),
      );
      const limit = sheetTop - 12;
      if (lowest > limit) {
        scroller.scrollTo({
          top: scroller.scrollTop + (lowest - limit),
          behavior: reduced ? 'auto' : 'smooth',
        });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [answered, isLast, questionIndex]);

  const nextQuestion = () => {
    playSound('tap');
    void hapticTap();
    setState((current) => ({
      ...current,
      questionIndex: Math.min(current.questionIndex + 1, total - 1),
      picked: null,
    }));
  };

  const tryAgain = () => {
    playSound('tap');
    void hapticTap();
    setState((current) => ({
      questionIndex: 0,
      picked: null,
      orders: questions.map((item, index) => {
        const previous =
          current.orders[index] ??
          item.choices.map((_, choiceIndex) => choiceIndex);
        return shuffleChoices(previous);
      }),
      earnedNow: false,
      starSaved: current.starSaved,
    }));
  };

  return (
    <section
      ref={rootRef}
      className="reader__quiz"
      data-reader-quiz
      aria-labelledby="reader-quiz-title"
    >
      <h3 className="sr-only" id="reader-quiz-title">
        {copy.explore.quizTitle}
      </h3>
      <p className="sr-only reader__quiz-progress" data-quiz-progress>
        {format(copy.explore.quizProgress, {
          current: questionIndex + 1,
          total,
        })}
      </p>

      {starSaved && !earnedNow && (
        <p className="reader__quiz-saved" data-quiz-saved>
          <Star weight="fill" aria-hidden="true" focusable="false" />
          <span>{copy.explore.quizSaved}</span>
        </p>
      )}

      <div className="reader__quiz-stage">
        <div className="reader__quiz-visual">
          <div className="reader__quiz-photo-ring" data-quiz-photo>
            <img
              className="reader__quiz-photo"
              src={articleThumbSrc(article)}
              alt={articlePhotoAlt(article)}
              style={photoFocusStyle(article)}
              draggable={false}
              decoding="async"
            />
          </div>
          <RexMascot pose="thinking" className="reader__quiz-rex" />
        </div>

        <div className="reader__quiz-main">
          <p
            className="reader__quiz-question"
            id="reader-quiz-question"
            data-quiz-question
          >
            {question.prompt}
          </p>

          <div
            className="reader__quiz-choices"
            role="group"
            aria-labelledby="reader-quiz-question"
          >
            {order.map((originalIndex) => {
              const isCorrect = originalIndex === correctOriginal;
              const stateName = !answered
                ? 'idle'
                : isCorrect
                  ? 'correct'
                  : originalIndex === picked
                    ? 'wrong'
                    : 'idle';
              const faded = answered && !isCorrect && originalIndex !== picked;
              return (
                <button
                  key={question.choices[originalIndex]}
                  type="button"
                  className="reader__quiz-choice"
                  data-quiz-choice
                  data-choice-state={stateName}
                  data-choice-faded={faded ? 'true' : undefined}
                  disabled={answered}
                  onClick={(event) => {
                    if (!secondTap.isSecondTap(event)) choose(originalIndex);
                  }}
                >
                  <span>{question.choices[originalIndex]}</span>
                  {answered && isCorrect && (
                    <CheckCircle
                      weight="fill"
                      aria-hidden="true"
                      focusable="false"
                    />
                  )}
                  {stateName === 'wrong' && (
                    <span className="reader__quiz-pick" data-quiz-pick>
                      <CursorClick
                        weight="duotone"
                        aria-hidden="true"
                        focusable="false"
                      />
                      <span>{copy.explore.quizYourPick}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {answered && (
        <div className="reader__quiz-sheet" data-quiz-sheet ref={sheetRef}>
          <div
            className="reader__quiz-feedback"
            data-quiz-feedback
            role="status"
            aria-live="polite"
          >
            <p
              className="reader__quiz-result"
              data-quiz-result={pickedCorrect ? 'correct' : 'wrong'}
            >
              {pickedCorrect
                ? copy.explore.quizCorrect
                : format(copy.explore.quizWrong, { answer: correctText })}
            </p>
            <p className="reader__quiz-why">
              <strong>{copy.explore.quizWhy}</strong> {question.because}
            </p>
          </div>

          {!isLast && (
            <button
              type="button"
              className="wb-btn wb-btn--gold reader__quiz-next"
              data-quiz-next
              onClick={(event) => {
                secondTap.mark(event);
                nextQuestion();
              }}
            >
              <span>{copy.explore.quizNext}</span>
              <ArrowRight weight="bold" aria-hidden="true" focusable="false" />
            </button>
          )}

          {isLast && (
            <div className="reader__quiz-done" data-quiz-done>
              <div className="reader__quiz-celebrate" data-quiz-celebrate>
                <div className="reader__quiz-celebrate-body">
                  <p className="reader__quiz-earned" data-quiz-earned>
                    <Star weight="fill" aria-hidden="true" focusable="false" />
                    <span>
                      {earnedNow
                        ? copy.explore.quizEarned
                        : copy.explore.quizSaved}
                    </span>
                  </p>
                </div>
                {/* T-MASCOT1c: Rex celebrates only when the star just unlocked. */}
                {earnedNow && (
                  <RexMascot pose="celebrating" className="rex--quiz" />
                )}
              </div>
              {/* T-POLISH27a: stamp the story right where the quiz ends, using
                  the same gold button and handler as the one below the quiz. */}
              {!readDone && onReadIt && (
                <button
                  type="button"
                  className="wb-btn reader__read-it-btn reader__quiz-read-it"
                  data-quiz-read-it
                  onClick={onReadIt}
                >
                  <CheckCircle
                    className="reader__read-it-check"
                    weight="bold"
                    aria-hidden="true"
                    focusable="false"
                  />
                  <span>{copy.explore.readItButton}</span>
                </button>
              )}
              <button
                type="button"
                className="wb-btn wb-btn--ghost reader__quiz-retry"
                data-quiz-retry
                onClick={(event) => {
                  secondTap.mark(event);
                  tryAgain();
                }}
              >
                <ArrowClockwise
                  weight="bold"
                  aria-hidden="true"
                  focusable="false"
                />
                <span>{copy.explore.quizTryAgain}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
