# T-REVIEW3: The Story Page

## Findings

### 1. Back from a Keep exploring story loses the kid's place in the first story
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Story page, phone 390x844 and tablet 1024x768, Day, `src/components/ArticleReader.tsx:163-186`
- **Steps:** 1. Open Blue Whale from All stories. 2. Scroll to the Keep exploring cards at the end of the story. 3. Tap the first card, Giant Squid. 4. Press Android or browser Back.
- **Happens:** The title changes back to Blue Whale, but the story scroll jumps to the top. Measured on phone: scrollTop was 2795 before the hop and 0 after Back. Measured on tablet: scrollTop was 2041 before the hop and 0 after Back. The kid lands at the title and must scroll back through the whole story to reach Keep exploring again. Fresh runs on phone and tablet gave the same result.
- **Should:** Back returns to the same story at the same scroll place (the Keep exploring cards where the kid tapped). AGENTS.md says: "Never silently reset a kid's choice or place: switching tools, tabs or filters, or coming back from a story, keeps the last brush, size, shelf, setting, quiz question and scroll position." Task point 1 also says the kid lands where they were.
- **Proof:**
  ```ts
  await scrollStoryEnd(page, reader);
  const endScroll = await storyScrollTop(reader); // phone 2795, tablet 2041
  const next = reader.locator('[data-reader-next-story]').first();
  await tapInView(next);
  await page.goBack();
  const backScroll = await storyScrollTop(reader); // phone 0, tablet 0
  ```
- **Likely cause:** When `article.id` changes, the effect at `ArticleReader.tsx:163-186` clears the saved scroll place (`scrollPosRef.current = 0`, line 174) and sets `.reader__sheet.scrollTop = 0` (line 178). `Modal` also gets `resetKey={article.id}` at line 368, which resets the phone body scroller. No scroll place is saved per story in the trail before the swap.

## Checked and fine
- 1) Explore, shelf, search and badge entries: opened a story from home, a shelf page, search results and a badge target shelf, then pressed Back. Phone and tablet kept the home scroll, shelf scroll, search words, result count and scroll place, and badge shelf page and scroll place. Keep exploring is the one failed part in Finding 1.
- 2) Five stories opened one from another, then Back five times: phone and tablet walked a 5 hop Keep exploring trail and pressed Back five times. Each Back showed the previous story title in reverse order, and one more Back returned to All stories.
- 3) Photo page: on phone and tablet, opened the hero photo, double click zoomed to 2.5x, dragging moved the zoomed photo, next and prev changed the photo and count, and zoom reset to 1x on the next photo. Main and both extra photos showed non-empty credits. The X closed only the photo page, and Back after moving to photo 2 also closed only the photo page and left the story open.
- 4) Read Aloud: with a fake offline English voice, start showed playing, pause showed paused. Changing from Explorer to Longer while paused and while playing both returned the button to idle with no sentence highlight, and leaving while playing cancelled the voice. Reopening the same story and opening another through Keep exploring both showed idle with no active sentence.
- 5) Story read count: with fresh storage, opening Halley's Comet and scrolling to the end did not add it to `wonderbook.read.v1`. Tapping I read it! added it once. Reopening showed the done stamp and no button, still with one entry. Checked on phone and tablet.
- 6) End of story above bottom bar: opened the longest story, Samurai Armor, scrolled to the end and compared the last Keep exploring card with the story bar. No overlap at phone 390x844, phone 360x740 with Extra large text, tablet 1024x768, 1500x940 and 950x1500. Also checked Extra large text on tablet 1024x768, 1500x940 and 950x1500, plus Space at phone 360x740 Extra large and tablet 1500x940 Extra large. Gaps were about 44 to 56px.

## Not checked
- Space look for points 1 to 5: those ran in the Day look. Space was checked for point 6 at two sizes.
- Touch gestures: zoom and movement were checked with double click and mouse drag. Two finger pinch and touch double tap were not separately tested.

## Finished
