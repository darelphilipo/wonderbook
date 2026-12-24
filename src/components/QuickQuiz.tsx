/**
 * T-ARCH3b: Quick Quiz at the end of a story, moved out of ExploreShelf
 * without changing copy, markup or behavior.
 */
import { useEffect, useRef, useState } from 'react';
import {
  ArrowClockwise,
  ArrowRight,
  CheckCircle,
  CursorClick,
  Star,
} from '@phosphor-icons/react';
import {
  earnStar,
  hasEarnedStar,
  type QuizQuestion,
} from '../content/explore';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { RexMascot } from './RexMascot';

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
 * Quick Quiz at the end of a story (T6a). Three calm questions, no timer and
 * no lost stars: a wrong pick shows the right answer plus a line from the
 * story, and the story star is saved the moment the last answer is picked.
 */
export function QuickQuiz({
  articleId,
  questions,
  readDone = false,
  onReadIt,
  onStarEarned,
  onQuizFinished,
}: {
  articleId: string;
  questions: QuizQuestion[];
  /** T-POLISH27a: hide the read button once the story already has its stamp. */
  readDone?: boolean;
  /** Same mark-read handler as the story's main I read it! button. */
  onReadIt?: () => void;
  onStarEarned?: () => void;
  /** T-FIX54a: check for earned badges right after the last answer. */
  onQuizFinished?: () => void;
}) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [orders, setOrders] = useState<number[][]>(() =>
    questions.map((question) => question.choices.map((_, index) => index)),
  );
  const [earnedNow, setEarnedNow] = useState(false);
  const [starSaved, setStarSaved] = useState(() => hasEarnedStar(articleId));
  const nextRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  const total = questions.length;
  const question = questions[questionIndex];
  const isLast = questionIndex === total - 1;
  const order =
    orders[questionIndex] ?? question.choices.map((_, index) => index);
  const answered = picked !== null;
  const correctOriginal = question.answer;
  const correctText = question.choices[correctOriginal];
  const pickedCorrect = answered && picked === correctOriginal;

  const choose = (originalIndex: number) => {
    if (answered) return;
    // Save on the third pick before any state change or animation can freeze.
    if (isLast) {
      earnStar(articleId);
      // T-FIX22: refresh the header star right away, while the story is open.
      onStarEarned?.();
      // T-FIX54a: check badges right after the last answer is done.
      onQuizFinished?.();
      // T-SOUND1b: the star unlock is the one big win in a story, so play
      // the celebration earcon instead of a plain tap.
      playSound('celebration');
    } else {
      playSound(originalIndex === correctOriginal ? 'tap' : 'gentle-try-again');
    }
    void hapticTap();
    setPicked(originalIndex);
    if (isLast) {
      setStarSaved(true);
      setEarnedNow(true);
    }
  };

  // T-POLISH19: after an answer, the note and Next button can land behind the
  // phone tab bar. Keep Next above that bar, scrolling calmly unless the kid
  // asked for reduced motion.
  // T-POLISH27a: on the last answer keep the quiz end panel (with I read it!)
  // clear of the phone tab bar too.
  useEffect(() => {
    if (!answered) return;
    const frame = window.requestAnimationFrame(() => {
      const reduced = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      const target = isLast ? doneRef.current : nextRef.current;
      target?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: reduced ? 'auto' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [answered, isLast, questionIndex]);

  const nextQuestion = () => {
    playSound('tap');
    void hapticTap();
    setQuestionIndex((index) => Math.min(index + 1, total - 1));
    setPicked(null);
  };

  const tryAgain = () => {
    playSound('tap');
    void hapticTap();
    setOrders((current) =>
      questions.map((item, index) => {
        const previous =
          current[index] ?? item.choices.map((_, choiceIndex) => choiceIndex);
        return shuffleChoices(previous);
      }),
    );
    setQuestionIndex(0);
    setPicked(null);
    setEarnedNow(false);
  };

  return (
    <section
      className="reader__quiz"
      data-reader-quiz
      aria-labelledby="reader-quiz-title"
    >
      <div className="reader__quiz-head">
        <h3 className="reader__quiz-title" id="reader-quiz-title">
          {copy.explore.quizTitle}
        </h3>
        <p className="reader__quiz-progress" data-quiz-progress>
          {format(copy.explore.quizProgress, {
            current: questionIndex + 1,
            total,
          })}
        </p>
      </div>

      {starSaved && !earnedNow && (
        <p className="reader__quiz-saved" data-quiz-saved>
          <Star weight="fill" aria-hidden="true" focusable="false" />
          <span>{copy.explore.quizSaved}</span>
        </p>
      )}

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
          const state = !answered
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
              data-choice-state={state}
              data-choice-faded={faded ? 'true' : undefined}
              disabled={answered}
              onClick={() => choose(originalIndex)}
            >
              <span>{question.choices[originalIndex]}</span>
              {answered && isCorrect && (
                <CheckCircle weight="fill" aria-hidden="true" focusable="false" />
              )}
              {state === 'wrong' && (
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

      {answered && (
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
      )}

      {answered && !isLast && (
        <button
          ref={nextRef}
          type="button"
          className="wb-btn wb-btn--gold reader__quiz-next"
          data-quiz-next
          onClick={nextQuestion}
        >
          <span>{copy.explore.quizNext}</span>
          <ArrowRight weight="bold" aria-hidden="true" focusable="false" />
        </button>
      )}

      {answered && isLast && (
        <div className="reader__quiz-done" data-quiz-done ref={doneRef}>
          <div className="reader__quiz-celebrate" data-quiz-celebrate>
            <div className="reader__quiz-celebrate-body">
              <p className="reader__quiz-earned" data-quiz-earned>
                <Star weight="fill" aria-hidden="true" focusable="false" />
                <span>{copy.explore.quizEarned}</span>
              </p>
            </div>
            {/* T-MASCOT1c: Rex celebrates only when the star just unlocked. */}
            {earnedNow && (
              <RexMascot pose="celebrating" className="rex--quiz" />
            )}
          </div>
          {/* T-POLISH27a: stamp the story right where the quiz ends, using the
              same gold button and handler as the one below the quiz. */}
          {!readDone && onReadIt && (
            <button
              type="button"
              className="wb-btn wb-btn--gold reader__read-it-btn reader__quiz-read-it"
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
            onClick={tryAgain}
          >
            <ArrowClockwise weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.quizTryAgain}</span>
          </button>
        </div>
      )}
    </section>
  );
}
