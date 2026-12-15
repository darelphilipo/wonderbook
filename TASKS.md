# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress
*(none)*

## Queue
- [ ] **T-FIX1:** Harden `src/components/ParentsGate.tsx` math gate from single-digit addition to two-digit × single-digit multiplication (e.g., `12–19 × 3–8`) so ages 6–12 cannot casually bypass it, and upgrade `src/hooks/useOverlayHistory.ts` to a module-level overlay ID stack so nested overlays (e.g., ArticleReader -> Photo Lightbox) step back one level at a time instead of closing both. Add a nested-overlay `page.goBack()` E2E test.
- [ ] **T-FIX2:** Refactor `src/styles/app.css` (currently ~1,468 lines) into clean feature stylesheets (`shell.css`, `setup.css`, `explore.css`, `parents.css`) imported in `main.tsx`, and split detailed feature tests out of `e2e/smoke.spec.ts` into `e2e/explore.spec.ts` and `e2e/parents.spec.ts` so `e2e/smoke.spec.ts` stays a fast (< 15s) 6–8 test critical-path smoke check.
- [ ] **T4:** Build offline local storage layer (`@capacitor-community/sqlite` with IndexedDB fallback on web) supporting FTS5 article search, single bulk-transaction seeding (preventing cold-start ANRs on low-end phones), schema-safe migrations (never wiping stars/drawings), Starter seed data (25+ rich sample articles across Animals, Science & Space, World History), and local profile/stars tables.
- [ ] **T5b-2 [research]:** Add the tap/pinch photo zoom lightbox to the Explore reader (Back-aware, 56px close target); needs the real `.webp` plates from T14a.
- [ ] **T5b-3 [research]:** Add opt-in Android TTS Read Aloud (`0.85x / 1.0x`) via a Capacitor speech plugin with graceful fallback when offline voice data is unavailable — **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`.
- [ ] **T14a:** Create `scripts/build-starter-pack.mjs` to fetch 60 curated Starter articles (4 × 15) from Wikimedia REST + Action API (with NASA Public Domain & Smithsonian Open Access CC0 photo fallbacks), simplify into Explorer/Scholar tiers, WebP-compress real photos (`max 800px`, `q=78`, EXIF stripped), enforce a **strict commercial-safe license allowlist** (`CC0`, `Public Domain`, `CC BY`, `CC BY-SA` — hard-reject `NC`/`ND`), run a kid-safety text filter, and output `public/packs/starter/` with attribution metadata, and wire the 4th MVP category (`dinosaurs` — Dinosaurs & Prehistoric, teal medallion `#0F766E -> #14B8A6`) into `EXPLORE_CATEGORIES`, `ExploreShelf.tsx`, and `src/i18n/en.json`, and render each article's real `.webp` hero photo on every Explore card and at the top of `ArticleReader`.
- [ ] **T11 [research]:** Build **Parents' Corner** (Birth-Year / Math Gate — never press-and-hold): **Daily Reading Log** per profile by date, **15/30/45m Screen-Time Timer** (gentle Time's Up lock), **"Read Myself Only"** toggle (hides Read Aloud), Profile Manager, **in-app Privacy Policy link** (`/privacy.html`), **non-clickable / parent-gated CC BY-SA 4.0 Attribution**, and **Reset Local Data** control.
- [ ] **T7 [research]:** Build **Wild Sound Lab** tab: exotic/extreme wildlife soundboard (Blue Whale, Orca, Tiger, Cheetah, Howler Monkey, Cicada, Kookaburra, Owl — no toddler farm animals), real photo + acoustic fact, TTS animal name before call, animated soundwave ring, and timed **Guess the Sound** challenge (verify `.ogg` Opus playback in WebView).
- [ ] **T12 [research]:** Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T6 [research]:** Add optional 3-question **Quick Quiz** at the bottom of articles (no mic tests, no punishing resets) + **Explorer Stars & Avatar Gear Customizer** (unlockable explorer/scientist SVG gear styled with `DESIGN_SYSTEM.md` medallions using CC0 PhyloPic / CC BY 3.0 Game-icons.net motifs credited in Parents' Corner: space helmet, diving mask, fossil badge, compass).
- [ ] **T8 [research]:** Build **Top 10** Record-Breakers tab: 5 curated lists (*Fastest*, *Biggest*, *Deepest*, *Hottest*, *Strangest*) where every ranked card opens its full offline article (vertical stack on Phone, horizontal Hall-of-Fame carousel on Tablet).
- [ ] **T9 [research]:** Build **Field Notebook (Card Maker)** tab: HTML5 drawing canvas (`touch-action: none`, 16px safe edge padding, 56px+ color circles, brush sizes, fill bucket, eraser, 10-step Undo, 2-step Clear confirm) + collectible Fact Card fields (Title, Speed/Size stat bars, Habitat, Fun Facts) saved to *"My Entries"* in Explore.
- [ ] **T10:** Add **Local Sibling Profiles** (kid-switchable on home; Add/Edit/Delete locked in Parents' Corner) + 4 selectable Evergreen Themes (**Storybook**, **Jungle**, **Space**, **Ocean**).
- [ ] **T13:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode) + expanded Wikipedia CC BY-SA 4.0 & media attribution modal.
- [ ] **T14b:** Scale content pipeline (`scripts/build-expansion-packs.mjs`) to bundle 300–500 Explorer/Scholar articles across Starter + paid bundled Expansion Packs while keeping total `.aab` size safely under Play Store's 200 MB base limit.

## Done
- [x] **T-FIX0d:** Parents' Corner lists all 12 bundled photo credits (title, author, license) as plain non-clickable text; dual-viewport smoke (32 pass, 54.6s) asserts credits and Back.
- [x] **T-FIX0e:** *The Honeybee Dance* now sits on the `animals` shelf with its animal badge/medallion; dual-viewport smoke (30 pass, 41.6s) checks it is filtered out of Space and shown in Animals.
- [x] **T-FIX0c:** Every Explore card and the reader now open on a bundled real Wikimedia photo plate (12 CC0/PD/CC BY/CC BY-SA WebPs + `attribution.json`); dual-viewport smoke 30 pass (~46s), Back asserted.
- [x] **T-UX1:** Story reader drops the per-story Explorer/Scholar row and follows the grown-up's global level, keeping only `A−/A+`; dual-viewport E2E (30 pass, 41.6s) asserts the tier and Back.
- [x] **T2:** 56px one-tap Mute switch (persisted, `<html data-sound>`), native-only `@capacitor/haptics@8.0.2` taps, and a root double-tap-to-exit Back guard with a kid-simple hint; E2E 30 pass, 39.3s.
- [x] **T1b-3:** Installed `@capacitor-community/sqlite@8.1.1` (sqlcipher-android 4.17.0) + native-only lazy `src/storage/sqliteBridge.ts`; `cap sync` registers it, `verify:android` 5/5 pass, web stays a no-op.
- [x] **T-FIX0b:** Kid Mode copy rewritten in the simplest school-kid words ("All" shelf label, shorter blurb/chip text), all 6 em dashes gone from `src/i18n/en.json` + `src/content/explore.ts`, shelf label ellipsis guard, and a dual-viewport smoke test asserting em-dash-free copy plus a non-clipping "All" tile.
- [x] **T-FIX0a:** Dialogs (Discovery, ArticleReader, ParentsGate) now focus the panel with `scrollTop = 0` instead of the bottom close button and carry safe-area top/bottom padding; dual-viewport E2E asserts the panel is focused and `scrollTop === 0` (26 pass, 46.2s).
- [x] **T5b-1:** Explore reader now switches real Explorer/Scholar story text and steps `A−/A+` type locally (56px targets, parent level change resets override); dual-viewport E2E (24 pass, 26.4s, Back asserted).
- [x] **T5a:** Explore shelf ships search, 3 jewel subject tiles, 12 bundled Starter stories, local Favorites and a Back-aware reader; dual-viewport E2E (22 pass, 36.6s).
- [x] **T3b-2:** Parents' Corner now re-edits reading level + text size behind the math gate (instant apply, persisted); Kid Mode stays padlock/CTA-free; dual-viewport E2E incl. `page.goBack()` (20 pass, 22.9s).
- [x] **T3b-1:** Parent Setup adds a Regular / Large / Extra large text-size choice that live-previews and scales Kid Mode app-wide via `<html data-text-size>`; dual-viewport E2E (18 pass, 19.4s).
- [x] **T3a:** First-launch Parent Setup picks Explorer/Scholar, saves locally, and hands to Kid Mode with zero purchase prompts; dual-viewport E2E (18 pass).
- [x] **T1b-4:** `npm run verify:android` statically guards SDK 36, `AD_ID` removal, 16 KB `useLegacyPackaging = false`, AGP >= 8.5.1 and sqlite >= 7.0.1.
- [x] **T2b:** Applied DESIGN_SYSTEM tokens + walnut/brass bar, Phosphor medallions, tactile buttons, Today's Discovery hero + Back-aware story; removed Kid Mode marketing copy.
- [x] **T1b-2:** Hardened Android baseline: SDK 36 confirmed, `useLegacyPackaging = false` + `-PversionCode` support in `build.gradle`, and manifest strips `AD_ID` via `tools:node="remove"` while keeping `INTERNET`.
- [x] **T1b-1:** Capacitor Android shell committed (`capacitor.config.ts`, `android/`, `android:sync`); uses Capacitor 8.4.0 so CI's Node 22 works — its template already ships SDK 36 + AGP 8.13.0.
- [x] **T1a:** Vite/React/TS web shell — i18n copy, self-hosted Atkinson font, parchment 4-tab phone+tablet layout, Back-aware Parents' gate, dual-viewport smoke (10 pass).

---

## Manual Play Console Checklist (Owner Only — Do Not Pick in Autopilot)
- [ ] **P0a:** Create Play Console app listing (Target Audience: Ages 6–8 & 9–12), reserve package ID, enroll in Play App Signing, and configure release keystore secrets in GitHub (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
- [ ] **P0b:** Complete Play Console Payments Profile + India RBI **BillDesk KYC verification** so international IAPs are enabled.
- [ ] **P0c:** Link live Privacy Policy (`https://darelphilipo.github.io/wonderbook/privacy.html`) in Play Console Store Listing & Data Safety form (declare zero data collected/shared).
- [ ] **P1 (Right after T5 + T14a + T11):** Trigger `build-aab.yml`, upload first signed `.aab` to **Closed Testing**, and onboard **15–16 Android testers** (staying above the 12-tester floor for 14 consecutive days) while `T7` & `T12` are built.
- [ ] **P2 (After T12):** Create real one-time IAP SKUs in Play Console and test purchase + restore on a real Android device via **Internal Testing** with License Testers.
