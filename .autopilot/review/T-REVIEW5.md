# T-REVIEW5: Sound Lab, Guess the Sound and Top 10

## Findings
### 1. Six Top 10 cards show a photo that does not fit the record, while a matching photo of the same story is already bundled
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Top 10, phone and all three tablet sizes, Day and Space, `src/content/records.json` (lines 58, 87, 90, 94, 137, 138) and `src/components/Top10.tsx:242-247`
- **Steps:**
  1. Open Top 10 and pick `10 Inventions, Oldest First`. Find the card "The first wooden bike with no pedals". Its photo is `/media/articles/bicycles-thumb.webp`, whose bundled alt text is "A black touring bicycle loaded with bags stands on a mountain road". The story Bicycles already has `bicycles-2.webp`, alt "A yellow wooden running machine has two wheels, a seat and no pedals", caption "The wooden running machine from around 1820".
  2. Pick `10 Big Body Numbers`. "Tiny air sacs in the lungs" shows `lungs-and-breathing-thumb.webp` (a museum model of a chest), while `lungs-and-breathing-2.webp` is "A microscope image shows the tiny air sacs inside a human lung". "Muscle fibers in one biceps" shows `muscles-thumb.webp` (a person riding a horse), while `muscles-2.webp` is "A microscope image shows long pink striped skeletal muscle fibers". "Microbes in your gut" shows `gut-microbes-thumb.webp` (bowls of kimchi), while `gut-microbes-2.webp` is "A microscope image shows many pink and purple rod-shaped bacteria".
  3. Pick `10 Long Things`. "All the airways in your lungs" shows the chest model again, while `lungs-and-breathing-3.webp` is "A medical drawing shows the lungs and their branching airways".
  4. Pick `10 Inventions, Oldest First` again. "The first telescope" shows `telescopes-thumb.webp` (the Hubble Space Telescope in orbit), while `telescopes-3.webp` is "A replica of an old brass and wooden telescope" with caption "A replica of Newton's first reflecting telescope".
- **Happens:** In the browser the cards render `bicycles-thumb.webp`, `lungs-and-breathing-thumb.webp`, `muscles-thumb.webp`, `gut-microbes-thumb.webp` and `telescopes-thumb.webp` for those records. All six matching alternate files and their `-thumb.webp` files exist in `public/media/articles/` and are listed in the stories' `more_photos`. The record override feature already works for lightning (`"photo": "lightning-3"`).
- **Should:** These records should name the matching photo of their own story, for example `"photo": "bicycles-2"`, `"photo": "lungs-and-breathing-2"`, `"photo": "muscles-2"`, `"photo": "gut-microbes-2"` and `"photo": "lungs-and-breathing-3"` (and use `telescopes-3` for the first telescope record). The task asks that the photo fits the record, and `Top10Record.photo` in `src/content/records.ts:24-26` exists for this.
- **Proof:**
  ```ts
  for (const id of ['inventions', 'body-numbers', 'longest']) {
    await page.locator(`[data-top10-pick="${id}"]`).click();
    const rows = await page.locator('[data-top10-card]').evaluateAll((nodes) =>
      nodes.map((n) => ({
        what: n.querySelector('[data-top10-what]')?.textContent,
        src: n.querySelector('img')?.getAttribute('src'),
      })),
    );
    console.log(id, rows);
  }
  ```
  Printed: `inventions {"what":"The first wooden bike with no pedals","src":"/media/articles/bicycles-thumb.webp"}`, `body-numbers {"what":"Tiny air sacs in the lungs","src":"/media/articles/lungs-and-breathing-thumb.webp"}`, and the same mismatch for the other four.
- **Likely cause:** Only the lightning record was given a `photo` override when the `more_photos` sets were added. The new matching photos were never wired into `records.json`.

## Checked and fine
- **1) Start, stop, switch fast, leave tab, open story from a sound:** Rapid synchronous taps of two and three tiles, repeated taps on the same tile, tapping Play/Stop, leaving the tab immediately after a tap, and opening a story from the player all worked. The active tile, `data-sound-active` and player name always matched the last tap; double taps stopped the sound; leaving the tab cancelled a pending name and played no late clip; opening a story stopped the clip and Back kept the picked sound. Checked at phone and tablet sizes.
- **2) Playing a sound moves nothing at 320, 360 and 390 wide with motion on:** With `reducedMotion: 'no-preference'`, the page width stayed exactly 320, 360 and 390 during 90 animation frames and no header, tile or game card moved. The Now playing card also fit inside 320 and 360 with Extra large text.
- **3) Guess the Sound:** Wrong picks stay open and disable only the wrong tile; right picks reveal name, fact and Next; the calm timer showed `1:05` after 65 seconds and `11:05` after 11 minutes without ending the round; three rounds in a row each got a new call and reset the timer; Back and the X button stopped the clip and reopened at round 0. Sound off before opening disables Start and shows the mute hint (checked in code and existing test at `e2e/sound-lab.spec.ts:1773-1790`).
- **4) Top 10 lists, order, links, Back and tablets:** All 9 lists rendered 10 cards with ranks 1 to 10 in `records.json` order, values matched the data, and every list's `amount` numbers descend. Opening rank 1, rank 5 and rank 10 opened the right story and Back returned to the same list and same card position on phone and on tablet at 1024x768 and 950x1500. All three tablet sizes (1024x768, 1500x940, 950x1500) had no sideways page scroll, hero and side layout looked right, and list buttons met 56px.
- **5) Sound Lab and Guess the Sound on the three tablet sizes:** 1024x768, 1500x940 and 950x1500 showed no sideways page scroll and all Guess Sound choices, Listen, title and Next stayed inside the screen.

## Not checked
- Real audio quality and the spoken sound names on a device: not audible in this environment, so only the audio calls and screen state were checked.
- Turning sound off in the middle of a Guess the Sound round: not reachable in Kid Mode because the fullscreen game covers the sound switch in My Trophies. Muting before opening the game was checked.
- Android real-device clock and battery icon colors on these screens: web only review.

## Finished
