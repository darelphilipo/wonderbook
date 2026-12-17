# WonderBook — Offline Kids Encyclopedia (Ages 6–12)

**Claim:** *Ad-Free Offline Kids Encyclopedia*

## What WonderBook Does
*(Updated automatically by OpenCode Autopilot as user-facing features ship.)*

### Shipped Now
- **First Launch:** one-time grown-up Parent Setup (Explorer 6–8 / Scholar 9–12 reading level, Regular / Large / Extra large text size, and Sound effects On / Off, all remembered on device) with a single *Hand to Kid* hand-off. No purchases, accounts, or links.
- **Kid Tabs:** only rooms with real content show in Kid Mode. Explore and Field Notebook are live today; Wild Sound Lab and Top 10 stay hidden until they ship, so a kid never taps into a "coming soon" room (one tab flag in `src/tabs.ts` flips each one on).
- **Explore:** browse Animals / Space / History shelves with a visible search bar that matches the start of words in the active reading level (so `ant` finds Antarctic, never elephants), save stories to *My favorites* with one heart on cards, filter and reader, and read any bundled Starter story with quick facts in a Back-aware reader. Every card and the reader open on a real bundled field-guide photo (CC0 / Public Domain / CC BY / CC BY-SA, sources listed in `public/media/articles/attribution.json`), so Explore works with the radio off. On landscape tablets the shelf grows to three story cards per row and the header, left rail and reading views pad themselves away from Android 15/16 status bars, notches and gesture bars. Explore stories open as a full page below the 64px header on phones and beside the left rail on tablets, with no dimmed backdrop or sheet rounding, a wide hero photo and the same pinned top bar above a separate scrolling body, while *Today's Discovery* opens in that same full-page view with its 120px framed photo, where category, title, story prose, Quick Facts and *Word to know* share one centered 640px column (phones give *Word to know* definitions the full width below Rex); each reader hero photo describes what it shows for screen readers and stories can set their own crop focus point (Blue Whale included). Every story carries separate Explorer (6–8) and Scholar (9–12) text, chosen once by the grown-up in setup or Parents' Corner, so the reader skips the tier row and shows the title sooner; tapping the hero photo opens a Back-aware zoom lightbox (double-tap 2.5x, pinch up to 4x, pan stays inside the photo and every open resets to 1x) with a solid parchment caption strip and small bundled photo credit, closed by a 56px X, Escape or one Back press; kids tap the compact `Aa` button in the reader bar for a small size popover (`A− / A+`), remembered on device (the title, hook and story body all step together, with a flat category eyebrow above the title), while the bar keeps a `← Back` button on the left as its only exit and a favorite heart on the right (the same single-Back rule covers *Today's Discovery*, *Days Old* and unlocked *Parents' Corner*, while compact pop-ups keep only the 56px X). Sits under a framed *Today's Discovery* hero in the warm Storybook Library style, which rotates once each local day through Earth and all 12 bundled Starter stories with matching photo, hook, reading-level story and quick facts, fully offline. Rex the field-guide dinosaur peeks once over the *Word to know* card (one mascot per story, never beside Quick Facts) and guides an empty search, then stays still. Compact 56px subject tiles keep focus on the stories and each shows how many of its stories are read (`2 of 6`) under its name, a "Showing N stories" count sits right above the grid, and each story card has a clear bordered heart Favorite button matching the reader heart. Every story ends with a calm *Word to know* glossary card that gives one or two kid-simple meanings for science and history words, and those words are searchable too, then a Quick Quiz with three questions from the story whose answers sit in one column on phones and three across on tablets, gentle wrong-pick help with a line from the story, free Try again that shuffles choices, and a story star saved on device when the third answer is picked with Rex popping in to celebrate the win and a short celebration sound; two chunky *Keep exploring* next-read cards follow. Every story ends with a full-width 56px gold `I read it!` button with a forest green check just above *Keep exploring*, and the kid's own tap marks the story read in the local read list, plays a soft chime and swaps the button for a calm `You read this story!` badge that stays for that story and can never be undone, so opening a story or answering a quiz never counts as reading on its own. On phones *Today's Discovery* keeps its 80px photo beside the text and stacks the eyebrow, title and hook above a full-width *Read story* button so text never runs under it, the slim 64px walnut header stays the same on every screen (44px brand medallion, one-line WonderBook name, no tagline, 56px star/sound/lock controls), an empty *My favorites* count stays hidden, and the first story card still shows above the fold, the old page title and blurb are gone so search leads the shelf, and the bottom bar is a slim ~71px strip before Android safe-area padding with bigger tab labels for new readers. When a search finds nothing, Rex stays beside four tappable story ideas that fill the search box with one tap and show real stories. A chunky *Surprise Me* button next to *My favorites* opens a random unread story in the same Back-aware reader, keeps a separate local Surprise cycle so picks do not repeat, and never clears the permanent read list as stories are finished; both sit left aligned on one row in the shared cream secondary button style, with the card *Read story* links pinned to the bottom of every story card. On the first open of each local day, a calm Welcome Back card sits at the top of Explore showing stories read and the next badge, closes with one 56px tap and never repeats that day. All Kid Mode text follows one five-step type scale (14 / 16 / 19 / 24 / 32px) with a strict 14px floor, and Explorer stories use the 19px body step.
- **Kid Controls:** one 56px calm-brass Mute switch in the header with a dark speaker icon on the brass fill while sound is on and a dim icon while muted (remembered on device), gentle bundled offline earcons for taps, favorite hearts, stories, Rex pop-ins and the parent gate (60ms anti-spam throttle), and a double-tap Back guard that shows a short hint on one accidental Android / browser Back press and closes the app on a quick second Back on Android, plus gentle haptic taps on real Android devices. On tablets the walnut header spans the full width above the left nav rail, the header sound button stays calmer than the bright gold primary buttons, and the search clear button is a full 56px target.
- **My Trophies:** a gold 56px star button in the header shows how many Quick Quiz stars the kid has earned and opens a Back-aware *My Trophies* page with three big stats (stories read, quiz stars, days explored), a shelf progress bar for each subject (`3 of 5 Animals stories`), and a badge shelf of 16 badges where earned ones glow as glossy brass medallions with the date they were earned and not-yet ones sit as soft outlines with a short hint like `2 more stories to go`, never a padlock. When a new badge is earned, a calm non-blocking celebration card with celebrating Rex, specific praise like `You read 10 stories!` and the celebration earcon appears once per badge, closes with one tap or Back, and never blocks reading. a four-constellation Star Chart (Animals, Space, History and a soft Dinosaurs preview) lights one gold star for each story whose Quick Quiz is finished, places the central Wonder Star between the four skies, and unlocks it only when every available star is lit. Phone stacks it in one column; landscape tablet puts stats and shelf bars on the left and the badge grid on the right.
- **Days Old:** a quick offline activity opens from the *All about me* card at the top of *My Trophies* and asks *How Many Days Old Am I?* with three chunky 56px month, day and year steppers. It counts local calendar days so leap years and daylight saving never shift the answer, shows a next-birthday countdown, adds a kid-safe fact for that month and day, and saves nothing on device, so Back or leaving clears it.
- **Field Notebook:** a calm drawing page in its own tab with six 56px color circles, a light gray sketch pencil, three brush sizes, an eraser, a fill bucket for big blocks of color, and four paper tones. The page autosaves shortly after each stroke and flushes before leaving the tab, remembers the paper color on device, undoes the last line, and *New page* saves the drawing into a local page list (IndexedDB, up to 60 pages with 600px WebP/JPEG thumbnails, migrating the old current page once) before handing over a fresh blank page with no confirm dialog, so nothing is lost. A Back-aware *Fact card* form makes a collectible card with a title, 1 to 5 Speed and Size bars, habitat and one fun fact, saved safely on device; when the page has strokes it previews the current drawing and offers a 56px *Use my drawing* switch (on by default) that saves the drawing as a local page id for the card picture. A Back-aware *My entries* list shows saved drawings and Fact Cards together newest first; tapping a drawing opens it big with *Keep drawing* (loads it back onto the canvas) and a two-tap delete, while cards keep five-pip Speed and Size bars and a two-tap delete so one tap never removes them, show their saved drawing picture above the stats, or a soft medallion when they have no picture. Phone stacks the tool rows under the full-width page; landscape tablet puts a tool rail on the left and fills the rest of the screen with the drawing page. Kid Mode copy stays in simple school-kid English with zero device privacy lines; those appear only in Parent Setup and Parents' Corner.
- **Parents' Corner:** Birth-year/math gate using two-digit × two-digit multiplication that rests for 30 seconds after three wrong answers (remembered across close/reopen and app restarts), letting grown-ups re-edit reading level and text size, see a simple *Daily Reading Log* of the last 7 days (minutes read while a story is open), pick a *Screen-Time Timer* of Off / 15 / 30 / 45 minutes a day, open a quiet closed-by-default *Photo & Media Credits* accordion listing all 13 bundled photo plates with clean story titles (loaded only after unlock), open an in-app *Privacy Policy* summary that opens in its own Back-aware dialog with no external links, open a full *Attribution & Licenses* dialog that explains Wikipedia CC BY-SA 4.0 story text plus photo, font and icon licenses with no clickable URLs, and use a two-step *Reset local data* control that clears every saved WonderBook record and returns to first-launch setup. When the daily timer is reached, a friendly *Great reading today!* card with Rex appears after one minute to finish a sentence; it is Back-aware, saved on device so restarts never reset the limit, extra time added in Parents' Corner works right away, and if the device clock was set ahead and then fixed the timer starts fresh for today instead of locking the kid out.

### Roadmap (Not Built Yet)
- **Wild Sound Lab:** planned exotic wildlife audio soundboard with acoustic facts and a timed Guess the Sound challenge. *(Hidden in Kid Mode until it ships.)*
- **Top 10:** planned curated Guinness-style Record-Breaker lists linked directly to offline articles. *(Hidden in Kid Mode until it ships.)*
- **Parents' Corner extras:** planned Read Myself Only toggle, Profile Manager, and one-time bundled Offline Expansion Packs — every purchase CTA will stay behind the same gate, so Kid Mode keeps zero padlocks.
- **More Explore content:** planned generated Starter and Expansion Pack articles and optional Android Read Aloud.

### Run the Web Shell Locally
```bash
npm install
npm run dev                              # warm parchment shell (only rooms with real content show)
npm run typecheck && npm run build
npm run audit:lighthouse                 # headless Lighthouse on dist/: phone + tablet, Perf >=90, A11y >=95, CLS <0.1
npx playwright test e2e/smoke.spec.ts    # dual-viewport 390x844 phone + 1024x768 tablet, plus e2e/tablet-wide.spec.ts at 1280x800
npm run android:sync                     # build web bundle + sync Capacitor android/ project
```

---

## Quick Setup Checklist

### 1. Initialize GitHub Repo
1. Push this repo to `main` on GitHub (`darelphilipo/wonderbook`).
2. Enable **GitHub Pages** → Source: **GitHub Actions** (publishes your 30-second web preview and live Privacy Policy at `https://darelphilipo.github.io/wonderbook/privacy.html`).

### 2. Add GitHub Repository Secrets
Go to **Settings → Secrets and variables → Actions** and add:

**Autopilot Secrets:**
- `OPENCODE_KEY` *(required)* — your OpenCode API key.
- `TAVILY_API_KEY` *(optional, recommended)* — free tier (1,000 searches/mo) for Pre-Flight Reddit/Web UX research.
- `BRAVE_API_KEY` *(optional fallback)* — if you prefer Brave Search over Tavily.

**Play Store Release Signing Secrets (for `build-aab.yml`):**
- `ANDROID_KEYSTORE_BASE64` — base64-encoded `.jks` upload keystore (`base64 -w 0 upload-keystore.jks`).
- `ANDROID_KEYSTORE_PASSWORD` — keystore password.
- `ANDROID_KEY_ALIAS` — key alias.
- `ANDROID_KEY_PASSWORD` — key password.

### 3. Play Store Launch Prerequisites (Start on Day 1)
1. **Target Audience:** Select **Ages 6–8** and **9–12** (Google Play Families Policy).
2. **India Merchant KYC:** Complete your Play Console Payments Profile + RBI **BillDesk KYC verification** so international IAPs work.
3. **Privacy Policy:** Link `https://darelphilipo.github.io/wonderbook/privacy.html` in Play Console Store Listing and Data Safety (declare zero data collected/shared).
4. **12-Tester / 14-Day Closed Testing:** Run `build-aab.yml` right after `T5 + T14a + T11`, upload the signed `.aab` to Closed Testing, and onboard **15–16 testers** so the 14-day clock runs while you finish `T7`–`T12`.

### 4. Deploy the Cloudflare Worker Watchdog
```bash
cd cloudflare-worker
npx wrangler secret put GH_PAT   # Fine-grained PAT with Actions:Write, Issues:Write, Contents:Read
npx wrangler deploy
```
- Update `GH_OWNER` and `GH_REPO` in `cloudflare-worker/wrangler.toml` if your repo name differs.
- Visit `https://wonderbook-watchdog.<your-subdomain>.workers.dev/status` anytime from your phone to check Autopilot state.

### 5. Manual Gemini Planning Handoff
When Autopilot hits a complex task (or 2 failed regression attempts), it opens a **`needs-human-plan`** issue and pauses:
1. Copy `PLAN_REQUEST.md` from `main` into Gemini.
2. Reply on the GitHub Issue with `/plan <paste Gemini plan>`.
3. The bot saves `PLAN_RESPONSE.md`, closes the issue, and the Cloudflare Worker automatically resumes.
