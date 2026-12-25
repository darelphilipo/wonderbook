# PLAN REQUEST — T5b-3a

> **Why Autopilot Paused:** Native Capacitor speech plugin install (Read Aloud TTS) plus reader, Sound Lab, Parents Corner settings and Android compliance checks exceed the Complexity Gate.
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
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2.
- **Audio:** 9 earcons; 56px mute; lazy `SoundLab` (4 habitats, 1 clip, wave, Guess game, credits); Rex pop.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off; `verify:android`.
- **Tests:** Playwright phone/tablet/wide; `reloadSettled`; saved-data fixture; smoke push, full+APK 5th; WCAG AA.
- **Gates:** `.so` 16 KB + APK/AAB; Lighthouse Perf/A11y ≥90, CLS <0.1; madge/jscpd <1%.
- **Budget:** JS <=190 KB, CSS <=21 KB gzip; build rejects story body in JS.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** per-feature; tokens; 56px; 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete }`; sets `data-text-size`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1`: finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`sound.ts`): mute (`<html data-sound>`).
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: log, days, timer, Explore, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON.
- **Storage boundary:** `localStore.ts` door (`onSavedChange`); `savedCopy.ts` lazy SQLite `saved` table copies keys and `page` drawings (500ms, one at a time compare/restore, reset flag); smoke guards.
- **Overlays & Back (`useOverlayHistory`, `appExit`, `Modal`):** Back/layer; trap/Escape/inert; badge inert; title X; stale PIN cut.
- **Bar Repaint (`useBarRepaint.ts`):** phone topbar fixed + shell pad; repaints bars on tab/visibility, lazy ready, overlay close; 1% tint; no remount.
- **Error screens:** `ErrorBoundary` app/story/part (`resetKey`, Back); lazy parts stay small.
- **Photo Lightbox:** Hero/extra tap zooms (2.5/4x pan); 1x swipe + 56px arrows, count, credit; one Back closes.
- **Explore (`shelves.ts`):** shelf/controls/welcome/trail; 7px swipe; unread-first; favorites last until heart, active chip in view; no snap.
- **Small phones (<360px):** hide name; icon-only Surprise; 6px gap 360+; compact Discovery; 19px logo <390.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px caption; 18px gap; 2 even/1 ≤420px; flip/swap; stamp; long-tap; read color; sr-only `, read`.
- **Search:** index on first focus, 3+; 1-typo 4+ `fuzzyFields`; shelf starts; bold hits (10); glossary; restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; reasons same-shelf/linked; related say goesWell.
- **Surprise Me:** shelf/favorite pool; unread unseen first; 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears tab bar; end `I read it!` above `Play again`, hidden if read; star+Rex.
- **Notebook:** autosave 200/300; 8 colors (phone 7px, tablet 2x4, yellow ring); 375-389 keeps Size+Tools; Undo/Redo/New; Saved; stamps.
- **Notebook parts:** `notebookCanvas.ts`, `NotebookBoard/Tools/StampPicker/Actions/SavedNotice`, `useNotebookCanvas/Card/SavedNotice`; lazy.
- **My saves:** dated cards, paper; 1 col phone/2 equal tablet; empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke on top, replays on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (optional PIN) -> *Hand to Kid*; PIN/sum gate, 30s rest, level/text/sound/log/timer/credits/reset.
- **Parents' panels:** `ParentPinPanel` (2-tap), `ReadingLogPanel`, `ScreenTimePanel`, `CreditsPanel`; cached; lone last.
- **Reading Log & Timer:** `forceTimeUp` over limit (tap opens next day); `useReadingTime` re-reads day; Back `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with story thumbs; each hop adds a Back step; needs cross-shelf link.
- **Guess the Sound (`GuessSound.tsx`, `soundGame.ts`):** 3 tiles, calm timer, forgiving picks, no early repeats, Back first.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, fact, Back.
- **Progress/Trophies:** 10/all; newest first + jewels; rest closest; lone last; unique icons; confetti 48; 4-row stamps, sr-only names, See all in head.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` v2 floor+card; `AppHeader` Medal; `LevelCard` first; honest goal/done bar.
- **Content:** 69 texts; checks spelling, grounding, 18w body, quotes, units, quizzes, photos, sounds, Top 10 rows (5x10); no em dashes.
- **Top 10 (`Top10.tsx`, `top10Place.ts`, `records.ts`):** lazy 5-list tab, 10 cards (phone stack; tablet row+fade, 3+ whole); scroll back, 3-level Back.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; top10/cards/search/stamps.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; `FULL_STORIES`.
- **Photos:** extra 0-2 `{file,alt,caption}`; gate reads title/desc; paleoart alt drawing; wide plates whole/blur/plain; space black.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T5b-3a (Read Aloud Button):** Read `.autopilot/research/T5b-3.md` first. Add opt-in Android text to speech (`0.85x / 1.0x`) through a Capacitor speech plugin, with one 56px Read Aloud button in the reader bar that reads the whole story at the kid's reading level. The same button pauses it. Hide the button when no offline voice is installed. Back or closing the story stops the voice. Copy in `src/i18n/en.json`. **Complexity Gate:** the native plugin install needs `bundle-plan-context.mjs`. Playwright on phone and tablet with a fake voice: the button plays and pauses, Back stops the voice, no voice means no button. In Sound Lab (T7b), also say the animal's name before its call when a voice is there.
- [ ] **T5b-3b (Read One Section):** Do after T5b-3a. When a story has `chunk_headings`, put a 56px play button beside each section heading that reads only that section, so a 6 year old can listen in short parts. Only one thing plays at a time: starting a section stops anything already playing, and the same button pauses it. The section being read gets a soft highlight. Stories without `chunk_headings` show only the bar button. Copy in `src/i18n/en.json`. Playwright on phone and tablet: each section button reads its own section, Back or closing the story stops the voice.
- [ ] **T10a (Sibling Profiles):** Do after T4c. Read `.autopilot/research/T10.md` first. Add local sibling profiles, 4 at most: kids switch on home, and Add, Edit and Delete stay locked in Parents' Corner. Each profile keeps its own reading level, progress and Notebook. The progress already saved becomes the first profile, with nothing lost, and T-QA3 still passes. **Complexity Gate:** this changes saved data tables, so ask for a plan and split it there.
- [ ] **T10b (2 Free Themes):** Do after T10a. Add 2 themes a kid can pick, free for everyone and saved per profile: **Storybook** (warm wood and parchment, the default) and **Space** (cosmic navy). Jungle and Ocean are held back for later: do not build them, name them or hint at them anywhere in the app. Themes only change color tokens in `theme.css` and the backdrop, and text contrast stays at the DESIGN_SYSTEM minimum in every theme. Keep the theme list in one place so more can be added later. Dual-viewport tests, with the contrast check run for each theme.
- [ ] **T11 [research]:** Remaining Parents' Corner extras after T11a/T11b/T11c: **"Read Myself Only"** toggle (hides Read Aloud once T5b-3a ships), Profile Manager (after T10a). (The text credits moved to T11d.)
- [ ] **T13b:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode). **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`.
- [ ] **T15 [research]:** Build **Interactive Solar System Orrery** (Space Pack centerpiece, 100% offline SVG/Canvas): animated orbiting planets with Play/Pause and speed toggle; tapping any planet opens its NASA photo, structured stats (e.g. Earths-inside scale), and full WonderBook story (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-READER4 (Guess First, After Launch):** Pick only after P1 is Done. Before the story text, show a `Guess first!` card with `guess.question` and 3 choice buttons (56px). Picking one only marks it: no right or wrong, no stars, no score. When the kid taps `I read it` (or reaches the end of the story), show `You guessed X. The answer is Y!` with a happy note either way. A `Just read` button hides the card. Save the pick per story locally so a reopened story does not ask again. Hide the card when a story has no `guess`. Copy in `src/i18n/en.json`. Playwright on phone and tablet, including Back closing the story as before.
- [ ] **T-SCHOLAR2a (Harder Scholar Question: Format & Checks, After Launch):** Pick only after P1 is Done. Scholar kids now get the same 3 questions as Explorer kids. Add an optional `scholar_quiz_swap: { index, question: { prompt, choices, answer, because } }` pack field. Check it in `scripts/validate-content.mjs` (index 0 to 2, 3 choices, answer 0 to 2, a why or how prompt, different from every quiz and guess question) and in `scripts/check-grounding.mjs` (numbers in the source). Make `mapStoryBody` in `src/content/storyLoader.ts` build `scholarQuiz` by swapping that one question in. Write the swap for `blue-whale` only, and change the e2e test `Scholar kids and Try-the-Scholar use the same quiz...` back to checking the harder question for a story that has a swap; never skip or delete a test.
- [ ] **T-SCHOLAR2b (Harder Scholar Question, 10 Stories per Run, After Launch):** Do after T-SCHOLAR2a. Each run writes the swap for the next 10 stories in pack order, grounded only in `content/sources/<id>.txt` and following the Story quality and Answer spots rules used for the Starter stories, then runs `npm run build`. Keep this task In Progress with a Handoff (`N of 60 done. Next: <id>`) until all 60 have a swap, then move it to Done.
- [ ] **T-INK1 (Smooth Notebook Ink, After Launch):** Pick only after P1 is Done. Field Notebook strokes are drawn as straight lines between touch points (`paintStroke` in `src/components/FieldNotebook.tsx`), so fast lines look jagged. Use `perfect-freehand` (MIT, about 2 KB) to turn the same points into a smooth filled shape (`getStroke` with thinning about 0.5, smoothing 0.5, streamline 0.5, size from the chosen pen width) and fill it with `Path2D`. Keep the saved stroke format exactly as it is, so pages saved before this change still open and look right. Eraser, Undo, New page, fact card images and saving
... [truncated]
```

## File: `src/components/ArticleReader.tsx`
```tsx
/**
 * T-ARCH3b: the story reader and its per-hop Back steps, moved out of
 * ExploreShelf without changing copy, markup or behavior.
 */
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ArrowLeft,
  CheckCircle,
  Heart,
  MagnifyingGlassPlus,
  NotePencil,
} from '@phosphor-icons/react';
import {
  READER_FONT_SCALES,
  READER_RELATED_COUNT,
  articlePhotoAlt,
  articlePhotoSrc,
  articleThumbSrc,
  loadReaderSettings,
  loadScholarReadIds,
  quizForTier,
  readerBody,
  relatedStories,
  saveReaderSettings,
  type StoryIndexEntry,
} from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { preloadStory } from '../content/storyLoader';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { useStory } from '../hooks/useStory';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import type { ReadingLevel } from '../storage/preferences';
import { factsWithoutSizeRepeats, photoFocusStyle } from '../content/articleText';
import { crashIfRequested } from './ErrorBoundary';
import { Modal } from './Modal';
import { PhotoLightbox } from './PhotoLightbox';
import { QuickQuiz } from './QuickQuiz';
import { ReaderExtras, ReaderMorePhotos } from './ReaderExtras';
import { ReaderNextReads } from './ReaderNextReads';
import { ReaderSizeControl } from './ReaderSizeControl';
import { StoryFactCard } from './StoryFactCard';

/**
 * T-FIX24: one Back step per Keep exploring hop. The reader Modal owns the
 * entry for the first story; each hop mounts one invisible step so Back walks
 * back through the story trail one story at a time.
 */
export function StoryHistoryStep({ onBack }: { onBack: () => void }) {
  useOverlayHistory(true, onBack);
  return null;
}

type ArticleReaderProps = {
  article: StoryIndexEntry;
  readingLevel: ReadingLevel;
  isFavorite: boolean;
  isRead: boolean;
  trailReason: string | null;
  previousArticleId: string | null;
  onToggleFavorite: () => void;
  onMarkRead: (id: string) => void;
  onMarkScholarRead: (id: string) => void;
  onOpenArticle: (id: string) => void;
  onStarEarned?: () => void;
  /** T-FIX54a: check for earned badges right after a quiz or fact card. */
  onProgressChange?: () => void;
  onClose: () => void;
};

export function ArticleReader({
  article,
  readingLevel,
  isFavorite,
  isRead,
  trailReason,
  previousArticleId,
  onToggleFavorite,
  onMarkRead,
  onMarkScholarRead,
  onOpenArticle,
  onStarEarned,
  onProgressChange,
  onClose,
}: ArticleReaderProps) {
  crashIfRequested('story');
  // T-SCALE2b-3b: the story text comes from its own local story file.
  const { story, error } = useStory(article.id);
  const [scaleIndex, setScaleIndex] = useState<number>(
    () => loadReaderSettings().scaleIndex,
  );
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const [storyRead, setStoryRead] = useState(isRead);
  // T-STAMP2: only the tap that first earns the stamp animates it. A story
  // opened again later keeps the stamp still and quiet.
  const [justRead, setJustRead] = useState(false);
  const [scholarPreview, setScholarPreview] = useState(false);
  const [scholarRead, setScholarRead] = useState<boolean>(() =>
    loadScholarReadIds().includes(article.id),
  );
  const [factCardOpen, setFactCardOpen] = useState(false);
  const [factCardSaved, setFactCardSaved] = useState(false);
  const readRef = useRef(isRead);
  const readerRef = useRef<HTMLDivElement>(null);
  const readerTier: ReadingLevel = scholarPreview ? 'scholar' : readingLevel;
  const showScholarOffer =
    readingLevel === 'explorer' && storyRead && !scholarPreview;

  // T-FIX13: the kid's own tap on "I read it!" marks the story read. The list
  // only grows, so a finished story never goes back to unread.
  const markReadNow = useCallback(() => {
    // A kid can only finish a story once its text is there.
    if (!story || readRef.current) return;
    readRef.current = true;
    setStoryRead(true);
    setJustRead(true);
    // T-SCHOLAR1b: a story finished in Scholar mode counts for Deep Diver.
    if (readerTier === 'scholar') {
      setScholarRead(true);
      onMarkScholarRead(article.id);
    }
    // T-STAMP2: one soft tap as the story stamp lands.
    playSound('tap');
    void hapticTap();
    onMarkRead(article.id);
  }, [article.id, onMarkRead, onMarkScholarRead, readerTier, story]);

  // A story swap should not leave a photo lightbox open over the new one.
  useEffect(() => {
    readRef.current = isRead;
    setStoryRead(isRead);
    setJustRead(false);
    setPhotoIndex(null);
    setScholarPreview(false);
    setScholarRead(loadScholarReadIds().includes(article.id));
    setFactCardOpen(false);
    setFactCardSaved(false);
  }, [article.id]);

  const changeScale = (next: number) => {
    setScaleIndex(next);
    saveReaderSettings({ scaleIndex: next });
  };

  const lastScale = READER_FONT_SCALES.length - 1;
  const clampedScale = Math.min(Math.max(scaleIndex, 0), lastScale);
  const scale = READER_FONT_SCALES[clampedScale];

  // T-SCHOLAR1a: let an Explorer kid peek at the richer version in the same
  // reader, then jump back to the top without changing the saved level.
  const scrollReaderToTop = () => {
    const body = readerRef.current?.closest<HTMLElement>('[data-modal-body]');
    window.requestAnimationFrame(() => {
      body?.scrollTo({ top: 0 });
    });
  };

  const tryScholarVersion = () => {
    playSound('tap');
    void hapticTap();
    setScholarPreview(true);
    scrollReaderToTop();
  };

  // T-FIX51: the kid can always swap back to the shorter text and start over.
  const tryShorterVersion = () => {
    playSound('tap');
    void hapticTap();
    setScholarPreview(false);
    scrollReaderToTop();
  };

  // T-FIX51: the longer story only counts when the kid taps I read it! there.
  const markScholarReadNow = useCallback(() => {
    if (!story || !scholarPreview || scholarRead) return;
    setScholarRead(true);
    // T-STAMP2: the story and its stamp were earned on the shorter read, so
    // the longer read shows the same stamp quietly.
    setJustRead(false);
    // T-FIX63: the longer read gives the same tap feedback as I read it!.
    playSound('tap');
    void hapticTap();
    onMarkScholarRead(article.id);
  }, [article.id, onMarkScholarRead, scholarPreview, scholarRead, story]);

  const favoriteLabel = isFavorite
    ? format(copy.explore.removeFavorite, { title: article.title })
    : format(copy.explore.saveFavorite, { title: article.title });

  // T-FIX24: never offer a hop straight back to the story just left while
  // other stories can fill the two next-read cards.
  const avoidPrevious = previousArticleId ? [previousArticleId] : [];
  let related = relatedStories(article, READER_RELATED_COUNT, avoidPrevious);
  if (related.length === 0 && previousArticleId) {
    related = relatedStories(article);
  }

  // T-SCALE2b-3b: once the open story is ready, warm the two Keep exploring
  // story files so the next hop opens with no wait.
  useEffect(() => {
    if (!story) return;
    for (const next of related) preloadStory(next.id);
  }, [story, article.id, previousArticleId]);

  // A broken story file shows the calm story error screen with Back. The
  // loader forgets failed loads, so opening the story again tries once more.
  if (error) throw error;

  const quizQuestions = story ? quizForTier(story, readerTier) : [];
  // T-POLISH20c: switching between the shorter and longer story keeps the
  // quiz question and answers, unless the longer version has other questions.
  const quizKey = `${article.id}-${quizQuestions
    .map((question) =>
      JSON.stringify([question.prompt, question.choices, question.answer]),
    )
    .join('|')}`;
  const quickFacts = story ? factsWithoutSizeRepeats(story) : [];
  // T-READER3a: a story with chunk_headings shows each short heading right
  // above its paragraph; a story without them keeps the single body paragraph.
  const chunkHeadings = (story?.chunk_headings ?? [])
    .map((heading) => heading.trim())
    .filter(Boolean);
  const chunkParagraphs = (story ? readerBody(story, readerTier) : '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const chunkedBody =
    chunkHeadings.length > 0 && chunkParagraphs.length > 0
      ? chunkParagraphs.map((text, index) => ({
          heading: chunkHeadings[index] ?? '',
          text,
        }))
      : null;
  const morePhotos = story?.more_photos ?? [];
  const morePhotosAfter = chunkedBody
    ? Math.min(1, chunkedBody.length - 1)
    : -1;

  return (
    <>
      <Modal
        variant="page"
        labelledBy="article-reader-title"
        onClose={onClose}
        resetKey={article.id}
        barClassName="reader__bar"
        topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-reader-back
            onClick={() => {
              playSound('tap');
              onClose();
            }}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.readerBack}</span>
          </button>

          <div className="reader__bar-tools">
            <button
              type="button"
              className="reader__tool"
              data-reader-favorite
              aria-pressed={isFavorite}
              aria-label={favoriteLabel}
              onClick={onToggleFavorite}
            >
              <Heart
                weight={isFavorite ? 'fill' : 'duotone'}
                aria-hidden="true"
                focusable="false"
              />
            </button>

            <ReaderSizeControl
              key={article.id}
              scaleIndex={scaleIndex}
              onScaleChange={changeScale}
            />
          </div>
        </div>
      }
    >
      <div
        ref={readerRef}
        className="reader"
        data-reader-scholar={scholarPreview ? 'true' : 'false'}
        style={{ '--reader-scale': scale } as CSSProperties}
      >
        <button
          type="button"
          className="reader__hero reader__hero--zoom"
          data-reader-photo-open
          aria-haspopup="dialog"
          aria-label={format(copy.explore.openPhoto, {
            title: article.title,
          })}
          onClick={() => {
            playSound('tap');
            void hapticTap();
            setPhotoIndex(0);
          }}
        >
          <img
            className="reader__photo"
            src={articlePhotoSrc(article)}
            alt={articlePhotoAlt(article)}
            width="800"
            height="533"
            decoding="async"
            style={photoFocusStyle(article)}
            data-reader-photo={article.id}
          />
          <span className="reader__zoom-hint" aria-hidden="true">
            <MagnifyingGlassPlus weight="bold" focusable="false" />
          </span>
        </button>
        {/* T-READER5: one quiet line under the photo; screen readers already
            hear the same words from the photo's alt text. */}
        <p
          className="reader__photo-caption"
          data-reader-photo-caption
          aria-hidden="true"
        >
          {articlePhotoAlt(article)}
        </p>
        <div className="story-column">
          <p
            className="overlay__eyebrow reader__eyebrow"
            style={shelfColorStyle(article.category)}
            data-reader-eyebrow
            data-category={article.category}
          >
            {copy.explore.categories[article.category]}
          </p>
          <h2
            className="overlay__title reader__title"
            id="article-reader-title"
          >
            {article.title}
          </h2>
          <p className="reader__hook">{article.hook}</p>
          {trailReason && (
            <p className="reader__reason" data-reader-reason>
              {trailReason}
            </p>
          )}

          {!story ? (
            <div
              className="reader__loading"
              data-reader-loading
              aria-busy="true"
            />
          ) : (
            <>
          <div className="reader__text" data-reader-text data-reader-tier={readerTier}>
            {scholarPreview && (
              <div
                className="reader__scholar reader__scholar--top"
                data-reader-shorter-top
              >
                <button
                  type="button"
                  className="wb-btn wb-btn--ghost reader__scholar-btn"
                  data-read-shorter="top"
                  onClick={tryShorterVersion}
                >
                  <span>{copy.explore.readShorter}</span>
                </button>
              </div>
            )}
            {chunkedBody ? (
              <div
                className="overlay__body reader__body reader__chunks"
                data-reader-body
              >
                {chunkedBody.map((section, index) => (
                  <Fragment key={`${article.id}-chunk-${index}`}>
                    <div className="reader__chunk" data-reader-chunk>
                      {section.heading && (
                        <h3
                          className="reader__chunk-heading"
                          data-reader-chunk-heading
                        >
                          {section.heading}
                        </h3>
                      )}
                      <p className="reader__chunk-text">{section.text}</p>
                    </div>
                    {index === morePhotosAfter && (
                      <ReaderMorePhotos
                        photos={morePhotos}
                        onOpenPhoto={(photo) => setPhotoIndex(photo + 1)}
                      />
                    )}
                  </Fragment>
                ))}
              </div>
            ) : (
              <div className="reader__chunks">
                <p className="overlay__body reader__body" data-reader-body>
                  {readerBody(story, readerTier)}
                </p>
                <ReaderMorePhotos
                  photos={morePhotos}
                  onOpenPhoto={(photo) => setPhotoIndex(photo + 1)}
                />
              </div>
            )}

          <div className="reader__facts" data-reader-facts>
            <p className="story__facts-label">{copy.explore.factsLabel}</p>
            <ul className="story__facts">
              {story.size_it_up?.trim() && (
                <li className="story__fact" data-reader-size-it-up>
                  {story.size_it_up.trim()}
                </li>
              )}
              {quickFacts.map((fact) => (
                <li key={fact} className="story__fact">
                  {fact}
                </li>
              ))}
   
... [truncated]
```

## File: `src/components/SoundLab.tsx`
```tsx
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Ear, Play, Stop } from '@phosphor-icons/react';
import '../styles/sounds.css';
import { copy, format } from '../i18n';
import {
  SOUND_HABITATS,
  loadSounds,
  soundMediaSrc,
  type SoundCard,
} from '../content/sounds';
import { GUESS_CHOICE_COUNT } from '../content/soundGame';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  getActiveSoundLabId,
  stopSoundLab,
  subscribeSoundLab,
  toggleSoundLab,
} from '../platform/soundLab';
import { GuessSound } from './GuessSound';

type SoundLabProps = {
  /** The global mute switch from the header and Parents' Corner. */
  soundMuted: boolean;
  /** T-FIX64: tells App the lazy Sound Lab has really appeared. */
  onReady?: () => void;
};

/**
 * T7b: the Sound Lab tab. Bundled animal calls sit in habitat groups with a
 * real photo, name and fact. One clip plays at a time, a second tap stops it,
 * and leaving the tab stops all audio.
 */
export function SoundLab({ soundMuted, onReady }: SoundLabProps) {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  const [sounds, setSounds] = useState<SoundCard[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [gameOpen, setGameOpen] = useState(false);
  const activeId = useSyncExternalStore(
    subscribeSoundLab,
    getActiveSoundLabId,
    getActiveSoundLabId,
  );
  const playingId = soundMuted ? null : activeId;
  const canGuess = Boolean(sounds && sounds.length >= GUESS_CHOICE_COUNT);

  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    setSounds(null);
    void loadSounds()
      .then((next) => {
        if (cancelled) return;
        setSounds(next);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [retryKey]);

  // Turning the global mute switch on silences Sound Lab right away.
  useEffect(() => {
    if (soundMuted) stopSoundLab();
  }, [soundMuted]);

  // Leaving the tab or unmounting always stops the last call.
  useEffect(() => () => stopSoundLab(), []);

  const openGame = () => {
    if (soundMuted) return;
    playSound('tap');
    void hapticTap();
    stopSoundLab();
    setGameOpen(true);
  };

  const closeGame = () => {
    stopSoundLab();
    setGameOpen(false);
  };

  return (
    <div className="sound-lab" data-sound-lab data-sound-active={playingId ?? ''}>
      {soundMuted && (
        <p
          className="sound-lab__hint"
          id="sound-muted-note"
          data-sound-muted
          role="status"
        >
          {copy.soundsLab.muted}
        </p>
      )}

      {!sounds && !loadError && (
        <p className="sound-lab__hint" role="status">
          {copy.soundsLab.loading}
        </p>
      )}

      {loadError && (
        <div className="sound-lab__error" data-sound-error role="alert">
          <p className="sound-lab__error-text">{copy.soundsLab.error}</p>
          <button
            type="button"
            className="wb-btn wb-btn--gold sound-lab__retry"
            data-sound-retry
            onClick={() => setRetryKey((key) => key + 1)}
          >
            {copy.soundsLab.retry}
          </button>
        </div>
      )}

      {canGuess && sounds && (
        <section
          className="sound-lab__game"
          data-sound-game-card
          aria-labelledby="sound-game-title"
        >
          <div className="sound-lab__game-text">
            <h2 className="sound-lab__game-title" id="sound-game-title">
              {copy.soundsGame.title}
            </h2>
            <p className="sound-lab__game-blurb">{copy.soundsGame.blurb}</p>
          </div>
          <button
            type="button"
            className="wb-btn wb-btn--gold sound-lab__game-start"
            data-sound-game-open
            disabled={soundMuted}
            aria-describedby={soundMuted ? 'sound-muted-note' : undefined}
            onClick={openGame}
          >
            <Ear weight="bold" aria-hidden="true" focusable="false" />
            {copy.soundsGame.start}
          </button>
        </section>
      )}

      {sounds &&
        SOUND_HABITATS.map((habitat) => {
          const cards = sounds.filter((sound) => sound.habitat === habitat);
          if (cards.length === 0) return null;
          return (
            <section
              key={habitat}
              className="sound-lab__habitat"
              data-sound-group={habitat}
              aria-labelledby={`sound-group-${habitat}`}
            >
              <h2
                className="sound-lab__habitat-title"
                id={`sound-group-${habitat}`}
              >
                {copy.soundsLab.habitats[habitat]}
              </h2>
              <ul className="sound-lab__grid">
                {cards.map((sound) => {
                  const isPlaying = playingId === sound.id;
                  return (
                    <li key={sound.id} className="sound-lab__item">
                      <button
                        type="button"
                        className="sound-tile"
                        data-sound-tile={sound.id}
                        data-sound-playing={isPlaying ? 'true' : 'false'}
                        aria-pressed={isPlaying}
                        aria-label={
                          isPlaying
                            ? format(copy.soundsLab.stopLabel, {
                                animal: sound.animal,
                              })
                            : format(copy.soundsLab.playLabel, {
                                animal: sound.animal,
                              })
                        }
                        aria-describedby={`sound-fact-${sound.id}`}
                        disabled={soundMuted}
                        onClick={() =>
                          toggleSoundLab(
                            sound.id,
                            soundMediaSrc(sound.audio),
                          )
                        }
                      >
                        <span className="sound-tile__media">
                          <img
                            className="sound-tile__photo"
                            src={soundMediaSrc(sound.photo)}
                            alt={sound.photoAlt}
                            width="800"
                            height="533"
                            loading="eager"
                            decoding="async"
                          />
                          {isPlaying && (
                            <span
                              className="sound-tile__wave"
                              data-sound-wave
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="sound-tile__body">
                          <span className="sound-tile__top">
                            <span className="sound-tile__name">
                              {sound.animal}
                            </span>
                            <span className="sound-tile__action">
                              {isPlaying ? (
                                <Stop
                                  weight="fill"
                                  aria-hidden="true"
                                  focusable="false"
                                />
                              ) : (
                                <Play
                                  weight="fill"
                                  aria-hidden="true"
                                  focusable="false"
                                />
                              )}
                              {isPlaying
                                ? copy.soundsLab.stop
                                : copy.soundsLab.play}
                            </span>
                          </span>
                          <span
                            className="sound-tile__fact"
                            id={`sound-fact-${sound.id}`}
                          >
                            {sound.fact}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

      {gameOpen && sounds && (
        <GuessSound
          sounds={sounds}
          soundMuted={soundMuted}
          onClose={closeGame}
        />
      )}
    </div>
  );
}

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
import { ArrowLeft, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import { copy } from '../i18n';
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

// T-FIX50: the story source list stays out of the main JS file until a
// grown-up unlocks Parents' Corner.
const CreditsPanel = lazy(() =>
  import('./CreditsPanel').then((module) => ({
    default: module.CreditsPanel,
  })),
);

export type PreferencePatch = {
  readingLevel?: ReadingLevel;
  textSize?: TextSize;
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
  screenLimit: ScreenTimeLimit;
  usedSeconds: number;
  onPreferencesChange: (patch: PreferencePatch) => void;
  onSoundMutedChange: (muted: boolean) => void;
  onScreenLimitChange: (limit: ScreenTimeLimit) => void;
  onLocalReset: () => void;
};

const SOUND_STATES = ['on', 'off'] as const;

const SOUND_ICONS = {
  on: SpeakerHigh,
  off: SpeakerSlash,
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
  screenLimit,
  usedSeconds,
  onPreferencesChange,
  onSoundMutedChange,
  onScreenLimitChange,
  onLocalReset,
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

            <div className="parents-prefs" data-parents-prefs>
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
                        <span className="setup__sound-mark" aria-hidden="true">
                          <Icon weight="duotone" focusable="false" />
                        </span>
                        <span className="setup__sound-name">
                          {copy.setup.sounds[state]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <p className="parents-prefs__saved">{copy.parents.saved}</p>
            </div>

            <ParentPinPanel />

            <ReadingLogPanel />

            <ScreenTimePanel
              screenLimit={screenLimit}
              usedSeconds={usedSeconds}
              onScreenLimitChange={onScreenLimitChange}
            />

            <ErrorBoundary variant="part">
              <Suspense fallback={null}>
                <CreditsPanel />
              </Suspense>
            </ErrorBoundary>

            <section
              className="parents-attribution"
              data-parents-attribution
              aria-labelledby="parents-attribution-heading"
            >
              <h3
                className="parents-attribution__title"
                id="parents-attribution-heading"
              >
                {copy.parents.attributionTitle}
              </h3>
              <p className="parents-attribution__body">
                {copy.parents.attributionBody}
              </p>
              <button
                type="button"
                className="wb-btn wb-btn--ghost parents-attribution__button"
                data-parents-attribution-button
                aria-haspopup="dialog"
                onClick={openAttribution
... [truncated]
```

## File: `src/i18n/en.json`
```json
{
  "app": {
    "name": "WonderBook",
    "skipToContent": "Skip to the main part",
    "backHint": "Press Back again to leave",
    "closeOverlay": "Close"
  },
  "sound": {
    "label": "Sound"
  },
  "soundsLab": {
    "play": "Play",
    "stop": "Stop",
    "playLabel": "Play {animal} sound",
    "stopLabel": "Stop {animal} sound",
    "loading": "Loading animal sounds...",
    "error": "The animal sounds could not be loaded right now.",
    "retry": "Try again",
    "muted": "Sound is off. Tap the Sound button at the top to hear animal calls.",
    "habitats": {
      "Ocean": "Ocean",
      "Jungle": "Jungle",
      "Savanna": "Savanna",
      "Woodland": "Woodland"
    }
  },
  "soundsGame": {
    "title": "Guess the Sound",
    "start": "Play",
    "blurb": "Listen to a call. Pick the animal.",
    "intro": "Listen to the call. Then pick the animal.",
    "choicesLabel": "Pick the animal",
    "pickLabel": "Pick {animal}",
    "listen": "Listen",
    "listenLabel": "Listen to the sound",
    "timeLabel": "Time",
    "wrong": "Not that one. Listen again and try.",
    "correct": "Yes! It is the {animal}.",
    "next": "Next sound",
    "back": "Back",
    "muted": "Sound is off."
  },
  "error": {
    "appMessage": "Oops, something went wrong.",
    "appAction": "Back to Explore",
    "storyMessage": "This story could not open.",
    "partMessage": "This part did not open. Close and open the app again."
  },
  "setup": {
    "eyebrow": "Grown-ups' setup",
    "title": "Welcome to WonderBook",
    "subtitle": "Choose a starting reading level, text size and sound. You can change them any time in Parents' Corner, and set a daily time limit there.",
    "levelsLabel": "Reading level",
    "textSizeLabel": "Text size",
    "soundLabel": "Sound effects",
    "pinLabel": "Parent PIN",
    "pinHint": "Keeps kids out of Parents' Corner. You can skip this.",
    "pinAdd": "Add a parent PIN (you can skip this)",
    "pinClose": "Close PIN fields",
    "pinNewLabel": "4-digit PIN",
    "pinIncomplete": "Type 4 digits in both boxes.",
    "sounds": {
      "on": "On",
      "off": "Off"
    },
    "textSizes": {
      "regular": "Regular",
      "large": "Large",
      "xlarge": "Extra large"
    },
    "levels": {
      "explorer": {
        "label": "Explorer",
        "age": "Ages 6–8",
        "note": "Short sentences and bigger text for new readers."
      },
      "scholar": {
        "label": "Scholar",
        "age": "Ages 9–12",
        "note": "Longer stories and richer words for confident readers."
      }
    },
    "trust": "Works fully offline. No ads, no accounts, no tracking. Everything stays on this device.",
    "cta": "Hand to Kid"
  },
  "tabs": {
    "label": "Main sections",
    "explore": {
      "label": "Explore",
      "shortLabel": "Explore",
      "title": "Explore",
      "kicker": "Field Guide",
      "blurb": "Pick a shelf. Read real stories about animals, space, history and dinosaurs.",
      "chips": ["Search every story", "Save favorites", "Quick facts"],
      "card": {
        "badge": "Fresh stories on the way",
        "note": "New photos and true tales are being packed for this shelf. Come back soon!"
      }
    },
    "sounds": {
      "label": "Sound Lab",
      "shortLabel": "Sound Lab",
      "title": "Wild Sound Lab",
      "kicker": "Sound Room",
      "blurb": "Tap a card to hear a real animal call. Tap it again to stop.",
      "chips": ["Ocean", "Jungle", "Savanna", "Woodland"],
      "card": {
        "badge": "Animal calls",
        "note": "Tap a card to hear a real animal call."
      }
    },
    "top10": {
      "label": "Top 10",
      "shortLabel": "Top 10",
      "title": "Top 10",
      "kicker": "Top Lists",
      "blurb": "Pick a list and see 10 things from our stories."
    },
    "notebook": {
      "label": "Field Notebook",
      "shortLabel": "Notebook",
      "title": "Field Notebook",
      "kicker": "Draw and Save",
      "blurb": "Draw what you see.",
      "chips": ["Draw", "Fact cards", "My saves"],
      "card": {
        "badge": "New pages coming",
        "note": "Colors, fact cards and stamps are on the way."
      }
    }
  },
  "top10": {
    "listsLabel": "Pick a list",
    "loading": "Loading the Top 10...",
    "error": "The Top 10 could not open right now.",
    "empty": "No lists to show yet.",
    "retry": "Try again"
  },
  "explore": {
    "searchLabel": "Search stories",
    "searchPlaceholder": "Search",
    "clearSearch": "Clear search",
    "categoriesLabel": "Pick a subject",
    "allSubjects": "All",
    "shelfReadProgress": "{current} of {total}",
    "shelfStories": "{total} stories",
    "shelfStory": "1 story",
    "favorites": "My favorites",
    "surpriseMe": "Surprise me",
    "pickedForYou": "Picked for you",
    "trail": {
      "reasons": {
        "liked": "Because you liked {title}",
        "read": "Because you read {title}",
        "likeStory": "More like {title}",
        "moreShelf": "More {shelf}",
        "goesWell": "Goes well with this story"
      }
    },
    "favoritesEmpty": "Tap a heart to save a story here.",
    "noResults": "Nothing found. Try one of these:",
    "noShelfMatches": "No \"{query}\" stories in {shelf}.",
    "noFavoriteMatches": "None of your favorites match \"{query}\".",
    "searchAllStories": "Search all stories",
    "results": "{count} stories",
    "resultOne": "1 story",
    "welcome": {
      "title": "Welcome back!",
      "storiesRead": "{count} stories read.",
      "storyRead": "1 story read."
    },
    "openStory": "Read story",
    "readStamp": "Read",
    "readStampSpoken": ", read",
    "saveFavorite": "Save {title} to favorites",
    "removeFavorite": "Remove {title} from favorites",
    "factsLabel": "Quick facts",
    "wordToKnow": "Word to know",
    "mysteryLabel": "Still a mystery!",
    "weirdLabel": "Weird but true!",
    "readItButton": "I read it!",
    "readItDone": "You read it!",
    "readItStamp": "You got the {title} stamp!",
    "factCardButton": "Make a fact card",
    "factCardTitle": "Make a fact card",
    "factCardIntro": "Pick a fact or write your own.",
    "factCardPickFact": "Pick a fun fact",
    "factCardOwnFact": "Or write your own",
    "factCardCharsLeft": "{count} left",
    "factCardPhotoLabel": "Story photo",
    "factCardUsePhoto": "Use the story photo",
    "factCardSave": "Save card",
    "factCardSaved": "Card saved. Find it in My saves.",
    "factCardPlaceholders": {
      "animals": {
        "name": "Snow leopard",
        "habitat": "High mountains",
        "fact": "It can leap far across the rocks."
      },
      "space": {
        "name": "Halley's Comet",
        "habitat": "Far out in space",
        "fact": "Its tail points away from the Sun."
      },
      "history": {
        "name": "The Great Pyramid",
        "habitat": "Egypt",
        "fact": "It was built from millions of stone blocks."
      },
      "dinosaurs": {
        "name": "Stegosaurus",
        "habitat": "Old forests",
        "fact": "It had big bony plates on its back."
      }
    },
    "tryScholar": "Read the longer story",
    "readShorter": "Read the shorter story",
    "keepExploring": "Keep exploring",
    "readerClose": "Back to stories",
    "readerBack": "Back",
    "openPhoto": "Zoom photo: {title}",
    "photoZoomToggle": "Zoom photo",
    "photoZoomHint": "Tap twice or pinch to zoom.",
    "photoCredit": "Photo: {author} ({license})",
    "morePhotos": "More photos",
    "photoPrevious": "Previous photo",
    "photoNext": "Next photo",
    "photoCount": "{current} of {total}",
    "readerTextLabel": "Text size",
    "readerTextSmaller": "Smaller text",
    "readerTextLarger": "Bigger text",
    "readerTextStep": "Size {step} of {total}",
    "quizTitle": "Quick quiz",
    "quizProgress": "{current} of {total}",
    "quizCorrect": "Right!",
    "quizWrong": "Nice try! It is {answer}.",
    "quizYourPick": "Your pick",
    "quizWhy": "Why:",
    "quizNext": "Next",
    "quizTryAgain": "Play again",
    "quizEarned": "You earned a star!",
    "quizSaved": "Star earned!",
    "categories": {
      "animals": "Animals",
      "space": "Space",
      "history": "History",
      "dinosaurs": "Dinosaurs"
    }
  },
  "levels": {
    "titles": [
      "Curious Cub",
      "Trail Finder",
      "Fact Hunter",
      "Nature Detective",
      "Map Maker",
      "Star Gazer",
      "Wise Owl",
      "Expedition Leader",
      "Grand Discoverer",
      "WonderBook Legend"
    ],
    "card": {
      "eyebrow": "Your level",
      "levelLabel": "Level {level}",
      "progressLabel": "Level {level} progress",
      "storiesToNext": "{count} more stories to Level {level}",
      "storiesToNextOne": "1 more story to Level {level}",
      "moreWays": "Win quiz stars and read longer stories to level up.",
      "finished": "You finished every story, quiz and longer read!",
      "maxLevel": "You reached Level {level}!"
    },
    "celebration": {
      "eyebrow": "New level",
      "title": "Level {level}!",
      "praise": "You are a {title} now."
    }
  },
  "progress": {
    "moreToGo": "{count} more {unit} to go",
    "nextUp": "Next: {title}. {message}.",
    "allDone": "Every badge earned. Great exploring!",
    "celebration": {
      "eyebrow": "New badge",
      "dismiss": "Got it"
    },
    "shelfBadges": {
      "tenHint": "Read 10 {shelf} stories",
      "tenPraise": "You read 10 {shelf} stories!",
      "allHint": "Read every {shelf} story",
      "allPraise": "You read every {shelf} story!"
    },
    "badges": {
      "first-story": {
        "title": "First Story",
        "hint": "Read your first story",
        "praise": "You read your first story!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-5": {
        "title": "Five Stories",
        "hint": "Read 5 stories",
        "praise": "You read 5 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-10": {
        "title": "Ten Stories",
        "hint": "Read 10 stories",
        "praise": "You read 10 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-25": {
        "title": "Story Explorer",
        "hint": "Read 25 stories",
        "praise": "You read 25 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-50": {
        "title": "Story Master",
        "hint": "Read 50 stories",
        "praise": "You read 50 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-100": {
        "title": "Hundred Stories",
        "hint": "Read 100 stories",
        "praise": "You read 100 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-250": {
        "title": "Story Legend",
        "hint": "Read 250 stories",
        "praise": "You read 250 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "animals-expert": {
        "title": "Animal Expert",
        "hint": "Read 10 animal stories",
        "praise": "You read 10 animal stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "space-expert": {
        "title": "Space Expert",
        "hint": "Read 10 space stories",
        "praise": "You read 10 space stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "history-expert": {
        "title": "History Expert",
        "hint": "Read 10 history stories",
        "praise": "You read 10 history stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "dinosaurs-expert": {
        "title": "Dinosaur Expert",
        "hint": "Read 10 dinosaur stories",
        "praise": "You read 10 dinosaur stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "first-star": {
        "title": "First Star",
        "hint": "Earn your first quiz star",
        "praise": "You earned your first quiz star!",
        "unitOne": "star",
        "unitMany": "stars"
      },
      "stars-10": {
        "title": "Star Collector",
        "hint": "Earn 10 quiz stars",
        "praise": "You earned 10 quiz stars!",
        "unitOne": "star",
        "unitMany": "stars"
      },
      "deep-diver": {
        "title": "Deep Diver",
        "hint": "Read 3 longer stories",
        "praise": "You read 3 longer stories!",
        "unitOne": "long story",
        "unitMany": "long stories"
      },
      "first-drawing": {
        "title": "First Drawing",
        "hint": "Make your first drawing",
        "praise": "You made your first drawing!",
        "unitOne": "drawing",
        "unitMany": "drawings"
      },
      "first-card": {
        "title": "First Fact Card",
        "hint": "Make your first fact card",
        "praise": "You made your first fact card!",
        "unitOne": "fact card",
        "unitMany": "fact cards"
      },
      "days-3": {
        "title": "Three Days",
        "hint": "Visit on 3 different days",
        "praise": "You visited on 3 different days!",
        "unitOne": "day",
        "unitMany": "days"
      },
      "days-7": {
        "title": "Seven Days",
        "hint": "Visit on 7 different days",
        "praise": "You visited on 7 different days!",
        "unitOne": "day",
        "unitMany": "days"
      },
      "days-14": {
        "title": "Two Weeks",
        "hint": "Visit on 14 different days",
        "praise": "You visited on 14 different days!",
        "unitOne": "day",
        "unitMany": "days"
      }
    }
  },
  "trophies": {
    "title": "My Trophies",
    "allAboutMe": "All about me",
    "back": "Back",
    "loading": "Loading your trophies...",
    "loadFailed": "Could not load your trophies. Try again.",
    "statsLabel": "Your numbers",
    "stats": {
      "stories": "Stories read",
      "storiesOne": "Story read",
      "stars": "Quiz stars",
      "starsOne": "Quiz star",
      "days": "Days explored",
      "daysOne": "Day explored"
    },
    "shelvesTitle": "Shelves",
    "shelfProgress": "{current} of {total}",
    "shelves": {
      "animals": "Animals",
      "space": "Space",
      "history": "History",
      "dinosaurs": "Dinosaurs"
    },
    "badgesTitle": "Badges",
    "earnedCount": "{earned} of {total}",
    "earnedOn": "Earned {date}",
    "earned": "Earned",
    "stampsTitle": "My stamps",
    "stampsCount": "{earned} of {total} stamps",
    "stampsHint": "Read a story to get its stamp.",
    "stampsLocked": "Read the story to get this stamp.",
    "stampsAlt": "{title} stamp",
    "stampsSeeAll": "See all",
    "stampsEmpty": "Read a story to get its first stamp."
  },
  "daysOld": {
    "open": "Days Old",
    "title": "How Many Days Old Am I?",
    "subtitle": "Pick your birthday.",
    "holdHint": "Hold a button to go faster.",
    "result": "You are {days} days old!",
    "resultOne": "You are 1 day old!",
    "pickerLabel": "Pick your birthday",
    "month": "M
... [truncated]
```

## File: `android/app/src/main/java/com/darelphilipo/wonderbook/MainActivity.java`
```java
package com.darelphilipo.wonderbook;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {}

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

## File: `scripts/verify-android-compliance.mjs`
```mjs
#!/usr/bin/env node
/**
 * WonderBook — static Android / Google Play Families compliance check.
 *
 * Guards the 2026 baseline documented in AGENTS.md without needing a Gradle
 * daemon or an Android SDK on the runner:
 *   1. `compileSdkVersion` / `targetSdkVersion` are 36 (Android 16).
 *   2. `com.google.android.gms.permission.AD_ID` is stripped via `tools:node="remove"`.
 *   3. 16 KB ELF page alignment: `jniLibs.useLegacyPackaging = false`.
 *   4. `@capacitor-community/sqlite >= 7.0.1` (16 KB aligned `sqlcipher-android`).
 *   5. AGP `>= 8.5.1`.
 *
 * Usage: npm run verify:android
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const results = [];

const read = (rel) => {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) return null;
  return fs.readFileSync(abs, 'utf8');
};

/** Report one check. `status`: 'pass' | 'fail' | 'warn'. */
function check(name, status, detail) {
  results.push({ name, status, detail });
}

/** Compare dotted numeric versions (`36`, `8.5.1`). Returns -1 | 0 | 1. */
function compareVersions(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

// ---------------------------------------------------------------- 1. SDK 36
const variables = read('android/variables.gradle');
if (!variables) {
  check('Android SDK levels', 'fail', 'android/variables.gradle is missing');
} else {
  const level = (key) => {
    const m = variables.match(new RegExp(`${key}\\s*=\\s*(\\d+)`));
    return m ? m[1] : null;
  };
  const compileSdk = level('compileSdkVersion');
  const targetSdk = level('targetSdkVersion');
  const problems = [];
  if (compileSdk === null) problems.push('compileSdkVersion not declared');
  else if (compareVersions(compileSdk, 36) < 0) problems.push(`compileSdkVersion ${compileSdk} < 36`);
  if (targetSdk === null) problems.push('targetSdkVersion not declared');
  else if (compareVersions(targetSdk, 36) < 0) problems.push(`targetSdkVersion ${targetSdk} < 36`);
  check(
    'Android SDK levels',
    problems.length === 0 ? 'pass' : 'fail',
    problems.length === 0
      ? `compileSdk ${compileSdk}, targetSdk ${targetSdk}`
      : problems.join('; ')
  );
}

// --------------------------------------------------- 2. AD_ID stripped
const manifest = read('android/app/src/main/AndroidManifest.xml');
if (!manifest) {
  check('Advertising ID removed', 'fail', 'android/app/src/main/AndroidManifest.xml is missing');
} else {
  const adIdTag = manifest.match(/<uses-permission\b[^>]*AD_ID[^>]*>/g) ?? [];
  const stripped = adIdTag.some(
    (tag) => /android:name\s*=\s*"com\.google\.android\.gms\.permission\.AD_ID"/.test(tag) &&
      /tools:node\s*=\s*"remove"/.test(tag)
  );
  const hasToolsNs = /xmlns:tools\s*=\s*"http:\/\/schemas\.android\.com\/tools"/.test(manifest);
  if (!stripped) {
    check('Advertising ID removed', 'fail', 'AD_ID is not declared with tools:node="remove"');
  } else if (!hasToolsNs) {
    check('Advertising ID removed', 'fail', 'xmlns:tools namespace is missing from <manifest>');
  } else {
    check('Advertising ID removed', 'pass', 'com.google.android.gms.permission.AD_ID → tools:node="remove"');
  }
}

// ------------------------------------- 3. 16 KB page alignment (packaging)
const appGradle = read('android/app/build.gradle');
if (!appGradle) {
  check('16 KB ELF alignment', 'fail', 'android/app/build.gradle is missing');
} else {
  const packagingBlock = appGradle.match(/packaging\s*\{[\s\S]*?\n\}/);
  const legacyPackaging = appGradle.match(/useLegacyPackaging\s*=\s*(\w+)/);
  if (!packagingBlock) {
    check('16 KB ELF alignment', 'fail', 'no `packaging { jniLibs { ... } }` block found');
  } else if (!legacyPackaging) {
    check('16 KB ELF alignment', 'fail', 'jniLibs.useLegacyPackaging is not set');
  } else if (legacyPackaging[1] !== 'false') {
    check('16 KB ELF alignment', 'fail', `jniLibs.useLegacyPackaging = ${legacyPackaging[1]} (must be false)`);
  } else {
    check('16 KB ELF alignment', 'pass', 'jniLibs.useLegacyPackaging = false');
  }
}

// ------------------------------- 4. @capacitor-community/sqlite >= 7.0.1
const pkgRaw = read('package.json');
let pkg = null;
try {
  pkg = pkgRaw ? JSON.parse(pkgRaw) : null;
} catch {
  pkg = null;
}
if (!pkg) {
  check('SQLite plugin version', 'fail', 'package.json is missing or invalid JSON');
} else {
  const declared =
    pkg.dependencies?.['@capacitor-community/sqlite'] ??
    pkg.devDependencies?.['@capacitor-community/sqlite'] ??
    null;
  if (declared === null) {
    // T1b-3 installs the plugin; until then the check is informational only so
    // `verify:android` stays green and still guards everything already shipped.
    check('SQLite plugin version', 'warn', 'not installed yet (pending T1b-3)');
  } else {
    const version = String(declared).match(/\d+\.\d+\.\d+/)?.[0] ?? null;
    if (!version) {
      check('SQLite plugin version', 'fail', `unparsable version "${declared}"`);
    } else if (compareVersions(version, '7.0.1') < 0) {
      check('SQLite plugin version', 'fail', `@capacitor-community/sqlite ${version} < 7.0.1`);
    } else {
      check('SQLite plugin version', 'pass', `@capacitor-community/sqlite ${version}`);
    }
  }
}

// -------------------------------------------------------- 5. AGP >= 8.5.1
const rootGradle = read('android/build.gradle');
if (!rootGradle) {
  check('Android Gradle Plugin', 'fail', 'android/build.gradle is missing');
} else {
  const agp = rootGradle.match(/com\.android\.tools\.build:gradle:([\d.]+)/);
  if (!agp) {
    check('Android Gradle Plugin', 'fail', 'AGP classpath not found');
  } else if (compareVersions(agp[1], '8.5.1') < 0) {
    check('Android Gradle Plugin', 'fail', `AGP ${agp[1]} < 8.5.1`);
  } else {
    check('Android Gradle Plugin', 'pass', `AGP ${agp[1]}`);
  }
}

// ------------------------------------------------------------- reporting
const icon = { pass: '\u2714', fail: '\u2716', warn: '\u26a0' };
console.log('WonderBook — Android compliance check\n');
for (const { name, status, detail } of results) {
  console.log(`  ${icon[status]} ${name}: ${detail}`);
}
const failures = results.filter((r) => r.status === 'fail');
const warnings = results.filter((r) => r.status === 'warn');
console.log(
  `\n${results.length - failures.length - warnings.length} passed, ${warnings.length} warning(s), ${failures.length} failed`
);

if (failures.length > 0) {
  console.error('\nAndroid compliance FAILED — fix the items above before building an AAB.');
  process.exit(1);
}
console.log('\nAndroid compliance OK.');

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
