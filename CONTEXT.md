# WonderBook — Architecture & Context (< 120 lines)

## Product Lock
- **Target:** Ages 6–12 (post-preschool gap). Museum / NatGeo Kids Field Guide aesthetic (`#FFFDF7` parchment default).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs:** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + low-contrast `Parents' Corner` lock.
- **Monetization:** Generous Free Starter + one-time Offline Expansion Packs + All-Access Lifetime Pass (Google Play Billing). Shown once during Parent Setup; zero padlocks in Kid Mode.

## Tech Stack
- **Frontend:** Vite + React + TypeScript (`src/i18n/en.json` for all UI copy).
- **Android Native:** Capacitor + `@capacitor-community/sqlite` (IndexedDB web fallback) + `@capacitor-community/text-to-speech`.
- **Testing:** Playwright dual-viewport (`phone` `390x844`, `tablet` `1024x768`). Tier-1 `e2e/smoke.spec.ts` runs every push; full regression + Android APK runs every 5th push.

## Key Architectural Decisions
- **Real Media Only:** Real Wikimedia Commons photos (`.webp`) and real wildlife audio (`.ogg`); zero AI-generated visuals.
- **No Press-and-Hold Gates:** Parents' Corner uses Birth-Year / Math verification.
- **Zero Accounts / Zero PII:** Local sibling profiles only; schema migrations must preserve stars, avatars, and drawings.

## Known Roadblocks & Gotchas
- *(Add concise bullets here as discovered; prune resolved items.)*
