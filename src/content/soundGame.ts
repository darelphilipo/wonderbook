/**
 * T7c: Guess the Sound round picker, kept free of React and Vite globals so
 * the no-repeat rules can be checked alone. Each shuffle cycle plays every
 * sound once before any repeat, and a fresh cycle never starts with the sound
 * that just played.
 */
export const GUESS_CHOICE_COUNT = 3;

export type GuessRound = {
  answerId: string;
  choiceIds: string[];
};

export type GuessPickerState = {
  /** Sound ids still waiting to be the answer in this shuffle cycle. */
  queue: string[];
  /** The last answer played, so a new cycle never starts on the same sound. */
  lastId: string | null;
};

export function createGuessPicker(): GuessPickerState {
  return { queue: [], lastId: null };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const roll = Math.min(0.999999999, Math.max(0, random()));
    const j = Math.floor(roll * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Draw the next mystery sound and 3 distinct choices that include it.
 * Returns null when the library has fewer than 3 sounds, so broken or tiny
 * data never renders a broken round.
 */
export function nextGuessRound(
  soundIds: readonly string[],
  state: GuessPickerState,
  random: () => number = Math.random,
): { round: GuessRound; next: GuessPickerState } | null {
  const unique = [...new Set(soundIds)];
  if (unique.length < GUESS_CHOICE_COUNT) return null;
  const known = new Set(unique);

  let queue = [...new Set(state.queue.filter((id) => known.has(id)))];
  if (queue.length === 0) {
    queue = shuffle(unique, random);
    if (queue.length > 1 && queue[0] === state.lastId) {
      const roll = Math.min(0.999999999, Math.max(0, random()));
      const swapAt = 1 + Math.floor(roll * (queue.length - 1));
      [queue[0], queue[swapAt]] = [queue[swapAt], queue[0]];
    }
  }

  const answerId = queue[0];
  const rest = queue.slice(1);
  const wrongPool = shuffle(
    unique.filter((id) => id !== answerId),
    random,
  );
  const choiceIds = shuffle(
    [answerId, ...wrongPool.slice(0, GUESS_CHOICE_COUNT - 1)],
    random,
  );

  return {
    round: { answerId, choiceIds },
    next: { queue: rest, lastId: answerId },
  };
}
