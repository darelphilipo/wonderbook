# PLAN REQUEST — T14a-5

> **Why Autopilot Paused:** T14a-5 replaces the synchronous 12-story STARTER_ARTICLES constant with lazy-loading the 60-story starter pack and adds a 4th category, touching >5 core files (explore/recommend/progress/ExploreShelf/NotebookStamps/ParentsGate/App) and their shared sync data model.
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo Kids look (`#FFFDF7` parchment).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (gated in `src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + `Parents' Corner` lock; Kid Mode shows shipped tabs.
- **Monetization:** Free Starter + bundled one-time Expansion Packs + Lifetime Pass via Play Billing `>= 8.0` (no CDN); buys/restores/reviews stay behind the Parent Gate.
- **Copy & Media Rules:** US school-kid English, zero em dashes in Kid Mode. Photos/audio only `CC0`/`PD`/`CC BY`/`CC BY-SA`; no `NC`/`ND`, no AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, StrictMode off so overlays push history once). Local Atkinson Hyperlegible + `@phosphor-icons/react` duotone icons.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy `sqliteBridge.ts`; 16 KB aligned), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 local MP3 earcons (60ms throttle, mute guard); 56px brass `.sound-toggle`; `RexMascot.tsx` plays `rex-pop` on pop-in.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, allowBackup=false; checked by `npm run verify:android`.
- **Testing & CI:** Playwright `phone` 390x844, `tablet` 1024x768, `tablet-wide` 1280x800; 7 specs; smoke each push, full regression + APK every 5th; WCAG AA.
- **Artifact Gate:** `npm run verify:artifacts` checks `.so` 16 KB alignment and APK/AAB size budgets.
- **Lighthouse Gate:** `npm run audit:lighthouse` gates phone + tablet on Perf >=90, A11y >=95, CLS <0.1.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** `tokens/theme/shell/setup/explore/parents.css`; `--wb-safe-*` pads `.content`/`.modal__body`; type `14/16/19/24/32px`; `.reader` `--reader-scale`; 64px topbar (44px medallion, 56px controls).
- **Storage Keys (guarded `localStorage`, versioned):**
  - `wonderbook.preferences.v1` (`src/storage/preferences.ts`): `{ readingLevel: 'explorer'|'scholar', textSize: 'regular'|'large'|'xlarge', setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1`, `wonderbook.surprise.v1`, `wonderbook.stars.v1` (`src/content/explore.ts`): favorite IDs, Surprise Me cycle IDs, saved quiz star IDs.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1` (`src/content/explore.ts`): finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (`0.9 / 1 / 1.15 / 1.3 rem`).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }` so cold start cannot skip the 30s rest.
  - `wonderbook.notebook.v1`: page/migration flag; drawings in IndexedDB `wonderbook-notebook` (600px, max 60); `wonderbook.cards.v1`: Fact Cards JSON.
  - `wonderbook.readinglog.v1` (local-day secs, 30-day prune); `wonderbook.days.v1` (permanent explored days, seeds from log); `wonderbook.screentime.v1` (limit/used); `wonderbook.welcome.v1` (last Explore day); `wonderbook.today.v1` (today's reads).
- **Overlays & Back (`useOverlayHistory.ts`, `Modal.tsx`):** one level per Back; `useBackExitGuard()` hints then exits; `Modal`: focus trap, Escape, backdrop, inert top-only, `<- Back`, 56px X; `page` keeps topbar/tabs live.
- **Photo Lightbox:** Hero tap opens dark Back-aware zoom + credit.
- **Explore & Reader:** 12 stories; chips snap; search/hearts/Surprise me/read-it/photoFocus; 3:2 hero ≤45vh; one Rex; `Aa` Back-aware; 640px `mystery` card; `chunk_headings` above paragraphs + ruler `size_it_up` first in facts when present; 56px `weird_but_true` flip card after facts; Keep exploring `?` hooks clamp to 2 lines.
- **Read Stamp (T-POLISH11):** Read cards keep colour + green `Read` check; sr-only `, read`.
- **Search (T-FIX17):** Shelf names show every story; 4+ letter typos match titles/tags; empty search shows 3 picks + Surprise Me.
- **Wonder Trail (`recommend.ts`):** Picked needs a read/heart, skips Discovery, wraps titles, plain 14px reasons, stays until story return; tablet 3 across.
- **Quick Quiz:** 3 questions; Scholar swaps one for why/how (`scholarQuiz`); wrong-pick why + `Your pick` tag; free retry; star on pick 3 with `celebrating` Rex + earcon; header star updates at once.
- **Notebook:** sr-only h1, tablet canvas, autosave, 60 pages, Fact Cards; `StoryFactCard` Speed only Animals/Dinosaurs, `N left` at 30; My saves tiles use page paper; `New page` shows 4s `Saved to My saves` + 56px `Open`; `NotebookStamps.tsx` = 12 read stamps; badge card is held while Notebook is open and shows once on leaving.
- **Parents' Corner (`ParentsGate.tsx`):** `ParentSetup` -> *Hand to Kid*; math gate (30s rest) opens level, text size, Reading Log, Screen-Time Timer, Back-aware Privacy/Attribution, Reset; closed photo-credits accordion also lists `Story text` (all 60 manifest titles + wiki article, CC BY-SA 4.0).
- **Reading Log & Timer:** `useReadingTime` counts story seconds; Back-aware `TimeUp` shows today's stories/stars after limit + 60s grace; future date key resets today.
- **Keep exploring (`relatedStories`):** 2 Back-aware cards; each hop adds one Back step (skips story just left), swaps at top.
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, `You are N days old!`, birthday fact, Back-aware, no saving; opens from My Trophies `All about me`.
- **Progress & Trophies:** `visibleBadges()` shows 14 badges at 12 stories (Dinosaurs + 25/50 hidden, earned stays); next line `Next: {title}. {message}.`; `Days explored` counts `wonderbook.days.v1`; `MyTrophies.tsx`: phone 2-across, tablet stats+shelf row above 4-across badges.
- **Content:** 60 CC BY-SA texts; starter: all 60 written and reviewed; build runs validate-content + check-grounding.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T14a-5 (Switch App to the Starter Pack):** Lazy-load `public/packs/starter/articles.json` in place of the 12 hard-coded stories in `src/content/explore.ts` (keep IDs, favorites and read history working), add the 4th `dinosaurs` shelf (teal medallion `#0F766E -> #14B8A6`) to `EXPLORE_CATEGORIES`, `ExploreShelf.tsx` and `en.json`, and show Wikipedia CC BY-SA 4.0 and photo credits in Parents' Corner. Dual-viewport tests.
- [ ] **T9c-4b (Place Explorer Stamps):** Tap a stamp in My stamps to place it on the Field Notebook page; keep it dragged and resized with two fingers, saved with the page strokes and loaded back with the drawing. Dual-viewport tests.
- [ ] **T4:** Build offline local storage layer (`@capacitor-community/sqlite` with IndexedDB fallback on web) supporting FTS5 article search, single bulk-transaction seeding (preventing cold-start ANRs on low-end phones), schema-safe migrations (never wiping stars/drawings), Starter seed data (25+ rich sample articles across Animals, Science & Space, World History), and local profile/stars tables.
- [ ] **T5b-3 [research]:** Add opt-in Android TTS Read Aloud (`0.85x / 1.0x`) via a Capacitor speech plugin with graceful fallback when offline voice data is unavailable — **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`. **Section play buttons:** keep the one Read Aloud button in the reader bar (reads the whole story), and when a story has `chunk_headings` (from T14a-3c) also put a 56px play button beside each section heading that reads only that section, so a 6 year old can listen in short parts. Only one thing plays at a time: starting a section stops anything already playing, and the same button pauses it. The section being read gets a soft highlight. Stories without `chunk_headings` show only the bar button. Copy in `src/i18n/en.json`. Playwright on phone and tablet: each section button reads its own section, Back or closing the story stops the voice.
- [ ] **T11 [research]:** Remaining Parents' Corner extras after T11a/T11b/T11c: **"Read Myself Only"** toggle (hides Read Aloud once T5b-3 ships), Profile Manager (after T10). (The text credits moved to T11d.)
- [ ] **T7 [research]:** Build **Wild Sound Lab** tab: exotic/extreme wildlife soundboard (Blue Whale, Orca, Tiger, Cheetah, Howler Monkey, Cicada, Kookaburra, Owl — no toddler farm animals), real photo + acoustic fact, TTS animal name before call, animated soundwave ring, and timed **Guess the Sound** challenge (verify `.ogg` Opus playback in WebView).
- [ ] **T12 [research]:** Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T8 [research]:** Build **Top 10** Record-Breakers tab: 5 curated lists (*Fastest*, *Biggest*, *Deepest*, *Hottest*, *Strangest*) where every ranked card opens its full offline article (vertical stack on Phone, horizontal record carousel on Tablet).
- [ ] **T10:** Add **Local Sibling Profiles** (kid-switchable on home; Add/Edit/Delete locked in Parents' Corner) + 4 selectable Evergreen Themes with distinct atmospheric backdrops (**Storybook** warm wood/parchment, **Space** cosmic navy, **Jungle** safari sunset, **Ocean** deep reef).
- [ ] **T13b:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode). **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`.
- [ ] **T14b:** Scale content pipeline (`scripts/build-expansion-packs.mjs`) to bundle 300–500 Explorer/Scholar articles across Starter + paid bundled Expansion Packs while keeping total `.aab` size safely under Play Store's 200 MB base limit. Strictly follow `CONTENT_RULES.md`, `content/manifest.json` (`planned_expansion_packs`), and pass `scripts/validate-content.mjs`.
- [ ] **T15 [research]:** Build **Interactive Solar System Orrery** (Space Pack centerpiece, 100% offline SVG/Canvas): animated orbiting planets with Play/Pause and speed toggle; tapping any planet opens its NASA photo, structured stats (e.g. Earths-inside scale), and full WonderBook story (Phone + Tablet).
- [ ] **T16 [research]:** Build **World Explorer Map** (World Countries Pack centerpiece, 100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet).
- [ ] **T-READER4 (Guess First, After Launch):** Pick this only after T14a-5 and T11d are Done. Before the story text, show a `Guess first!` card with `guess.question` and 3 choice buttons (56px). Picking one only marks it: no right or wrong, no stars, no score. When the kid taps `I read it` (or reaches the end of the story), show `You guessed X. The answer is Y!` with a happy note either way. A `Just read` button hides the card. Save the pick per story locally so a reopened story does not ask again. Hide the card when a story has no `guess`. Copy in `src/i18n/en.json`. Playwright on phone and tablet, including Back closing the story as before.
- [ ] **T-ENGAGE1 (Wonder Collection in My Trophies):** Pick only after T14a-5, T11d and T12 are Done (after launch). Add a `My collection` section to `MyTrophies.tsx`: a grid of every story's round photo stamp (reuse the T9c-4a stamp), with `12 of 60 found` counting all stories in the app. A stamp not found yet shows a dashed outline with its shelf medallion and a `?`, 
... [truncated]
```

## File: `src/content/explore.ts`
```ts
/**
 * Explore shelf model: bundled Starter content + the kid's local Favorites.
 *
 * Stories ship inside the bundle so Explore works with the radio off. T14a/T14b
 * will replace this seed with generated packs (real CC0/CC BY photos, separate
 * Explorer/Scholar text) without touching the shelf UI, so nothing here is
 * fetched at runtime. Favorites live under a versioned key and are read
 * defensively, because private-mode WebViews can throw on localStorage; T4
 * migrates them into SQLite without wiping a family's saved stories.
 */

import type { ReadingLevel } from '../storage/preferences';
import { recordTodayStar, recordTodayStory } from '../storage/readingLog';

export const EXPLORE_CATEGORIES = ['animals', 'space', 'history'] as const;

export type ExploreCategory = (typeof EXPLORE_CATEGORIES)[number];

/** Content tier from `content/manifest.json` (cold-start picks use `iconic`). */
export type ExploreTier = 'iconic' | 'weird' | 'mystery';

/**
 * One "Word to know" entry: a science or history word used in the story plus a
 * kid-simple meaning (CONTENT_RULES.md `word_to_know`, Grade 3 to 5).
 */
export type GlossaryEntry = {
  word: string;
  meaning: string;
};

/**
 * One Quick Quiz question (T6a). Every Starter story ships three questions
 * answered only by the story the kid just read. `because` is a short gentle
 * line copied from the story so a wrong pick teaches without a buzzer.
 */
export type QuizQuestion = {
  prompt: string;
  choices: string[];
  /** Index of the correct choice in `choices`. */
  answer: number;
  /** Kid-simple "why" sentence quoted from the story. */
  because: string;
};

export type ExploreArticle = {
  id: string;
  category: ExploreCategory;
  title: string;
  hook: string;
  /**
   * Kid-simple home for the story's subject (`at_a_glance` habitat in the
   * content manifest). T9c-3 prefills the Field Notebook fact card with it;
   * packs that omit it still work and the kid just types the habitat.
   */
  habitat?: string;
  /** Explorer (6–8) text: short sentences, one idea at a time. */
  body: string;
  /** Scholar (9–12) text: longer sentences and richer vocabulary. */
  scholarBody: string;
  /**
   * Optional short section headings (`chunk_headings` in CONTENT_RULES.md).
   * When present, each heading sits above its paragraph in the story text.
   */
  chunk_headings?: string[];
  /**
   * Optional one-sentence size comparison (`size_it_up` in CONTENT_RULES.md),
   * shown as the first row of Quick facts.
   */
  size_it_up?: string;
  /**
   * Optional surprising true fact (`weird_but_true` in CONTENT_RULES.md).
   * The reader shows it as a `Weird but true!` card right after Quick facts;
   * stories without one show no card.
   */
  weird_but_true?: string;
  facts: string[];
  /**
   * Mini-glossary shown near the end of the reader. Starter stories ship one
   * or two entries; a generated pack may omit it, and the reader then shows no
   * glossary card at all.
   */
  glossary?: GlossaryEntry[];
  /**
   * Optional 1 to 2 sentence open question scientists or historians still
   * have not solved (`mystery` in CONTENT_RULES.md). The reader shows a
   * `Still a mystery!` card after Word to know and before Quick quiz when a
   * story ships it; bundled stories without one show no card.
   */
  mystery?: string;
  /** Optional Quick Quiz shown at the end of the story (T6a). */
  quiz?: QuizQuestion[];
  /**
   * Optional Scholar quiz (T-SCHOLAR1b): the same three questions with one
   * harder why or how question swapped in place of a recall question.
   * Falls back to `quiz` when a pack only ships one tier.
   */
  scholarQuiz?: QuizQuestion[];
  /**
   * Optional file name inside `public/media/articles/`. Starter stories ship
   * `<id>.webp`, so a generated T14a/T14b pack can point at any bundled plate
   * without touching the shelf UI. Never a remote URL: Explore stays offline.
   */
  photo?: string;
  /**
   * Kid-simple description of what the bundled photo shows, read aloud by
   * screen readers in the reader hero. Packs that omit it fall back to the
   * story title via `articlePhotoAlt`.
   */
  photoAlt?: string;
  /**
   * Optional CSS `object-position` focus point (for example `65% 60%`) so a
   * cropped photo keeps its subject in frame in cards and the reader banner.
   */
  photoFocus?: string;
  /**
   * Optional next-read ids for the "Keep exploring" cards at the end of the
   * reader. Unknown ids are skipped and any empty slot fills from the shelf,
   * so a story always offers two real next reads.
   */
  related?: string[];
  /** Content tier from the manifest; cold-start Trail picks show `iconic`. */
  tier?: ExploreTier;
  /** Short topic tags shared with the manifest for the Wonder Trail engine. */
  tags?: string[];
};

/**
 * Local photo path for a story. Bundled with the app, so the radio can stay
 * off; every plate is a real CC0 / PD / CC BY / CC BY-SA photograph listed in
 * `public/media/articles/attribution.json`.
 */
export function articlePhotoSrc(article: ExploreArticle): string {
  return storyPhotoSrc(articlePhotoFile(article));
}

/** Photo file name for a story, saved on a card so its photo can be shown. */
export function articlePhotoFile(article: ExploreArticle): string {
  return article.photo ?? `${article.id}.webp`;
}

/** Local photo path for a bundled story photo file name. */
export function storyPhotoSrc(file: string): string {
  return `${assetBase()}media/articles/${file}`;
}

/** Vite serves assets from a base URL; tests importing content run without it. */
function assetBase(): string {
  return import.meta.env?.BASE_URL ?? '/';
}

/**
 * Screen-reader description for a story photo. Stories ship a hand-written
 * `photoAlt`; a pack that omits it still gets a spoken label from the title
 * instead of an empty image.
 */
export function articlePhotoAlt(article: ExploreArticle): string {
  const alt = article.photoAlt?.trim();
  return alt ? alt : `${article.title} photo`;
}

const STARTER_ARTICLES_BASE: ExploreArticle[] = [
  {
    id: 'blue-whale',
    category: 'animals',
    title: 'Blue Whale',
    hook: 'The biggest animal that has ever lived.',
    habitat: 'Open ocean',
    photoAlt:
      'A blue whale swimming near the ocean surface',
    photoFocus: '65% 60%',
    body: 'A blue whale is longer than three school buses parked end to end. It eats tiny shrimp-like animals called krill. It can eat thousands of them every day.',
    scholarBody:
      'The blue whale is the largest animal known to have existed, stretching beyond 30 meters and weighing as much as twenty elephants. Instead of teeth it uses plates of baleen to sieve krill from seawater, swallowing several tons in a single summer day. Its low, rumbling song can travel across entire oceans, farther than the call of any other animal.',
    facts: [
      'Its heart is about the size of a small car.',
      'Its deep call can travel for hundreds of kilometers underwater.',
      'A newborn calf gains about 90 kg every day on its mother’s milk.',
    ],
    glossary: [
      {
        word: 'Krill',
        meaning:
          'Krill are tiny shrimp-like animals that swim in huge groups in the ocean.',
      },
      {
        word: 'Baleen',
        meaning:
          'Baleen are brushy plates in a whale mouth that strain food out of the water.',
      },
    ],
  },
  {
    id: 'emperor-penguin',
    category: 'animals',
    title: 'Emperor Penguin',
    hook: 'A dad keeps the egg warm on his feet.',
    habitat: 'Antarctic ice',
    photoAlt:
      'Two adult emperor penguins and a fluffy gray chick standing on snow',
    body: 'In the coldest Antarctic winter, father penguins balance a single egg on their feet under a warm fold of skin. They stand like that for about two months without eating.',
    scholarBody:
      'Emperor penguins breed during the Antarctic winter, when temperatures plunge below −50 °C and blizzards scour the ice. Males balance the egg on their feet beneath a brood pouch for roughly 65 days, huddling in rotating groups so each bird takes a turn on the freezing outside edge. Both parents feed the chick until it grows a waterproof coat and can hunt for itself.',
    facts: [
      'They can dive deeper than 500 meters.',
      'Mothers cross far across the ice to bring back food.',
      'Penguin huddles take turns standing on the windy side.',
    ],
    glossary: [
      {
        word: 'Brood pouch',
        meaning:
          'A brood pouch is a warm fold of skin on a penguin belly where an egg rests.',
      },
      {
        word: 'Huddle',
        meaning:
          'A huddle is a tight group that shares body heat in cold wind.',
      },
    ],
  },
  {
    id: 'axolotl',
    category: 'animals',
    title: 'Axolotl',
    hook: 'A salamander that grows back its legs.',
    habitat: 'Mexican canals',
    photoAlt:
      'A pale pink axolotl resting with feathery gills on its head',
    body: 'Axolotls live in the canals of one lake in Mexico. If one loses a leg, or even part of its heart, it slowly grows a new one.',
    scholarBody:
      'Axolotls never fully metamorphose, so adults keep feathery external gills and a finned tail for their whole lives. Their ability to regrow limbs, spinal cord tissue and even heart muscle makes them a focus for medical research. Wild populations survive in only a few remaining canals near Mexico City, where habitat loss and introduced fish are serious threats.',
    facts: [
      'Feathery gills stay outside its body for life.',
      'Its name comes from an Aztec word for “water monster”.',
      'Wild axolotls are endangered, but many live in aquariums.',
    ],
    glossary: [
      {
        word: 'Gills',
        meaning:
          'Gills are soft, feathery parts that help an animal take in air from the water.',
      },
      {
        word: 'Metamorphose',
        meaning:
          'To metamorphose means to change body shape as an animal grows up.',
      },
    ],
  },
  {
    id: 'cheetah',
    category: 'animals',
    title: 'Cheetah',
    hook: 'The fastest runner on land.',
    habitat: 'African grasslands',
    photoAlt:
      'A cheetah standing in dry grass with dark spots and tear lines',
    body: 'A cheetah can go from standing still to highway speed in about three seconds. It can only hold that pace for a short sprint.',
    scholarBody:
      'Cheetahs accelerate to roughly 100 km/h in about three seconds, using a flexible spine and a long tail like a rudder to steer while sprinting. Unlike other big cats they cannot roar; they purr and chirp instead. Their spotted coats break up their outline in tall grass, and dark tear marks under each eye cut the sun’s glare so prey stands out from far away.',
    facts: [
      'Its top speed is around 100 km/h.',
      'Black “tear lines” help cut the glare of the sun.',
      'Its long tail works like a steering wheel.',
    ],
    glossary: [
      {
        word: 'Sprint',
        meaning: 'A sprint is a short, very fast run.',
      },
      {
        word: 'Rudder',
        meaning:
          'A rudder is a part that steers, like a cheetah tail while it runs.',
      },
    ],
  },
  {
    id: 'saturn-rings',
    category: 'space',
    title: 'Saturn’s Rings',
    hook: 'A planet wearing a hat of ice.',
    habitat: 'Space around Saturn',
    photoAlt:
      'Saturn seen from space with thin bright rings around the planet',
    body: 'Saturn’s rings are made of countless pieces of ice and rock. Some are as small as grains of sand, and others are as big as a house.',
    scholarBody:
      'Saturn’s rings are made of billions of ice fragments, from dust grains to boulders the size of a bus, all orbiting in thin bands shaped by gravity. The Cassini spacecraft found that the planet’s north pole hosts a six-sided jet stream wider than Earth. Ring particles may be the remains of shattered moons, endlessly colliding and clustering again.',
    facts: [
      'The rings stretch about 280,000 km wide.',
      'They are often only about 10 meters thick.',
      'Saturn is so light that it would float in water.',
    ],
    glossary: [
      {
        word: 'Orbit',
        meaning:
          'To orbit means to travel in a circle around something, like a moon around a planet.',
      },
      {
        word: 'Gravity',
        meaning:
          'Gravity is a force that pulls things toward each other.',
      },
    ],
  },
  {
    id: 'moon-footprints',
    category: 'space',
    title: 'Footprints on the Moon',
    hook: 'Prints that stay for millions of years.',
    habitat: 'The Moon',
    photoAlt:
      'A boot print left by an Apollo 11 astronaut in gray Moon dust',
    body: 'The Moon has no wind and almost no air, so nothing blows footprints away. Marks left by Apollo astronauts may last for millions of years.',
    scholarBody:
      'The Moon has almost no atmosphere, so there is no wind or rain to smooth its dusty surface. That is why boot prints from the Apollo missions of 1969–1972 still look sharp, and they may survive for millions of years before micrometeorites slowly wear them away. Lunar dust is sharp and clingy, which made it a nuisance for astronauts inside their spacecraft.',
    facts: [
      'Twelve people have walked on the Moon.',
      'The Moon is about 384,000 km from Earth.',
      'Astronauts said Moon dust smells like spent fireworks.',
    ],
    glossary: [
      {
        word: 'Atmosphere',
        meaning:
          'An atmosphere is the blanket of air around a planet or moon.',
      },
      {
        word: 'Micrometeorite',
        meaning:
          'A micrometeorite is a tiny speck of space rock that hits a surface very fast.',
      },
    ],
  },
  {
    id: 'olympus-mons',
    category: 'space',
    title: 'The Tallest Volcano',
    hook: 'A mountain so wide you cannot see its edge.',
    habitat: 'Mars',
    photoAlt:
      'Olympus Mons, a huge flat volcano on Mars seen from space',
    body: 'Mars is home to Olympus Mons, the tallest volcano we know of. It rises about 22 kilometers above the land around it. That is nearly three times the height of Mount Everest.',
    scholarBody:
      'Olympus Mons rises about 22 kilometers above the surrounding plains and spreads roughly 600 kilometers across, making it the largest volcano in the Solar System. Mars lacks the drifting tectonic plates that constantly rebuild Earth’s volcanoes, so lava kept piling up in the same spot for billions of years. A vast cliff rings its base, and its summit caldera holds several overlapping craters.',
    facts: [
      'It is about as wide as the country of Italy.',
      'Its slopes are so gentle you could walk up them.',
      'Mars has no drifting plates, so lava kept piling up.',
    ],
    glossary: [
      {
        word: 'Caldera',
        meaning:
          'A caldera is a large bowl-shaped pit at the top of a volcano.',
      },
      {
        word: 'Tectonic plates',
        mea
... [truncated]
```

## File: `src/components/ExploreShelf.tsx`
```tsx
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ArrowClockwise,
  ArrowLeft,
  ArrowRight,
  Bank,
  CaretDown,
  CheckCircle,
  CursorClick,
  Heart,
  MagnifyingGlass,
  MagnifyingGlassPlus,
  NotePencil,
  PawPrint,
  Planet,
  QuestionMark,
  Ruler,
  Shuffle,
  Sparkle,
  SquaresFour,
  Star,
  X,
} from '@phosphor-icons/react';
import {
  EXPLORE_CATEGORIES,
  READER_FONT_SCALES,
  READER_RELATED_COUNT,
  STARTER_ARTICLES,
  articlePhotoAlt,
  articlePhotoSrc,
  countByCategory,
  countReadByCategory,
  earnStar,
  filterArticles,
  hasEarnedStar,
  loadFavorites,
  loadReadIds,
  loadReaderSettings,
  loadScholarReadIds,
  loadStarIds,
  markScholarRead,
  markStoryRead,
  quizForTier,
  readerBody,
  relatedStories,
  saveFavorites,
  saveReadIds,
  saveReaderSettings,
  saveScholarReadIds,
  type ExploreArticle,
  type ExploreCategory,
  type QuizQuestion,
} from '../content/explore';
import {
  TRAIL_PICK_LIMIT,
  explainStory,
  explorePicks,
  loadTrailSignals,
  pickSurpriseFromStorage,
  recommendStories,
  trailReasonText,
  type TrailPick,
} from '../content/recommend';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  loadProgress,
  loadWelcomeSeenDay,
  saveWelcomeSeenDay,
  welcomeForDay,
} from '../content/progress';
import { localDateKey } from '../storage/readingLog';
import { Modal } from './Modal';
import { PhotoLightbox } from './PhotoLightbox';
import { RexMascot } from './RexMascot';
import { StoryFactCard } from './StoryFactCard';
import type { ReadingLevel } from '../storage/preferences';

const CATEGORY_ICONS = {
  animals: PawPrint,
  space: Planet,
  history: Bank,
} as const;

type CategoryFilter = ExploreCategory | 'all';

/** New kids see the shelf size (`5 stories`), never a zero count. */
function shelfProgressLabel(current: number, total: number): string {
  if (current > 0) {
    return format(copy.explore.shelfReadProgress, { current, total });
  }
  return total === 1
    ? copy.explore.shelfStory
    : format(copy.explore.shelfStories, { total });
}

/**
 * Explore shelf: search, jewel category grid, story cards and a local Favorites
 * shelf. Nothing is fetched at runtime: stories ship in the bundle, so this
 * works with the radio off. The compact reader is Back-aware, keeps one Back
 * button on the left plus a favorite heart and a small `Aa` size popover on the
 * right; the reading level comes from the grown-up's setup, so no Explorer /
 * Scholar row eats the top of the phone screen. Tapping the hero photo opens
 * the T5b-2 photo zoom lightbox; the Days Old mini-activity lives in My
 * Trophies (T-POLISH6); Read Aloud arrives in T5b-3.
 */
type ExploreShelfProps = {
  readingLevel: ReadingLevel;
  readingBlocked: boolean;
  onReadingChange: (open: boolean) => void;
  onReadingBlocked: () => void;
  /** T-FIX22: lets the header star update while a story stays open. */
  onStarEarned?: () => void;
  requestedArticleId: string | null;
  onRequestHandled: () => void;
  discoveryId: string;
  /** Bumped when the kid taps a tab while a story is open (T-FIX20). */
  storyCloseRequest?: number;
};

export function ExploreShelf({
  readingLevel,
  readingBlocked,
  onReadingChange,
  onReadingBlocked,
  onStarEarned,
  requestedArticleId,
  onRequestHandled,
  discoveryId,
  storyCloseRequest = 0,
}: ExploreShelfProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [readIds, setReadIds] = useState<string[]>(loadReadIds);
  // T-FIX24: opened story ids, oldest first. Every Keep exploring hop adds
  // one history step so Back walks back through the kid's story trail.
  const [storyPath, setStoryPath] = useState<string[]>([]);
  const openArticleId =
    storyPath.length > 0 ? storyPath[storyPath.length - 1] : null;
  const previousArticleId =
    storyPath.length > 1 ? storyPath[storyPath.length - 2] : null;
  const [trailReason, setTrailReason] = useState<{
    articleId: string;
    text: string;
  } | null>(null);
  // T-PROG4a: once-a-day welcome note, dismissed with one tap, never a nag.
  const [welcome, setWelcome] = useState<{
    stories: number;
    nextMessage: string | null;
  } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const today = localDateKey();
    const decision = welcomeForDay(loadWelcomeSeenDay(), today);
    if (decision === 'seen') return;
    saveWelcomeSeenDay(today);
    if (decision !== 'show') return;
    let cancelled = false;
    void loadProgress()
      .then((report) => {
        if (cancelled || report.stats.stories.total <= 0) return;
        setWelcome({
          stories: report.stats.stories.total,
          nextMessage: report.nextBadge?.message ?? null,
        });
      })
      .catch(() => {
        // A calm extra; a storage hiccup never interrupts Explore.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const results = useMemo(
    () =>
      filterArticles({
        query,
        category,
        favoritesOnly,
        favorites,
        readingLevel,
      }),
    [query, category, favoritesOnly, favorites, readingLevel],
  );

  // T-POLISH8b: Picked for you waits for a first read or heart, skips Today's
  // Discovery, and only shows cards with a real reason from the kid's trail.
  const trailSignals = useMemo(
    () => ({ readIds, favoriteIds: favorites, starIds: loadStarIds() }),
    [readIds, favorites, openArticleId],
  );
  // T-FIX19: the row keeps its three stories while the kid stays on Explore,
  // so a heart tapped by mistake can be tapped again to undo it. New picks are
  // worked out only when Explore opens again (fresh mount), a shelf, search or
  // favorites filter changes, or the kid comes back from a story.
  const [pickRound, setPickRound] = useState(0);
  const pickCacheRef = useRef<{ key: string; picks: TrailPick[] } | null>(null);
  const pickedForYou = useMemo(() => {
    const key = `${pickRound}:${discoveryId}`;
    const cached = pickCacheRef.current;
    if (cached && cached.key === key) return cached.picks;
    const picks = explorePicks({
      signals: trailSignals,
      excludeIds: [discoveryId],
      limit: TRAIL_PICK_LIMIT,
    });
    // A new kid has no picks yet, so never freeze an empty row.
    if (picks.length === 0) return picks;
    pickCacheRef.current = { key, picks };
    return picks;
  }, [pickRound, discoveryId, trailSignals]);

  const nextPickRound = useCallback(() => {
    setPickRound((round) => round + 1);
  }, []);

  // Empty search suggestions stay available to a new kid too (T-FIX17).
  const tryPicks = useMemo(
    () => recommendStories(trailSignals, TRAIL_PICK_LIMIT),
    [trailSignals],
  );

  const hasFilter =
    query.trim().length > 0 || category !== 'all' || favoritesOnly;

  const activeArticle = STARTER_ARTICLES.find(
    (article) => article.id === openArticleId,
  );

  // Let App count reading minutes and enforce the grown-up's daily limit.
  useEffect(() => {
    const reading = openArticleId !== null;
    onReadingChange(reading);
    return () => {
      if (reading) onReadingChange(false);
    };
  }, [openArticleId, onReadingChange]);

  useEffect(() => {
    if (readingBlocked) {
      setStoryPath((current) => (current.length === 0 ? current : []));
      nextPickRound();
    }
  }, [readingBlocked, nextPickRound]);

  const showArticle = useCallback(
    (id: string, reasonText?: string, silent = false, asHop = false) => {
      if (readingBlocked) {
        onReadingBlocked();
        return;
      }
      if (!silent) playSound('story-open');
      void hapticTap();
      setTrailReason(
        reasonText ? { articleId: id, text: reasonText } : null,
      );
      setStoryPath((current) => {
        if (!asHop || current.length === 0) return [id];
        if (current[current.length - 1] === id) return current;
        return [...current, id];
      });
    },
    [readingBlocked, onReadingBlocked],
  );

  const openNextArticle = useCallback(
    (id: string) => showArticle(id, undefined, false, true),
    [showArticle],
  );

  // T-FIX16: Today's Discovery reuses this full story reader, so the kid's
  // "I read it!" tap counts toward shelves, badges and My Trophies.
  useEffect(() => {
    if (!requestedArticleId) return;
    showArticle(requestedArticleId, undefined, true);
    onRequestHandled();
  }, [requestedArticleId, onRequestHandled, showArticle]);

  const markRead = useCallback((id: string) => {
    setReadIds((current) => {
      const next = markStoryRead(current, id);
      if (next === current) return current;
      saveReadIds(next);
      return next;
    });
  }, []);

  // T-SCHOLAR1b: remember Scholar-version reads for the Deep Diver badge.
  const recordScholarRead = useCallback((id: string) => {
    const current = loadScholarReadIds();
    const next = markScholarRead(current, id);
    if (next !== current) saveScholarReadIds(next);
  }, []);

  const surpriseMe = () => {
    if (readingBlocked) {
      onReadingBlocked();
      return;
    }
    const { pick } = pickSurpriseFromStorage();
    showArticle(pick.article.id, trailReasonText(pick.reason));
  };

  // T-FIX24: Back or the reader's left button steps back one story at a time;
  // leaving the first story returns to Explore with fresh Trail picks.
  const stepBackArticle = useCallback(() => {
    if (storyPath.length <= 1) {
      setStoryPath([]);
      // T-FIX19: fresh picks once the kid is back on Explore.
      nextPickRound();
      return;
    }
    setStoryPath(storyPath.slice(0, -1));
  }, [storyPath, nextPickRound]);

  // Tab taps and the reading timer close the whole story trail at once.
  const closeArticle = useCallback(() => {
    setStoryPath([]);
    // T-FIX19: fresh picks once the kid is back on Explore.
    nextPickRound();
  }, [nextPickRound]);

  // T-FIX20: a new tab tap closes the open story through the overlay history
  // so the hidden story never reopens on Back. Only a fresh request acts, so
  // opening a story after a tab switch is never closed again.
  const handledCloseRequestRef = useRef(storyCloseRequest);
  useEffect(() => {
    if (storyCloseRequest === handledCloseRequestRef.current) return;
    handledCloseRequestRef.current = storyCloseRequest;
    if (openArticleId === null) return;
    closeArticle();
  }, [storyCloseRequest, openArticleId, closeArticle]);

  const toggleFavorite = (id: string) => {
    const wasSaved = favorites.includes(id);
    const next = wasSaved
      ? favorites.filter((saved) => saved !== id)
      : [...favorites, id];
    saveFavorites(next);
    setFavorites(next);
    playSound(wasSaved ? 'favorite-off' : 'favorite-on');
    void hapticTap();
  };

  const clearSearch = () => {
    playSound('tap');
    setQuery('');
    nextPickRound();
    searchRef.current?.focus();
  };

  return (
    <div className="shelf" data-explore-shelf>
      {welcome && (
        <aside
          className="shelf-welcome"
          data-shelf-welcome
          aria-labelledby="shelf-welcome-title"
        >
          <span
            className="shelf-welcome__mark wb-medallion wb-medallion--brass"
            aria-hidden="true"
          >
            <Sparkle weight="duotone" focusable="false" />
          </span>
          <div className="shelf-welcome__body">
            <p className="shelf-welcome__title" id="shelf-welcome-title">
              {copy.explore.welcome.title}
            </p>
            <p className="shelf-welcome__line" data-welcome-stories>
              {welcome.stories === 1
                ? copy.explore.welcome.storyRead
                : format(copy.explore.welcome.storiesRead, {
                    count: welcome.stories,
                  })}
            </p>
            {welcome.nextMessage && (
              <p className="shelf-welcome__next" data-welcome-next>
                {welcome.nextMessage}
              </p>
            )}
          </div>
          <button
            type="button"
            className="wb-btn wb-btn--ghost shelf-welcome__dismiss"
            data-welcome-dismiss
            aria-label={copy.app.closeOverlay}
            onClick={() => {
              playSound('tap');
              void hapticTap();
              setWelcome(null);
            }}
          >
            <X weight="bold" aria-hidden="true" focusable="false" />
          </button>
        </aside>
      )}

      <form
        className="shelf__search"
        role="search"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className="sr-only" htmlFor="explore-search">
          {copy.explore.searchLabel}
        </label>
        <MagnifyingGlass
          className="shelf__search-icon"
          weight="bold"
          aria-hidden="true"
          focusable="false"
        />
        <input
          ref={searchRef}
          id="explore-search"
          className="shelf__search-input"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder={copy.explore.searchPlaceholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            nextPickRound();
          }}
        />
        {query && (
          <button
            type="button"
            className="shelf__search-clear wb-btn wb-btn--ghost"
            aria-label={copy.explore.clearSearch}
            onClick={clearSearch}
          >
            <X weight="bold" aria-hidden="true" focusable="false" />
          </button>
        )}
      </form>

      <div className="shelf__cats" role="group" aria-label={copy.explore.categoriesLabel}>
        <button
          type="button"
          className="shelf-cat"
          data-category="all"
          data-active={category === 'all'}
          aria-pressed={category === 'all'}
          onClick={() => {
            playSound('tap');
            void hapticTap();
            setCategory('all');
            // T-FIX21: a shelf and My favorites never hide each other's stories.
            setFavoritesOnly(false);
            nextPickRound();
          }}
        >
          <span className="shelf-cat__mark wb-medallion" aria-hidden="true">
            <SquaresFour weight="duotone" focusable="false" />
          </span>
          <span className="shelf-cat__body">
            <span className="shelf-cat__label">
              {copy.explore.allSubjects}
            </span>
            <span className="shelf-cat__count" data-shelf-read-progress="all">
              {shelfProgressLabel(readIds.length, STARTER_ARTICLES.length)}
            </span>
          
... [truncated]
```

## File: `src/content/progress.ts`
```ts
/**
 * Local progress model and badges (T-PROG1).
 *
 * Everything here reads the kid's existing on-device records: opened stories,
 * Quick Quiz stars, Fact Cards, Field Notebook drawings and the Daily Reading
 * Log. No network, no accounts, no new tracking. Earned badge dates live under
 * `wonderbook.badges.v1`, so T4 can migrate this key into SQLite later without
 * ever taking a badge away when content changes.
 */

import { format, copy } from '../i18n';
import { loadNotebookCards } from '../storage/cards';
import {
  loadNotebookPages,
  type SavedNotebookPage,
} from '../storage/notebookPages';
import { loadExploreDays, localDateKey } from '../storage/readingLog';
import {
  EXPLORE_CATEGORIES,
  STARTER_ARTICLES,
  loadReadIds,
  loadScholarReadIds,
  loadStarIds,
} from './explore';

/** Shelves that can earn an Expert badge, including the coming Dinosaurs shelf. */
export const PROGRESS_SHELVES = [
  'animals',
  'space',
  'history',
  'dinosaurs',
] as const;

export type ProgressShelf = (typeof PROGRESS_SHELVES)[number];

/** Versioned key so T4 migrates badge dates instead of resetting them. */
export const BADGES_KEY = 'wonderbook.badges.v1';

/** Local day the kid last opened Explore, so the Welcome Back card shows once a day. */
export const WELCOME_KEY = 'wonderbook.welcome.v1';

type WelcomeStore = {
  version: 1;
  seenDay: string;
};

/** Read the local `YYYY-MM-DD` day the Welcome Back card was last offered. */
export function loadWelcomeSeenDay(): string {
  try {
    const raw = window.localStorage.getItem(WELCOME_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as Partial<WelcomeStore> | null;
    if (!parsed || typeof parsed !== 'object') return '';
    return cleanDate(parsed.seenDay);
  } catch {
    return '';
  }
}

/** Remember today locally so the card never repeats on the same day. */
export function saveWelcomeSeenDay(dateKey: string): boolean {
  const seenDay = cleanDate(dateKey);
  if (!seenDay) return false;
  try {
    const store: WelcomeStore = { version: 1, seenDay };
    window.localStorage.setItem(WELCOME_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

/**
 * What today's first Explore open should do:
 * `first` marks a brand-new device without a card, `show` offers the card once
 * for a returning kid, and `seen` does nothing more today.
 */
export function welcomeForDay(
  seenDay: string,
  today: string,
): 'seen' | 'first' | 'show' {
  if (cleanDate(seenDay) === cleanDate(today)) return 'seen';
  if (!cleanDate(seenDay)) return 'first';
  return 'show';
}

/** One local progress record used to calculate counts and badges. */
export type ProgressSnapshot = {
  /** Story ids opened from `wonderbook.read.v1`. */
  readIds: string[];
  /** Quiz star story ids from `wonderbook.stars.v1`. */
  starIds: string[];
  /** Scholar-version reads from `wonderbook.scholar.v1` (T-SCHOLAR1b). */
  scholarReadIds?: string[];
  /** Saved Fact Cards from `wonderbook.cards.v1`. */
  factCards: number;
  /** Saved drawing pages from the Field Notebook IndexedDB store. */
  drawings: number;
  /** Local calendar days with reading time, from `wonderbook.days.v1` (never trimmed). */
  readingDays: string[];
};

export type ShelfCounts = Record<ProgressShelf, number>;

export type StarChartStar = {
  storyId: string;
  lit: boolean;
};

export type StarChartConstellation = {
  shelf: ProgressShelf;
  stars: StarChartStar[];
  lit: number;
  total: number;
};

export type StarChart = {
  constellations: StarChartConstellation[];
  litStars: number;
  totalStars: number;
  wonderStarUnlocked: boolean;
};

export type ProgressStats = {
  stories: {
    total: number;
    byShelf: ShelfCounts;
    shelfTotals: ShelfCounts;
  };
  quizStars: number;
  scholarStories: number;
  starChart: StarChart;
  factCards: number;
  drawings: number;
  daysExplored: number;
};

export type BadgeMetric =
  | 'stories'
  | 'stars'
  | 'scholar'
  | 'cards'
  | 'drawings'
  | 'days'
  | 'shelf';

type BadgeRule = {
  id: BadgeId;
  metric: BadgeMetric;
  /** Goal for every metric except a shelf Expert badge. */
  goal?: number;
  /** Shelf used by an Expert badge; its goal is the shelf story total. */
  shelf?: ProgressShelf;
};

export const BADGE_IDS = [
  'first-story',
  'stories-5',
  'stories-10',
  'stories-25',
  'stories-50',
  'animals-expert',
  'space-expert',
  'history-expert',
  'dinosaurs-expert',
  'first-star',
  'stars-10',
  'deep-diver',
  'first-drawing',
  'first-card',
  'days-3',
  'days-7',
  'days-14',
] as const;

export type BadgeId = (typeof BADGE_IDS)[number];

/** About 15 calm milestones, ordered from first steps to long adventures. */
export const BADGE_RULES: readonly BadgeRule[] = [
  { id: 'first-story', metric: 'stories', goal: 1 },
  { id: 'stories-5', metric: 'stories', goal: 5 },
  { id: 'stories-10', metric: 'stories', goal: 10 },
  { id: 'stories-25', metric: 'stories', goal: 25 },
  { id: 'stories-50', metric: 'stories', goal: 50 },
  { id: 'animals-expert', metric: 'shelf', shelf: 'animals' },
  { id: 'space-expert', metric: 'shelf', shelf: 'space' },
  { id: 'history-expert', metric: 'shelf', shelf: 'history' },
  { id: 'dinosaurs-expert', metric: 'shelf', shelf: 'dinosaurs' },
  { id: 'first-star', metric: 'stars', goal: 1 },
  { id: 'stars-10', metric: 'stars', goal: 10 },
  { id: 'deep-diver', metric: 'scholar', goal: 3 },
  { id: 'first-drawing', metric: 'drawings', goal: 1 },
  { id: 'first-card', metric: 'cards', goal: 1 },
  { id: 'days-3', metric: 'days', goal: 3 },
  { id: 'days-7', metric: 'days', goal: 7 },
  { id: 'days-14', metric: 'days', goal: 14 },
];

export type BadgeStatus = {
  id: BadgeId;
  title: string;
  hint: string;
  current: number;
  goal: number;
  remaining: number;
  earned: boolean;
  /** Local `YYYY-MM-DD` the badge was first earned, or null. */
  earnedDate: string | null;
};

export type NextBadge = BadgeStatus & { message: string };

export type ProgressReport = {
  stats: ProgressStats;
  badges: BadgeStatus[];
  newlyEarned: BadgeId[];
  nextBadge: NextBadge | null;
};

type BadgeStore = {
  version: 1;
  earned: Record<string, string>;
  /** Badge ids that already showed their one-time celebration card. */
  celebrated: string[];
};

type BadgeState = {
  earned: Record<string, string>;
  celebrated: string[];
};

function emptyShelfCounts(): ShelfCounts {
  return { animals: 0, space: 0, history: 0, dinosaurs: 0 };
}

function cleanCount(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function cleanIds(ids: unknown[]): string[] {
  const seen = new Set<string>();
  return ids.filter((id): id is string => {
    if (typeof id !== 'string' || !id.trim() || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Count every shelf total from the bundled stories, so an Expert badge is fair. */
function shelfTotals(): ShelfCounts {
  const totals = emptyShelfCounts();
  for (const article of STARTER_ARTICLES) {
    totals[article.category] += 1;
  }
  return totals;
}

/**
 * Build the four-constellation star chart (T6b) from the local quiz star ids.
 * Each bundled story is one star on its shelf's constellation, so a star
 * lights as soon as that story's Quick Quiz is finished. Dinosaurs stays a
 * soft preview until its stories ship, and the central Wonder Star unlocks
 * only when every available star is lit.
 */
export function buildStarChart(starIds: string[]): StarChart {
  const lit = new Set(cleanIds(starIds));
  const constellations = PROGRESS_SHELVES.map((shelf) => {
    const stars = STARTER_ARTICLES.filter(
      (article) => article.category === shelf,
    ).map((article) => ({
      storyId: article.id,
      lit: lit.has(article.id),
    }));
    return {
      shelf,
      stars,
      lit: stars.filter((star) => star.lit).length,
      total: stars.length,
    };
  });
  const litStars = constellations.reduce((sum, item) => sum + item.lit, 0);
  const totalStars = constellations.reduce((sum, item) => sum + item.total, 0);
  return {
    constellations,
    litStars,
    totalStars,
    wonderStarUnlocked: totalStars > 0 && litStars === totalStars,
  };
}

/** Pure calculation from a snapshot, so tests and T-PROG2 can reuse it. */
export function calculateProgress(snapshot: ProgressSnapshot): ProgressStats {
  const articleIds = new Set(STARTER_ARTICLES.map((article) => article.id));
  const read = new Set(
    cleanIds(snapshot.readIds).filter((id) => articleIds.has(id)),
  );
  const starIds = cleanIds(snapshot.starIds);
  const scholar = new Set(
    cleanIds(snapshot.scholarReadIds ?? []).filter((id) => articleIds.has(id)),
  );
  const byShelf = emptyShelfCounts();

  for (const article of STARTER_ARTICLES) {
    if (read.has(article.id)) byShelf[article.category] += 1;
  }

  return {
    stories: {
      total: read.size,
      byShelf,
      shelfTotals: shelfTotals(),
    },
    quizStars: starIds.length,
    scholarStories: scholar.size,
    starChart: buildStarChart(starIds),
    factCards: cleanCount(snapshot.factCards),
    drawings: cleanCount(snapshot.drawings),
    daysExplored: cleanIds(snapshot.readingDays).length,
  };
}

function badgeNumbers(rule: BadgeRule, stats: ProgressStats): {
  current: number;
  goal: number;
} {
  if (rule.metric === 'shelf' && rule.shelf) {
    return {
      current: stats.stories.byShelf[rule.shelf],
      goal: stats.stories.shelfTotals[rule.shelf],
    };
  }

  const goal = cleanCount(rule.goal ?? 0);
  switch (rule.metric) {
    case 'stories':
      return { current: stats.stories.total, goal };
    case 'stars':
      return { current: stats.quizStars, goal };
    case 'scholar':
      return { current: stats.scholarStories, goal };
    case 'cards':
      return { current: stats.factCards, goal };
    case 'drawings':
      return { current: stats.drawings, goal };
    case 'days':
      return { current: stats.daysExplored, goal };
    default:
      return { current: 0, goal };
  }
}

/**
 * Evaluate every badge against the counts. A date saved in the badge store
 * keeps a badge earned forever, even if a pack changes or a story is removed.
 */
export function evaluateBadges(
  stats: ProgressStats,
  earnedDates: Record<string, string> = {},
): BadgeStatus[] {
  return BADGE_RULES.map((rule) => {
    const { current, goal } = badgeNumbers(rule, stats);
    const savedDate = earnedDates[rule.id] ?? null;
    const earned =
      Boolean(savedDate) || (goal > 0 && current >= goal);
    const badgeCopy = copy.progress.badges[rule.id];

    return {
      id: rule.id,
      title: badgeCopy.title,
      hint: badgeCopy.hint,
      current,
      goal,
      remaining: earned ? 0 : Math.max(0, goal - current),
      earned,
      earnedDate: savedDate,
    };
  });
}

export type VisibleBadges = {
  badges: BadgeStatus[];
  earned: number;
  total: number;
};

/**
 * A badge the kid can actually reach with the stories the app ships today.
 * Empty shelves (a future pack) stay hidden, and a story-count badge above the
 * bundled story total stays hidden too, so a kid who read everything never
 * sees `13 more stories to go` (T-POLISH15). Earned badges always stay.
 */
function isBadgeReachable(badge: BadgeStatus, storyTotal: number): boolean {
  if (badge.earned) return true;
  if (badge.goal <= 0) return false;
  const rule = BADGE_RULES.find((item) => item.id === badge.id);
  if (rule?.metric === 'stories' && storyTotal < badge.goal) return false;
  return true;
}

/**
 * Shared badge list and count for My Trophies and Parents' Corner (T-FIX23),
 * so both screens always show the same `X of Y`. Unreachable badges are
 * hidden by the same rule in both places.
 */
export function visibleBadges(
  badges: BadgeStatus[],
  storyTotal: number = STARTER_ARTICLES.length,
): VisibleBadges {
  const visible = badges.filter((badge) =>
    isBadgeReachable(badge, storyTotal),
  );
  return {
    badges: visible,
    earned: visible.filter((badge) => badge.earned).length,
    total: visible.length,
  };
}

/**
 * The nearest badge still to earn, named in a short kid line such as
 * `Next: First Star. 1 more star to go.` Unreachable badges are skipped so a
 * future pack never shows a badge the kid cannot reach yet.
 */
export function nextBadge(
  badges: BadgeStatus[],
  storyTotal: number = STARTER_ARTICLES.length,
): NextBadge | null {
  const candidates = badges
    .filter((badge) => !badge.earned && isBadgeReachable(badge, storyTotal))
    .sort((a, b) => {
      if (a.remaining !== b.remaining) return a.remaining - b.remaining;
      return BADGE_IDS.indexOf(a.id) - BADGE_IDS.indexOf(b.id);
    });
  const badge = candidates[0];
  if (!badge) return null;

  const badgeCopy = copy.progress.badges[badge.id];
  const unit =
    badge.remaining === 1 ? badgeCopy.unitOne : badgeCopy.unitMany;
  return {
    ...badge,
    message: format(copy.progress.nextUp, {
      title: badge.title,
      message: format(copy.progress.moreToGo, {
        count: badge.remaining,
        unit,
      }),
    }),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanDate(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 20) : '';
}

function cleanEarnedDates(
  earned: Record<string, unknown>,
): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [id, date] of Object.entries(earned)) {
    const badgeId = id.trim().slice(0, 60);
    const dateKey = cleanDate(date);
    if (badgeId && dateKey) clean[badgeId] = dateKey;
  }
  return clean;
}

function cleanCelebratedIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const value of ids) {
    if (typeof value !== 'string') continue;
    const badgeId = value.trim().slice(0, 60);
    if (!badgeId || seen.has(badgeId)) continue;
    seen.add(badgeId);
    clean.push(badgeId);
  }
  return clean;
}

/**
 * Read the whole badge store in one pass so saving dates never drops the
 * one-time celebration list (and vice versa). Unknown badge ids are kept
 * untouched so a future pack can add badges without wiping saved dates.
 */
function readBadgeState(): BadgeState {
  try {
    const raw = window.localStorage.getItem(BADGES_KEY);
    if (!raw) return { earned: {}, celebrated: [] };
    const parsed: unknown = JSON.parse(raw);
    const earnedSource =
      isRecord(parsed) && isRecord(parsed.earned)
        ? parsed.earned
        : isRecord(parsed)
          ? parsed
          : {};
    return {
      earned: cleanEarnedDates(earnedSource),
      celebrated:
        isRecord(parsed) && Array.isArray(parsed.celebrated)
          ? cleanCelebratedIds(parsed.celebrated)
          : [],
    };
  } catch {
    return { earned: {}, celebrated: [] };
  }
}
... [truncated]
```

## File: `src/content/recommend.ts`
```ts
/**
 * Wonder Trail engine (T-RECO1).
 *
 * Pure local scoring for unread stories from the kid's own on-device records:
 * finished reads (`wonderbook.read.v1`), hearts (`wonderbook.favorites.v1`)
 * and quiz stars (`wonderbook.stars.v1`). No network, no accounts and no new
 * tracking. T-RECO2 wires these picks and reasons into Explore and the reader.
 */

import { copy, format } from '../i18n';
import {
  EXPLORE_CATEGORIES,
  STARTER_ARTICLES,
  loadFavorites,
  loadReadIds,
  loadStarIds,
  type ExploreArticle,
  type ExploreCategory,
} from './explore';

export const SURPRISE_KEY = 'wonderbook.surprise.v1';
export const SURPRISE_HISTORY_LIMIT = 5;
export const TRAIL_RECENT_READ_LIMIT = 5;
export const TRAIL_PICK_LIMIT = 3;

/** Score weights from the T-RECO1 spec, kept in one place for tests. */
export const TRAIL_WEIGHTS = {
  relatedLiked: 3,
  relatedRead: 3,
  sharedTagLiked: 1.5,
  sharedTagRead: 0.5,
  favoriteShelfPerHeart: 0.5,
  favoriteShelfCap: 2,
  sameShelfPenalty: 1,
} as const;

export type TrailReason =
  | { kind: 'liked'; title: string }
  | { kind: 'read'; title: string }
  | { kind: 'likeStory'; title: string }
  | { kind: 'moreShelf'; category: ExploreCategory }
  | { kind: 'newShelf'; category: ExploreCategory };

export type TrailPick = {
  article: ExploreArticle;
  reason: TrailReason;
  score: number;
};

export type TrailSignals = {
  readIds: string[];
  favoriteIds: string[];
  starIds: string[];
};

type TrailContext = {
  likedIds: string[];
  recentReadIds: string[];
  favoriteShelves: Map<ExploreCategory, number>;
  readShelves: Map<ExploreCategory, number>;
  sameShelfStreak: ExploreCategory | null;
  leastExplored: ExploreCategory;
};

const BY_ID = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article]),
);

const ORDER = new Map(
  STARTER_ARTICLES.map((article, index) => [article.id, index]),
);

function uniqueKnown(ids: string[]): string[] {
  const seen = new Set<string>();
  return ids.filter((id) => {
    if (typeof id !== 'string' || !BY_ID.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Empty records on a fresh device: show iconic stories from every shelf. */
export function isColdStart(signals: TrailSignals): boolean {
  return (
    uniqueKnown(signals.readIds).length === 0 &&
    uniqueKnown(signals.favoriteIds).length === 0 &&
    uniqueKnown(signals.starIds).length === 0
  );
}

function buildContext(signals: TrailSignals): TrailContext {
  const readIds = uniqueKnown(signals.readIds);
  const recentReadIds = readIds.slice(-TRAIL_RECENT_READ_LIMIT);
  const likedIds = uniqueKnown([...signals.favoriteIds, ...signals.starIds]);

  const favoriteShelves = new Map<ExploreCategory, number>(
    EXPLORE_CATEGORIES.map((category) => [category, 0]),
  );
  for (const id of uniqueKnown(signals.favoriteIds)) {
    const article = BY_ID.get(id);
    if (!article) continue;
    favoriteShelves.set(
      article.category,
      (favoriteShelves.get(article.category) ?? 0) + 1,
    );
  }

  const readShelves = new Map<ExploreCategory, number>(
    EXPLORE_CATEGORIES.map((category) => [category, 0]),
  );
  for (const id of readIds) {
    const article = BY_ID.get(id);
    if (!article) continue;
    readShelves.set(
      article.category,
      (readShelves.get(article.category) ?? 0) + 1,
    );
  }

  const lastThree = readIds
    .slice(-3)
    .map((id) => BY_ID.get(id)?.category)
    .filter((category): category is ExploreCategory => category !== undefined);
  const sameShelfStreak =
    lastThree.length === 3 && lastThree.every((c) => c === lastThree[0])
      ? lastThree[0]
      : null;

  let leastExplored: ExploreCategory = EXPLORE_CATEGORIES[0];
  for (const category of EXPLORE_CATEGORIES) {
    const reads = readShelves.get(category) ?? 0;
    const leastReads = readShelves.get(leastExplored) ?? 0;
    if (reads < leastReads) {
      leastExplored = category;
      continue;
    }
    if (reads === leastReads) {
      const hearts = favoriteShelves.get(category) ?? 0;
      const leastHearts = favoriteShelves.get(leastExplored) ?? 0;
      if (hearts < leastHearts) leastExplored = category;
    }
  }

  return {
    likedIds,
    recentReadIds,
    favoriteShelves,
    readShelves,
    sameShelfStreak,
    leastExplored,
  };
}

/** Tags from other sources (never the candidate itself) for fair scoring. */
function sourceTags(
  sourceIds: string[],
  candidateId: string,
): Set<string> {
  const tags = new Set<string>();
  for (const id of sourceIds) {
    if (id === candidateId) continue;
    for (const tag of BY_ID.get(id)?.tags ?? []) tags.add(tag);
  }
  return tags;
}

/** The shelf with the fewest finished stories (ties: fewer hearts, shelf order). */
export function leastExploredCategory(
  signals: TrailSignals,
): ExploreCategory {
  return buildContext(signals).leastExplored;
}

function linked(source: ExploreArticle, candidate: ExploreArticle): boolean {
  return (
    Boolean(source.related?.includes(candidate.id)) ||
    Boolean(candidate.related?.includes(source.id))
  );
}

function scoreArticle(
  article: ExploreArticle,
  context: TrailContext,
): TrailPick {
  const articleTags = new Set(article.tags ?? []);
  let score = 0;

  let likedRelatedTitle: string | null = null;
  for (const id of context.likedIds) {
    const source = BY_ID.get(id);
    if (!source || source.id === article.id) continue;
    if (!linked(source, article)) continue;
    score += TRAIL_WEIGHTS.relatedLiked;
    if (!likedRelatedTitle) likedRelatedTitle = source.title;
  }

  let readRelatedTitle: string | null = null;
  for (const id of context.recentReadIds) {
    const source = BY_ID.get(id);
    if (!source || source.id === article.id) continue;
    if (!linked(source, article)) continue;
    score += TRAIL_WEIGHTS.relatedRead;
    if (!readRelatedTitle) readRelatedTitle = source.title;
  }

  const likedTags = sourceTags(context.likedIds, article.id);
  const sharedLikedTags = [...articleTags].filter((tag) =>
    likedTags.has(tag),
  );
  score += TRAIL_WEIGHTS.sharedTagLiked * sharedLikedTags.length;

  let likedTagTitle: string | null = null;
  if (sharedLikedTags.length > 0) {
    for (const id of context.likedIds) {
      const source = BY_ID.get(id);
      if (!source || source.id === article.id) continue;
      if ((source.tags ?? []).some((tag) => articleTags.has(tag))) {
        likedTagTitle = source.title;
        break;
      }
    }
  }

  const readTags = sourceTags(context.recentReadIds, article.id);
  const sharedReadTags = [...articleTags].filter((tag) =>
    readTags.has(tag),
  );
  score += TRAIL_WEIGHTS.sharedTagRead * sharedReadTags.length;

  const heartsOnShelf = context.favoriteShelves.get(article.category) ?? 0;
  const readsOnShelf = context.readShelves.get(article.category) ?? 0;
  score += Math.min(
    heartsOnShelf * TRAIL_WEIGHTS.favoriteShelfPerHeart,
    TRAIL_WEIGHTS.favoriteShelfCap,
  );

  if (context.sameShelfStreak === article.category) {
    score -= TRAIL_WEIGHTS.sameShelfPenalty;
  }

  let reason: TrailReason;
  if (likedRelatedTitle) {
    reason = { kind: 'liked', title: likedRelatedTitle };
  } else if (readRelatedTitle) {
    reason = { kind: 'read', title: readRelatedTitle };
  } else if (likedTagTitle) {
    reason = { kind: 'likeStory', title: likedTagTitle };
  } else if (
    heartsOnShelf > 0 ||
    readsOnShelf > 0 ||
    sharedReadTags.length > 0
  ) {
    reason = { kind: 'moreShelf', category: article.category };
  } else {
    reason = { kind: 'newShelf', category: article.category };
  }

  return { article, reason, score };
}

/** Rank every unread story (all stories when everything is read). */
export function scoreCandidates(signals: TrailSignals): TrailPick[] {
  const read = new Set(uniqueKnown(signals.readIds));
  const unread = STARTER_ARTICLES.filter((article) => !read.has(article.id));
  const pool = unread.length > 0 ? unread : STARTER_ARTICLES;
  const context = buildContext(signals);
  return pool
    .map((article) => scoreArticle(article, context))
    .sort(
      (a, b) =>
        b.score - a.score ||
        (ORDER.get(a.article.id) ?? 0) - (ORDER.get(b.article.id) ?? 0),
    );
}

/** One iconic story from every shelf a fresh kid can see. */
export function coldStartPicks(): TrailPick[] {
  const picks: TrailPick[] = [];
  for (const category of EXPLORE_CATEGORIES) {
    const shelf = STARTER_ARTICLES.filter(
      (article) => article.category === category,
    );
    const article = shelf.find((item) => item.tier === 'iconic') ?? shelf[0];
    if (!article) continue;
    picks.push({
      article,
      reason: { kind: 'newShelf', category },
      score: 0,
    });
  }
  return picks;
}

/** Top Trail picks for a kid, or iconic shelf starters on a cold start. */
export function recommendStories(
  signals: TrailSignals,
  limit: number = TRAIL_PICK_LIMIT,
): TrailPick[] {
  if (limit <= 0) return [];
  if (isColdStart(signals)) return coldStartPicks().slice(0, limit);
  return scoreCandidates(signals).slice(0, limit);
}

export type ExplorePicksOptions = {
  signals: TrailSignals;
  excludeIds?: readonly string[];
  limit?: number;
};

/**
 * Explore's Picked for you row (T-POLISH8b). Hidden for a new kid until they
 * have read or hearted a story, never repeats an excluded story such as
 * Today's Discovery, and every card carries a reason from the kid's own trail
 * (never the cold-start filler). If fewer than
 * `limit` cards have a specific link, the rest still use the kid's liked or
 * read story as their reason so the row never falls back to filler.
 */
export function explorePicks({
  signals,
  excludeIds = [],
  limit = TRAIL_PICK_LIMIT,
}: ExplorePicksOptions): TrailPick[] {
  if (limit <= 0) return [];
  const readIds = uniqueKnown(signals.readIds);
  const favoriteIds = uniqueKnown(signals.favoriteIds);
  if (readIds.length === 0 && favoriteIds.length === 0) return [];

  const excluded = new Set(excludeIds);
  const ranked = scoreCandidates(signals).filter(
    (pick) => !excluded.has(pick.article.id),
  );
  const grounded = ranked.filter((pick) => pick.reason.kind !== 'newShelf');
  if (grounded.length >= limit) return grounded.slice(0, limit);

  const groundedIds = new Set(grounded.map((pick) => pick.article.id));
  const lastTitle = (ids: string[]): string | null => {
    for (let index = ids.length - 1; index >= 0; index -= 1) {
      const article = BY_ID.get(ids[index]);
      if (article) return article.title;
    }
    return null;
  };
  const likedTitle = lastTitle(favoriteIds);
  const readTitle = lastTitle(readIds);
  const fallbackReason: TrailReason | null = likedTitle
    ? { kind: 'liked', title: likedTitle }
    : readTitle
      ? { kind: 'read', title: readTitle }
      : null;
  if (!fallbackReason) return grounded.slice(0, limit);

  const result = [...grounded];
  for (const pick of ranked) {
    if (result.length >= limit) break;
    if (groundedIds.has(pick.article.id)) continue;
    result.push({ ...pick, reason: fallbackReason });
  }
  return result.slice(0, limit);
}

function safeRandomIndex(random: () => number, length: number): number {
  const raw = random();
  const safe = Number.isFinite(raw)
    ? Math.min(Math.max(raw, 0), 0.999999)
    : 0;
  return Math.floor(safe * length);
}

/**
 * Picks the next Surprise Me story. Every 4th pick (`pickIndex % 4 === 0`)
 * comes from the least-explored shelf, and the last 5 picks never repeat.
 */
export function pickSurpriseRecommendation(
  signals: TrailSignals,
  recentIds: string[],
  pickIndex: number = recentIds.length + 1,
  random: () => number = Math.random,
): { pick: TrailPick; nextSurpriseIds: string[] } {
  const history = uniqueKnown(recentIds).slice(-SURPRISE_HISTORY_LIMIT);
  const historySet = new Set(history);
  const read = new Set(uniqueKnown(signals.readIds));

  let pool = STARTER_ARTICLES.filter(
    (article) => !read.has(article.id) && !historySet.has(article.id),
  );
  if (pool.length === 0) {
    pool = STARTER_ARTICLES.filter((article) => !historySet.has(article.id));
  }
  if (pool.length === 0) pool = [...STARTER_ARTICLES];

  const context = buildContext(signals);
  const everyFourth = pickIndex > 0 && pickIndex % 4 === 0;
  let forcedShelf: ExploreCategory | null = null;

  if (everyFourth) {
    const least = context.leastExplored;
    const shelfPool = pool.filter((article) => article.category === least);
    if (shelfPool.length > 0) {
      pool = shelfPool;
      forcedShelf = least;
    }
  }

  if (isColdStart(signals)) {
    const iconicPool = pool.filter((article) => article.tier === 'iconic');
    if (iconicPool.length > 0) pool = iconicPool;
  }

  const ranked = pool
    .map((article) => scoreArticle(article, context))
    .sort(
      (a, b) =>
        b.score - a.score ||
        (ORDER.get(a.article.id) ?? 0) - (ORDER.get(b.article.id) ?? 0),
    );

  const window = ranked.slice(0, Math.min(TRAIL_PICK_LIMIT, ranked.length));
  const chosen = window[safeRandomIndex(random, window.length)];
  if (forcedShelf) {
    chosen.reason = { kind: 'newShelf', category: forcedShelf };
  } else if (isColdStart(signals)) {
    chosen.reason = { kind: 'newShelf', category: chosen.article.category };
  }

  const nextSurpriseIds = [
    ...history.filter((id) => id !== chosen.article.id),
    chosen.article.id,
  ].slice(-SURPRISE_HISTORY_LIMIT);

  return { pick: chosen, nextSurpriseIds };
}

/** Reads the kid's local read, heart and star signals. */
export function loadTrailSignals(): TrailSignals {
  return {
    readIds: loadReadIds(),
    favoriteIds: loadFavorites(),
    starIds: loadStarIds(),
  };
}

/** Trail picks straight from the on-device records (T-RECO2 renders them). */
export function recommendFromStorage(
  limit: number = TRAIL_PICK_LIMIT,
): TrailPick[] {
  return recommendStories(loadTrailSignals(), limit);
}

/** Last 5 Surprise Me ids from `wonderbook.surprise.v1`, known stories only. */
export function loadRecentSurpriseIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SURPRISE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const ids = parsed.filter(
      (id): id is string => typeof id === 'string' && BY_ID.has(id),
    );
    return uniqueKnown(ids).slice(-SURPRISE_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

/** Saves the last 5 Surprise Me ids, never repeating a recent pick. */
export function saveRecentSurpriseIds(ids: string[]): string[] {
  const clean = uniqueKnown(ids).slice(-SURPRISE_HISTORY_LIMIT);
  try {
    window.localStorage.setItem(SURPRISE_KEY, JSON.stringify(clean));
  } catch {
    // Storage unavailable: keep this session usable, just do not persist.
  }
  return clean;
}

/** Picks a Surprise Me story from storage and remembers the last 5 picks. */
export function pickSurpriseFromStorage(
  pickIndex?: number,
  random?: () => number,
): { pick: TrailPick; nextS
... [truncated]
```

## File: `src/components/ParentsGate.tsx`
```tsx
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { hapticSuccess, hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';
import { STARTER_ARTICLES } from '../content/explore';
import { STORY_TEXT_CREDITS } from '../content/storyCredits';
import {
  calculateProgress,
  evaluateBadges,
  loadBadgeDates,
  loadProgressSnapshot,
  visibleBadges,
} from '../content/progress';
import {
  READING_LEVELS,
  TEXT_SIZES,
  type ReadingLevel,
  type TextSize,
} from '../storage/preferences';
import {
  LOCKOUT_MS,
  clearGateState,
  loadGateState,
  saveGateState,
} from '../storage/gate';
import { readingLogLastDays } from '../storage/readingLog';
import { clearNotebookPages } from '../storage/notebookPages';
import {
  SCREEN_TIME_LIMITS,
  type ScreenTimeLimit,
} from '../storage/screenTime';

type Challenge = {
  a: number;
  b: number;
  answer: number;
};

function createChallenge(): Challenge {
  // Two-digit x two-digit multiplication (16-29 x 12-19) is hard enough for
  // young kids to need a grown-up's help, while staying quick for adults.
  const a = 16 + Math.floor(Math.random() * 14);
  const b = 12 + Math.floor(Math.random() * 8);
  return { a, b, answer: a * b };
}

type PhotoCredit = {
  article: string;
  title: string;
  author: string;
  license: string;
};

export type PreferencePatch = {
  readingLevel?: ReadingLevel;
  textSize?: TextSize;
};

type ParentsSummary = {
  badgesEarned: number;
  badgeTotal: number;
  stories: number;
  stars: number;
  cards: number;
  drawings: number;
  days: number;
};

/** Wrong answers allowed before the gate rests, and how long it stays shut. */
const MAX_WRONG_TRIES = 3;

/** Milliseconds left in the persisted rest, or 0 when the gate is open. */
function lockSecondsLeft(lockedUntil: number): number {
  const msLeft = lockedUntil - Date.now();
  return msLeft > 0 ? Math.ceil(msLeft / 1000) : 0;
}

const ARTICLES_CREDITS_URL = `${import.meta.env.BASE_URL}media/articles/attribution.json`;
const DISCOVERY_CREDITS_URL = `${import.meta.env.BASE_URL}media/discovery/attribution.json`;

/** Story titles keep the credit list quiet; raw Wikimedia file names stay out. */
const STORY_TITLES = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article.title]),
);

function creditStoryTitle(credit: PhotoCredit): string {
  if (credit.article === 'blue-marble') return copy.discovery.storyTitle;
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
  const article =
    typeof record.article === 'string'
      ? record.article
      : typeof record.file === 'string'
        ? (record.file.split('/').pop()?.replace(/\.[^.]+$/, '') ?? '')
        : '';
  if (!article) return null;
  return {
    article,
    title: record.title,
    author: record.author,
    license: record.license,
  };
}

type ParentsGateProps = {
  onClose: () => void;
  readingLevel: ReadingLevel;
  textSize: TextSize;
  screenLimit: ScreenTimeLimit;
  usedSeconds: number;
  onPreferencesChange: (patch: PreferencePatch) => void;
  onScreenLimitChange: (limit: ScreenTimeLimit) => void;
  onLocalReset: () => void;
};

/** Every saved WonderBook key uses this prefix; unrelated keys stay untouched. */
const LOCAL_DATA_PREFIX = 'wonderbook.';

/**
 * Removes every locally saved WonderBook record. Collects keys first so
 * removing while walking storage never skips an entry, and reports failure
 * when the WebView blocks storage.
 */
function clearLocalData(): boolean {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key !== null && key.startsWith(LOCAL_DATA_PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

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
  screenLimit,
  usedSeconds,
  onPreferencesChange,
  onScreenLimitChange,
  onLocalReset,
}: ParentsGateProps) {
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
  const [credits, setCredits] = useState<PhotoCredit[] | null>(null);
  const [creditsError, setCreditsError] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const [resetError, setResetError] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [attributionOpen, setAttributionOpen] = useState(false);
  const [summary, setSummary] = useState<ParentsSummary | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const keepDataRef = useRef<HTMLButtonElement>(null);

  const locked = lockedUntil !== null;

  // Read the 7-day log only once the gate is solved; nothing loads before.
  const logDays = useMemo(
    () => (unlocked ? readingLogLastDays(7) : []),
    [unlocked],
  );

  // Badge and stats summary is read-only: no badge dates are saved here.
  useEffect(() => {
    if (!unlocked) {
      setSummary(null);
      return;
    }
    let cancelled = false;
    const loadSummary = async () => {
      const stats = calculateProgress(await loadProgressSnapshot());
      const visible = visibleBadges(
        evaluateBadges(stats, loadBadgeDates()),
      );
      if (cancelled) return;
      setSummary({
        badgesEarned: visible.earned,
        badgeTotal: visible.total,
        stories: stats.stories.total,
        stars: stats.quizStars,
        cards: stats.factCards,
        drawings: stats.drawings,
        days: stats.daysExplored,
      });
    };
    void loadSummary().catch(() => {
      if (!cancelled) setSummary(null);
    });
    return () => {
      cancelled = true;
    };
  }, [unlocked]);
  const logToday = logDays.length > 0 ? logDays[logDays.length - 1] : null;
  const logMaxMinutes = Math.max(1, ...logDays.map((day) => day.minutes));
  const remainingMinutes =
    screenLimit > 0
      ? Math.max(0, Math.ceil((screenLimit * 60 - usedSeconds) / 60))
      : 0;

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
    // Bundled local JSON only, and only after the gate is solved so credits
    // never load while the locked gate is on screen.
    if (!unlocked) return;
    let cancelled = false;

    const loadCredits = async () => {
      try {
        const responses = await Promise.all([
          fetch(ARTICLES_CREDITS_URL),
          fetch(DISCOVERY_CREDITS_URL),
        ]);
        for (const response of responses) {
          if (!response.ok) throw new Error(`Credits ${response.status}`);
        }
        const creditPayloads: unknown[] = await Promise.all(
          responses.map((response) => response.json()),
        );
        const [articlesData, discoveryData] = creditPayloads;
        if (!Array.isArray(articlesData)) throw new Error('Credits format');
        const rawCredits: unknown[] = [...articlesData, discoveryData];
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
  }, [unlocked]);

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

  const confirmReset = () => {
    if (!clearLocalData()) {
      setResetError(true);
      setResetArmed(false);
      return;
    }
    // Saved Field Notebook drawings live in IndexedDB, outside localStorage.
    void clearNotebookPages();
    setResetArmed(false);
    onLocalReset();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (locked) return;
    if (Number(value) === challenge.answer) {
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

  return (
    <Modal
      variant={unlocked ? 'fullscreen' : 'dialog'}
      labelledBy="parents-title"
      describedBy="parents-subtitle"
      onClose={onClose}
      resetKey={unlocked}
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
                          name="pa
... [truncated]
```

## File: `src/components/NotebookStamps.tsx`
```tsx
import { useState } from 'react';
import { ArrowLeft, Stamp } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { playSound } from '../platform/sound';
import {
  articlePhotoSrc,
  loadReadIds,
  STARTER_ARTICLES,
} from '../content/explore';
import { Modal } from './Modal';

/**
 * T9c-4a: My Stamps shows one round photo stamp per Starter story the kid
 * finished. The stamp is cut from the story photo, so it needs no new assets.
 * Unearned stamps stay a soft outline with the story name, never a padlock.
 * Back steps out one level through Modal + useOverlayHistory.
 */
export function NotebookStamps({ onClose }: { onClose: () => void }) {
  const [readIds] = useState(() => new Set(loadReadIds()));
  const earnedCount = STARTER_ARTICLES.filter((article) =>
    readIds.has(article.id),
  ).length;

  const close = () => {
    playSound('tap');
    onClose();
  };

  return (
    <Modal
      variant="fullscreen"
      labelledBy="notebook-stamps-title"
      onClose={close}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-notebook-stamps-back
            onClick={close}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.notebook.stampsBack}</span>
          </button>
        </div>
      }
    >
      <div className="stamps" data-notebook-stamps-panel>
        <p className="overlay__eyebrow">{copy.tabs.notebook.label}</p>
        <h2 className="overlay__title" id="notebook-stamps-title">
          {copy.notebook.stampsTitle}
        </h2>
        <p className="stamps__count" data-notebook-stamps-count>
          {format(copy.notebook.stampsCount, {
            earned: earnedCount,
            total: STARTER_ARTICLES.length,
          })}
        </p>
        <p className="stamps__hint">{copy.notebook.stampsHint}</p>

        <ul className="stamps__list" aria-label={copy.notebook.stampsGridLabel}>
          {STARTER_ARTICLES.map((article) => {
            const earned = readIds.has(article.id);
            return (
              <li
                key={article.id}
                className="stamps__item"
                data-stamp-id={article.id}
                data-stamp-earned={earned ? 'true' : 'false'}
              >
                <span className="stamps__ring" aria-hidden="true">
                  {earned ? (
                    <img
                      className="stamps__photo"
                      src={articlePhotoSrc(article)}
                      alt=""
                      loading="lazy"
                      width={96}
                      height={96}
                    />
                  ) : (
                    <Stamp
                      className="stamps__outline"
                      weight="duotone"
                      aria-hidden="true"
                      focusable="false"
                    />
                  )}
                </span>
                <span className="stamps__name">{article.title}</span>
                <span className="sr-only">
                  {earned
                    ? format(copy.notebook.stampsAlt, { title: article.title })
                    : `${article.title}. ${copy.notebook.stampsLocked}`}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Modal>
  );
}

```

## File: `src/App.tsx`
```tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  LockKey,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Star,
} from '@phosphor-icons/react';
import { BadgeCelebration } from './components/BadgeCelebration';
import { loadStarIds, todaysDiscovery } from './content/explore';
import {
  findUncelebratedBadges,
  markBadgesCelebrated,
  recordBadgeEarnedDates,
  type BadgeId,
} from './content/progress';
import { ExploreShelf } from './components/ExploreShelf';
import { FieldNotebook } from './components/FieldNotebook';
import { MyTrophies } from './components/MyTrophies';
import { ParentSetup } from './components/ParentSetup';
import { ParentsGate, type PreferencePatch } from './components/ParentsGate';
import { TabBar } from './components/TabBar';
import { TimeUp } from './components/TimeUp';
import { useBackExitGuard } from './hooks/useOverlayHistory';
import { useReadingTime } from './hooks/useReadingTime';
import { copy, format } from './i18n';
import { requestAppExit } from './platform/appExit';
import { hapticTap } from './platform/haptics';
import { playSound, preloadSounds } from './platform/sound';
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
import { storageMode } from './storage/sqliteBridge';
import { isTabReady, type TabId } from './tabs';

/** How long the root "press Back again" hint stays on screen. */
const BACK_HINT_MS = 2000;

/** Kid-friendly label for the header star, with a singular word for one. */
function trophiesLabel(count: number): string {
  if (count <= 0) return copy.trophies.openEmpty;
  if (count === 1) return copy.trophies.openOne;
  return format(copy.trophies.open, { count });
}

export default function App() {
  const [preferences, setPreferences] =
    useState<Preferences>(loadPreferences);
  const [activeTab, setActiveTab] = useState<TabId>('explore');
  const [parentsOpen, setParentsOpen] = useState(false);
  const [discoveryRequest, setDiscoveryRequest] = useState<string | null>(null);
  const [shelfReading, setShelfReading] = useState(false);
  const [storyCloseRequest, setStoryCloseRequest] = useState(0);
  const [trophiesOpen, setTrophiesOpen] = useState(false);
  const [starCount, setStarCount] = useState(() => loadStarIds().length);
  const [soundMuted, setSoundMuted] = useState<boolean>(loadSoundMuted);
  const [discovery, setDiscovery] = useState(() => todaysDiscovery());
  const [backHint, setBackHint] = useState(false);
  const backHintTimer = useRef<number | null>(null);
  const [badgeQueue, setBadgeQueue] = useState<BadgeId[]>([]);
  const badgeCheckRef = useRef(0);
  const announcedBadgesRef = useRef<Set<string>>(new Set());

  // Check local progress for uncelebrated earned badges without blocking the
  // current screen or syncing badge dates yet. A newer check cancels an older
  // in-flight one.
  const refreshBadges = useCallback(() => {
    if (!preferences.setupComplete) return;
    const ticket = badgeCheckRef.current + 1;
    badgeCheckRef.current = ticket;
    void findUncelebratedBadges()
      .then((pending) => {
        if (ticket !== badgeCheckRef.current) return;
        if (pending.length === 0) return;
        setBadgeQueue((current) => {
          const have = new Set(current);
          const next = [...current];
          for (const badge of pending) {
            if (have.has(badge.id)) continue;
            have.add(badge.id);
            next.push(badge.id);
          }
          return next.length === current.length ? current : next;
        });
      })
      .catch(() => {
        // Badges are a calm extra; a storage hiccup never interrupts Explore.
      });
  }, [preferences.setupComplete]);

  const dismissBadge = useCallback((id: BadgeId) => {
    recordBadgeEarnedDates([id]);
    setBadgeQueue((current) => {
      if (current[0] !== id) return current.filter((item) => item !== id);
      return current.slice(1);
    });
  }, []);

  const closeParents = useCallback(() => setParentsOpen(false), []);
  const syncStarCount = useCallback(() => {
    setStarCount(loadStarIds().length);
  }, []);
  const closeTrophies = useCallback(() => {
    setTrophiesOpen(false);
    refreshBadges();
  }, [refreshBadges]);
  const handleShelfReading = useCallback(
    (open: boolean) => {
      setShelfReading(open);
      if (!open) {
        setStarCount(loadStarIds().length);
        refreshBadges();
      }
    },
    [refreshBadges],
  );
  const readingTime = useReadingTime(shelfReading);
  const {
    overLimit: readingOverLimit,
    forceTimeUp,
    dismissTimeUp,
    resetReadingTime,
  } = readingTime;

  // One obvious sound switch for the whole app, remembered on device.
  const toggleSound = useCallback(() => {
    const next = !soundMuted;
    saveSoundMuted(next);
    applySoundMuted(next);
    setSoundMuted(next);
    // Turning sound back on plays a small confirmation tap.
    if (!next) playSound('tap');
    void hapticTap();
  }, [soundMuted]);

  const changeTab = useCallback((next: TabId) => {
    // Tabs still on placeholder copy stay shut, so a kid never opens an
    // empty room. They appear once their tab flag flips (T7/T8/T9).
    if (!isTabReady(next)) return;
    playSound('tap');
    void hapticTap();
    // A tab tap closes an open story through the overlay history first, so a
    // hidden story never reopens on Back (T-FIX20).
    setStoryCloseRequest((request) => request + 1);
    setActiveTab(next);
    setStarCount(loadStarIds().length);
    refreshBadges();
  }, [refreshBadges]);

  const openDiscovery = useCallback(() => {
    if (readingOverLimit) {
      forceTimeUp();
      return;
    }
    playSound('discovery-twinkle');
    void hapticTap();
    setDiscoveryRequest(discovery.id);
  }, [discovery.id, readingOverLimit, forceTimeUp]);

  const clearDiscoveryRequest = useCallback(() => {
    setDiscoveryRequest(null);
  }, []);

  const openParents = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setParentsOpen(true);
  }, []);

  const openTrophies = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setStarCount(loadStarIds().length);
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

  // Look for badges already earned on this device when Kid Mode first opens.
  useEffect(() => {
    if (!preferences.setupComplete) return;
    refreshBadges();
  }, [preferences.setupComplete, refreshBadges]);

  // T-FIX26b: saving in the Field Notebook still checks badges on the spot,
  // but the fixed card waits until the kid leaves the Notebook tab so it never
  // covers the drawing tools. Explore and My Trophies show it as before.
  const currentBadgeId =
    preferences.setupComplete && (activeTab !== 'notebook' || trophiesOpen)
      ? badgeQueue[0]
      : undefined;

  // Show each badge card once and play the milestone earcon on its first
  // appearance. Marking it in `wonderbook.badges.v1` prevents repeats.
  useEffect(() => {
    if (!currentBadgeId) return;
    if (announcedBadgesRef.current.has(currentBadgeId)) return;
    announcedBadgesRef.current.add(currentBadgeId);
    markBadgesCelebrated([currentBadgeId]);
    playSound('celebration', { force: true });
  }, [currentBadgeId]);

  // An app left open past local midnight refreshes Today's Discovery as soon
  // as the kid comes back to the screen.
  useEffect(() => {
    const refreshDiscovery = () => {
      if (document.visibilityState === 'hidden') return;
      setDiscovery((current) => {
        const next = todaysDiscovery();
        return next.id === current.id ? current : next;
      });
    };
    document.addEventListener('visibilitychange', refreshDiscovery);
    window.addEventListener('focus', refreshDiscovery);
    return () => {
      document.removeEventListener('visibilitychange', refreshDiscovery);
      window.removeEventListener('focus', refreshDiscovery);
    };
  }, []);

  const completeSetup = useCallback(
    (readingLevel: ReadingLevel, textSize: TextSize, soundMuted: boolean) => {
      const next: Preferences = {
        ...preferences,
        readingLevel,
        textSize,
        setupComplete: true,
      };
      savePreferences(next);
      setPreferences(next);
      // The sound choice lives under `wonderbook.sound.v1`, same as the header
      // mute switch, so setting it here starts Kid Mode in the same state.
      saveSoundMuted(soundMuted);
      applySoundMuted(soundMuted);
      setSoundMuted(soundMuted);
    },
    [preferences],
  );

  // Grown-ups' edits from Parents' Corner (reading level + text size) persist
  // immediately so the next cold start keeps the same choices.
  const updatePreferences = useCallback(
    (patch: PreferencePatch) => {
      const next: Preferences = { ...preferences, ...patch };
      savePreferences(next);
      setPreferences(next);
    },
    [preferences],
  );

  // Local data reset clears storage in Parents' Corner; mirror that in memory
  // so the app returns to first-launch setup without keeping stale preferences.
  const resetLocalData = useCallback(() => {
    setDiscoveryRequest(null);
    setShelfReading(false);
    setTrophiesOpen(false);
    setStarCount(0);
    setActiveTab('explore');
    setSoundMuted(false);
    badgeCheckRef.current += 1;
    setBadgeQueue([]);
    announcedBadgesRef.current.clear();
    setPreferences({ ...DEFAULT_PREFERENCES });
    setParentsOpen(false);
    resetReadingTime();
  }, [resetReadingTime]);

  // Keep <html data-text-size> in sync with the grown-up's saved choice.
  useEffect(() => {
    applyTextSize(preferences.textSize);
  }, [preferences.textSize]);

  // Same for the global mute switch: <html data-sound="on|off">.
  useEffect(() => {
    applySoundMuted(soundMuted);
  }, [soundMuted]);

  if (!preferences.setupComplete) {
    return (
      <ParentSetup
        initialReadingLevel={preferences.readingLevel}
        initialTextSize={preferences.textSize}
        initialSoundMuted={soundMuted}
        onComplete={completeSetup}
      />
    );
  }

  const tabId: TabId = isTabReady(activeTab) ? activeTab : 'explore';
  const tab = copy.tabs[tabId];

  return (
    <div className="app-shell" data-storage-mode={storageMode()}>
      <a className="skip-link" href="#main">
        {copy.app.skipToContent}
      </a>

      <header className="topbar">
        <div className="wordmark">
          <span
            className="wordmark__mark wb-medallion wb-medallion--brass"
            aria-hidden="true"
          >
            <BookOpen weight="duotone" focusable="false" />
          </span>
          <span className="wordmark__text">
            <span className="wordmark__name">{copy.app.name}</span>
          </span>
        </div>

        <div className="topbar__actions">
          <button
            type="button"
            className="trophies-trigger wb-btn"
            data-trophies-trigger
            data-star-count={starCount}
            aria-haspopup="dialog"
            aria-label={trophiesLabel(starCount)}
            onClick={openTrophies}
          >
            <Star weight="fill" aria-hidden="true" focusable="false" />
            {starCount > 0 && (
              <span className="trophies-trigger__count" aria-hidden="true">
                {starCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className="sound-toggle wb-btn wb-btn--ghost"
            data-sound-toggle
            data-sound-state={soundMuted ? 'muted' : 'on'}
            aria-pressed={!soundMuted}
            aria-label={copy.sound.label}
            onClick={toggleSound}
          >
            {soundMuted ? (
              <SpeakerSlash weight="duotone" aria-hidden="true" focusable="false" />
            ) : (
              <SpeakerHigh weight="duotone" aria-hidden="true" focusable="false" />
            )}
          </button>

          <button
            type="button"
            className="parents-trigger wb-btn wb-btn--ghost"
            data-parents-trigger
            aria-haspopup="dialog"
            aria-label={copy.parents.open}
            onClick={openParents}
          >
            <LockKey weight="duotone" aria-hidden="true" focusable="false" />
          </button>
        </div>
      </header>

      <main id="main" className="content" tabIndex={-1}>
        {currentBadgeId && (
          <BadgeCelebration
            key={currentBadgeId}
            badgeId={currentBadgeId}
            onDismiss={() => dismissBadge(currentBadgeId)}
          />
        )}
        <section
          className="panel"
          data-tab={tabId}
          aria-labelledby={`tab-title-${tabId}`}
        >
          {/* Explore leads with the discovery banner and Notebook fills the
              screen, so one screen-reader-only h1 keeps the page heading. */}
          {(tabId === 'explore' || tabId === 'notebook') && (
            <h1 className="sr-only" id={`tab-title-${tabId}`}>
              {tab.title}
            </h1>
          )}

          {tabId === 'explore' && (
            <section
              className="hero-card"
              data-discovery-hero
              aria-labelledby="discovery-title"
            >
              <img
                className="hero-card__photo wb-hero-frame"
                src={discovery.photoSrc}
                alt={discovery.photoAlt}
                width="800"
                height="800"
                loading="eager"
                decoding="async"
              />
              <div c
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
  "setup": {
    "eyebrow": "Grown-ups' setup",
    "title": "Welcome to WonderBook",
    "subtitle": "Choose a starting reading level, text size and sound. You can change them any time in Parents' Corner.",
    "levelsLabel": "Reading level",
    "textSizeLabel": "Text size",
    "soundLabel": "Sound effects",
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
      "blurb": "Pick a shelf. Read real stories about animals, space and history.",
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
      "blurb": "Hear wild animal calls. Then guess who made them.",
      "chips": ["Animal calls", "Guess it", "Fun facts"],
      "card": {
        "badge": "New sounds coming",
        "note": "More animal sounds and a guessing game are on the way."
      }
    },
    "top10": {
      "label": "Top 10",
      "shortLabel": "Top 10",
      "title": "Top 10",
      "kicker": "Big Records",
      "blurb": "The fastest, biggest and strangest things in the world.",
      "chips": ["Fastest", "Biggest", "Deepest"],
      "card": {
        "badge": "New records coming",
        "note": "Big lists with real photos are on the way."
      }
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
  "explore": {
    "searchLabel": "Search stories",
    "searchPlaceholder": "Find a story",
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
        "moreShelf": "More {shelf}"
      }
    },
    "favoritesEmpty": "Tap a heart to save a story here.",
    "noResults": "Nothing found. Try one of these:",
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
    "factCardButton": "Make a fact card",
    "factCardTitle": "Make a fact card",
    "factCardIntro": "Pick a fact or write your own.",
    "factCardPickFact": "Pick a fun fact",
    "factCardOwnFact": "Or write your own",
    "factCardCharsLeft": "{count} left",
    "factCardPhotoLabel": "Story photo",
    "factCardUsePhoto": "Use the story photo",
    "factCardSave": "Save card",
    "factCardCancel": "Back",
    "factCardSaved": "Card saved. Find it in My saves.",
    "tryScholar": "Read the longer story",
    "keepExploring": "Keep exploring",
    "readerClose": "Back to stories",
    "readerBack": "Back",
    "openPhoto": "Zoom photo: {title}",
    "photoZoomToggle": "Zoom photo",
    "photoZoomHint": "Tap twice or pinch to zoom.",
    "photoCredit": "Photo: {author} ({license})",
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
    "quizTryAgain": "Try again",
    "quizEarned": "You earned a star!",
    "quizSaved": "Star earned!",
    "categories": {
      "animals": "Animals",
      "space": "Space",
      "history": "History"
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
      "animals-expert": {
        "title": "Animal Expert",
        "hint": "Read every animal story",
        "praise": "You read every animal story!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "space-expert": {
        "title": "Space Expert",
        "hint": "Read every space story",
        "praise": "You read every space story!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "history-expert": {
        "title": "History Expert",
        "hint": "Read every history story",
        "praise": "You read every history story!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "dinosaurs-expert": {
        "title": "Dinosaur Expert",
        "hint": "Read every dinosaur story",
        "praise": "You read every dinosaur story!",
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
        "unitOne": "longer story",
        "unitMany": "longer stories"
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
    "open": "My Trophies, {count} quiz stars",
    "openOne": "My Trophies, 1 quiz star",
    "openEmpty": "My Trophies, no quiz stars yet",
    "title": "My Trophies",
    "allAboutMe": "All about me",
    "back": "Back",
    "loading": "Loading your trophies...",
    "loadFailed": "Could not load your trophies. Try again.",
    "statsLabel": "Your numbers",
    "stats": {
      "stories": "Stories read",
      "stars": "Quiz stars",
      "days": "Days explored"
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
    "starChart": {
      "title": "Star chart",
      "intro": "Finish a quiz to light a star.",
      "skyLabel": "{shelf} constellation, {lit} of {total} stars lit",
      "skySoonLabel": "{shelf} constellation, more stories soon",
      "count": "{lit} of {total} stars",
      "soon": "More stories soon.",
      "wonderStar": "Wonder Star",
      "wonderLocked": "Light all {total} stars to get the Wonder Star.",
      "wonderUnlocked": "You lit all {total} stars! You got the Wonder Star!"
    }
  },
  "daysOld": {
    "open": "Days Old",
    "title": "How Many Days Old Am I?",
    "subtitle": "Pick your birthday.",
    "result": "You are {days} days old!",
    "resultOne": "You are 1 day old!",
    "pickerLabel": "Pick your birthday",
    "month": "Month",
    "day": "Day",
    "year": "Year",
    "monthBefore": "Month before",
    "monthAfter": "Month after",
    "dayBefore": "Day before",
    "dayAfter": "Day after",
    "yearBefore": "Year before",
    "yearAfter": "Year after",
    "months": [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December"
    ],
    "nextBirthday": "Next birthday in {days} days",
    "nextBirthdayOne": "Next birthday in 1 day",
    "birthdayToday": "Happy birthday today!",
    "future": "That day has not come yet.",
    "factLabel": "Fact for your birthday",
    "close": "Back"
  },
  "notebook": {
    "canvasLabel": "Drawing page",
    "emptyHint": "Draw with your finger",
    "toolsLabel": "Drawing tools",
    "colorsLabel": "Pick a color",
    "brushesLabel": "Pick a brush",
    "brushSketch": "Pencil",
    "brushThin": "Thin brush",
    "brushMedium": "Medium brush",
    "brushThick": "Thick brush",
    "eraser": "Eraser",
    "fillBucket": "Fill bucket",
    "paperLabel": "Paper color",
    "paperCream": "Cream",
    "paperSand": "Sand",
    "paperSky": "Sky",
    "paperMint": "Mint",
    "undo": "Undo",
    "newPage": "New page",
    "savedToSaves": "Saved to My saves",
    "savedOpen": "Open",
    "factCard": "Fact card",
    "cardTitle": "Make a fact card",
    "cardPictureLabel": "Card picture",
    "cardPictureAlt": "My drawing",
    "cardStoryPhotoAlt": "Story photo",
    "cardUseDrawing": "Use my drawing",
    "cardNameLabel": "Name",
    "cardNamePlaceholder": "Snow leopard",
    "cardSpeed": "Speed",
    "cardSize": "Size",
    "cardStatLevel": "{stat} level {level}",
    "cardHabitatLabel": "Home",
    "cardHabitatPlaceholder": "High mountains",
    "cardFactLabel": "Fun fact",
    "cardFactPlaceholder": "It can leap far across the rocks.",
    "cardSave": "Save card",
    "cardCancel": "Keep drawing",
    "cardSaved": "Card saved.",
    "cardSaveFailed": "Could not save this card. Try again.",
    "cardDeleteFailed": "Could not delete this card. Try again.",
    "entries": "My saves",
    "entriesTitle": "My saves",
    "entriesEmpty": "Nothing here yet. Draw something!",
    "entriesLoading": "Loading...",
    "entriesLoadFailed": "Could not open saved drawings. Try again.",
    "entriesBack": "Back",
    "stamps": "Stamps",
    "stampsTitle": "My stamps",
    "stampsBack": "Back",
    "stampsCount": "{earned} of {total} stamps",
    "stampsHint": "Read a story to get its stamp.",
    "stampsLocked": "Read the story to get this stamp.",
    "stampsAlt": "{title} stamp",
    "stampsGridLabel": "My stamps",
    "drawingTitle": "Drawing",
    "drawingAlt": "Saved drawing",
    "drawingOpen": "Open drawing from {date}",
    "drawingViewerTitle": "My drawing",
    "drawingViewerDate": "Made {date}",
    "keepDrawing": "Keep drawing",
    "deleteDrawing": "Delete",
    "deleteDrawingConfirm": "Tap again to delete",
    "drawingDeleteFailed": "Could not delete this drawing. Try again.",
    "cardStatValue": "{stat}: {value} out of 5",
    "deleteCard": "Delete",
    "deleteCardConfirm": "Tap again to delete",
    "deleteCardLabel": "Delete {title}",
    "deleteCardConfirmLabel": "Tap again to delete {title}",
    "saved": "Saved",
    "saving": "Saving...",
    "saveFailed": "Could not save this page.",
    "colors": {
      "charcoal": "Charcoal",
      "red": "Red",
      "blue": "Blue",
      "green": "Green",
      "orange": "Orange",
      "purple": "Purple"
    }
  },
  "discovery": {
    "eyebrow": "Today's Discovery",
    "cta": "Read story",
    "storyTitle": "Our Blue Marble"
  },
  "timeUp": {
    "eyebrow": "Reading time",
    "title": "Great reading today!",
    "body": "You read for {minutes} minutes. See you tomorrow!",
    "winsBothOne": "Today you read 1 story and earned 1 star.",
    "winsBothManyStars": "Today you read 1 story and ea
... [truncated]
```
