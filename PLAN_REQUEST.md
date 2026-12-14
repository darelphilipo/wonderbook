# PLAN REQUEST — T1b

> **Why Autopilot Paused:** T1b adds a Capacitor Android native shell + @capacitor-community/sqlite native plugin + 2026 SDK baseline across >5 files (Complexity Gate: native plugin + multi-file).
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context (< 120 lines)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families Policy). Museum / NatGeo Kids Field Guide aesthetic (`#FFFDF7` parchment default).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs:** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + low-contrast `Parents' Corner` lock.
- **Monetization:** Generous Free Starter + one-time Offline Expansion Packs + All-Access Lifetime Pass **bundled inside `.aab`** and unlocked locally via Google Play Billing Library `>= 8.0` (100% offline, zero CDN/server). Every purchase/restore/review/external link stays behind the Math/Birth-Year Parent Gate.

## Tech Stack & 2026 Android Baseline
- **Frontend:** Vite + React + TypeScript (`src/i18n/en.json` for all UI copy; `public/privacy.html` hosted on GitHub Pages).
- **Android Native:** Capacitor (`targetSdk 36`, `compileSdk 36`, AGP `>= 8.5.1`, NDK `>= r28`) + `@capacitor-community/sqlite >= 7.0.1` (16 KB ELF aligned; IndexedDB web fallback) + `@capacitor-community/text-to-speech` + `@capacitor/haptics`.
- **Manifest Compliance:** Explicitly strip `com.google.android.gms.permission.AD_ID` via `tools:node="remove"`; verified automatically in `build-aab.yml`.
- **Testing:** Playwright dual-viewport (`phone` `390x844`, `tablet` `1024x768`). Tier-1 `e2e/smoke.spec.ts` runs every push; full regression + debug APK runs every 5th push; signed `.aab` builds via `build-aab.yml`.

## Key Architectural Decisions
- **Real Media Only (Commercial-Safe):** Wikimedia Commons photos (`.webp`) and wildlife audio (`.ogg`) strictly filtered to `CC0` / `Public Domain` / `CC BY` / `CC BY-SA` (zero `NC`/`ND`, zero AI media).
- **No Press-and-Hold Gates:** Parents' Corner uses Birth-Year / Math verification.
- **Zero Accounts / Zero PII:** Local sibling profiles only; schema migrations must preserve stars, avatars, and drawings; Parents' Corner includes a Local Data Reset button.

- **Shell (T1a):** React 19 + Vite 7 with relative `base: './'` (one bundle for GitHub Pages + Capacitor WebView); `Atkinson Hyperlegible` is bundled via `@fontsource` (zero font CDN). `useOverlayHistory` pushes one history entry per overlay so Android/Browser Back closes it; React StrictMode stays off because dev double-mount would duplicate overlay entries.

## Known Roadblocks & Gotchas
- **Closed Testing Gate:** Personal Play Console accounts need 12+ active testers opted in for 14 consecutive days before Production/Open Testing—upload first signed `.aab` right after `T5 + T14a + T11`.
- **Billing Testing:** Play Billing `>= 8.0` cannot be verified in debug builds or emulators—test via signed `.aab` on Play Console Internal Testing with License Testers.
- **Offline TTS & Audio:** Handle missing offline Android TTS voice packs gracefully and verify `.ogg` Opus playback on real Android WebView.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress
*(none)*

## Queue
- [ ] **T1b [plan]:** Capacitor Android shell + **2026 baseline** (`targetSdkVersion = 36`, `compileSdkVersion = 36`, AGP `>= 8.5.1`, NDK `>= r28`), `@capacitor-community/sqlite >= 7.0.1` (16 KB ELF alignment), and `tools:node="remove"` for `com.google.android.gms.permission.AD_ID` in `AndroidManifest.xml`. Hits the Complexity Gate (native plugin, > 5 files) → generate `PLAN_REQUEST.md` instead of coding.
- [ ] **T2:** Extend `useOverlayHistory` (exists in `src/hooks/useOverlayHistory.ts`) with optional double-tap-to-exit guard, global 1-tap Mute button, and `@capacitor/haptics` feedback; keep `e2e/smoke.spec.ts` < 45s.
- [ ] **T3 [research]:** Build 1-Time Parent Setup onboarding (default reading level, font size, *"Start Free"* & *"Hand to Kid"* CTA, with any Expansion Pack / Lifetime Pass CTA routed strictly behind the Birth-Year/Math Parent Gate) ensuring Kid Mode stays 100% padlock-free and Families-compliant.
- [ ] **T4:** Build offline local storage layer (`@capacitor-community/sqlite` with IndexedDB fallback on web) supporting FTS5 article search, single bulk-transaction seeding (preventing cold-start ANRs on low-end phones), schema-safe migrations (never wiping stars/drawings), Starter seed data (25+ rich sample articles across Animals, Science & Space, World History), and local profile/stars tables.
- [ ] **T5 [research]:** Build **Explore** tab: visual category grid, visible Search bar, Favorites shelf, and Article Reader with **Explorer (6–8)** / **Scholar (9–12)** reading toggle, `A- / A+` font controls, tap/pinch photo zoom lightbox, and opt-in Android TTS Read Aloud (`0.85x / 1.0x`) with graceful fallback when offline voice data is unavailable.
- [ ] **T14a:** Create `scripts/build-starter-pack.mjs` to fetch 60 curated Starter articles (4 × 15) from Wikimedia REST + Action API, simplify into Explorer/Scholar tiers, WebP-compress real photos (`max 800px`, `q=78`, EXIF stripped), enforce a **strict commercial-safe license allowlist** (`CC0`, `Public Domain`, `CC BY`, `CC BY-SA` — hard-reject `NC`/`ND`), run a kid-safety text filter, and output `public/packs/starter/` with attribution metadata.
- [ ] **T11 [research]:** Build **Parents' Corner** (Birth-Year / Math Gate — never press-and-hold): **Daily Reading Log** per profile by date, **15/30/45m Screen-Time Timer** (gentle Time's Up lock), **"Read Myself Only"** toggle (hides Read Aloud), Profile Manager, **in-app Privacy Policy link** (`/privacy.html`), **non-clickable / parent-gated CC BY-SA 4.0 Attribution**, and **Reset Local Data** control.
- [ ] **T7 [research]:** Build **Wild Sound Lab** tab: exotic/extreme wildlife soundboard (Blue Whale, Orca, Tiger, Cheetah, Howler Monkey, Cicada, Kookaburra, Owl — no toddler farm animals), real photo + acoustic fact, TTS animal name before call, animated soundwave ring, and timed **Guess the Sound** challenge (verify `.ogg` Opus playback in WebView).
- [ ] **T12 [research]:** Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T6 [research]:** Add optional 3-question **Quick Quiz** at the bottom of articles (no mic tests, no punishing resets) + **Explorer Stars & Avatar Gear Customizer** (unlockable explorer/scientist SVG gear: space helmet, diving mask, fossil badge, compass).
- [ ] **T8 [research]:** Build **Top 10** Record-Breakers tab: 5 curated lists (*Fastest*, *Biggest*, *Deepest*, *Hottest*, *Strangest*) where every ranked card opens its full offline article (vertical stack on Phone, horizontal Hall-of-Fame carousel on Tablet).
- [ ] **T9 [research]:** Build **Field Notebook (Card Maker)** tab: HTML5 drawing canvas (`touch-action: none`, 16px safe edge padding, 56px+ color circles, brush sizes, fill bucket, eraser, 10-step Undo, 2-step Clear confirm) + collectible Fact Card fields (Title, Speed/Size stat bars, Habitat, Fun Facts) saved to *"My Entries"* in Explore.
- [ ] **T10:** Add **Local Sibling Profiles** (kid-switchable on home; Add/Edit/Delete locked in Parents' Corner) + 4 selectable Evergreen Themes (**Storybook**, **Jungle**, **Space**, **Ocean**).
- [ ] **T13:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode) + expanded Wikipedia CC BY-SA 4.0 & media attribution modal.
- [ ] **T14b:** Scale content pipeline (`scripts/build-expansion-packs.mjs`) to bundle 300–500 Explorer/Scholar articles across Starter + paid bundled Expansion Packs while keeping total `.aab` size safely under Play Store's 200 MB base limit.

## Done
- [x] **T1a:** Vite/React/TS web shell — i18n copy, self-hosted Atkinson font, parchment 4-tab phone+tablet layout, Back-aware Parents' gate, dual-viewport smoke (10 pass).

---

## Manual Play Console Checklist (Owner Only — Do Not Pick in Autopilot)
- [ ] **P0a:** Create Play Console app listing (Target Audience: Ages 6–8 & 9–12), reserve package ID, enroll in Play App Signing, and configure release keystore secrets in GitHub (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
- [ ] **P0b:** Complete Play Console Payments Profile + India RBI **BillDesk KYC verification** so international IAPs are enabled.
- [ ] **P0c:** Link live Privacy Policy (`https://darelphilipo.github.io/wonderbook/privacy.html`) in Play Console Store Listing & Data Safety form (declare zero data collected/shared)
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
    "build": "tsc --noEmit && vite build",
    "typecheck": "tsc --noEmit",
    "preview": "vite preview",
    "test:e2e": "playwright test"
  },
  "dependencies": {
    "@fontsource/atkinson-hyperlegible": "5.3.1",
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@playwright/test": "1.66.0",
    "@types/node": "^22.10.0",
    "@types/react": "19.3.4",
    "@types/react-dom": "19.3.0",
    "@vitejs/plugin-react": "5.2.0",
    "typescript": "5.9.3",
    "vite": "7.3.8"
  }
}

```

## File: `vite.config.ts`
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base keeps one bundle working on GitHub Pages (/wonderbook/) and
// inside the Capacitor Android WebView (file://).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
  },
});

```

## File: `tsconfig.json`
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedSideEffectImports": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["node", "vite/client"]
  },
  "include": ["src", "e2e", "vite.config.ts", "playwright.config.ts"]
}

```

## File: `index.html`
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#FFFDF7" />
    <meta
      name="description"
      content="WonderBook is a calm, ad-free, 100% offline field guide encyclopedia for curious kids aged 6–12."
    />
    <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
    <title>WonderBook — Offline Kids Encyclopedia</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>

```

## File: `src/App.tsx`
```tsx
import { useCallback, useState } from 'react';
import { ParentsGate } from './components/ParentsGate';
import { TabBar } from './components/TabBar';
import { copy } from './i18n';
import type { TabId } from './tabs';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('explore');
  const [parentsOpen, setParentsOpen] = useState(false);
  const closeParents = useCallback(() => setParentsOpen(false), []);

  const tab = copy.tabs[activeTab];

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        {copy.app.skipToContent}
      </a>

      <header className="topbar">
        <div className="wordmark">
          <svg
            className="wordmark__mark"
            viewBox="0 0 32 32"
            aria-hidden="true"
            focusable="false"
          >
            <circle
              cx="16"
              cy="16"
              r="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path d="M21.5 10.5l-2.8 7.9-7.9 2.8 2.8-7.9z" fill="currentColor" />
          </svg>
          <span className="wordmark__text">
            <span className="wordmark__name">{copy.app.name}</span>
            <span className="wordmark__tagline">{copy.app.tagline}</span>
          </span>
        </div>

        <button
          type="button"
          className="parents-trigger"
          data-parents-trigger
          aria-haspopup="dialog"
          aria-label={copy.parents.open}
          onClick={() => setParentsOpen(true)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <rect x="5" y="10" width="14" height="10" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3" />
          </svg>
        </button>
      </header>

      <main id="main" className="content" tabIndex={-1}>
        <section
          className="panel"
          data-tab={activeTab}
          aria-labelledby={`tab-title-${activeTab}`}
        >
          <div className="panel__meta">
            <p className="panel__eyebrow">{copy.panel.eyebrow}</p>
            <p className="panel__pill">{copy.app.offlinePill}</p>
          </div>

          <h1 className="panel__title" id={`tab-title-${activeTab}`}>
            {tab.title}
          </h1>
          <p className="panel__blurb">{tab.blurb}</p>

          <ul className="panel__chips">
            {tab.chips.map((chip) => (
              <li key={chip} className="chip">
                {chip}
              </li>
            ))}
          </ul>

          <div className="panel__card">
            <p className="panel__card-badge">{copy.panel.comingSoon}</p>
            <p className="panel__card-note">{copy.panel.comingSoonNote}</p>
          </div>
        </section>
      </main>

      <TabBar activeTab={activeTab} onChange={setActiveTab} />

      {parentsOpen && <ParentsGate onClose={closeParents} />}
    </div>
  );
}

```

## File: `src/hooks/useOverlayHistory.ts`
```ts
import { useEffect, useRef } from 'react';

const OVERLAY_KEY = 'wonderbookOverlay';

/**
 * Wires an overlay into browser/Android Back navigation.
 *
 * Opening pushes one history entry tagged with a unique overlay id, so a Back
 * press (hardware or browser) fires `popstate` and closes the overlay instead
 * of leaving the app. Closing through UI removes the pushed entry so history
 * stays balanced. Every modal, lightbox or sub-view must use this hook.
 */
export function useOverlayHistory(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const entryIdRef = useRef('');

  useEffect(() => {
    if (!isOpen) return;

    const entryId = `${OVERLAY_KEY}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    entryIdRef.current = entryId;

    const { history } = window;
    history.pushState({ [OVERLAY_KEY]: entryId }, '');

    const handlePopState = () => {
      // Browser/Android Back landed on the entry we pushed: dismiss the overlay.
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      const state = history.state as Record<string, unknown> | null;
      // Closed from UI (not via Back): drop the entry we pushed.
      if (state && state[OVERLAY_KEY] === entryIdRef.current) {
        history.back();
      }
    };
  }, [isOpen]);
}

```

## File: `playwright.config.ts`
```ts
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'tablet',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1024, height: 768 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort --host 127.0.0.1`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

```

## File: `.github/workflows/build-aab.yml`
```yml
name: Build Signed Play Store AAB

on:
  workflow_dispatch:
  push:
    tags:
      - 'v*'

permissions:
  contents: read

jobs:
  android-aab:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22

      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 21

      - uses: gradle/actions/setup-gradle@v4

      - name: Check Android Project & Signing Secrets
        env:
          KEYSTORE_B64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
          KEYSTORE_PASS: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          KEY_ALIAS: ${{ secrets.ANDROID_KEY_ALIAS }}
          KEY_PASS: ${{ secrets.ANDROID_KEY_PASSWORD }}
        run: |
          if [ ! -d android ]; then
            echo "ERROR: Android Capacitor project not initialized yet (run T1 first)."
            exit 1
          fi
          if [ -z "$KEYSTORE_B64" ] || [ -z "$KEYSTORE_PASS" ] || [ -z "$KEY_ALIAS" ] || [ -z "$KEY_PASS" ]; then
            echo "ERROR: Missing one or more signing secrets (ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD)."
            exit 1
          fi

      - name: Decode Upload Keystore
        env:
          KEYSTORE_B64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
        run: |
          echo "$KEYSTORE_B64" | base64 --decode > android/app/upload-keystore.jks

      - name: Build Web, Sync Capacitor & Bundle Signed Release AAB
        env:
          ANDROID_KEYSTORE_PASSWORD: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: ${{ secrets.ANDROID_KEY_ALIAS }}
          ANDROID_KEY_PASSWORD: ${{ secrets.ANDROID_KEY_PASSWORD }}
        run: |
          npm ci || npm install
          npm run build
          npx cap sync android
          cd android
          chmod +x gradlew
          sed -i -E "s/versionCode[[:space:]]+[0-9]+/versionCode ${{ github.run_number }}/" app/build.gradle
          ./gradlew bundleRelease \
            -PversionCode="${{ github.run_number }}" \
            -Pandroid.injected.signing.store.file=upload-keystore.jks \
            -Pandroid.injected.signing.store.password="$ANDROID_KEYSTORE_PASSWORD" \
            -Pandroid.injected.signing.key.alias="$ANDROID_KEY_ALIAS" \
            -Pandroid.injected.signing.key.password="$ANDROID_KEY_PASSWORD"

      - name: Play Families & 2026 Compliance Gate (Manifest, Billing >= 8, 16KB Align)
        run: |
          MANIFEST="android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml"
          test -f "$MANIFEST"

          # 1. Zero AD_ID permission (Google Play Families Policy)
          if grep -q "com.google.android.gms.permission.AD_ID" "$MANIFEST"; then
            echo "ERROR: AD_ID permission leaked into merged release manifest!"
            exit 1
          fi
          echo "OK: No AD_ID permission in merged manifest."

          # 2. Target API >= 36 (Android 16 — mandatory since Aug 31, 2026)
          TARGET_SDK=$(grep -oE 'targetSdkVersion="[0-9]+"' "$MANIFEST" | grep -oE '[0-9]+' | head -n 1 || true)
          if [ -n "$TARGET_SDK" ] && [ "$TARGET_SDK" -lt 36 ]; then
            echo "ERROR: targetSdkVersion is $TARGET_SDK (must be >= 36)."
            exit 1
          fi
          echo "OK: targetSdkVersion check passed (${TARGET_SDK:-set in gradle})."

          # 3. Play Billing Library >= 8.0.0 if billingclient is present
          BILLING_VER=$(cd android && ./gradlew :app:dependencies --configuration releaseRuntimeClasspath 2>/dev/null | grep -oE 'com\.android\.billingclient:billing:[0-9]+\.[0-9]+\.[0-9]+' | head -n 1 | awk -F: '{print $3}' || true)
          if [ -n "$BILLING_VER" ]; then
            MAJOR=$(echo "$BILLING_VER" | cut -d. -f1)
            if [ "$MAJOR" -lt 8 ]; then
              echo "ERROR: Play Billing Library $BILLING_VER is unsupported (must be >= 8.0.0)."
              exit 1
            fi
            echo "OK: Play Billing Library $BILLING_VER detected."
          else
            echo "INFO: No Play Billing dependency detected yet."
          fi

          # 4. 16KB ELF page alignment check for all arm64-v8a native .so libraries
          AAB="android/app/build/outputs/bundle/release/app-release.aab"
          test -f "$AAB"
          mkdir -p /tmp/aab_check && unzip -qo "$AAB" -d /tmp/aab_check
          for so in $(find /tmp/aab_check -path "*/arm64-v8a/*.so"); do
            ALIGN=$(readelf -l "$so" | awk '/LOAD/{print $NF}' | head -n 1)
            echo "Checking $so -> LOAD align $ALIGN"
            if [ "$ALIGN" != "0x4000" ] && [ "$ALIGN" != "0x10000" ]; then
              echo "ERROR: $so is not 16KB aligned ($ALIGN)."
              exit 1
            fi
          done
          echo "OK: All arm64-v8a native libraries passed 16KB alignment check."

      - name: Upload Signed AAB Artifact
        uses: actions/upload-artifact@v4
        with:
          name: wonderbook-release-aab-${{ github.run_number }}
          path: android/app/build/outputs/bundle/release/app-release.aab
          retention-days: 30

      - name: Clean Up Keystore
        if: always()
        run: rm -f android/app/upload-keystore.jks

```

## File: `.gitignore`
```txt
node_modules/
dist/
dist-ssr/
*.local
.DS_Store
playwright-report/
test-results/
blob-report/

```

---

## Task Brief — T1b (authored by Autopilot, 2026-12-14)

### Goal
Turn the green web shell (T1a, already shipped) into a Capacitor Android app that meets the **2026 Play baseline** and ships a **native SQLite plugin**, without breaking the existing web build or the dual-viewport Playwright suite.

### Verified facts (checked against npm on 2026-12-14)
- `@capacitor/core` / `@capacitor/android` / `@capacitor/cli` → **9.2.0** (latest)
- `@capacitor-community/sqlite` → **9.0.0**, peer `@capacitor/core >=9.0.0` (satisfies the AGENTS.md floor `>= 7.0.1`)
- Web fallback for the SQLite plugin: `jeep-sqlite` **2.8.0**
- `@capacitor/haptics` **9.0.0**, `@capacitor-community/text-to-speech` **9.0.0** (needed by later tasks, do **not** wire UI now)
- Baseline that is already green: `npm run build`, `npm run typecheck`, `npx playwright test e2e/smoke.spec.ts` (10 passed)
- `vite.config.ts` already uses `base: './'` so one bundle serves both GitHub Pages and the WebView — **must stay relative**
- `.github/workflows/build-aab.yml` already fails the build if: `android/` is missing, the merged release manifest contains `com.google.android.gms.permission.AD_ID`, `targetSdkVersion < 36`, billing `< 8`, or any `arm64-v8a/*.so` is not 16 KB aligned.

### Hard constraints
1. **Do NOT edit `.github/workflows/`** — the bot's `GITHUB_TOKEN` cannot push workflow files. Any new CI check must live in `scripts/` and be flagged for the repo owner to wire up.
2. Zero runtime network calls, zero accounts/PII, no analytics/ads SDKs, no `AD_ID`.
3. `compileSdkVersion = 36`, `targetSdkVersion = 36`, AGP `>= 8.5.1`, NDK `>= r28`, Java 21, Gradle wrapper matching AGP.
4. 16 KB ELF page alignment: keep `sqlcipher-android >= 4.6.1` (set explicitly via `androidxSqliteVersion` / Gradle dependency override if the plugin default is older).
5. Web build and `e2e/smoke.spec.ts` must keep passing **without an Android SDK** on the CI runner (native steps must be opt-in, e.g. `npm run android:sync`, never part of `npm run build`).
6. SQLite schema/table work, FTS5 seeding, billing, TTS and haptics UI are **out of scope** here (they are T4 / T12 / T5 / T2).

### Please split T1b into these independently shippable sub-chunks (each < 15 min)
- **T1b-1 — Capacitor scaffold:** add Capacitor 9.2.0 deps, `capacitor.config.ts` (`appId: com.darelphilipo.wonderbook`, `appName: WonderBook`, `webDir: 'dist'`, `server.androidScheme: 'https'`), generate + commit `android/` platform project, update `.gitignore` so `android/` is tracked but build outputs/keystores are not, add `android:sync`/`android:build` npm scripts. Acceptance: `npx cap sync android` succeeds, web build/typecheck/smoke untouched.
- **T1b-2 — Gradle + manifest hardening:** SDK/AGP/NDK pins, `gradle.properties` alignment flags, `AndroidManifest.xml` with `<uses-permission android:name="com.google.android.gms.permission.AD_ID" tools:node="remove" />` and `xmlns:tools`, INTERNET permission removed if nothing needs it. Acceptance: release merged manifest shows no AD_ID and `targetSdkVersion 36`.
- **T1b-3 — SQLite plugin install only:** `@capacitor-community/sqlite` 9.0.0 + `jeep-sqlite` web fallback behind a lazy import, native init stub with a single migration entrypoint (no tables yet), no UI change. Acceptance: web build still green, Android build compiles, `sqlcipher-android` resolves to `>= 4.6.1`.
- **T1b-4 — Compliance helper + docs:** `scripts/verify-android-compliance.mjs` (parse `android/app/build.gradle` + manifest for SDK 36 / AGP floor / AD_ID / sqlcipher version) runnable as `npm run verify:android`, plus README notes and an owner note that wiring it into CI requires a workflow edit the bot cannot make.

### Open questions to resolve in the plan
1. Commit `android/` (recommended, matches `build-aab.yml` which runs `npx cap sync android`) vs. generate it on the fly? Any downside for GitHub Pages deploys?
2. Capacitor 9 + AGP version pairing: which exact AGP/Gradle wrapper versions are safe, and does NDK r28 need `ndkVersion` pinned in `app/build.gradle`?
3. Where should the 16 KB alignment flags live (`gradle.properties` vs. `app/build.gradle` `packagingOptions`)?
4. Should `@capacitor/haptics` + TTS be installed now (lockfile churn) or deferred to T2/T5?
5. Do we need `@capacitor/assets` for icons/splash now, or leave the default Capacitor launcher icons for the first internal-testing `.aab`?

### Acceptance criteria for the whole of T1b
- `npm run build` + `npm run typecheck` + `npx playwright test e2e/smoke.spec.ts` pass on a machine with **no Android SDK**.
- `npx cap sync android` succeeds; `./gradlew bundleRelease` passes the existing `build-aab.yml` compliance gate (no AD_ID, targetSdk 36, 16 KB aligned `.so`).
- No new runtime network dependency, no ads/analytics, no login, no PII.
