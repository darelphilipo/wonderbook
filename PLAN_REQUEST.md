# PLAN REQUEST — T-SOUND2

> **Why Autopilot Paused:** Part a touches more than 5 core files: sounds data/schema, validator, SoundLab, GuessSound, CreditsPanel, i18n, and story opening/Back wiring in App/reader
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Play Families). Museum / NatGeo (`#FFFDF7`).
- **Store:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook + Parents' Corner lock; live tabs only.
- **Monetization:** Free Starter + bundled Packs + Pass (Billing `>= 8.0`); buy/restore/rate (Play page) gated.
- **Copy & Media:** US kid English, zero em dashes in Kid; media CC0/PD/CC BY/CC BY-SA; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); Atkinson Hyperlegible + Phosphor.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2, tts 8.0.2.
- **Audio:** 9 earcons; 56px mute; lazy `SoundLab` (4 habitats, 1 clip, wave, Guess game, credits); Rex pop.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off.
- **Tests:** Playwright phone/tablet/wide; reloadSettled; saved-data; contrast; smoke/full/APK; WCAG AA.
- **Gates:** .so 16 KB + APK/AAB; Lighthouse Perf/A11y ≥90, CLS <0.1; madge/jscpd <1%; dist <=150 MB.
- **Budget:** JS <=190 KB, CSS <=24 KB gzip; build rejects story body in JS

## Active Architecture & State Keys
- **Styles:** per-feature; tokens (Space navy, `--ink-lift`, ink-on-jewel/paper-well/stamp-ring); 56px; 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete, theme }`; theme applied pre-render.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays load.
  - `wonderbook.read.v1` / `scholar.v1`: finished/Scholar read IDs, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`sound.ts`): mute; `wonderbook.voice.v1` (`voice.ts`): `{ speed, voiceURI }`.
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,today}.v1`: log, days, timer, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON.
- **Storage & readers:** `localStore.ts` door, per reader (`profiles.ts`, `p2~`); SQLite copy; switch reloads; gated `ReadersPanel` (4 max).
- **Overlays & Back (`useOverlayHistory`, `Modal`):** Back/layer; trap/Escape/inert; title X; stale PIN cut.
- **Bar Repaint (`useBarRepaint.ts`):** fixed phone topbar + shell pad; repaint on tab/visibility, lazy, overlay close.
- **Error screens:** `ErrorBoundary` app/story/part (`resetKey`, Back); lazy parts stay small.
- **Photo Lightbox:** tap zoom (2.5/4x pan), 1x swipe + 56px arrows, count/credit; one Back closes.
- **Explore:** 24 cards + Show more; 8 shelves (hide <10); tablet labels wrap 2; Discovery turns shelves; per-shelf reasons.
- **Small phones (<360px):** hide name; icon-only Surprise; 6px gap 360+; compact Discovery; 19px logo <390.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px caption; 18px gap; 2 even/1 ≤420px; swap; stamp; sr `, read`.
- **Read Aloud:** offline English; highlight/follow; bar + section play/pause; Parents' speed/voice; Read Myself Only hides it.
- **Search:** index on focus, 3+; 1-typo 4+ fuzzyFields; shelf starts; title-start leads; bold hits; glossary; restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; seeded ties; top 3 span 2+ shelves; same/linked reasons; related goesWell.
- **Surprise Me:** shelf/favorite pool; unread unseen first; 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears bar; end `I read it!` above `Play again` (read hides); star+Rex.
- **Notebook:** autosave 200/300; 8 colors (phone 7px, tablet 2x4, yellow ring); 375-389 Size+Tools; Undo/Redo/New; stamps; smooth (`smooth: true`; old straight).
- **Notebook parts:** `notebookCanvas.ts`, board/tools/stamps/actions/saved-notice, hooks; lazy; layout paint.
- **My saves:** dated cards; 1/2 equal cols; empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke on top, replays Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (optional PIN) -> *Hand to Kid*; PIN/sum gate, 30s rest, level/text/sound/log/timer/credits/reset; lazy panels; privacy matched.
- **Reading Log & Timer:** `forceTimeUp` over limit (tap opens next day); `useReadingTime` re-reads day; Back `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with story thumbs; each hop adds a Back step; cross-shelf link.
- **Guess the Sound (`GuessSound.tsx`, `soundGame.ts`):** 3 tiles, calm timer, forgiving picks, no repeats, Back first.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, Back.
- **Progress/Trophies:** 10/all; jewels; closest; lone last; confetti 48; stamps; looks: Storybook/Space free.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` floor+card; header Medal; `LevelCard` first; goal/done bar.
- **Content:** 198 stories + Orrery; My Body 30, Wild Earth 29, How It Works 30, World 40; no repeat-todo; grounding/quiz/photo/sound/Top10 gates; 82 tags.
- **Prefetch:** 4m T-CU2 photos (5 topics, 8 choices); picker 1 req, Retry-After, 1920w, safe wait.
- **Top 10 (`Top10.tsx`, `top10Place.ts`, `records.ts`):** lazy 9 lists (incl. inventions); cards (phone/tablet); scroll/Back.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; top10/cards/search/stamps.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; `FULL_STORIES`.
- **Photos:** extra 0-2 `{file,alt,caption}`; gate title/desc; paleoart alt; wide whole/blur; space black; clear PNG on white.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-SOUND2 (Grow Sound Lab to 24 to 30 Sounds):** All four packs are written and checked, so this can start. Sound Lab has 8 animal calls. Add real recordings that fit stories we have, in parts, one part per run, writing a Handoff line after each. Part a, no new clips: `sounds.json` and `src/content/sounds.ts` only know `animal` and a habitat, so let a sound also belong to `My Body`, `Wild Earth` or `How It Works` (labels from `shelves.ts`, shown under the habitat groups, a group with no sounds is hidden), and let it carry an optional `story` id that opens its story. Change every text that says animal when a sound may not be one (`soundsLab`, `soundsGame`, Parents' Corner sound credits and privacy points in `src/i18n/en.json`), keep the 8 old sounds and their ids as they are, and make the validator check the new fields. Part b: 5 to 6 My Body sounds, such as a heartbeat, a sneeze, a yawn, laughing and breathing. Part c: 5 to 6 Wild Earth sounds, such as thunder, a geyser and a volcano. Part d: 5 to 6 How It Works sounds, such as a rocket launch, a clock and a wind turbine. Follow CONTENT_RULES section 4 Audio. Skip a sound with no good free recording and name it in the Handoff line, never use a stand-in that is something else. Guess the Sound picks its 3 choices all from the animals or all from one new shelf, so a kid never chooses between a tiger and a sneeze, and two sounds that are hard to tell apart are never choices together. End each part by listing the new clips in the Handoff line, because the owner listens to every one before release. Tests on both viewports: each group shows and plays, the game with every group, Back from a story opened here returns to the same sound, and the old sounds still work.

## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T12 [research]:** Do after T-CU2d, so there are packs to sell. Never lock a story that was already free in a released version. Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T16 [research]:** Do after T-CU2d, which writes the country stories. Build **World Explorer Map** (World Countries Pack centerpiece, 100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.

## Done

- [x] **T-TOP2:** Added `10 Inventions, Oldest First` (9 lists max) with 10 proof-backed rows ranked by age in years with years shown; build, typecheck and Top 10 tests pass.
- [x] **T-CU2d (Write: Kids Around the World, 40 Stories):** Finished the last Kids' Day Celebrations story with koinobori hero, kashiwa mochi and samurai doll extras; all 40 world topics are done and build passes.
- [x] **T-CU2c (Write: How It Works, 30 Stories):** Added final Telescopes and Clocks stories with photos, extras and credits; all 30 machines topics are written and build passes.
- [x] **T-CU2a-REST:** Added My Body stories Smell, Laughing, Growing Taller and How Food Is Digested with owner photos, curated extras and credits; build and typecheck pass.
- [x] **T-WHY1:** Finished the last 7 stories in `repeat-todo.txt` with new quick facts and why lines from their saved sources; the list is empty and build passes.
- [x] **T-FIX68:** Search ranks titles starting with the typed word first (Cats leads cat at both levels); dual-viewport search tests pass and regression file cleared.
- [x] **T-CU2b (Write: Wild Earth, 30 Stories):** Added final 3 Wild Earth stories (quicksand, rogue-waves, salt-flats) with photos and credits; all listed earth-wild-weather topics are done and build passes.
- [x] **T-FIX67:** Last-story read test marks the final level already celebrated so its Back step closes the story on phone and tablet; regression file cleared.
- [x] **T-BODY-PHOTO:** Added hand-on-white skin, fruit taste and cave-hand first extra photos with credits, alts and review sheet; build and typecheck pass.
- [x] **T-CU2a (Write: My Body):** 26 of 30 stories are written and checked; the other 4 wait for a photo in T-CU2a-REST.
- [x] **T-CU2a:** Added 26 My Body stories with owned photos and credits; 4 topics skipped for no valid main photo and named in Handoff.
- [x] **T-CU2a-2:** Added final 3 My Body Starter stories (`bones-and-skeleton`, `muscles`, `skin`) with owned photos, credits and review sheet; build and typecheck pass.
- [x] **T-INK1:** Notebook ink draws smooth shared curves with `smooth: true` on new strokes; old pages stay straight; dual-viewpo
... [truncated]
```

## File: `public/media/sounds/sounds.json`
```json
{
  "schemaVersion": 1,
  "sounds": [
    {
      "id": "blue-whale",
      "animal": "Blue Whale",
      "habitat": "Ocean",
      "photo": "media/articles/blue-whale.webp",
      "photoAlt": "A long blue whale swims near the sunlit ocean surface.",
      "audio": "media/sounds/blue-whale.ogg",
      "durationSec": 5.61,
      "fact": "Blue whales make some of the loudest and lowest calls in the animal kingdom.",
      "factSource": "https://en.wikipedia.org/wiki/Blue_whale",
      "credit": {
        "title": "Blue whale atlantic1.ogg",
        "author": "NOAA",
        "license": "Public domain",
        "source": "Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Blue_whale_atlantic1.ogg"
      }
    },
    {
      "id": "orca",
      "animal": "Orca",
      "habitat": "Ocean",
      "photo": "media/sounds/orca.webp",
      "photoAlt": "Two black and white orcas leap out of the blue sea.",
      "audio": "media/sounds/orca.ogg",
      "durationSec": 5.01,
      "fact": "Orcas make clicks, whistles and pulsed calls to talk with each other.",
      "factSource": "https://en.wikipedia.org/wiki/Orca",
      "credit": {
        "title": "Killer whale.ogg",
        "author": "National Park Service",
        "license": "Public domain",
        "source": "Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Killer_whale.ogg"
      }
    },
    {
      "id": "tiger",
      "animal": "Tiger",
      "habitat": "Jungle",
      "photo": "media/sounds/tiger.webp",
      "photoAlt": "A striped orange tiger walks through tall green grass.",
      "audio": "media/sounds/tiger.ogg",
      "durationSec": 7.01,
      "fact": "A tiger's roar can be heard up to 3 km away.",
      "factSource": "https://en.wikipedia.org/wiki/Tiger",
      "credit": {
        "title": "439280 schots angry-tiger.wav",
        "author": "schots",
        "license": "CC0",
        "source": "Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:439280_schots_angry-tiger.wav"
      }
    },
    {
      "id": "howler-monkey",
      "animal": "Howler Monkey",
      "habitat": "Jungle",
      "photo": "media/sounds/howler-monkey.webp",
      "photoAlt": "A dark howler monkey climbs across a tree branch in green leaves.",
      "audio": "media/sounds/howler-monkey.ogg",
      "durationSec": 5.51,
      "fact": "Howler monkeys are among the loudest monkeys, and their howls can travel 4.8 km.",
      "factSource": "https://en.wikipedia.org/wiki/Howler_monkey",
      "credit": {
        "title": "Howler monkey.ogg",
        "author": "David O'Hara",
        "license": "CC BY 3.0",
        "source": "Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Howler_monkey.ogg"
      }
    },
    {
      "id": "cheetah",
      "animal": "Cheetah",
      "habitat": "Savanna",
      "photo": "media/articles/cheetah.webp",
      "photoAlt": "A spotted cheetah lies in tall grass with its tongue out.",
      "audio": "media/sounds/cheetah.ogg",
      "durationSec": 4.51,
      "fact": "Cheetahs make chirps like birds, and some calls can be heard 2 km away.",
      "factSource": "https://en.wikipedia.org/wiki/Cheetah",
      "credit": {
        "title": "Acoustic-Structure-and-Contextual-Use-of-Calls-by-Captive-Male-and-Female-Cheetahs-(Acinonyx-pone.0158546.s001.oga",
        "author": "Smirnova D, Volodin I, Demina T, Volodina E",
        "license": "CC BY 4.0",
        "source": "Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Acoustic-Structure-and-Contextual-Use-of-Calls-by-Captive-Male-and-Female-Cheetahs-(Acinonyx-pone.0158546.s001.oga"
      }
    },
    {
      "id": "cicada",
      "animal": "Cicada",
      "habitat": "Woodland",
      "photo": "media/sounds/cicada.webp",
      "photoAlt": "A green and black cicada rests on a rough wooden log.",
      "audio": "media/sounds/cicada.ogg",
      "durationSec": 8.01,
      "fact": "Cicadas make their loud song by clicking drum-like parts called tymbals.",
      "factSource": "https://en.wikipedia.org/wiki/Cicada",
      "credit": {
        "title": "Cicadas in Greece.ogg",
        "author": "Channel R",
        "license": "Public domain",
        "source": "Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Cicadas_in_Greece.ogg"
      }
    },
    {
      "id": "kookaburra",
      "animal": "Kookaburra",
      "habitat": "Woodland",
      "photo": "media/sounds/kookaburra.webp",
      "photoAlt": "A cream and brown kookaburra with a big beak stands on the ground.",
      "audio": "media/sounds/kookaburra.ogg",
      "durationSec": 8.51,
      "fact": "A kookaburra's laugh is a call it uses to establish its territory.",
      "factSource": "https://en.wikipedia.org/wiki/Laughing_kookaburra",
      "credit": {
        "title": "LaughingKookaburra.ogg",
        "author": "Kuco",
        "license": "Public domain",
        "source": "Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:LaughingKookaburra.ogg"
      }
    },
    {
      "id": "owl",
      "animal": "Owl",
      "habitat": "Woodland",
      "photo": "media/sounds/owl.webp",
      "photoAlt": "A small brown and white owlet perches on a curved tree branch.",
      "audio": "media/sounds/owl.ogg",
      "durationSec": 4.81,
      "fact": "Spotted owlets call mostly at dawn or just after sunset.",
      "factSource": "https://en.wikipedia.org/wiki/Spotted_owlet",
      "credit": {
        "title": "Spotted owlet.ogg",
        "author": "Shajiarikkad",
        "license": "CC BY-SA 3.0",
        "source": "Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Spotted_owlet.ogg"
      }
    }
  ]
}

```

## File: `src/content/sounds.ts`
```ts
/**
 * Bundled Sound Lab data (T7b).
 *
 * `sounds.json` holds the animal clips, photos and facts, and
 * `attribution.json` lists every sound clip and photo credit. Both live under
 * `public/media/sounds/` and load once per app run. Each row is checked
 * before use, so one bad entry is skipped instead of breaking the tab.
 */
const SOUNDS_URL = `${import.meta.env.BASE_URL || './'}media/sounds/sounds.json`;
const SOUND_CREDITS_URL = `${import.meta.env.BASE_URL || './'}media/sounds/attribution.json`;

export const SOUND_HABITATS = [
  'Ocean',
  'Jungle',
  'Savanna',
  'Woodland',
] as const;

export type SoundHabitat = (typeof SOUND_HABITATS)[number];

export type SoundCard = {
  id: string;
  animal: string;
  habitat: SoundHabitat;
  photo: string;
  photoAlt: string;
  audio: string;
  durationSec: number;
  fact: string;
};

export type SoundCredit = {
  key: string;
  id: string;
  kind: 'audio' | 'photo';
  title: string;
  author: string;
  license: string;
  source: string;
};

const AUDIO_PATH_RE = /^media\/sounds\/[a-z0-9-]+\.ogg$/;
const PHOTO_PATH_RE =
  /^media\/(?:sounds\/[a-z0-9-]+|articles\/[a-z0-9-]+)\.webp$/;
const CREDIT_FILE_RE =
  /^public\/media\/(?:sounds\/[a-z0-9-]+\.ogg|sounds\/[a-z0-9-]+\.webp|articles\/[a-z0-9-]+\.webp)$/;
const ID_RE = /^[a-z0-9-]+$/;

function isCleanText(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !value.includes('\u2014')
  );
}

function toSoundCard(raw: unknown): SoundCard | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const { id, animal, habitat, photo, photoAlt, audio, durationSec, fact } =
    record;
  if (!isCleanText(id) || !ID_RE.test(id)) return null;
  if (!isCleanText(animal) || !isCleanText(photoAlt) || !isCleanText(fact)) {
    return null;
  }
  if (
    typeof habitat !== 'string' ||
    !SOUND_HABITATS.includes(habitat as SoundHabitat)
  ) {
    return null;
  }
  if (!isCleanText(photo) || !PHOTO_PATH_RE.test(photo)) return null;
  if (!isCleanText(audio) || !AUDIO_PATH_RE.test(audio)) return null;
  if (
    typeof durationSec !== 'number' ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0
  ) {
    return null;
  }
  return {
    id,
    animal,
    habitat: habitat as SoundHabitat,
    photo,
    photoAlt,
    audio,
    durationSec,
    fact,
  };
}

function toSoundCredit(raw: unknown): SoundCredit | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const { id, kind, file, title, author, license, source } = record;
  if (!isCleanText(id) || !ID_RE.test(id)) return null;
  if (kind !== 'audio' && kind !== 'photo') return null;
  if (typeof file !== 'string' || !CREDIT_FILE_RE.test(file)) return null;
  if (
    !isCleanText(title) ||
    !isCleanText(author) ||
    !isCleanText(license) ||
    !isCleanText(source)
  ) {
    return null;
  }
  return {
    key: `${id}-${kind}`,
    id,
    kind,
    title,
    author,
    license,
    source,
  };
}

let soundsPromise: Promise<SoundCard[]> | null = null;
let soundCreditsPromise: Promise<SoundCredit[]> | null = null;

/** Load and cache the Sound Lab library once per app run. */
export function loadSounds(): Promise<SoundCard[]> {
  if (!soundsPromise) {
    soundsPromise = fetch(SOUNDS_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Sounds ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((raw) => {
        const rows =
          raw && typeof raw === 'object' && !Array.isArray(raw)
            ? (raw as { sounds?: unknown }).sounds
            : null;
        if (!Array.isArray(rows)) throw new Error('Sounds format');
        const seen = new Set<string>();
        const cards: SoundCard[] = [];
        for (const row of rows) {
          const card = toSoundCard(row);
          if (!card || seen.has(card.id)) continue;
          seen.add(card.id);
          cards.push(card);
        }
        if (cards.length === 0) throw new Error('Sounds empty');
        return cards;
      })
      .catch((error: unknown) => {
        soundsPromise = null;
        throw error;
      });
  }
  return soundsPromise;
}

/** Load and cache the bundled Sound Lab media credits once per app run. */
export function loadSoundCredits(): Promise<SoundCredit[]> {
  if (!soundCreditsPromise) {
    soundCreditsPromise = fetch(SOUND_CREDITS_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Sound credits ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((raw) => {
        if (!Array.isArray(raw)) throw new Error('Sound credits format');
        const seen = new Set<string>();
        const credits: SoundCredit[] = [];
        for (const row of raw) {
          const credit = toSoundCredit(row);
          if (!credit || seen.has(credit.key)) continue;
          seen.add(credit.key);
          credits.push(credit);
        }
        if (credits.length === 0) throw new Error('Sound credits empty');
        return credits;
      })
      .catch((error: unknown) => {
        soundCreditsPromise = null;
        throw error;
      });
  }
  return soundCreditsPromise;
}

/** Resolve a validated bundled sound or photo path against the app base. */
export function soundMediaSrc(path: string): string {
  return `${import.meta.env.BASE_URL || './'}${path.replace(/^\/+/, '')}`;
}


```

## File: `src/content/soundGame.ts`
```ts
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
import { loadOfflineVoices } from '../platform/readAloud';
import {
  getActiveSoundLabWithNameId,
  stopSoundLabWithName,
  subscribeSoundLabWithName,
  toggleSoundLabWithName,
} from '../platform/soundLabName';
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
    subscribeSoundLabWithName,
    getActiveSoundLabWithNameId,
    getActiveSoundLabWithNameId,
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
    if (soundMuted) stopSoundLabWithName();
  }, [soundMuted]);

  // Look for a voice early, so the first tap rarely has to wait for it.
  useEffect(() => {
    void loadOfflineVoices();
  }, []);

  // Leaving the tab or unmounting always stops the last call.
  useEffect(() => () => stopSoundLabWithName(), []);

  const openGame = () => {
    if (soundMuted) return;
    playSound('tap');
    void hapticTap();
    stopSoundLabWithName();
    setGameOpen(true);
  };

  const closeGame = () => {
    stopSoundLabWithName();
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
                          toggleSoundLabWithName(
                            sound.id,
                            soundMediaSrc(sound.audio),
                            sound.animal,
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

## File: `src/components/GuessSound.tsx`
```tsx
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { ArrowLeft, Check, SpeakerHigh, X } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import {
  createGuessPicker,
  GUESS_CHOICE_COUNT,
  nextGuessRound,
  type GuessPickerState,
  type GuessRound,
} from '../content/soundGame';
import { soundMediaSrc, type SoundCard } from '../content/sounds';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  getActiveSoundLabId,
  stopSoundLab,
  subscribeSoundLab,
  toggleSoundLab,
} from '../platform/soundLab';
import { Modal } from './Modal';

type GuessSoundProps = {
  sounds: SoundCard[];
  soundMuted: boolean;
  onClose: () => void;
};

type GameState = {
  picker: GuessPickerState;
  round: GuessRound | null;
  wrongIds: string[];
  solved: boolean;
  roundNumber: number;
};

type GameAction =
  | { type: 'pick'; id: string }
  | { type: 'next'; soundIds: readonly string[] };

function startGame(soundIds: readonly string[]): GameState {
  const draw = nextGuessRound(soundIds, createGuessPicker());
  return {
    picker: draw?.next ?? createGuessPicker(),
    round: draw?.round ?? null,
    wrongIds: [],
    solved: false,
    roundNumber: 0,
  };
}

function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.type === 'pick') {
    if (
      !state.round ||
      state.solved ||
      state.wrongIds.includes(action.id)
    ) {
      return state;
    }
    if (state.round.answerId === action.id) {
      return { ...state, solved: true };
    }
    return { ...state, wrongIds: [...state.wrongIds, action.id] };
  }

  const draw = nextGuessRound(action.soundIds, state.picker);
  if (!draw) return state;
  return {
    picker: draw.next,
    round: draw.round,
    wrongIds: [],
    solved: false,
    roundNumber: state.roundNumber + 1,
  };
}

/** Calm elapsed timer: counts up quietly and stops once the round is solved. */
function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * T7c: Guess the Sound. One mystery call plays, the kid picks from 3 photo
 * tiles, and a wrong pick only asks them to listen and try again. The calm
 * timer counts up with no limit, and every clip stops when the kid leaves.
 */
export function GuessSound({
  sounds,
  soundMuted,
  onClose,
}: GuessSoundProps) {
  const soundIds = useMemo(() => sounds.map((sound) => sound.id), [sounds]);
  const byId = useMemo(
    () => new Map(sounds.map((sound) => [sound.id, sound])),
    [sounds],
  );
  const [state, dispatch] = useReducer(gameReducer, soundIds, startGame);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const roundStartRef = useRef(Date.now());
  const feedbackRef = useRef<HTMLDivElement>(null);
  const listenRef = useRef<HTMLButtonElement>(null);
  const activeId = useSyncExternalStore(
    subscribeSoundLab,
    getActiveSoundLabId,
    getActiveSoundLabId,
  );

  const round = state.round;
  const answer = round ? byId.get(round.answerId) ?? null : null;
  const choiceSounds = round
    ? round.choiceIds
        .map((id) => byId.get(id))
        .filter((sound): sound is SoundCard => Boolean(sound))
    : [];
  const isPlaying = Boolean(
    round && activeId === round.answerId && !soundMuted,
  );
  const hasFeedback = state.solved || state.wrongIds.length > 0;

  const startClip = useCallback(
    (id: string) => {
      const sound = byId.get(id);
      if (!sound) return;
      stopSoundLab();
      toggleSoundLab(sound.id, soundMediaSrc(sound.audio));
    },
    [byId],
  );

  const close = useCallback(() => {
    playSound('tap');
    onClose();
  }, [onClose]);

  // Play the new mystery call as each round opens, and stop it on solve,
  // mute, round change or leaving the screen.
  useEffect(() => {
    if (!round || soundMuted || state.solved) {
      stopSoundLab();
      return;
    }
    startClip(round.answerId);
    return () => stopSoundLab();
  }, [round, state.roundNumber, state.solved, soundMuted, startClip]);

  useEffect(() => () => stopSoundLab(), []);

  // The calm timer starts again on each new round and stops on a right pick.
  useEffect(() => {
    roundStartRef.current = Date.now();
    setElapsedSeconds(0);
  }, [state.roundNumber]);

  useEffect(() => {
    if (state.solved) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds(
        Math.floor((Date.now() - roundStartRef.current) / 1000),
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.roundNumber, state.solved]);

  // Keep the next Listen button focused after advancing a round.
  useEffect(() => {
    if (state.roundNumber > 0) listenRef.current?.focus({ preventScroll: true });
  }, [state.roundNumber]);

  useEffect(() => {
    if (!hasFeedback) return;
    feedbackRef.current?.scrollIntoView({ block: 'nearest' });
  }, [hasFeedback, state.solved, state.wrongIds.length]);

  if (!round || !answer || choiceSounds.length < GUESS_CHOICE_COUNT) {
    return null;
  }

  const listen = () => {
    if (soundMuted) return;
    void hapticTap();
    startClip(round.answerId);
  };

  const pick = (sound: SoundCard) => {
    if (soundMuted || state.solved || state.wrongIds.includes(sound.id)) {
      return;
    }
    void hapticTap();
    if (sound.id === round.answerId) {
      playSound('favorite-on');
      stopSoundLab();
    } else {
      playSound('gentle-try-again');
    }
    dispatch({ type: 'pick', id: sound.id });
  };

  const nextRound = () => {
    playSound('tap');
    void hapticTap();
    dispatch({ type: 'next', soundIds });
  };

  const spoken = state.solved
    ? format(copy.soundsGame.correct, { animal: answer.animal })
    : state.wrongIds.length > 0
      ? copy.soundsGame.wrong
      : '';

  return (
    <Modal
      variant="fullscreen"
      labelledBy="guess-sound-title"
      onClose={onClose}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-guess-back
            onClick={close}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.soundsGame.back}</span>
          </button>
        </div>
      }
    >
      <div
        className="guess-sound"
        data-guess-sound
        data-guess-round={state.roundNumber}
        data-guess-solved={state.solved ? 'true' : 'false'}
      >
        <div className="guess-sound__head">
          <div className="guess-sound__heading">
            <h2
              className="overlay__title guess-sound__title"
              id="guess-sound-title"
            >
              {copy.soundsGame.title}
            </h2>
            <p className="guess-sound__intro">{copy.soundsGame.intro}</p>
          </div>
          <p className="guess-sound__timer" data-guess-timer>
            <span>{copy.soundsGame.timeLabel}</span>
            <span data-guess-time>{formatElapsed(elapsedSeconds)}</span>
          </p>
        </div>

        {soundMuted && (
          <p className="sound-lab__hint" data-guess-muted role="status">
            {copy.soundsGame.muted}
          </p>
        )}

        <div className="guess-sound__round">
          <div className="guess-sound__listen-wrap">
            <button
              ref={listenRef}
              type="button"
              className="wb-btn wb-btn--gold guess-sound__listen"
              data-guess-listen
              data-guess-playing={isPlaying ? 'true' : 'false'}
              disabled={soundMuted}
              aria-label={copy.soundsGame.listenLabel}
              onClick={listen}
            >
              <SpeakerHigh weight="fill" aria-hidden="true" focusable="false" />
              <span>{copy.soundsGame.listen}</span>
            </button>
            {isPlaying && (
              <span
                className="guess-sound__wave"
                data-guess-wave
                aria-hidden="true"
              />
            )}
          </div>

          <ul
            className="guess-sound__choices"
            aria-label={copy.soundsGame.choicesLabel}
          >
            {choiceSounds.map((sound) => {
              const isWrong = state.wrongIds.includes(sound.id);
              const isCorrect = state.solved && round.answerId === sound.id;
              return (
                <li key={sound.id}>
                  <button
                    type="button"
                    className="guess-choice"
                    data-guess-choice={sound.id}
                    data-guess-choice-state={
                      isCorrect ? 'correct' : isWrong ? 'wrong' : 'open'
                    }
                    aria-label={format(copy.soundsGame.pickLabel, {
                      animal: sound.animal,
                    })}
                    disabled={soundMuted || state.solved || isWrong}
                    onClick={() => pick(sound)}
                  >
                    <span className="guess-choice__media">
                      <img
                        className="guess-choice__photo"
                        src={soundMediaSrc(sound.photo)}
                        alt={sound.photoAlt}
                        width="800"
                        height="533"
                        loading="eager"
                        decoding="async"
                      />
                      {isCorrect && (
                        <span
                          className="guess-choice__mark guess-choice__mark--correct"
                          aria-hidden="true"
                        >
                          <Check weight="bold" focusable="false" />
                        </span>
                      )}
                      {isWrong && (
                        <span
                          className="guess-choice__mark guess-choice__mark--wrong"
                          aria-hidden="true"
                        >
                          <X weight="bold" focusable="false" />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <p
          className="sr-only"
          role="status"
          aria-live="polite"
          data-guess-announce
        >
          {spoken}
        </p>

        {hasFeedback && (
          <div
            className="guess-sound__feedback"
            data-guess-feedback
            ref={feedbackRef}
          >
            {state.solved ? (
              <>
                <p className="guess-sound__correct" data-guess-correct>
                  {format(copy.soundsGame.correct, { animal: answer.animal })}
                </p>
                <p className="guess-sound__fact">{answer.fact}</p>
                <button
                  type="button"
                  className="wb-btn wb-btn--gold guess-sound__next"
                  data-guess-next
                  onClick={nextRound}
                >
                  {copy.soundsGame.next}
                </button>
              </>
            ) : (
              <p className="guess-sound__wrong" data-guess-wrong>
                {copy.soundsGame.wrong}
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

```

## File: `src/components/CreditsPanel.tsx`
```tsx
import { useEffect, useState } from 'react';
import { copy, format } from '../i18n';
import { loadAttribution } from '../content/attribution';
import { STARTER_ARTICLES } from '../content/explore';
import {
  loadSoundCredits,
  loadSounds,
  type SoundCard,
} from '../content/sounds';
import { STORY_TEXT_CREDITS } from '../content/storyCredits';

type PhotoCredit = {
  id: string;
  article: string;
  title: string;
  author: string;
  license: string;
};

type SoundCreditRow = {
  key: string;
  kind: 'audio' | 'photo';
  name: string;
  author: string;
  license: string;
};

function soundCreditName(id: string): string {
  return id
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/** Story titles keep the credit list quiet; raw Wikimedia file names stay out. */
const STORY_TITLES = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article.title]),
);

function creditStoryTitle(credit: PhotoCredit): string {
  return STORY_TITLES.get(credit.article) ?? credit.article;
}

function toPhotoCredit(raw: unknown): PhotoCredit | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (
    typeof record.title !== 'string' ||
    typeof record.author !== 'string' ||
    typeof record.license !== 'string'
  ) {
    return null;
  }
  const file = typeof record.file === 'string' ? record.file : '';
  const fileId =
    file
      .split('/')
      .pop()
      ?.replace(/\.[^.]+$/, '') ?? '';
  const article =
    typeof record.article === 'string' ? record.article : fileId;
  if (!article) return null;
  return {
    id: fileId || article,
    article,
    title: record.title,
    author: record.author,
    license: record.license,
  };
}

/** Photo and story-text credits accordion for Parents' Corner (T-ARCH3c). */
export function CreditsPanel() {
  const [credits, setCredits] = useState<PhotoCredit[] | null>(null);
  const [creditsError, setCreditsError] = useState(false);
  const [soundCredits, setSoundCredits] = useState<SoundCreditRow[] | null>(
    null,
  );
  const [soundCreditsError, setSoundCreditsError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadCredits = async () => {
      try {
        const rawCredits = await loadAttribution();
        if (!Array.isArray(rawCredits)) throw new Error('Credits format');
        // One bad entry must never hide the valid photo credits around it.
        const parsed = rawCredits
          .map(toPhotoCredit)
          .filter((credit): credit is PhotoCredit => credit !== null);
        if (parsed.length === 0) throw new Error('Credits format');
        if (cancelled) return;
        setCredits(parsed);
      } catch {
        if (!cancelled) setCreditsError(true);
      }
    };

    void loadCredits();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadSoundCreditList = async () => {
      try {
        const [rawCredits, sounds] = await Promise.all([
          loadSoundCredits(),
          loadSounds().catch((): SoundCard[] => []),
        ]);
        const names = new Map(
          sounds.map((sound) => [sound.id, sound.animal]),
        );
        const parsed = rawCredits.map((credit) => ({
          key: credit.key,
          kind: credit.kind,
          name: names.get(credit.id) ?? soundCreditName(credit.id),
          author: credit.author,
          license: credit.license,
        }));
        if (cancelled) return;
        setSoundCredits(parsed);
      } catch {
        if (!cancelled) setSoundCreditsError(true);
      }
    };

    void loadSoundCreditList();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <details className="parents-credits" data-parents-credits>
      <summary className="parents-credits__summary" data-parents-credits-summary>
        <span className="parents-credits__summary-text">
          {copy.parents.creditsTitle}
        </span>
        {credits && (
          <span className="parents-credits__summary-count">
            {format(copy.parents.creditsCount, {
              count: credits.length,
            })}
          </span>
        )}
      </summary>

      <div className="parents-credits__panel">
        <p className="parents-credits__body">{copy.parents.creditsBody}</p>
        {credits ? (
          <ul className="parents-credits__list">
            {credits.map((credit) => (
              <li
                key={credit.id}
                className="parents-credits__item"
                data-photo-credit={credit.id}
              >
                <span className="parents-credits__photo">
                  {creditStoryTitle(credit)}
                </span>
                <span className="parents-credits__meta">
                  {format(copy.parents.creditMeta, {
                    author: credit.author,
                    license: credit.license,
                  })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="parents-credits__body" role="status">
            {creditsError
              ? copy.parents.creditsError
              : copy.parents.creditsLoading}
          </p>
        )}

        {/* Story text stays a plain credit list: no links, no buttons. */}
        <section
          className="parents-credits__story"
          data-parents-story-credits
          aria-labelledby="parents-story-credits-heading"
        >
          <h3
            className="parents-credits__story-title"
            id="parents-story-credits-heading"
          >
            {copy.parents.storyCreditsTitle}
          </h3>
          <p className="parents-credits__body">
            {copy.parents.storyCreditsBody}
          </p>
          <ul className="parents-credits__list">
            {STORY_TEXT_CREDITS.map((entry) => (
              <li
                key={entry.id}
                className="parents-credits__item"
                data-story-credit={entry.id}
              >
                <span className="parents-credits__photo">{entry.title}</span>
                <span className="parents-credits__meta">
                  {format(copy.parents.storyCreditsMeta, {
                    article: entry.source,
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="parents-credits__story"
          data-parents-sound-credits
          aria-labelledby="parents-sound-credits-heading"
        >
          <h3
            className="parents-credits__story-title"
            id="parents-sound-credits-heading"
          >
            {copy.parents.soundCreditsTitle}
          </h3>
          <p className="parents-credits__body">
            {copy.parents.soundCreditsBody}
          </p>
          {soundCredits ? (
            <ul className="parents-credits__list">
              {soundCredits.map((credit) => (
                <li
                  key={credit.key}
                  className="parents-credits__item"
                  data-sound-credit={credit.key}
                  data-sound-credit-kind={credit.kind}
                >
                  <span className="parents-credits__photo">
                    {format(
                      credit.kind === 'audio'
                        ? copy.parents.soundCreditsAudio
                        : copy.parents.soundCreditsPhoto,
                      { animal: credit.name },
                    )}
                  </span>
                  <span className="parents-credits__meta">
                    {format(copy.parents.creditMeta, {
                      author: credit.author,
                      license: credit.license,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="parents-credits__body" role="status">
              {soundCreditsError
                ? copy.parents.soundCreditsError
                : copy.parents.soundCreditsLoading}
            </p>
          )}
        </section>
      </div>
    </details>
  );
}

```

## File: `src/content/shelves.ts`
```ts
/**
 * One shelf list for Explore, badges and progress (T-SCALE3a).
 *
 * Adding a shelf is one entry here plus its `src/i18n/en.json` labels and
 * jewel color token. Everything else reads this list, so the ids and order
 * stay in one place.
 */
import type { CSSProperties } from 'react';

export type ShelfIcon =
  | 'PawPrint'
  | 'Planet'
  | 'Bank'
  | 'Footprints'
  | 'Heartbeat'
  | 'Leaf'
  | 'Gear'
  | 'Globe';

/**
 * T-CU1: a shelf stays hidden everywhere until it has at least this many
 * bundled stories. One shared rule prevents empty or half-stocked shelves
 * from showing a chip, a progress row, stamps or an Expert badge.
 */
export const MIN_SHELF_STORIES = 10;

/** True when a shelf has enough bundled stories to show up in the app. */
export function shelfIsOpen(storyCount: number): boolean {
  return Number.isFinite(storyCount) && storyCount >= MIN_SHELF_STORIES;
}

/** Filter a shelf list to the shelves that meet the shared 10-story rule. */
export function openShelves<T extends Pick<ShelfDefinition, 'id'>>(
  shelves: readonly T[],
  countFor: (id: string) => number,
): T[] {
  return shelves.filter((shelf) => shelfIsOpen(countFor(shelf.id)));
}

export type ShelfDefinition = {
  id: string;
  /** Key under `explore.categories` and `trophies.shelves` in `en.json`. */
  labelKey: string;
  /** Stem of the shelf jewel color tokens (`--<colorToken>-light|dark|lip`). */
  colorToken: string;
  /** Icon name mapped to a Phosphor icon by the shelf chips. */
  icon: ShelfIcon;
  /** True when fact cards on this shelf show the Speed picker. */
  speed: boolean;
  /** Words a kid can type in search to show this whole shelf. */
  searchAliases: readonly string[];
};

export const SHELVES = [
  {
    id: 'animals',
    labelKey: 'animals',
    colorToken: 'jewel-explore',
    icon: 'PawPrint',
    speed: true,
    searchAliases: ['animal', 'animals'],
  },
  {
    id: 'space',
    labelKey: 'space',
    colorToken: 'jewel-notebook',
    icon: 'Planet',
    speed: false,
    searchAliases: ['space'],
  },
  {
    id: 'history',
    labelKey: 'history',
    colorToken: 'jewel-wonders',
    icon: 'Bank',
    speed: false,
    searchAliases: ['history'],
  },
  {
    id: 'dinosaurs',
    labelKey: 'dinosaurs',
    colorToken: 'jewel-dino',
    icon: 'Footprints',
    speed: true,
    searchAliases: ['dinosaur', 'dinosaurs', 'dino', 'dinos'],
  },
  {
    id: 'body',
    labelKey: 'body',
    colorToken: 'jewel-body',
    icon: 'Heartbeat',
    speed: false,
    searchAliases: ['body', 'bodies'],
  },
  {
    id: 'earth',
    labelKey: 'earth',
    colorToken: 'jewel-earth',
    icon: 'Leaf',
    speed: false,
    searchAliases: ['earth', 'nature'],
  },
  {
    id: 'machines',
    labelKey: 'machines',
    colorToken: 'jewel-machines',
    icon: 'Gear',
    speed: false,
    searchAliases: ['machine', 'machines', 'invention', 'inventions'],
  },
  {
    id: 'world',
    labelKey: 'world',
    colorToken: 'jewel-world',
    icon: 'Globe',
    speed: false,
    searchAliases: ['world', 'countries', 'country'],
  },
] as const satisfies readonly ShelfDefinition[];

export type ShelfId = (typeof SHELVES)[number]['id'];

/** Shelf ids in display order. */
export const SHELF_IDS: readonly ShelfId[] = SHELVES.map((shelf) => shelf.id);

/** Look up one shelf's settings by id. */
export function shelfById(id: string): ShelfDefinition | undefined {
  for (const shelf of SHELVES) {
    if (shelf.id === id) return shelf;
  }
  return undefined;
}

/** The `All subjects` chip borrows the Dinosaurs jewel, as it always has. */
const ALL_CATEGORY_COLOR_TOKEN = 'jewel-dino';

export type ShelfColorStyle = CSSProperties & {
  '--cat-light': string;
  '--cat-dark': string;
  '--cat-lip': string;
};

/**
 * T-SCALE3b: inline shelf color variables for a shelf chip, card, trail card,
 * reader eyebrow or next badge. Colors come from the shelf's token in
 * `tokens.css`, so one CSS rule per part covers every shelf.
 */
export function shelfColorStyle(category: string): ShelfColorStyle {
  const token = shelfById(category)?.colorToken ?? ALL_CATEGORY_COLOR_TOKEN;
  return {
    '--cat-light': `var(--${token}-light)`,
    '--cat-dark': `var(--${token}-dark)`,
    '--cat-lip': `var(--${token}-lip)`,
  };
}

/** Search alias to shelf id map built from the one shelf list. */
export function shelfSearchAliases(
  shelves: readonly {
    id: ShelfId;
    searchAliases: readonly string[];
  }[] = SHELVES,
): Record<string, ShelfId> {
  const aliases: Record<string, ShelfId> = {};
  for (const shelf of shelves) {
    for (const alias of shelf.searchAliases) {
      aliases[alias] = shelf.id;
    }
  }
  return aliases;
}

```

## File: `src/platform/soundLabName.ts`
```ts
/**
 * T5b-3a-3: Sound Lab tiles say the animal's name before the call.
 *
 * Kept out of the main JS bundle by loading it only with the lazy Sound Lab
 * screen. Guess the Sound never uses this module, because saying the name
 * would give the answer away. A second tap stops both the voice and the call.
 * With no offline voice, or after 3 seconds without an answer, the call plays
 * at once.
 */
import {
  getReadAloudState,
  loadOfflineVoices,
  play,
  stop,
  subscribe,
} from './readAloud';
import {
  getActiveSoundLabId,
  stopSoundLab,
  subscribeSoundLab,
  toggleSoundLab,
} from './soundLab';
import { onAppHidden } from './appHidden';
import type { SpeechItem } from '../content/speechText';
import { loadSoundMuted } from '../storage/sound';

export const SOUND_LAB_SPEECH_ID = 'sound-lab-name';

/** How long to wait for the spoken name before just playing the call. */
const NAME_FALLBACK_MS = 3000;

/** How long a tap may wait to learn whether this device has a voice at all. */
const VOICE_WAIT_MS = 500;

/** True once a tap has waited in vain, so later taps do not wait again. */
let voiceIsSlow = false;

type PendingName = {
  id: string;
  url: string;
  animal: string;
  done: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  unsubscribe: () => void;
};

let pendingName: PendingName | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

/** Subscribe to the active clip or pending animal name. */
export function subscribeSoundLabWithName(
  listener: () => void,
): () => void {
  const offAudio = subscribeSoundLab(listener);
  listeners.add(listener);
  return () => {
    offAudio();
    listeners.delete(listener);
  };
}

/** Id of the clip that is playing (or saying its name) right now. */
export function getActiveSoundLabWithNameId(): string | null {
  return getActiveSoundLabId() ?? pendingName?.id ?? null;
}

function clearPendingName(stopSpeech: boolean): boolean {
  const pending = pendingName;
  if (!pending) return false;
  pendingName = null;
  pending.done = true;
  if (pending.timer !== null) {
    clearTimeout(pending.timer);
    pending.timer = null;
  }
  pending.unsubscribe();
  if (
    stopSpeech &&
    getReadAloudState().storyId === SOUND_LAB_SPEECH_ID
  ) {
    stop();
  }
  return true;
}

/** Stop the current Sound Lab clip or pending name, if any. */
export function stopSoundLabWithName(): void {
  const hadPending = clearPendingName(true);
  stopSoundLab();
  if (hadPending) emit();
}

// Also drops a name that is still being said, or its 3 second timer would
// start the call while the app is off screen.
onAppHidden(stopSoundLabWithName);

/**
 * Tap a Sound Lab tile: say the animal's name, then play its call. A second
 * tap stops both. With no offline voice, or after 3 seconds with no answer,
 * the call plays at once.
 */
export function toggleSoundLabWithName(
  id: string,
  url: string,
  animal: string,
): boolean {
  if (getActiveSoundLabId() === id || pendingName?.id === id) {
    stopSoundLabWithName();
    return false;
  }
  stopSoundLabWithName();
  if (loadSoundMuted()) return false;

  const pending: PendingName = {
    id,
    url,
    animal,
    done: false,
    timer: null,
    unsubscribe: () => undefined,
  };

  const finish = (fromSpeech: boolean): void => {
    if (pendingName !== pending || pending.done) return;
    pending.done = true;
    if (pending.timer !== null) {
      clearTimeout(pending.timer);
      pending.timer = null;
    }
    pending.unsubscribe();
    pendingName = null;
    if (
      !fromSpeech &&
      getReadAloudState().storyId === SOUND_LAB_SPEECH_ID
    ) {
      stop();
    }
    toggleSoundLab(pending.id, pending.url);
    emit();
  };

  pending.timer = setTimeout(() => finish(false), NAME_FALLBACK_MS);
  pending.unsubscribe = subscribe((state) => {
    if (pendingName !== pending || pending.done) return;
    if (
      state.storyId === SOUND_LAB_SPEECH_ID &&
      state.status === 'idle' &&
      (state.finished || state.failed)
    ) {
      finish(true);
    }
  });
  pendingName = pending;
  emit();

  // The first voice search can take 3 seconds on a device with no voice. A kid
  // hears the call instead of silence, and only the first tap waits at all.
  // A finished search always answers before a 0 ms timer, so a voice that
  // arrives late is still used from the next tap on.
  const voiceTimer = setTimeout(
    () => {
      voiceIsSlow = true;
      finish(false);
    },
    voiceIsSlow ? 0 : VOICE_WAIT_MS,
  );
  void loadOfflineVoices()
    .then((voices) => {
      clearTimeout(voiceTimer);
      if (pendingName !== pending || pending.done) return;
      if (voices.length === 0) {
        finish(false);
        return;
      }
      const item: SpeechItem = {
        section: 0,
        sentence: animal,
        spoken: animal,
        kind: 'body',
      };
      play([item], 0, { storyId: SOUND_LAB_SPEECH_ID });
    })
    .catch(() => finish(false));

  return true;
}

```

## File: `scripts/validate-content.mjs`
```mjs
#!/usr/bin/env node
/**
 * WonderBook content QA gate (T14a-3).
 *
 * Enforces CONTENT_RULES.md at build time:
 *   1. Manifest structure: unique slugs, valid categories, 3-6 tags from the
 *      shared `tags` list (each used tag appears on at least 3 articles), valid
 *      `related_ids`, and existing plates + attribution for the 12 Starter
 *      photos that ship today.
 *   2. Attribution allowlist: only Public Domain, CC0, CC BY and CC BY-SA,
 *      never NC / ND / fair use / GFDL / copyrighted / AI-generated media.
 *      Every bundled photo needs author, license, source and a real file.
 *   3. Pack articles (`public/packs/<pack>/articles.json`, when present):
 *      required Kid Mode fields, zero em dashes, no links or raw HTML,
 *      section 2 readability bounds (word counts + Flesch-Kincaid grade),
 *      valid quiz/at_a_glance/word_to_know shapes, valid `related_ids`
 *      (including at least one story on another shelf), `tags` and
 *      `search_words`, the 4 story parts (`chunk_headings` + 3 paragraphs,
 *      `size_it_up`, `weird_but_true`; `guess` is optional) required for starter pack
 *      stories, and a kid-safety word scan across every kid text field.
 *   4. `src/i18n/en.json`: zero em dashes in Kid Mode UI copy.
 *   5. Quiz answer spots (T-FIX29): one story never puts every right answer in
 *      the same slot, a pack of 10+ stories never puts more than half of the
 *      quiz or `guess` answers in one slot, a `guess` question never repeats a
 *      quiz question, and a quiz answer with a number needs number choices.
 *   6. Metric units only: no mph, miles, feet, foot, ft, pounds or lb.
 *   7. US spelling & word check (T-CONTENT2b-2): every lowercase kid-text
 *      word must be known to `dictionary-en` (plurals and 's match their base)
 *      or listed in content/words-ok.txt; science terms in
 *      content/words-scholar.txt are allowed only in scholarBody, and title /
 *      word_to_know terms count as taught.
 *
 * Usage: node scripts/validate-content.mjs [--root <dir>]
 * Wired into `npm run build` as a hard gate (exit code 1 on any failure).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { syllable } from 'syllable';
import nspell from 'nspell';
import dictionaryEn from 'dictionary-en';
import {
  THUMB_MAX_BYTES,
  isThumbFileName,
  thumbFileName,
} from './make-thumbs.mjs';
import {
  PHOTO_KINDS,
  altMentionsPhotoKind,
  altSaysArtwork,
  isBodyStory,
  isPaleoartTitle,
  medicalDrawing,
  titlePhotoKindHints,
} from './photo-kind.mjs';

function parseRoot() {
  const index = process.argv.indexOf('--root');
  if (index >= 0 && process.argv[index + 1]) {
    return path.resolve(process.argv[index + 1]);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

const ROOT = parseRoot();
const MANIFEST_PATH = path.join(ROOT, 'content', 'manifest.json');
const SHIPPED_IDS_PATH = path.join(ROOT, 'content', 'shipped-ids.json');
const RECORDS_PATH = path.join(ROOT, 'src', 'content', 'records.json');
const ARTICLES_MEDIA_DIR = path.join(ROOT, 'public', 'media', 'articles');
const ATTRIBUTION_PATH = path.join(ARTICLES_MEDIA_DIR, 'attribution.json');
const SOUNDS_MEDIA_DIR = path.join(ROOT, 'public', 'media', 'sounds');
const SOUNDS_DATA_PATH = path.join(SOUNDS_MEDIA_DIR, 'sounds.json');
const SOUNDS_ATTRIBUTION_PATH = path.join(SOUNDS_MEDIA_DIR, 'attribution.json');
const PACKS_DIR = path.join(ROOT, 'public', 'packs');
const I18N_PATH = path.join(ROOT, 'src', 'i18n', 'en.json');
const WORDS_OK_PATH = path.join(ROOT, 'content', 'words-ok.txt');
const WORDS_SCHOLAR_PATH = path.join(ROOT, 'content', 'words-scholar.txt');

const REPEAT_TODO_PATH = path.join(ROOT, 'content', 'repeat-todo.txt');

const errors = [];
const stats = {
  manifestEntries: 0,
  attributionEntries: 0,
  soundsEntries: 0,
  soundsAttributionEntries: 0,
  packArticles: 0,
  packsFound: 0,
};

function error(scope, message) {
  errors.push(`[${scope}] ${message}`);
}

// ------------------------------------------- US spelling & word check
const spell = nspell(dictionaryEn);
const spellCache = new Map();
const WORD_TOKEN_RE = /(?<![A-Za-z0-9])[A-Za-z]+(?:['\u2019][A-Za-z]+)*(?![A-Za-z0-9])/g;

function readWordList(filePath, scope) {
  const words = new Set();
  if (!fs.existsSync(filePath)) {
    error(scope, `missing ${path.relative(ROOT, filePath)}`);
    return words;
  }
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (!/^[a-z]+$/.test(trimmed)) {
      error(scope, `line ${index + 1} must be one lowercase word, got "${trimmed}"`);
      return;
    }
    words.add(trimmed);
  });
  return words;
}

const WORDS_OK = readWordList(WORDS_OK_PATH, 'words-ok');
const WORDS_SCHOLAR = readWordList(WORDS_SCHOLAR_PATH, 'words-scholar');

/** Base words to try: the word, its possessive, and common plural forms. */
function wordBases(word) {
  const normalized = word.toLowerCase().replace(/\u2019/g, "'");
  const bases = new Set([normalized]);
  if (normalized.endsWith("'s")) bases.add(normalized.slice(0, -2));
  for (const base of [...bases]) {
    if (base.endsWith('s')) {
      bases.add(base.slice(0, -1));
      if (base.endsWith('es')) bases.add(base.slice(0, -2));
      if (base.endsWith('ies')) bases.add(`${base.slice(0, -3)}y`);
    }
    if (base.endsWith('ves')) {
      bases.add(`${base.slice(0, -3)}f`);
      bases.add(`${base.slice(0, -3)}fe`);
    }
  }
  bases.delete('');
  return [...bases];
}

function isSpellKnown(candidate) {
  if (!spellCache.has(candidate)) {
    spellCache.set(candidate, spell.correct(candidate));
  }
  return spellCache.get(candidate);
}

function addAllowedWordBases(set, text) {
  if (typeof text !== 'string') return;
  for (const raw of text.match(WORD_TOKEN_RE) ?? []) {
    for (const base of wordBases(raw)) set.add(base);
  }
}

function collectTaughtBases(article) {
  const taught = new Set();
  addAllowedWordBases(taught, article.title);
  const glossaryRaw = article.word_to_know ?? article.glossary;
  const glossary = Array.isArray(glossaryRaw)
    ? glossaryRaw
    : glossaryRaw && typeof glossaryRaw === 'object'
      ? [glossaryRaw]
      : [];
  for (const item of glossary) {
    const term =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object'
          ? item.word ?? item.term
          : null;
    addAllowedWordBases(taught, term);
  }
  return taught;
}

function readJson(filePath, scope) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    error(scope, `could not parse ${path.relative(ROOT, filePath)}: ${err.message}`);
    return null;
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

// --------------------------------------------------------------- License gate
const LICENSE_REJECT_WORDS = /^(nc|nd)$/;
const LICENSE_REJECT_PHRASES = [
  'n c',
  'noncommercial',
  'non commercial',
  'noderivs',
  'no derivatives',
  'fair use',
  'gfdl',
  'copyrighted',
  'all rights reserved',
  'ai generated',
  'aigenerated',
  'midjourney',
  'dall e',
  'dalle',
  'stable diffusion',
  'synthetic',
];

function isRejectedLicense(canonical) {
  if (LICENSE_REJECT_PHRASES.some((phrase) => canonical.includes(phrase))) {
    return true;
  }
  return canonical.split(' ').some((word) => LICENSE_REJECT_WORDS.test(word));
}

const AI_MEDIA_TERMS = /(ai[- ]?generated|midjourney|dall[- ]?e|stable diffusion|synthetic)/i;

/**
 * Accept only Public Domain (incl. PD-USGov-*), CC0, CC BY and CC BY-SA
 * (including ported versions such as `CC BY-SA 3.0 de`). Everything else fails.
 */
export function isAllowedLicense(license) {
  if (!isNonEmptyString(license)) return false;
  const canonical = license
    .toLowerCase()
    .replace(/[-_/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!canonical) return false;

  if (isRejectedLicense(canonical)) return false;

  if (/^(public domain|pd)(\s|$)/.test(canonical)) return true;
  if (/^cc0(\s|$)/.test(canonical)) return true;
  // `CC BY`, `CC BY 4.0`, `CC BY-SA 4.0`, `CC BY-SA 3.0 de`, `CC BY 2.0 fr`.
  if (/^cc by( sa)?(\s\d+(\.\d+)?)?(\s[a-z]{2}(\s[a-z]{2})?)?$/.test(canonical)) {
    return true;
  }
  return false;
}

function checkAttributionEntry(entry, index, knownArticleIds, usedPhotos) {
  const scope = `attribution[${index}]`;
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    error(scope, 'entry must be an object');
    return;
  }
  if (!isNonEmptyString(entry.file)) error(scope, 'missing file path');
  if (!isNonEmptyString(entry.article)) error(scope, 'missing article id');
  if (!isNonEmptyString(entry.title)) error(scope, 'missing original title');
  if (!isNonEmptyString(entry.author)) error(scope, 'missing author');
  if (!isNonEmptyString(entry.license)) error(scope, 'missing license');
  if (!isNonEmptyString(entry.source)) error(scope, 'missing source');
  if (isNonEmptyString(entry.author) && EM_DASH_RE.test(entry.author)) {
    error(scope, 'author contains an em dash (U+2014)');
  }

  if (isNonEmptyString(entry.article) && !knownArticleIds.has(entry.article)) {
    error(scope, `unknown article id "${entry.article}"`);
  }
  if (isNonEmptyString(entry.license) && !isAllowedLicense(entry.license)) {
    error(scope, `license "${entry.license}" is not allowlisted (CC0 / PD / CC BY / CC BY-SA only)`);
  }
  if (!isNonEmptyString(entry.shot) || !PHOTO_KINDS.includes(entry.shot)) {
    error(scope, `shot must be one of ${PHOTO_KINDS.join(', ')}`);
  }

  const textForAi = [entry.title, entry.author, entry.source, entry.notes]
    .filter((value) => typeof value === 'string')
    .join(' ');
  if (AI_MEDIA_TERMS.test(textForAi)) {
    error(scope, 'AI-generated or synthetic media is not allowed');
  }

  if (isNonEmptyString(entry.file)) {
    const abs = path.join(ROOT, entry.file);
    if (!abs.startsWith(ARTICLES_MEDIA_DIR + path.sep)) {
      error(scope, `file "${entry.file}" must live in public/media/articles/`);
    } else if (!fs.existsSync(abs)) {
      error(scope, `missing photo file "${entry.file}"`);
    }
    if (!/\.webp$/i.test(entry.file)) {
      error(scope, `photo "${entry.file}" must be a .webp plate`);
    }
    if (isNonEmptyString(entry.article)) {
      const key = `${entry.article}::${path.basename(entry.file)}`;
      usedPhotos.add(key);
    }
  }
}

// ------------------------------------------------------------ Sound Lab gate
const SOUND_AUDIO_MAX_BYTES = 90 * 1024;
const SOUND_AUDIO_OGG_MAGIC = Buffer.from('OggS');
const SOUND_AUDIO_OPUS_MAGIC = Buffer.from('OpusHead');

function normalizeMediaPath(value) {
  return value.replace(/\\/g, '/').replace(/^\.?\//, '');
}

function checkSoundAttributionEntry(entry, index) {
  const scope = `sounds-attribution[${index}]`;
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    error(scope, 'entry must be an object');
    return;
  }
  if (!isNonEmptyString(entry.id)) error(scope, 'missing id');
  if (!isNonEmptyString(entry.kind) || !['audio', 'photo'].includes(entry.kind)) {
    error(scope, 'kind must be "audio" or "photo"');
  }
  if (!isNonEmptyString(entry.file)) error(scope, 'missing file path');
  if (!isNonEmptyString(entry.title)) error(scope, 'missing original title');
  if (!isNonEmptyString(entry.author)) error(scope, 'missing author');
  if (!isNonEmptyString(entry.license)) error(scope, 'missing license');
  if (!isNonEmptyString(entry.source)) error(scope, 'missing source');
  if (!isNonEmptyString(entry.sourceUrl)) error(scope, 'missing source URL');

  if (
    isNonEmptyString(entry.author) &&
    EM_DASH_RE.test(entry.author)
  ) {
    error(scope, 'author contains an em dash (U+2014)');
  }
  if (isNonEmptyString(entry.title) && EM_DASH_RE.test(entry.title)) {
    error(scope, 'title contains an em dash (U+2014)');
  }
  if (isNonEmptyString(entry.license) && !isAllowedLicense(entry.license)) {
    error(
      scope,
      `license "${entry.license}" is not allowlisted (CC0 / PD / CC BY / CC BY-SA only)`,
    );
  }
  if (isNonEmptyString(entry.sourceUrl) && !/^https?:\/\//i.test(entry.sourceUrl)) {
    error(scope, 'sourceUrl must start with http:// or https://');
  }
  if (entry.shot !== undefined && !PHOTO_KINDS.includes(entry.shot)) {
    error(scope, `shot must be one of ${PHOTO_KINDS.join(', ')}`);
  }
  const textForAi = [entry.title, entry.author, entry.source, entry.notes]
    .filter((value) => typeof value === 'string')
    .join(' ');
  if (AI_MEDIA_TERMS.test(textForAi)) {
    error(scope, 'AI-generated or synthetic media is not allowed');
  }

  if (!isNonEmptyString(entry.file)) return;
  const rel = normalizeMediaPath(entry.file);
  const abs = path.resolve(ROOT, rel);
  if (!rel.startsWith('public/media/sounds/') || !abs.startsWith(SOUNDS_MEDIA_DIR + path.sep)) {
    error(scope, `file "${entry.file}" must live in public/media/sounds/`);
    return;
  }
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    error(scope, `missing media file "${entry.file}"`);
  }
  if (entry.kind === 'audio' && !/\.ogg$/i.test(rel)) {
    error(scope, `audio "${entry.file}" must be a .ogg Opus file`);
  }
  if (entry.kind === 'photo' && !/\.webp$/i.test(rel)) {
    error(scope, `photo "${entry.file}" must be a .webp plate`);
  }
}

function checkSoundCredit(scope, credit) {
  if (!credit || typeof credit !== 'object' || Array.isArray(credit)) {
    error(scope, 'missing credit');
    return;
  }
  for (const field of ['title', 'author', 'license', 'source', 'sourceUrl']) {
    if (!isNonEmptyString(credit[field])) error(scope, `credit is missing ${field}`);
  }
  if (isNonEmptyString(credit.license) && !isAllowedLicense(credit.license)) {
    error(
      scope,
      `credit license "${credit.license}" is not allowlisted (CC0 / PD / CC BY / CC BY-SA only)`,
    );
  }
  if (isNonEmptyString(credit.sourceUrl) && !/^https?:\/\//i.test(credit.sourceUrl)) {
    error(scope, 'credit sourceUrl must start with http:// or https://');
  }
  const textForAi = [credit.title, credit.author, credit.source]
    .filter((value) => typeof value === 'string')
    .join(' ');
  if (AI_MEDIA_TERMS.test(textForAi)) {
    error(scope, 'credit names AI-generated or synthetic media');
  }
}

function validateSoundLibrary(articleAttributionByFile) {
  const soundsData = readJson(SOUNDS_DATA_PATH, 'sounds');
  const soundAttribution = readJson(SOUNDS_ATTRIBUTION_PATH, 'sounds-attribution');
  const soundAttributionByFile = new Map();
  const soundAttributionFiles = new Set();

  if (!Array.isArray(soundAttribution)) {
    error('sounds-attribution', 'public/media/sounds/attribution.json must be an array');
  } else {
    stats.soundsAttributionEntries = soundAttribution.length;
    soundAttribution.forEa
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
  "themes": {
    "pick": "Pick a look",
    "storybook": "Storybook",
    "space": "Space"
  },
  "readers": {
    "defaultName": "Reader {number}",
    "change": "Reader: {name}. Change reader",
    "title": "Who is reading?",
    "readingNow": "Reading now",
    "switchFailed": "That did not work. Try again.",
    "sectionTitle": "Readers",
    "sectionBody": "Add up to four readers. Each one keeps their own reading level, progress and drawings.",
    "addButton": "Add reader",
    "maxReached": "4 readers is the most.",
    "edit": "Edit",
    "delete": "Delete",
    "editNamed": "Edit {name}",
    "deleteNamed": "Delete {name}",
    "addTitle": "Add reader",
    "editTitle": "Edit reader",
    "nameLabel": "Nickname",
    "nameHint": "A nickname is best. It stays on this device.",
    "pictureLabel": "Picture",
    "pictures": {
      "paw": "Paw",
      "rocket": "Rocket",
      "fish": "Fish",
      "butterfly": "Butterfly",
      "leaf": "Leaf",
      "planet": "Planet",
      "bird": "Bird",
      "bug": "Bug"
    },
    "taken": "Taken",
    "saveButton": "Save reader",
    "cancelButton": "Cancel",
    "saveError": "Could not save the reader right now.",
    "deletePrompt": "Delete {name}?",
    "deleteIntro": "This deletes all of this reader's saved work:",
    "deleteItems": [
      "Finished stories",
      "Stars",
      "Badges",
      "Hearts",
      "Drawings",
      "Fact cards",
      "Reading log"
    ],
    "deleteWarning": "This cannot be undone.",
    "deleteConfirm": "Yes, delete reader",
    "deleteError": "Could not delete the reader right now.",
    "deleteBlocked": "Reading now. Change reader first to delete.",
    "settingsFor": "These settings are for {name}.",
    "logTitle": "Daily Reading Log: {name}",
    "resetBodyMany": "Delete all readers and all saved stories, favorites, drawings, fact cards and grown-up settings from this device.",
    "resetConfirmMany": "Delete all readers and all saved data on this device? This cannot be undone."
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
    "partMessage": "This part did not open.",
    "partAction": "Try again"
  },
  "setup": {
    "eyebrow": "Grown-ups' setup",
    "title": "Welcome to WonderBook",
    "subtitle": "Choose a starting reading level, text size and sound. You can change them any time in Parents' Corner, and set a daily reading limit there.",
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
        "shelfReason": {
          "animals": "More animals",
          "space": "More space",
          "history": "More history",
          "dinosaurs": "More dinosaurs",
          "body": "More about your body",
          "earth": "More about the Earth",
          "machines": "More about how it works",
          "world": "More about kids around the world"
        },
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
    "showMore": "Show more",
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
      },
      "body": {
        "name": "Human heart",
        "habitat": "Inside your chest",
        "fact": "It pumps blood all around your body."
      },
      "earth": {
        "name": "Mount Everest",
        "habitat": "High mountains",
        "fact": "It is the tallest mountain above sea level."
      },
      "machines": {
        "name": "Wind turbine",
        "habitat": "Open fields",
        "fact": "Wind spins its blades to make power."
      },
      "world": {
        "name": "Kids in Japan",
        "habitat": "Japan",
        "fact": "Many kids eat lunch with their class."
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
    "readAloudPlay": "Read to me",
    "readAloudPause": "Pause",
    "readAloudResume": "Keep reading",
    "readAloudSoundOff": "Sound is off. Tap the Sound button at the top to turn it on.",
    "readAloudFailed": "The voice is not working right now.",
    "readAloudFinished": "Now you read it!",
    "readAloudGoTop": "Go to the top",
    "readPart": "Read this part:",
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
      "dinosaurs": "Dinosaurs",
      "body": "My Body",
      "earth": "Wild Earth",
      "machines": "How It Works",
      "world": "Kids Around the World"
    }
  },
  "orrery": {
    "title": "Solar System",
    "entryLine": "Watch the planets orbit the Sun. Tap one to see its photo and story.",
    "open": "Watch them move",
    "intro": "Tap a planet to see its photo and story. Use Play and speed to watch them move.",
    "stageLabel": "Planets moving around the Sun",
    "controlsLabel": "Planet controls",
    "play": "Play",
    "pause": "Pause",
    "speedLabel": "Speed",
    "speedAria": "Speed {step}",
    "speedText": "{step}x",
    "pickLabel": "Pick by name",
    "planetAria": "See {name}",
    "star": "Star",
    "planet": "Planet",
    "dwarf": "Dwarf planet",
    "statsLabel": "Quick facts",
    "statSize": "Size",
    "statDay": "One day",
    "statYear": "One year"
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
    
... [truncated]
```

## File: `src/App.tsx`
```tsx
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AppHeader } from './components/AppHeader';
import { BadgeCelebration } from './components/BadgeCelebration';
import { crashIfRequested, ErrorBoundary } from './components/ErrorBoundary';
import { DiscoveryHero } from './components/DiscoveryHero';
import {
  celebrationKey,
  mergeCelebrations,
  pickCelebration,
  removeCelebration,
  type Celebration,
} from './content/celebrations';
import { todaysDiscovery } from './content/explore';
import {
  findUncelebratedBadges,
  markBadgesCelebrated,
  recordBadgeEarnedDates,
  type BadgeId,
} from './content/progress';
import { ExploreShelf } from './components/ExploreShelf';
import {
  forgetExplorePlace,
  rememberExploreFilters,
  rememberExploreScroll,
} from './components/explorePlace';
import {
  forgetTop10Place,
  rememberTop10Scroll,
} from './components/top10Place';
import {
  hasBlockingOverlay,
  subscribeOverlayChange,
} from './components/Modal';
import type { TrophyTarget } from './components/MyTrophies';
import { ParentSetup } from './components/ParentSetup';
import { ParentsGate, type PreferencePatch } from './components/ParentsGate';
import { ReaderSwitcher } from './components/ReaderSwitcher';
import { TabBar } from './components/TabBar';
import { TimeUp } from './components/TimeUp';
import { useBarRepaint } from './hooks/useBarRepaint';
import { useBackExitGuard } from './hooks/useOverlayHistory';
import { useReadingTime } from './hooks/useReadingTime';
import { copy } from './i18n';
import {
  installNativeBackButton,
  requestAppExit,
} from './platform/appExit';
import { hapticTap } from './platform/haptics';
import { playSound, preloadSounds } from './platform/sound';
import { stopSoundLab } from './platform/soundLab';
import {
  loadLevelProgress,
  loadLevelState,
  markLevelCelebrated,
} from './storage/levels';
import { applyTheme, type ThemeId } from './content/themes';
import {
  DEFAULT_PREFERENCES,
  applyTextSize,
  loadPreferences,
  savePreferences,
  type Preferences,
  type ReadingLevel,
  type TextSize,
} from './storage/preferences';
import {
  applySoundMuted,
  loadSoundMuted,
  saveSoundMuted,
} from './storage/sound';
import {
  loadProfiles,
  type ProfileState,
} from './storage/profiles';
import { lazyPart } from './platform/lazyPart';
import { storageMode } from './storage/sqliteBridge';
import { isTabReady, type TabId } from './tabs';

const loadFieldNotebook = () =>
  import('./components/FieldNotebook').then((module) => ({
    default: module.FieldNotebook,
  }));

// T9c-4b-1: the Notebook stays out of the main JS file and loads when idle.
const FieldNotebook = lazyPart(loadFieldNotebook);

// T7b: the Sound Lab tab loads on its own so it stays out of the main JS file.
const loadSoundLab = () =>
  import('./components/SoundLab').then((module) => ({
    default: module.SoundLab,
  }));
const SoundLab = lazyPart(loadSoundLab);

// T8b: the Top 10 tab loads on its own so it stays out of the main JS file.
const loadTop10 = () =>
  import('./components/Top10').then((module) => ({
    default: module.Top10,
  }));
const Top10 = lazyPart(loadTop10);

// T10b-2: My Trophies (with the theme picker) loads when the kid opens it.
const loadMyTrophies = () =>
  import('./components/MyTrophies').then((module) => ({
    default: module.MyTrophies,
  }));
const MyTrophies = lazyPart(loadMyTrophies);

/** How long the root "press Back again" hint stays on screen. */
const BACK_HINT_MS = 2000;

export default function App() {
  crashIfRequested('app');
  const [preferences, setPreferences] =
    useState<Preferences>(loadPreferences);
  const [activeTab, setActiveTab] = useState<TabId>('explore');
  const { requestRepaint } = useBarRepaint(activeTab);
  const [parentsOpen, setParentsOpen] = useState(false);
  const [readerList, setReaderList] = useState<ProfileState>(() =>
    loadProfiles(),
  );
  const [readersOpen, setReadersOpen] = useState(false);
  const [discoveryRequest, setDiscoveryRequest] = useState<string | null>(null);
  const [shelfReading, setShelfReading] = useState(false);
  // T-POLISH16b: Today's Discovery hides while the kid types a search.
  const [exploreSearching, setExploreSearching] = useState(false);
  const [storyCloseRequest, setStoryCloseRequest] = useState(0);
  const [trophiesOpen, setTrophiesOpen] = useState(false);
  const [notebookDrawing, setNotebookDrawing] = useState(false);
  // T-LEVEL1d: remount Explore on a fresh shelf when a badge sends the kid there.
  const [exploreResetKey, setExploreResetKey] = useState(0);
  const [levelNumber, setLevelNumber] = useState(() => (preferences.setupComplete ? loadLevelProgress().level : 1));
  const [soundMuted, setSoundMuted] = useState<boolean>(loadSoundMuted);
  const [discovery, setDiscovery] = useState(() => todaysDiscovery());
  const [backHint, setBackHint] = useState(false);
  const backHintTimer = useRef<number | null>(null);
  const [celebrationQueue, setCelebrationQueue] = useState<Celebration[]>([]);
  const celebrationCheckRef = useRef(0);
  const announcedCelebrationsRef = useRef<Set<string>>(new Set());
  const wasSetupCompleteRef = useRef(preferences.setupComplete);

  // T-POLISH25: swapping between the tall grown-up setup and Kid Mode keeps
  // the old window scroll place, so each new screen always starts at the top.
  useLayoutEffect(() => {
    if (wasSetupCompleteRef.current === preferences.setupComplete) return;
    wasSetupCompleteRef.current = preferences.setupComplete;
    window.scrollTo(0, 0);
  }, [preferences.setupComplete]);

  // Check local progress for uncelebrated earned badges and levels without
  // blocking the current screen or saving badge dates yet. A newer check
  // cancels an older in-flight one.
  const refreshCelebrations = useCallback(() => {
    if (!preferences.setupComplete) return;
    const ticket = celebrationCheckRef.current + 1;
    celebrationCheckRef.current = ticket;
    const { progress, pendingCelebration } = loadLevelState();
    setLevelNumber(progress.level);
    const applyBadges = (pendingIds: BadgeId[]) => {
      if (ticket !== celebrationCheckRef.current) return;
      setCelebrationQueue((current) =>
        mergeCelebrations(current, pendingIds, pendingCelebration),
      );
    };
    void findUncelebratedBadges()
      .then((pending) => applyBadges(pending.map((badge) => badge.id)))
      .catch(() => {
        // Badges are a calm extra; a storage hiccup never interrupts Explore.
        applyBadges([]);
      });
  }, [preferences.setupComplete]);

  const dismissCelebration = useCallback((item: Celebration) => {
    // T-FIX40: a card counts as seen only when the kid closes it, so a card
    // hidden by a pop-up or lost to an app restart comes back next time.
    const key = celebrationKey(item);
    if (item.kind === 'badge') {
      markBadgesCelebrated([item.badgeId]);
      recordBadgeEarnedDates([item.badgeId]);
    } else {
      markLevelCelebrated(item.level);
    }
    const ticket = celebrationCheckRef.current + 1;
    celebrationCheckRef.current = ticket;
    const { progress, pendingCelebration } = loadLevelState();
    setLevelNumber(progress.level);
    const applyNext = (pendingIds: BadgeId[]) => {
      const fresh = ticket === celebrationCheckRef.current;
      setCelebrationQueue((current) =>
        removeCelebration(
          current,
          key,
          fresh ? pendingIds : [],
          fresh ? pendingCelebration : null,
        ),
      );
    };
    // T-FIX35: check for the next card before removing the last one so cards
    // swap in place without adding a Back step over a story.
    void findUncelebratedBadges()
      .then((pending) => applyNext(pending.map((badge) => badge.id)))
      .catch(() => applyNext([]));
  }, []);

  const closeParents = useCallback(() => setParentsOpen(false), []);
  const syncLevelNumber = useCallback(() => setLevelNumber(loadLevelProgress().level), []);
  const closeTrophies = useCallback(() => {
    setTrophiesOpen(false);
    refreshCelebrations();
  }, [refreshCelebrations]);
  const handleShelfReading = useCallback((open: boolean) => {
    setShelfReading(open);
    if (!open) refreshCelebrations();
  }, [refreshCelebrations]);
  const readingTime = useReadingTime(shelfReading);
  const {
    overLimit: readingOverLimit,
    forceTimeUp,
    dismissTimeUp,
    resetReadingTime,
  } = readingTime;

  // One obvious sound switch for the whole app, remembered on device. The
  // header button and Parents' Corner both use this same saved state.
  const changeSoundMuted = useCallback(
    (next: boolean) => {
      if (next === soundMuted) return;
      saveSoundMuted(next);
      applySoundMuted(next);
      setSoundMuted(next);
      // Turning sound off also silences the Sound Lab right away.
      if (next) stopSoundLab();
      // Turning sound back on plays a small confirmation tap.
      if (!next) playSound('tap');
      void hapticTap();
    },
    [soundMuted],
  );

  const toggleSound = useCallback(() => {
    changeSoundMuted(!soundMuted);
  }, [changeSoundMuted, soundMuted]);

  const changeTab = useCallback((next: TabId) => {
    // Tabs still on placeholder copy stay shut, so a kid never opens an
    // empty room. They appear once their tab flag flips (T7/T8/T9).
    if (!isTabReady(next)) return;
    playSound('tap');
    void hapticTap();
    // T-FIX38b: remember where the kid was on Explore before leaving the tab.
    if (activeTab === 'explore' && next !== 'explore') {
      rememberExploreScroll();
    }
    if (activeTab === 'top10' && next !== 'top10') {
      rememberTop10Scroll();
    }
    // A tab tap closes an open story through the overlay history first, so a
    // hidden story never reopens on Back (T-FIX20).
    setStoryCloseRequest((request) => request + 1);
    // T7b: leaving Sound Lab stops any animal call that is still playing.
    if (activeTab === 'sounds' && next !== 'sounds') {
      stopSoundLab();
    }
    setActiveTab(next);
    refreshCelebrations();
  }, [activeTab, refreshCelebrations]);

  // T-LEVEL1d: a not-yet badge closes My Trophies and opens its shelf, All, or
  // the Field Notebook. Explore starts fresh on the target shelf so old search
  // words or scroll never hide where the badge was pointing.
  const openTrophyTarget = useCallback(
    (target: TrophyTarget) => {
      setTrophiesOpen(false);
      if (target.tab === 'explore') {
        forgetExplorePlace();
        rememberExploreFilters({
          category: target.shelf,
          favoritesOnly: false,
          query: '',
        });
        setExploreResetKey((key) => key + 1);
        window.scrollTo(0, 0);
      }
      changeTab(target.tab);
    },
    [changeTab],
  );

  // T-STAMP1: a stamp closes My Trophies and asks Explore for its story, so
  // the reading timer check matches Today's Discovery.
  const openTrophyStory = useCallback(
    (storyId: string) => {
      closeTrophies();
      if (readingOverLimit && forceTimeUp()) return;
      if (activeTab !== 'explore') {
        changeTab('explore');
      } else {
        playSound('tap');
        void hapticTap();
      }
      setDiscoveryRequest(storyId);
    },
    [
      activeTab,
      changeTab,
      closeTrophies,
      forceTimeUp,
      readingOverLimit,
    ],
  );

  const openDiscovery = useCallback(() => {
    if (readingOverLimit && forceTimeUp()) return;
    playSound('discovery-twinkle');
    void hapticTap();
    setDiscoveryRequest(discovery.id);
  }, [discovery.id, readingOverLimit, forceTimeUp]);

  const clearDiscoveryRequest = useCallback(() => setDiscoveryRequest(null), []);

  const openParents = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setParentsOpen(true);
  }, []);

  const openReaders = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setReadersOpen(true);
  }, []);
  const closeReaders = useCallback(() => setReadersOpen(false), []);
  const refreshReaders = useCallback(() => setReaderList(loadProfiles()), []);

  const openTrophies = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setLevelNumber(loadLevelProgress().level);
    setTrophiesOpen(true);
  }, []);

  const hideBackHint = useCallback(() => {
    if (backHintTimer.current !== null) {
      window.clearTimeout(backHintTimer.current);
      backHintTimer.current = null;
    }
    setBackHint(false);
  }, []);

  // First root Back press keeps the app open and shows a short, kid-simple hint.
  const showBackHint = useCallback(() => {
    setBackHint(true);
    void hapticTap();
    if (backHintTimer.current !== null) {
      window.clearTimeout(backHintTimer.current);
    }
    backHintTimer.current = window.setTimeout(() => {
      backHintTimer.current = null;
      setBackHint(false);
    }, BACK_HINT_MS);
  }, []);

  // Second root Back inside the window: leave on Android instead of asking
  // for a third press. Web records the request for Playwright only.
  const exitApp = useCallback(() => {
    hideBackHint();
    void requestAppExit();
  }, [hideBackHint]);

  useBackExitGuard(preferences.setupComplete, {
    onFirstBack: showBackHint,
    onExit: exitApp,
  });

  // T-FIX43: Android hardware Back also goes through one native listener, so
  // even a trimmed history at the first entry can never close the app while
  // an overlay is open.
  useEffect(() => {
    if (!preferences.setupComplete) return;
    return installNativeBackButton({
      onFirstBack: showBackHint,
      onExit: exitApp,
    });
  }, [preferences.setupComplete, showBackHint, exitApp]);

  useEffect(
    () => () => {
      if (backHintTimer.current !== null) {
        window.clearTimeout(backHintTimer.current);
      }
    },
    [],
  );

  // Warm the bundled earcons once so the first kid tap is instant.
  useEffect(() => {
    preloadSounds();
  }, []);

  // Warm every screen once the app is idle, so each one opens with no blank page.
  useEffect(() => {
    if (!preferences.setupComplete) return;
    let timer: number | null = null;
    let idleId: number | null = null;
    const warm = () => {
      for (const part of [SoundLab, Top10, FieldNotebook, MyTrophies]) part.warm();
    };
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(warm, { timeout: 2000 });
    } else {
      timer = window.setTimeout(warm, 1200);
    }
    return () => {
      if (idleId !== null) window.cancelIdleCallback(idleId);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [preferences.setupComplete]);

  // T-FIX38b: Explore puts itself back in place when a story closes, so stop
  // the browser's default history scroll restoration from racing that move.
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Look for badges and level
... [truncated]
```

## File: `e2e/sound-lab.spec.ts`
```ts
import { expect, test, type Page } from '@playwright/test';
import soundsData from '../public/media/sounds/sounds.json' with { type: 'json' };
import { copy, seedKidMode } from './helpers';
import { format } from '../src/i18n';
import {
  createGuessPicker,
  nextGuessRound,
} from '../src/content/soundGame';

type LabProbe = {
  __labPlays: string[];
  __labPauses: string[];
};

const SOUNDS = soundsData.sounds;

async function installAudioProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const probe = window as unknown as LabProbe;
    probe.__labPlays = [];
    probe.__labPauses = [];
    HTMLMediaElement.prototype.play = function () {
      probe.__labPlays.push(this.src);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      probe.__labPauses.push(this.src);
    };
  });
}

async function labAudio(
  page: Page,
): Promise<{ plays: string[]; pauses: string[] }> {
  return page.evaluate(() => {
    const probe = window as unknown as LabProbe;
    const isClip = (src: string) =>
      src.includes('/media/sounds/') && src.endsWith('.ogg');
    return {
      plays: probe.__labPlays.filter(isClip),
      pauses: probe.__labPauses.filter(isClip),
    };
  });
}

function soundIdFromSrc(src: string): string | null {
  const match = src.match(/\/media\/sounds\/([a-z0-9-]+)\.ogg$/);
  return match ? match[1] : null;
}

function secondsFromTime(text: string): number {
  const [minutes, seconds] = text.split(':').map(Number);
  return (minutes || 0) * 60 + (seconds || 0);
}

test.describe('WonderBook Sound Lab tab (T7b)', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('groups habitat cards, plays one clip at a time, stops on second tap and leaving, and respects mute', async ({
    page,
  }, testInfo) => {
    await installAudioProbe(page);
    const chunkRequests: string[] = [];
    page.on('request', (request) => {
      if (/\/SoundLab(?:\.tsx|-[^/]+\.js)/.test(request.url())) {
        chunkRequests.push(request.url());
      }
    });

    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    const soundsTab = nav.getByRole('button', {
      name: copy.tabs.sounds.label,
    });
    await expect(soundsTab).toBeVisible();

    // The Sound Lab screen is its own file, loaded early while the app is idle.
    await expect(page.locator('[data-sound-lab]')).toHaveCount(0);

    await soundsTab.click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await expect
      .poll(() => chunkRequests.length)
      .toBeGreaterThanOrEqual(1);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.tabs.sounds.title }),
    ).toBeVisible();
    await expect(page.getByText(copy.tabs.sounds.blurb)).toBeVisible();
    await expect(page.locator('.panel__chips')).toHaveCount(0);

    // Four habitat groups in a stable order, every clip placed in its group.
    const groups = page.locator('[data-sound-group]');
    await expect(groups).toHaveCount(4);
    expect(
      await groups.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-sound-group')),
      ),
    ).toEqual(['Ocean', 'Jungle', 'Savanna', 'Woodland']);

    const tiles = page.locator('[data-sound-tile]');
    await expect(tiles).toHaveCount(SOUNDS.length);
    for (const habitat of ['Ocean', 'Jungle', 'Savanna', 'Woodland'] as const) {
      const group = page.locator(`[data-sound-group="${habitat}"]`);
      await expect(
        group.getByRole('heading', {
          level: 2,
          name: copy.soundsLab.habitats[habitat],
        }),
      ).toBeVisible();
      const expectedIds = SOUNDS.filter((sound) => sound.habitat === habitat).map(
        (sound) => sound.id,
      );
      expect(
        await group
          .locator('[data-sound-tile]')
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getAttribute('data-sound-tile')),
          ),
      ).toEqual(expectedIds);
    }

    // Every card has its real photo, animal name, fact and a 56px target.
    for (const sound of SOUNDS) {
      const tile = page.locator(`[data-sound-tile="${sound.id}"]`);
      await expect(tile).toBeVisible();
      await expect(tile).toContainText(sound.animal);
      await expect(tile).toContainText(sound.fact);
      await expect(tile).toHaveAttribute('aria-pressed', 'false');
      await expect(tile).toHaveAttribute(
        'aria-label',
        format(copy.soundsLab.playLabel, { animal: sound.animal }),
      );
      const img = tile.locator('img');
      await expect(img).toHaveAttribute('alt', sound.photoAlt);
      await expect(img).toHaveAttribute(
        'src',
        new RegExp(`${sound.photo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
      );
      const box = await tile.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(56);
      expect(box!.height).toBeGreaterThanOrEqual(56);
    }
    await expect
      .poll(() =>
        tiles
          .locator('img')
          .evaluateAll((images) =>
            images.every(
              (image) =>
                (image as HTMLImageElement).complete &&
                (image as HTMLImageElement).naturalWidth > 0,
            ),
          ),
      )
      .toBe(true);

    // Phone stacks one card per row; tablet uses two columns and centers the
    // lone Savanna card in its row instead of leaving a hole.
    const blueBox = (await page
      .locator('[data-sound-tile="blue-whale"]')
      .boundingBox())!;
    const orcaBox = (await page.locator('[data-sound-tile="orca"]').boundingBox())!;
    if (testInfo.project.name === 'tablet') {
      expect(Math.abs(blueBox.y - orcaBox.y)).toBeLessThanOrEqual(2);
      expect(orcaBox.x).toBeGreaterThanOrEqual(blueBox.x + blueBox.width);
      const savannaGrid = (await page
        .locator('[data-sound-group="Savanna"] .sound-lab__grid')
        .boundingBox())!;
      const cheetahBox = (await page
        .locator('[data-sound-tile="cheetah"]')
        .boundingBox())!;
      const leftGap = cheetahBox.x - savannaGrid.x;
      const rightGap =
        savannaGrid.x + savannaGrid.width - (cheetahBox.x + cheetahBox.width);
      expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(2);
      expect(cheetahBox.width).toBeLessThan(savannaGrid.width * 0.6);
    } else {
      expect(orcaBox.y).toBeGreaterThanOrEqual(blueBox.y + blueBox.height);
    }
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);

    // Tap once: the right clip starts, one tile shows the wave ring.
    const blueTile = page.locator('[data-sound-tile="blue-whale"]');
    await blueTile.click();
    await expect(blueTile).toHaveAttribute('aria-pressed', 'true');
    await expect(blueTile).toHaveAttribute('data-sound-playing', 'true');
    await expect(blueTile).toHaveAttribute(
      'aria-label',
      format(copy.soundsLab.stopLabel, { animal: 'Blue Whale' }),
    );
    await expect(blueTile).toContainText(copy.soundsLab.stop);
    await expect(page.locator('[data-sound-lab]')).toHaveAttribute(
      'data-sound-active',
      'blue-whale',
    );
    await expect(page.locator('[data-sound-tile][aria-pressed="true"]')).toHaveCount(
      1,
    );
    const wave = blueTile.locator('[data-sound-wave]');
    await expect(wave).toBeVisible();
    await expect
      .poll(async () => (await labAudio(page)).plays)
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/blue-whale.ogg'),
        ]),
      );

    // Reduced motion keeps a still ring; normal motion animates the wave.
    const waveAnimation = () =>
      wave.evaluate((node) => getComputedStyle(node).animationName);
    expect(await waveAnimation()).toBe('none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(waveAnimation).toContain('sound-lab-wave');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await waveAnimation()).toBe('none');

    // Tap the same tile again: it stops and leaves the ring behind.
    const playsBeforeStop = (await labAudio(page)).plays.length;
    await blueTile.click();
    await expect(blueTile).toHaveAttribute('aria-pressed', 'false');
    await expect(blueTile).toHaveAttribute('data-sound-playing', 'false');
    await expect(blueTile.locator('[data-sound-wave]')).toHaveCount(0);
    await expect(page.locator('[data-sound-lab]')).toHaveAttribute(
      'data-sound-active',
      '',
    );
    expect((await labAudio(page)).plays.length).toBe(playsBeforeStop);
    await expect
      .poll(async () => (await labAudio(page)).pauses)
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/blue-whale.ogg'),
        ]),
      );

    // Starting another call stops the first: only one clip plays at a time.
    const orcaTile = page.locator('[data-sound-tile="orca"]');
    const tigerTile = page.locator('[data-sound-tile="tiger"]');
    await orcaTile.click();
    await expect(orcaTile).toHaveAttribute('aria-pressed', 'true');
    const orcaPausesBefore = (await labAudio(page)).pauses.filter((src) =>
      src.includes('/media/sounds/orca.ogg'),
    ).length;
    await tigerTile.click();
    await expect(tigerTile).toHaveAttribute('aria-pressed', 'true');
    await expect(orcaTile).toHaveAttribute('aria-pressed', 'false');
    await expect(orcaTile.locator('[data-sound-wave]')).toHaveCount(0);
    await expect(page.locator('[data-sound-tile][aria-pressed="true"]')).toHaveCount(
      1,
    );
    expect(
      (await labAudio(page)).pauses.filter((src) =>
        src.includes('/media/sounds/orca.ogg'),
      ).length,
    ).toBeGreaterThan(orcaPausesBefore);
    const afterSwitch = await labAudio(page);
    expect(afterSwitch.plays[afterSwitch.plays.length - 1]).toContain(
      '/media/sounds/tiger.ogg',
    );

    // Turning sound off while a clip plays stops it and disables the tiles
    // with a plain hint about where the Sound button lives.
    await page.locator('[data-sound-toggle]').click();
    await expect(page.locator('[data-sound-toggle]')).toHaveAttribute(
      'data-sound-state',
      'muted',
    );
    const muted = page.locator('[data-sound-muted]');
    await expect(muted).toBeVisible();
    await expect(muted).toHaveText(copy.soundsLab.muted);
    await expect(tigerTile).toHaveAttribute('aria-pressed', 'false');
    await expect(tigerTile.locator('[data-sound-wave]')).toHaveCount(0);
    await expect
      .poll(async () => (await labAudio(page)).pauses)
      .toEqual(
        expect.arrayContaining([
          expect.stringContaining('/media/sounds/tiger.ogg'),
        ]),
      );
    await expect(orcaTile).toBeDisabled();
    const disabledLook = await orcaTile.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        opacity: parseFloat(style.opacity),
        shadow: style.boxShadow,
      };
    });
    expect(disabledLook.opacity).toBeLessThanOrEqual(0.6);
    expect(disabledLook.shadow).toBe('none');
    const playsWhileMuted = (await labAudio(page)).plays.length;
    await page.evaluate(() => {
      (
        document.querySelector('[data-sound-tile="orca"]') as HTMLButtonElement
      ).click();
    });
    expect((await labAudio(page)).plays.length).toBe(playsWhileMuted);

    // Turning sound back on enables the cards and plays again.
    await page.locator('[data-sound-toggle]').click();
    await expect(page.locator('[data-sound-toggle]')).toHaveAttribute(
      'data-sound-state',
      'on',
    );
    await expect(muted).toHaveCount(0);
    await expect(orcaTile).toBeEnabled();
    await orcaTile.click();
    await expect(orcaTile).toHaveAttribute('aria-pressed', 'true');

    // Leaving the tab stops the animal call and returns a fresh quiet screen.
    const orcaPausesOnLeave = (await labAudio(page)).pauses.filter((src) =>
      src.includes('/media/sounds/orca.ogg'),
    ).length;
    await nav.getByRole('button', { name: copy.tabs.explore.label }).click();
    await expect(page.locator('[data-explore-shelf]')).toBeVisible();
    await expect(page.locator('[data-sound-lab]')).toHaveCount(0);
    expect(
      (await labAudio(page)).pauses.filter((src) =>
        src.includes('/media/sounds/orca.ogg'),
      ).length,
    ).toBeGreaterThan(orcaPausesOnLeave);

    const playsBeforeReturn = (await labAudio(page)).plays.length;
    await soundsTab.click();
    await expect(page.locator('[data-sound-lab]')).toBeVisible();
    await expect(
      page.locator('[data-sound-tile][aria-pressed="true"]'),
    ).toHaveCount(0);
    await expect(page.locator('[data-sound-wave]')).toHaveCount(0);
    expect((await labAudio(page)).plays.length).toBe(playsBeforeReturn);
  });

  test('tiles, labels and hints fit at 360x740 with Extra large text', async ({
    page,
  }, testInfo) => {
    await seedKidMode(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'wonderbook.preferences.v1',
        JSON.stringify({
          readingLevel: 'explorer',
          textSize: 'xlarge',
          setupComplete: true,
        }),
      );
    });
    await page.setViewportSize(
      testInfo.project.name === 'phone'
        ? { width: 360, height: 740 }
        : { width: 1024, height: 768 },
    );
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await nav
      .getByRole('button', { name: copy.tabs.sounds.label })
      .click();
    await expect(page.locator('[data-sound-tile]')).toHaveCount(SOUNDS.length);
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'xlarge',
    );

    const issues = await page.evaluate(() => {
      const found: string[] = [];
      const selectors = [
        '.sound-tile',
        '.sound-tile__name',
        '.sound-tile__action',
        '.sound-tile__fact',
        '.sound-lab__habitat-title',
      ];
      for (const selector of selectors) {
        for (const node of document.querySelectorAll<HTMLElement>(selector)) {
          const box = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          if (box.left < -1 || box.right > window.innerWidth + 1) {
            found.push(`${selector} sits past the screen edge`);
          }
          if (node.scrollWidth > node.clientWidth + 1) {
            found.push(`${selector} clips sideways`);
          }
          if (parseFloat(style.fontSize) < 14) {
            found.push(`${selector} text is below 14px`);
          }
        }
      }
      for (const tile of document.querySelectorAll<HTMLElement>('.sound-tile')) {
        const tileBox = tile.getBoundingClientRect();
        const padding = parseFloat(getComputedStyle(tile).paddingRight);
        for (const
... [truncated]
```
