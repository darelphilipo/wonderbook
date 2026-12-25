# Human / Gemini Approved Plan (Issue #20)

# Approved plan: T13b (Rate on Google Play), with no plugin

Do all of this in one run. This plan is approved, so do not write a new PLAN_REQUEST.md for T13b.

**Do not install an in-app review plugin.** Google's guide says an app should not have a button that opens the in-app review pop-up: Google limits how often it shows, so the button could do nothing. It says to open the Play Store page instead. That needs no plugin and no Android change, because Capacitor already hands outside links to Android.

## First: one test that fails now
`e2e/parents.spec.ts`, test "first launch lets a grown-up pick a reading level, then hands to kid": it compares the saved settings with `toEqual`, so every new setting breaks it (now `readMyselfOnly`). Change that one `toEqual` to `toMatchObject` and keep the values.

## Build
1. New `src/platform/rateApp.ts`:
   - `PLAY_PAGE = 'https://play.google.com/store/apps/details?id=com.darelphilipo.wonderbook'`
   - `canRateApp()` gives `Capacitor.getPlatform() === 'android'`
   - `openPlayPage()` sets `window.location.href = PLAY_PAGE`. The app stays open behind the Play Store.
2. New small component `src/components/RatePanel.tsx`, shown in `ParentsGate.tsx` right above the reset section, only when the gate is open and `canRateApp()` is true. It looks like the privacy section next to it: same classes for the title, text and 56px button. Add `data-parents-rate` and `data-parents-rate-button`.
3. Text in `src/i18n/en.json`: title "Rate WonderBook", text "Opens the WonderBook page on Google Play. You can leave a rating or a review there.", button "Open Google Play". Do not ask for a good rating or for 5 stars, and never ask "Do you like it?" first.
4. Nothing asks by itself: no pop-up, no badge, no reminder, nothing in Kid Mode.

## Tests, phone and tablet, in `e2e/parents.spec.ts`
- In a normal browser there is no rate section.
- As Android: `page.addInitScript` sets `window.androidBridge = { postMessage() {} }`, and `page.route('https://play.google.com/**', ...)` answers with status 204. The section is not there before the gate is open. After it is open, one tap asks for exactly `PLAY_PAGE`, and Parents' Corner is still open. This was tried and works.
- The gap above and below the section is the same as for its neighbors.

## Rules and lists
- `AGENTS.md`: in the Kid Mode line, change "zero Play In-App Review prompts" to "zero rating prompts". In the Parents' Corner line, change "Play In-App Review trigger" to "Rate on Google Play button (opens the store page)". Add one bug pattern: "Rating: never use the in-app review pop-up behind a button, because Google may not show it. The button in Parents' Corner opens the Play Store page. It is the only outside link in the app." and one more: "Tests that check saved settings use `toMatchObject`, so a new setting does not break them."
- `CONTEXT.md` and `README.md`: say it the same way where the review prompt is named.
- `TASKS.md`: move T13b to Done and put T-ARCH11 before T15. Never leave a blank line under `## Queue`.
- Delete `PLAN_RESPONSE.md`.
