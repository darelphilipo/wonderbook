# PLAN REQUEST — T13b

> **Why Autopilot Paused:** T13b requires installing a native Capacitor plugin for Google Play In-App Review plus Google Play Billing wiring behind the parental gate; native plugin install hits the Complexity Gate.
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Play Families). Museum / NatGeo (`#FFFDF7`).
- **Store:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook + Parents' Corner lock; live tabs only.
- **Monetization:** Free Starter + bundled Packs + Pass (Billing `>= 8.0`); buy/restore/review gated.
- **Copy & Media:** US kid English, zero em dashes in Kid; media CC0/PD/CC BY/CC BY-SA; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); Atkinson Hyperlegible + Phosphor.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2, tts 8.0.2.
- **Audio:** 9 earcons; 56px mute; lazy `SoundLab` (4 habitats, 1 clip, wave, Guess game, credits); Rex pop.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off; `verify:android`.
- **Tests:** Playwright phone/tablet/wide; reloadSettled; saved-data fixture; theme contrast; color-mix colors normalized; smoke push, full+APK 5th; WCAG AA.
- **Gates:** `.so` 16 KB + APK/AAB; Lighthouse Perf/A11y ≥90, CLS <0.1; madge/jscpd <1%.
- **Budget:** JS <=190 KB, CSS <=23 KB gzip; build rejects story body in JS.

## Active Architecture & State Keys
- **Styles:** per-feature; tokens (Space solid navy, `--ink-lift`, ink-on-jewel/paper-well/stamp-ring); 56px; 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete, theme }`; theme applied pre-render.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays load.
  - `wonderbook.read.v1` / `scholar.v1`: finished/Scholar read IDs, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`sound.ts`): mute; `wonderbook.voice.v1` (`voice.ts`): `{ speed, voiceURI }`.
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: log, days, timer, Explore, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON.
- **Storage & readers:** `localStore.ts` door, per reader (`profiles.ts`, `p2~`); `savedCopy.ts` SQLite copy; 2+ readers: picture switch popup, gated `ReadersPanel` adds/edits/deletes (2 taps) up to 4, active locked.
- **Overlays & Back (`useOverlayHistory`, `Modal`):** Back/layer; trap/Escape/inert; title X; stale PIN cut.
- **Bar Repaint (`useBarRepaint.ts`):** fixed phone topbar + shell pad; repaint on tab/visibility, lazy, overlay close; no remount.
- **Error screens:** `ErrorBoundary` app/story/part (`resetKey`, Back); lazy parts stay small.
- **Photo Lightbox:** tap zoom (2.5/4x pan), 1x swipe + 56px arrows, count/credit; one Back closes.
- **Explore (`shelves.ts`):** shelf/controls/welcome/trail; 7px swipe; unread-first; favorites last; active chip in view; no snap.
- **Small phones (<360px):** hide name; icon-only Surprise; 6px gap 360+; compact Discovery; 19px logo <390.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px caption; 18px gap; 2 even/1 ≤420px; flip/swap; stamp; sr-only `, read`.
- **Read Aloud:** offline English; highlight/follow; bar + section play/pause; Parents' speed/voice; Read Myself Only hides it per reader.
- **Search:** index on first focus, 3+; 1-typo 4+ `fuzzyFields`; shelf starts; bold hits (10); glossary; restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; reasons same-shelf/linked; related say goesWell.
- **Surprise Me:** shelf/favorite pool; unread unseen first; 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears bar; end `I read it!` over `Play again`, hidden if read; star+Rex.
- **Notebook:** autosave 200/300; 8 colors (phone 7px, tablet 2x4, yellow ring); 375-389 Size+Tools; Undo/Redo/New; Saved; stamps.
- **Notebook parts:** `notebookCanvas.ts`, board/tools/stamps/actions/saved-notice, canvas hooks; lazy.
- **My saves:** dated cards; 1 col phone/2 equal tablet; empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke on top, replays on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (optional PIN) -> *Hand to Kid*; PIN/sum gate, 30s rest, level/text/sound/log/timer/credits/reset.
- **Parents' panels:** lazy `ReadersPanel`, `ParentPinPanel`, `ReadingLogPanel`, `ScreenTimePanel`, lazy `VoicePanel`, `CreditsPanel`.
- **Reading Log & Timer:** `forceTimeUp` over limit (tap opens next day); `useReadingTime` re-reads day; Back `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with story thumbs; each hop adds a Back step; needs cross-shelf link.
- **Guess the Sound (`GuessSound.tsx`, `soundGame.ts`):** 3 tiles, calm timer, forgiving picks, no early repeats, Back first.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, Back.
- **Progress/Trophies:** 10/all; jewels; closest; lone last; confetti 48; stamps; Pick a look: Storybook/Space free.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` v2 floor+card; `AppHeader` Medal; `LevelCard` first; goal/done bar.
- **Content:** 69 texts; checks spelling, grounding, 18w body, quotes, units, quizzes, photos, sounds, Top 10; no em dashes.
- **Top 10 (`Top10.tsx`, `top10Place.ts`, `records.ts`):** lazy 5-list tab, 10 cards (phone stack; tablet row); scroll back, Back.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; top10/cards/search/stamps.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; `FULL_STORIES`.
- **Photos:** extra 0-2 `{file,alt,caption}`; gate reads title/desc; paleoart alt; wide plates whole/blur/plain; space black.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T13b:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode). **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`.
- [ ] **T15 [research]:** Build **Interactive Solar System Orrery** (Space Pack centerpiece, 100% offline SVG/Canvas): animated orbiting planets with Play/Pause and speed toggle; tapping any planet opens its NASA photo, structured stats (e.g. Earths-inside scale), and full WonderBook story (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.
- [ ] **T-ARCH11:** Split `ParentsGate.tsx` (756 lines) by moving the attribution and privacy modal sections into a small shared component file; copy, data attributes and Back behavior unchanged.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-READER4 (Guess First, After Launch):** Pick only after P1 is Done. Before the story text, show a `Guess first!` card with `guess.question` and 3 choice buttons (56px). Picking one only marks it: no right or wrong, no stars, no score. When the kid taps `I read it` (or reaches the end of the story), show `You guessed X. The answer is Y!` with a happy note either way. A `Just read` button hides the card. Save the pick per story locally so a reopened story does not ask again. Hide the card when a story has no `guess`. Copy in `src/i18n/en.json`. Playwright on phone and tablet, including Back closing the story as before.
- [ ] **T-SCHOLAR2a (Harder Scholar Question: Format & Checks, After Launch):** Pick only after P1 is Done. Scholar kids now get the same 3 questions as Explorer kids. Add an optional `scholar_quiz_swap: { index, question: { prompt, choices, answer, because } }` pack field. Check it in `scripts/validate-content.mjs` (index 0 to 2, 3 choices, answer 0 to 2, a why or how prompt, different from every quiz and guess question) and in `scripts/check-grounding.mjs` (numbers in the source). Make `mapStoryBody` in `src/content/storyLoader.ts` build `scholarQuiz` by swapping that one question in. Write the swap for `blue-whale` only, and change the e2e test `Scholar kids and Try-the-Scholar use the same quiz...` back to checking the harder question for a story that has a swap; never skip or delete a test.
- [ ] **T-SCHOLAR2b (Harder Scholar Question, 10 Stories per Run, After Launch):** Do after T-SCHOLAR2a. Each run writes the swap for the next 10 stories in pack order, grounded only in `content/sources/<id>.txt` and following the Story quality and Answer spots rules used for the Starter stories, then runs `npm run build`. Keep this task In Progress with a Handoff (`N of 60 done. Next: <id>`) until all 60 have a swap, then move it to Done.
- [ ] **T-INK1 (Smooth Notebook Ink, After Launch):** Pick only after P1 is Done. Field Notebook strokes are drawn as straight lines between touch points (`paintStroke` in `src/components/FieldNotebook.tsx`), so fast lines look jagged. Use `perfect-freehand` (MIT, about 2 KB) to turn the same points into a smooth filled shape (`getStroke` with thinning about 0.5, smoothing 0.5, streamline 0.5, size from the chosen pen width) and fill it with `Path2D`. Keep the saved stroke format exactly as it is, so pages saved before this change still open and look right. Eraser, Undo, New page, fact card images and saving keep working. Keep under the T-PERF1 size budget. Tests on phone and tablet: a drawn stroke still saves and reloads, an old saved page from before the change still opens, Undo removes the last stroke.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T-ENGAGE2 (This Week Row):** Pick only after P1 is Done. Add 7 day circles (Monday to Sunday) to the My Trophies stats, from `wonderbook.days.v1` (T-FIX27). A day with reading gets a filled circle with a check, and today gets a ring. Line below: `You explored 3 days this week!`, or `Read a story to light up today!` when the week is empty. No flame, no streak count, no `keep it going`, no marks for missed days, nothing red. The row starts fresh each Monday without saying anything was lost. Use the device's local date. Playwright on phone and tablet, with a mocked clock for the Monday reset.
- [ ] **T-ENGAGE3a (Rex Grows With You, replaces T6c):** Pick only after P1 is Done. Rex earns gear as the kid levels up (T-LEVEL1a): backpack at Level 5, explorer hat at Level 15, compass at Level 30 (progress only goes up). Gear is simple original SVG, or CC0 / CC BY 3.0 Game-icons.net motifs credited in Parents' Corner, laid over the existing Rex WebP poses with an anchor per pose. No new Rex drawings and no AI art. Show Rex in his current gear at the top of My Trophies with `Rex grows when you read. Next: explorer hat at Level 15.` New gear plays the existing badge celebration card once. Save earned gear in `wonderbook.rex.v1`. Playwright on phone and tablet.
- [ ] **T-ENGAGE3b (Name Your Rex and Pick His Gear):** Do after T-ENGAGE3a. In My Trophies, the kid can rename Rex (letters and spaces only, 12 at most, default `Rex`, saved in `wonderbook.rex.v1`, one per profile once T10 is Done) and pick which earned gear he wears in a Back-aware sheet. G
... [truncated]
```

## File: `src/components/ParentsGate.tsx`
```tsx
import {
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  ArrowLeft,
  BookOpenText,
  SpeakerHigh,
  SpeakerSlash,
} from '@phosphor-icons/react';
import { readerName } from '../content/readers';
import { copy, format } from '../i18n';
import { hapticSuccess, hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { ErrorBoundary } from './ErrorBoundary';
import { Modal } from './Modal';
import {
  ParentGateForm,
  createChallenge,
  type Challenge,
  type GateMode,
} from './ParentGateForm';
import { ParentPinPanel } from './ParentPinPanel';
import { ReadingLogPanel } from './ReadingLogPanel';
import { ScreenTimePanel } from './ScreenTimePanel';
import {
  READING_LEVELS,
  TEXT_SIZES,
  type ReadingLevel,
  type TextSize,
} from '../storage/preferences';
import {
  LOCKOUT_MS,
  clearGateState,
  hasPin,
  loadGateState,
  saveGateState,
  verifyPin,
} from '../storage/gate';
import { clearAllWonderBookData } from '../storage/reset';
import type { ScreenTimeLimit } from '../storage/screenTime';
import type { Profile } from '../storage/profiles';

// T-FIX50: the story source list stays out of the main JS file until a
// grown-up unlocks Parents' Corner.
const CreditsPanel = lazy(() =>
  import('./CreditsPanel').then((module) => ({
    default: module.CreditsPanel,
  })),
);

// T5b-3a-3: Read Aloud voice settings stay out of the main JS bundle.
const VoicePanel = lazy(() =>
  import('./VoicePanel').then((module) => ({
    default: module.VoicePanel,
  })),
);

// T10a-3: sibling readers live behind the gate in their own small chunk.
const ReadersPanel = lazy(() =>
  import('./ReadersPanel').then((module) => ({
    default: module.ReadersPanel,
  })),
);

export type PreferencePatch = {
  readingLevel?: ReadingLevel;
  textSize?: TextSize;
  readMyselfOnly?: boolean;
};

/** Wrong answers allowed before the gate rests, and how long it stays shut. */
const MAX_WRONG_TRIES = 3;

/** Milliseconds left in the persisted rest, or 0 when the gate is open. */
function lockSecondsLeft(lockedUntil: number): number {
  const msLeft = lockedUntil - Date.now();
  return msLeft > 0 ? Math.ceil(msLeft / 1000) : 0;
}

type ParentsGateProps = {
  onClose: () => void;
  readingLevel: ReadingLevel;
  textSize: TextSize;
  soundMuted: boolean;
  readMyselfOnly: boolean;
  screenLimit: ScreenTimeLimit;
  usedSeconds: number;
  profiles: Profile[];
  activeId: string;
  onPreferencesChange: (patch: PreferencePatch) => void;
  onSoundMutedChange: (muted: boolean) => void;
  onScreenLimitChange: (limit: ScreenTimeLimit) => void;
  onLocalReset: () => void;
  onProfilesChange: () => void;
};

const SOUND_STATES = ['on', 'off'] as const;

const SOUND_ICONS = {
  on: SpeakerHigh,
  off: SpeakerSlash,
} as const;

const READ_ALOUD_STATES = ['on', 'myself'] as const;

const READ_ALOUD_ICONS = {
  on: SpeakerHigh,
  myself: BookOpenText,
} as const;

/**
 * Parental gate (never press-and-hold): a birth-year style math check keeps
 * kids out of Parents' Corner. Only after the sum is solved does the grown-ups
 * area open, where reading level and text size can be re-edited. Every
 * purchase, restore or review CTA belongs behind this same gate, and Kid
 * Mode never renders one. Back navigation is handled by useOverlayHistory.
 */
export function ParentsGate({
  onClose,
  readingLevel,
  textSize,
  soundMuted,
  readMyselfOnly,
  screenLimit,
  usedSeconds,
  profiles,
  activeId,
  onPreferencesChange,
  onSoundMutedChange,
  onScreenLimitChange,
  onLocalReset,
  onProfilesChange,
}: ParentsGateProps) {
  const [mode, setMode] = useState<GateMode>(() =>
    hasPin() ? 'pin' : 'sum',
  );
  const [challenge, setChallenge] = useState<Challenge>(createChallenge);
  const [value, setValue] = useState('');
  const [wrongAttempt, setWrongAttempt] = useState(false);
  const [wrongTries, setWrongTries] = useState(() => {
    const stored = loadGateState();
    return stored.lockedUntil > Date.now() ? 0 : stored.wrongAttempts;
  });
  const [lockedUntil, setLockedUntil] = useState<number | null>(() => {
    const stored = loadGateState();
    return stored.lockedUntil > Date.now() ? stored.lockedUntil : null;
  });
  const [lockSeconds, setLockSeconds] = useState(() => {
    const stored = loadGateState();
    return stored.lockedUntil > Date.now()
      ? lockSecondsLeft(stored.lockedUntil)
      : 0;
  });
  const [unlocked, setUnlocked] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const [resetError, setResetError] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [attributionOpen, setAttributionOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const keepDataRef = useRef<HTMLButtonElement>(null);
  const verifyingRef = useRef(false);
  const modeRef = useRef<GateMode>(mode);
  const openRef = useRef(true);

  // T-FIX62: an old PIN check that finishes after Forgot PIN or closing the
  // gate must stop, and its verifying lock must always clear.
  useEffect(() => {
    openRef.current = true;
    return () => {
      openRef.current = false;
      verifyingRef.current = false;
    };
  }, []);

  const locked = lockedUntil !== null;
  const activeIndex = profiles.findIndex((reader) => reader.id === activeId);
  const activeReader =
    activeIndex >= 0 ? readerName(profiles[activeIndex], activeIndex) : '';
  const manyReaders = profiles.length >= 2 && activeIndex >= 0;

  // Count down the short rest after repeated wrong answers, then let the
  // grown-up try a fresh sum.
  useEffect(() => {
    if (lockedUntil === null) return;
    const tick = () => {
      const msLeft = lockedUntil - Date.now();
      if (msLeft <= 0) {
        clearGateState();
        setLockedUntil(null);
        setLockSeconds(0);
        return;
      }
      setLockSeconds(Math.ceil(msLeft / 1000));
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  useEffect(() => {
    if (resetArmed) keepDataRef.current?.focus();
  }, [resetArmed]);

  const armReset = () => {
    playSound('tap');
    void hapticTap();
    setResetError(false);
    setResetArmed(true);
  };

  const cancelReset = () => {
    playSound('tap');
    void hapticTap();
    setResetArmed(false);
  };

  const openPrivacy = () => {
    playSound('tap');
    void hapticTap();
    setPrivacyOpen(true);
  };

  const closePrivacy = () => {
    setPrivacyOpen(false);
  };

  const openAttribution = () => {
    playSound('tap');
    void hapticTap();
    setAttributionOpen(true);
  };

  const closeAttribution = () => {
    setAttributionOpen(false);
  };

  const confirmReset = async () => {
    // Wait for saved drawings to go before the app resets, so a leftover page
    // can never re-award First Drawing right after the reset (T-FIX40).
    if (!(await clearAllWonderBookData())) {
      setResetError(true);
      setResetArmed(false);
      return;
    }
    setResetArmed(false);
    onLocalReset();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (locked || verifyingRef.current) return;
    // T-FIX50: an empty or short answer (for example Enter with nothing typed)
    // never counts as a wrong try toward the 30 second rest.
    const answer = value.trim();
    if (answer === '') return;

    let correct = false;
    if (mode === 'pin') {
      if (!/^\d{4}$/.test(answer)) return;
      verifyingRef.current = true;
      try {
        correct = await verifyPin(answer);
      } finally {
        verifyingRef.current = false;
      }
      if (!openRef.current || modeRef.current !== 'pin') return;
    } else {
      correct = Number(answer) === challenge.answer;
    }

    if (correct) {
      setWrongAttempt(false);
      setWrongTries(0);
      clearGateState();
      setLockedUntil(null);
      setUnlocked(true);
      playSound('gate-unlock');
      void hapticSuccess();
      return;
    }
    const tries = wrongTries + 1;
    setWrongAttempt(true);
    setValue('');
    setChallenge(createChallenge());
    playSound('gentle-try-again');
    if (tries >= MAX_WRONG_TRIES) {
      setWrongTries(0);
      const until = Date.now() + LOCKOUT_MS;
      saveGateState({ wrongAttempts: 0, lockedUntil: until });
      setLockedUntil(until);
      setLockSeconds(Math.ceil(LOCKOUT_MS / 1000));
      return;
    }
    setWrongTries(tries);
    saveGateState({ wrongAttempts: tries, lockedUntil: 0 });
    inputRef.current?.focus();
  };

  const switchToSum = () => {
    if (locked) return;
    playSound('tap');
    void hapticTap();
    modeRef.current = 'sum';
    verifyingRef.current = false;
    setMode('sum');
    setValue('');
    setWrongAttempt(false);
    setChallenge(createChallenge());
  };

  return (
    <Modal
      variant={unlocked ? 'fullscreen' : 'dialog'}
      labelledBy="parents-title"
      describedBy="parents-subtitle"
      onClose={onClose}
      resetKey={unlocked}
      panelClassName={unlocked ? undefined : 'overlay__panel--gate'}
      barClassName={unlocked ? 'reader__bar' : undefined}
      topBar={
        unlocked ? (
          <div className="reader__nav">
            <button
              type="button"
              className="wb-btn wb-btn--ghost reader__back"
              data-parents-back
              onClick={onClose}
            >
              <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
              <span>{copy.explore.readerBack}</span>
            </button>
          </div>
        ) : undefined
      }
    >
        <p className="overlay__eyebrow">{copy.parents.eyebrow}</p>
        <h2 className="overlay__title" id="parents-title">
          {copy.parents.title}
        </h2>

        {unlocked ? (
          <>
            <p className="overlay__subtitle" id="parents-subtitle">
              {copy.parents.welcomeTitle}
            </p>
            <p className="overlay__body">{copy.parents.settingsBody}</p>

            <ErrorBoundary variant="part">
              <Suspense fallback={null}>
                <ReadersPanel
                  profiles={profiles}
                  activeId={activeId}
                  readingLevel={readingLevel}
                  onProfilesChange={onProfilesChange}
                />
              </Suspense>
            </ErrorBoundary>

            <div className="parents-prefs" data-parents-prefs>
              {manyReaders && (
                <p className="parents-prefs__reader" data-parents-settings-for>
                  {format(copy.readers.settingsFor, { name: activeReader })}
                </p>
              )}
              <fieldset className="setup__levels">
                <legend className="setup__legend">
                  {copy.parents.readingLevelLabel}
                </legend>
                <div className="setup__options">
                  {READING_LEVELS.map((level) => {
                    const levelCopy = copy.setup.levels[level];
                    const isSelected = readingLevel === level;

                    return (
                      <label
                        key={level}
                        className="setup__level"
                        data-level={level}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="parents-reading-level"
                          value={level}
                          checked={isSelected}
                          onChange={() =>
                            onPreferencesChange({ readingLevel: level })
                          }
                        />
                        <span className="setup__level-text">
                          <span className="setup__level-head">
                            <span className="setup__level-name">
                              {levelCopy.label}
                            </span>
                            <span className="setup__level-age">
                              {levelCopy.age}
                            </span>
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="setup__sizes">
                <legend className="setup__legend">
                  {copy.parents.textSizeLabel}
                </legend>
                <div className="setup__size-options">
                  {TEXT_SIZES.map((size) => {
                    const isSelected = textSize === size;

                    return (
                      <label
                        key={size}
                        className="setup__size"
                        data-size={size}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="parents-text-size"
                          value={size}
                          checked={isSelected}
                          onChange={() => onPreferencesChange({ textSize: size })}
                        />
                        <span className="setup__size-sample" aria-hidden="true">
                          Aa
                        </span>
                        <span className="setup__size-name">
                          {copy.setup.textSizes[size]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="setup__sounds" data-parents-sounds>
                <legend className="setup__legend">
                  {copy.parents.soundLabel}
                </legend>
                <div className="setup__sound-options">
                  {SOUND_STATES.map((state) => {
                    const Icon = SOUND_ICONS[state];
                    const isSelected = (state === 'off') === soundMuted;

                    return (
                      <label
                        key={state}
                        className="setup__sound"
                        data-sound-option={state}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="parents-sound-effects"
                          value={state}
                          checked={isSelected}
                          onChange={() =>
                            onSoundMutedChange(state === 'off')
                          }
                        />
                        <span className="setup__sou
... [truncated]
```

## File: `package.json`
```json
{
  "name": "wonderbook",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "description": "WonderBook — ad-free, 100% offline field guide encyclopedia for curious kids aged 6–12.",
  "scripts": {
    "dev": "vite",
    "build": "node scripts/validate-content.mjs && node scripts/check-css-tokens.mjs && node scripts/check-grounding.mjs && madge --circular --extensions ts,tsx src && jscpd src --min-lines 8 --min-tokens 60 --threshold 1 && tsc --noEmit && node scripts/build-story-files.mjs && node scripts/build-search-index.mjs && vite build && node scripts/check-no-story-text.mjs && size-limit",
    "validate:content": "node scripts/validate-content.mjs",
    "check:grounding": "node scripts/check-grounding.mjs",
    "typecheck": "tsc --noEmit",
    "size": "size-limit",
    "preview": "vite preview",
    "android:sync": "npm run build && npx cap sync android",
    "verify:android": "node scripts/verify-android-compliance.mjs",
    "verify:artifacts": "node scripts/check-android-artifacts.mjs",
    "audit:lighthouse": "node scripts/audit-lighthouse.mjs",
    "test:e2e": "playwright test"
  },
  "dependencies": {
    "@capacitor-community/sqlite": "^8.1.1",
    "@capacitor-community/text-to-speech": "8.0.2",
    "@capacitor/android": "8.4.0",
    "@capacitor/app": "^8.1.2",
    "@capacitor/core": "8.4.0",
    "@capacitor/haptics": "^8.0.2",
    "@fontsource/atkinson-hyperlegible": "5.3.1",
    "@formkit/auto-animate": "^0.11.0",
    "@phosphor-icons/react": "^2.1.10",
    "canvas-confetti": "^1.9.4",
    "minisearch": "^7.2.0",
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@axe-core/playwright": "^4.14.1",
    "@capacitor/cli": "8.4.0",
    "@playwright/test": "1.66.0",
    "@size-limit/file": "^14.3.0",
    "@types/canvas-confetti": "^1.9.0",
    "@types/node": "^22.10.0",
    "@types/react": "19.3.4",
    "@types/react-dom": "19.3.0",
    "@vitejs/plugin-react": "5.2.0",
    "dictionary-en": "^4.0.0",
    "jscpd": "^5.4.4",
    "lighthouse": "^13.9.0",
    "madge": "^8.0.0",
    "nspell": "^2.1.5",
    "sharp": "^0.35.6",
    "size-limit": "^14.3.0",
    "syllable": "^5.0.1",
    "typescript": "5.9.3",
    "vite": "7.3.8"
  }
}

```

## File: `capacitor.config.ts`
```ts
import type { CapacitorConfig } from '@capacitor/cli';

// WonderBook ships one relative-base bundle to both GitHub Pages and the
// Capacitor Android WebView. `androidScheme: 'https'` keeps the WebView on a
// secure origin (required for SQLite/FTS5 and Play Billing later).
const config: CapacitorConfig = {
  appId: 'com.darelphilipo.wonderbook',
  appName: 'WonderBook',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;

```

## File: `android/app/build.gradle`
```gradle
apply plugin: 'com.android.application'

android {
    namespace = "com.darelphilipo.wonderbook"
    compileSdk = rootProject.ext.compileSdkVersion
    defaultConfig {
        applicationId "com.darelphilipo.wonderbook"
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        versionCode project.hasProperty('versionCode') ? project.property('versionCode').toInteger() : 1
        versionName "1.0"
        testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"
        aaptOptions {
             // Files and dirs to omit from the packaged assets dir, modified to accommodate modern web apps.
             // Default: https://android.googlesource.com/platform/frameworks/base/+/282e181b58cf72b6ca770dc7ca5f91f135444502/tools/aapt/AaptAssets.cpp#61
            ignoreAssetsPattern = '!.svn:!.git:!.ds_store:!*.scc:.*:!CVS:!thumbs.db:!picasa.ini:!*~'
        }
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }
    packaging {
        jniLibs {
            // Mandatory 16 KB ELF page alignment for 64-bit devices on Android 15+.
            useLegacyPackaging = false
        }
    }
}

repositories {
    flatDir{
        dirs '../capacitor-cordova-android-plugins/src/main/libs', 'libs'
    }
}

dependencies {
    implementation fileTree(include: ['*.jar'], dir: 'libs')
    implementation "androidx.appcompat:appcompat:$androidxAppCompatVersion"
    implementation "androidx.coordinatorlayout:coordinatorlayout:$androidxCoordinatorLayoutVersion"
    implementation "androidx.core:core-splashscreen:$coreSplashScreenVersion"
    implementation project(':capacitor-android')
    testImplementation "junit:junit:$junitVersion"
    androidTestImplementation "androidx.test.ext:junit:$androidxJunitVersion"
    androidTestImplementation "androidx.test.espresso:espresso-core:$androidxEspressoCoreVersion"
    implementation project(':capacitor-cordova-android-plugins')
}

apply from: 'capacitor.build.gradle'

try {
    def servicesJSON = file('google-services.json')
    if (servicesJSON.text) {
        apply plugin: 'com.google.gms.google-services'
    }
} catch(Exception e) {
    logger.info("google-services.json not found, google-services plugin not applied. Push Notifications won't work")
}

```

## File: `android/app/src/main/AndroidManifest.xml`
```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/AppTheme">

        <activity
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation|density"
            android:name=".MainActivity"
            android:label="@string/title_activity_main"
            android:theme="@style/AppTheme.NoActionBarLaunch"
            android:launchMode="singleTask"
            android:exported="true">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

        </activity>

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths"></meta-data>
        </provider>
    </application>

    <!-- Permissions -->

    <uses-permission android:name="android.permission.INTERNET" />

    <!-- Google Play Families Policy: never request the advertising ID, even if a dependency adds it. -->
    <uses-permission
        android:name="com.google.android.gms.permission.AD_ID"
        tools:node="remove" />
</manifest>

```

## File: `android/variables.gradle`
```gradle
ext {
    minSdkVersion = 24
    compileSdkVersion = 36
    targetSdkVersion = 36
    androidxActivityVersion = '1.11.0'
    androidxAppCompatVersion = '1.7.1'
    androidxCoordinatorLayoutVersion = '1.3.0'
    androidxCoreVersion = '1.17.0'
    androidxFragmentVersion = '1.8.9'
    coreSplashScreenVersion = '1.2.0'
    androidxWebkitVersion = '1.14.0'
    junitVersion = '4.13.2'
    androidxJunitVersion = '1.3.0'
    androidxEspressoCoreVersion = '3.7.0'
    cordovaAndroidVersion = '14.0.1'
}
```
