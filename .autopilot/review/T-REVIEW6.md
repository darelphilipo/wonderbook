# T-REVIEW6: Solar System and Days Old

## Findings

### 1. Tapping the edge of the Sun picture opens Mercury instead of the Sun
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Solar System, all sizes and themes, phone 390x844 and 360x740, tablet 1024x768, `src/components/Orrery.tsx:144` (`tapSky`) and `src/content/orrery.ts:423` (`nearestPlanet`)
- **Steps:** 1. Open Explore > Space shelf > Solar System with motion off so the planets are still. 2. On 390x844, measure the Sun ball (width 26.73px, radius 13.37px) and Mercury's center (19.47px from the Sun center). 3. Tap a point inside the Sun ball at 90 percent of its radius toward Mercury. 4. Read which planet card opened.
- **Happens:** The card `data-orrery-card="mercury"` opens, not `sun`. Tapping the Sun center opens `sun`. The same point is inside the visible Sun ball, 12.03px from the Sun center and only 7.44px from Mercury's center, so the nearest-center rule picks Mercury. This repeated on a fresh start at 390x844, 360x740 and 1024x768.
- **Should:** Any tap inside a planet's visible ball (or Saturn's rings) opens that planet. The task says every planet opens by its picture and by its name; a kid tapping the Sun's face should not get Mercury.
- **Proof:**
```ts
const sun = document.querySelector('[data-orrery-planet="sun"] .orrery__body')!.getBoundingClientRect();
const merc = document.querySelector('[data-orrery-planet="mercury"] .orrery__body')!.getBoundingClientRect();
// point at 90% of Sun radius toward Mercury center, still inside Sun ball
await page.mouse.click(result.x, result.y);
const cards = await page.locator('[data-orrery-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-orrery-card')));
expect(cards).toEqual(['sun']); // observed: ['mercury']
```
- **Likely cause:** `nearestPlanet` compares the tap only to planet centers, not to the visible edge or radius of each planet. Near the Sun, Mercury's orbit is so close to the Sun (about 19.5px on a phone) that a point on the Sun's edge is nearer Mercury's center.

### 2. Days Old keeps the date from when it opened, so it is wrong after midnight
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** My Trophies > Days Old, phone 390x844 and tablet 1024x768, `src/components/DaysOld.tsx:80` and `:96`
- **Steps:** 1. Set the device clock to Dec 30 2026, 23:59:50. 2. Open My Trophies > Days Old with the default birthday Jan 1 2018. 3. Note the count and next-birthday text. 4. Move the clock past midnight to Dec 31 2026, 00:00:10 while the screen stays open. 5. Tap the day-after button once.
- **Happens:** The count stays 3285 after midnight. Tapping day-after (birthday Jan 2) gives 3284, which is the count for Dec 30, not Dec 31. The next-birthday line was "Next birthday in 2 days" and after day-after read "Next birthday in 3 days", again counting from Dec 30. On Dec 31 the Jan 1 birthday should read 3286 days old and "Next birthday in 1 day", and on Jan 1 it should read "Happy birthday today!". Checked by own math: Jan 1 2018 to Dec 30 2026 is 3285 days and to Dec 31 2026 is 3286 days. The same stale result appeared on phone and tablet from fresh starts.
- **Should:** The screen should re-read the date whenever the day changes while it is open, and on app return or an action, so "days old" and the birthday line follow the real day. AGENTS.md Fresh data rule names Days Old directly: anything tied to today "re-reads the date and saved data when the app comes back or an action starts, never only on mount."
- **Proof:**
```ts
await page.clock.setFixedTime(new Date(2026, 11, 30, 23, 59, 50));
// open My Trophies > Days Old
const before = await dialog.locator('[data-days-old-result-line]').getAttribute('data-days-old-count'); // 3285
await page.clock.setFixedTime(new Date(2026, 11, 31, 0, 0, 10));
const after = await dialog.locator('[data-days-old-result-line]').getAttribute('data-days-old-count'); // 3285, should be 3286
await dialog.locator('[data-days-step="day-after"]').click();
// count 3284, which is Dec 30 math, not Dec 31
```
- **Likely cause:** `const [today] = useState(() => new Date())` captures the opening time once and never refreshes. `info` is memoized from that same `today`, so even later step taps still use the old day.

### 3. Mars card says Olympus Mons is two and a half times Mount Everest, but the Space shelf story says three times
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Solar System > Mars card, all sizes, both themes, `src/content/orrery.ts:199` against `public/packs/starter/stories/olympus-mons.json:8`, `:57` and `:70`
- **Steps:** 1. Open Explore > Space shelf > Solar System. 2. Open Mars and read paragraph 2. 3. Open the Space shelf story "The Tallest Volcano" (id `olympus-mons`) and read the first paragraph, the quiz answer and the size comparison.
- **Happens:** Mars card says "It is about two and a half times as tall as Mount Everest." The same Space shelf story says "That is about three times taller than Mount Everest." and "Olympus Mons is 27 kilometers tall, about three times taller than Mount Everest." 27 / 8.85 is about 3.05, so two and a half is also off by its own numbers.
- **Should:** Facts on a planet page agree with the Space shelf story about that planet. Use the same "about three times" wording on the Mars card.
- **Proof:** Text check on rendered Mars card versus the `olympus-mons` story body: "two and a half times" in `src/content/orrery.ts:199`; "three times taller" in `public/packs/starter/stories/olympus-mons.json:8`, `:57`, `:70`.
- **Likely cause:** The Mars paragraph was written separately from the story and never synced.

## Checked and fine
- **Planet names and Back:** Every planet name chip opens its own card, with its own photo, three stats, story and credit (existing orrery tests plus code check). UI Back and browser Back close the planet card first, return to the moving planets with speed kept, and only then leave the orrery. Ball-center taps open the right planet; edge taps fail as in finding 1.
- **Planets and names never touch:** `withOrbits` / `planetReach` space every orbit by `PASSING_GAP = 0.006`, so for any pair the center distance is always at least the orbit gap, which is larger than the sum of their reach values including Saturn's 1.5 ring width. This holds at all times, not only one sample. Drawn box checks match this at 360x740, 390x844, 1200x640 and 950x1500, I opened it at 1024x768, and the planet name chips are a single nowrap flex row with an 8px gap and fit at 360x740 with Extra large text. I did not run a separate 60 second live watch on all five sizes; the orbit invariant covers every moment and pixel rounding leaves positive clearance.
- **Pause, reduced motion, leaving and coming back:** Pause stops `data-orrery-elapsed` and changes the button to Play; Play resumes; a hidden tab pauses and stays paused on return; reduced motion starts paused and Play starts motion; leaving the orrery cancels the animation and stops the opening clip, and reopening follows the initial playing state again. Checked in `Orrery.tsx` and the existing orrery tests.
- **Days Old dates checked:** Today (0 days, birthday today, next birthday 365 days in a common year), yesterday (1 day, uses the one-day copy), February 29 (leap year and common year path, observed Mar 1 in common years as coded), future dates ("That day has not come yet." with no numeric result), very old dates to `currentYear - 100` (1926 to 2026 is 36525 days, UTC calendar math matches), and empty values (the three values are always valid dates; steppers clamp day to the month length and disable at the ends, so no box can be blank or show an impossible date). Checked in `src/content/daysOld.ts`, `DaysOld.tsx` and the existing `days-old.spec.ts` cases.
- **Days Old saving claim:** The screen makes no claim about saving the birthday: its copy is only "Pick your birthday.", "Hold a button to go faster." and facts/counts. It imports no storage and writes nothing. Existing days-old test checks that localStorage keys are identical before and after opening and stepping, and that reopening resets to Jan 1 of `currentYear - 8`. No saved-data mismatch found.

## Not checked
- **Full 60 second live motion recording on each of the five sizes:** not run as a real-time 60s watch per viewport; checked by the orbit spacing math, code inspection, and drawn-position checks at the listed sizes instead.
- **Audio and haptics:** sounds and vibration cannot be judged here; only checked what calls and labels show.

## Finished
