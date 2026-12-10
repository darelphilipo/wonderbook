# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress
*(none)*

## Queue
- [ ] **T1:** Scaffold Vite + React + TypeScript + Capacitor Android shell, `src/i18n/en.json`, `Atkinson Hyperlegible` font, warm parchment Storybook theme (`#FFFDF7`), 4-tab responsive layout (Phone `390x844` bottom nav + Tablet `1024x768` left rail), and Playwright dual-viewport config.
- [ ] **T2:** Implement `useOverlayHistory` Android Back handler, optional double-tap-to-exit guard, global 1-tap Mute button, and fast Tier-1 `e2e/smoke.spec.ts` (< 45s).
- [ ] **T3 [research]:** Build 1-Time Parent Setup onboarding (default reading level, font size, transparent Free Starter vs. Expansion Packs / Lifetime Pass comparison card, *"Start Free"* & *"Hand to Kid"* CTA) ensuring Kid Mode stays 100% padlock-free.
- [ ] **T4:** Build offline local storage layer (`@capacitor-community/sqlite` with IndexedDB fallback on web) supporting FTS5 article search, schema-safe migrations (never wiping stars/drawings), Starter seed data (25+ rich sample articles across Animals, Science & Space, World History), and local profile/stars tables.
- [ ] **T5 [research]:** Build **Explore** tab: visual category grid, visible Search bar, Favorites shelf, and Article Reader with **Explorer (6–8)** / **Scholar (9–12)** reading toggle, `A- / A+` font controls, tap/pinch photo zoom lightbox, and opt-in Android TTS Read Aloud (`0.85x / 1.0x`).
- [ ] **T6 [research]:** Add optional 3-question **Quick Quiz** at the bottom of articles (no mic tests, no punishing resets) + **Explorer Stars & Avatar Gear Customizer** (unlockable explorer/scientist SVG gear: space helmet, diving mask, fossil badge, compass).
- [ ] **T7 [research]:** Build **Wild Sound Lab** tab: exotic/extreme wildlife soundboard (Blue Whale, Orca, Tiger, Cheetah, Howler Monkey, Cicada, Kookaburra, Owl — no toddler farm animals), real photo + acoustic fact, TTS animal name before call, animated soundwave ring, and timed **Guess the Sound** challenge.
- [ ] **T8 [research]:** Build **Top 10** Record-Breakers tab: 5 curated lists (*Fastest*, *Biggest*, *Deepest*, *Hottest*, *Strangest*) where every ranked card opens its full offline article (vertical stack on Phone, horizontal Hall-of-Fame carousel on Tablet).
- [ ] **T9 [research]:** Build **Field Notebook (Card Maker)** tab: HTML5 drawing canvas (`touch-action: none`, 16px safe edge padding, 48px+ color circles, brush sizes, fill bucket, eraser, 10-step Undo, 2-step Clear confirm) + collectible Fact Card fields (Title, Speed/Size stat bars, Habitat, Fun Facts) saved to *"My Entries"* in Explore.
- [ ] **T10:** Add **Local Sibling Profiles** (kid-switchable on home; Add/Edit/Delete locked in Parents' Corner) + 4 selectable Evergreen Themes (**Storybook**, **Jungle**, **Space**, **Ocean**).
- [ ] **T11 [research]:** Build **Parents' Corner** (Birth-Year / Math Gate — never press-and-hold): **Daily Reading Log** per profile by date, **15/30/45m Screen-Time Timer** (gentle Time's Up lock), **"Read Myself Only"** toggle (hides Read Aloud), and Profile Manager.
- [ ] **T12 [research]:** Build **Offline Expansion Pack Store** inside Parents' Corner: Google Play Billing integration shell, pack cards with exact article counts & MB size, pre-download free device space check, atomic checksum unpack, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T13:** Wire native Google Play In-App Review prompt (triggered gently after 2nd saved Field Notebook card or 1st completed Top-10 list) + Wikipedia CC BY-SA 4.0 & media attribution modal in Parents' Corner.
- [ ] **T14:** Create `scripts/build-starter-pack.mjs` content pipeline to fetch, clean, simplify (Explorer/Scholar), WebP-compress real Wikimedia Commons photos, and bundle 300–500 Simple English Wikipedia articles into SQLite Starter & Expansion packs.

## Done
*(completed tasks will be logged here as 1-line summaries)*
