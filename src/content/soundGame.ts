/**
 * T7c / T-SOUND2a: Guess the Sound round picker, kept free of React and Vite
 * globals so the no-repeat and fairness rules can be checked alone.
 *
 * Each shuffle cycle plays every eligible sound once before any repeat, and a
 * fresh cycle never starts with the sound that just played. A sound is eligible
 * only when it has at least 2 fair wrong choices: same `kind`, and not alike in
 * either direction.
 */
export const GUESS_CHOICE_COUNT = 3;

export type GuessSoundInfo = {
  id: string;
  kind: string;
  alike?: readonly string[];
};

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

function uniqueSounds(
  sounds: readonly GuessSoundInfo[],
): Map<string, GuessSoundInfo> {
  const byId = new Map<string, GuessSoundInfo>();
  for (const sound of sounds) {
    if (!sound || typeof sound.id !== 'string') continue;
    if (!byId.has(sound.id)) byId.set(sound.id, sound);
  }
  return byId;
}

/**
 * Fair wrong choices for an answer: same kind and never alike in either
 * direction, so an alike pair never meets in one round.
 */
export function fairWrongChoices(
  answer: GuessSoundInfo,
  sounds: readonly GuessSoundInfo[],
): GuessSoundInfo[] {
  const answerAlike = new Set(answer.alike ?? []);
  return sounds.filter((other) => {
    if (other.id === answer.id) return false;
    if (other.kind !== answer.kind) return false;
    if (answerAlike.has(other.id)) return false;
    if ((other.alike ?? []).includes(answer.id)) return false;
    return true;
  });
}

/** True when at least one sound has 2 fair wrong choices to play a round. */
export function hasGuessRound(sounds: readonly GuessSoundInfo[]): boolean {
  const unique = [...uniqueSounds(sounds).values()];
  return unique.some(
    (sound) => fairWrongChoices(sound, unique).length >= GUESS_CHOICE_COUNT - 1,
  );
}

/**
 * Draw the next mystery sound and 3 distinct choices that include it.
 * Returns null when no sound has at least 2 fair wrong choices, so broken or
 * tiny data never renders a broken round.
 */
export function nextGuessRound(
  sounds: readonly GuessSoundInfo[],
  state: GuessPickerState,
  random: () => number = Math.random,
): { round: GuessRound; next: GuessPickerState } | null {
  const unique = [...uniqueSounds(sounds).values()];
  if (unique.length < GUESS_CHOICE_COUNT) return null;

  const fairByAnswer = new Map<string, GuessSoundInfo[]>();
  const eligible: string[] = [];
  for (const sound of unique) {
    const fair = fairWrongChoices(sound, unique);
    fairByAnswer.set(sound.id, fair);
    if (fair.length >= GUESS_CHOICE_COUNT - 1) eligible.push(sound.id);
  }
  if (eligible.length === 0) return null;

  const eligibleSet = new Set(eligible);
  let queue = [
    ...new Set(state.queue.filter((id) => eligibleSet.has(id))),
  ];
  if (queue.length === 0) {
    queue = shuffle(eligible, random);
    if (queue.length > 1 && queue[0] === state.lastId) {
      const roll = Math.min(0.999999999, Math.max(0, random()));
      const swapAt = 1 + Math.floor(roll * (queue.length - 1));
      [queue[0], queue[swapAt]] = [queue[swapAt], queue[0]];
    }
  }

  const answerId = queue[0];
  const rest = queue.slice(1);
  const wrongPool = shuffle(fairByAnswer.get(answerId) ?? [], random);
  const wrongIds = wrongPool
    .slice(0, GUESS_CHOICE_COUNT - 1)
    .map((sound) => sound.id);
  const choiceIds = shuffle([answerId, ...wrongIds], random);

  return {
    round: { answerId, choiceIds },
    next: { queue: rest, lastId: answerId },
  };
}
