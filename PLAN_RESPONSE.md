# Human / Gemini Approved Plan (Issue #18)

# Approved plan: T5b-3a and T5b-3b (Read Aloud)

4 parts, one part per run. This plan is approved for all 4 parts, also where a part touches more than 5 files, so do not write a new PLAN_REQUEST.md for them.

## First, in this run
1. Copy this whole plan to the end of `.autopilot/research/T5b-3.md`, under the brief. Where the two differ, this plan wins.
2. In `TASKS.md`, replace the T5b-3a and T5b-3b tasks with the 4 tasks below, in this order, in the same place. Never leave a blank line under `## Queue`. Each one starts with "Read `.autopilot/research/T5b-3.md` first."
   - **T5b-3a-1 (Voice Engine):** Part 1.
   - **T5b-3a-2 (Read Aloud Button):** Part 2. Do after T5b-3a-1.
   - **T5b-3a-3 (Voice Settings):** Part 3. Do after T5b-3a-2.
   - **T5b-3b (Read One Section):** Part 4. Do after T5b-3a-3.
   In T11, change "once T5b-3a ships" to "now that T5b-3a-2 has shipped".
3. Rules. In `AGENTS.md`, add one bug pattern: "Voice: only `src/platform/readAloud.ts` talks to the speech plugin. Its `speak` call never finishes after a `stop`, so never wait for it: give each sentence a number and ignore late answers. Only voices that work offline are used. The voice stops or pauses when its story or screen goes away." In `DESIGN_SYSTEM.md`, add to section 7 or the closest button section: "**Read Aloud:** One 56px speaker button in the reader bar. The same button plays and pauses. The sentence being read gets a soft highlight with full text contrast, and the page moves only when that sentence is out of view."
4. Delete `PLAN_RESPONSE.md`. Then build Part 1 only.

## Rules for all parts
- Plugin: exactly `@capacitor-community/text-to-speech@8.0.2` (MIT). Version 9 needs Capacitor 9, so do not take the newest. It is plain Java with no `.so` files, so the 16 KB rule is safe.
- Load the plugin with a dynamic `import()`. Main JS stays under 190 KB and CSS under 21 KB.
- Nothing speaks by itself. The voice starts only after a tap.
- Use only voices whose `lang` starts with `en` and whose `localService` is `true`. Never call `openInstall`, and never send the kid to another app.
- Listening never marks a story read and gives no stars. `I read it!` stays the kid's own tap.
- Browser tests need no test code in the app: on the web the plugin uses the browser's `speechSynthesis`. In tests, replace `window.speechSynthesis` and `SpeechSynthesisUtterance` with a fake in `page.addInitScript`. Headless Chromium has no voices, so all other tests see no button.
- Run Playwright tests by name with `-g`, on phone and tablet.

## Part 1: T5b-3a-1 (no change a kid can see)
Files: `package.json` and lock file, the Android files that `npx cap sync android` changes, new `src/content/speechText.ts`, new `src/platform/readAloud.ts`, new `scripts/test-speech-text.mjs`.

**`speechText.ts`** (plain functions, no React):
1. `splitSentences(text)`: the pieces joined together are exactly the same text again. Split after `.`, `!` or `?` (and a closing quote or bracket) when a space and then a capital letter, digit or opening quote follows. Never split after a single capital letter, as in `T. rex` or `S. fatalis`. This one was tested on all 69 stories on both levels (2,277 sentences, longest 164 characters, no text changed):
   `/[\s\S]*?(?:[.!?]+["\u2019\u201d)]*(?=\s+["\u2018\u201c(]?[A-Z0-9])(?<!\b[A-Z]\.)\s+|$)/g`, then drop empty pieces.
2. `toSpoken(sentence)`: the text for the voice only, never shown. After a number, write units in full: `km/h`, `km`, `m`, `cm`, `mm`, `kg`, `%` and `degrees C`, with `1 kilometer` but `2 kilometers`. `-201 degrees` becomes `minus 201 degrees`. `T. rex` becomes `T rex`, and the same for other one letter names. `BC` becomes `B C` and `AD` after a number becomes `A D`. Leave NASA, UNESCO and DNA as they are.
3. A small "say it like this" list, whole words only: moai = `moh eye`, Chicxulub = `cheek shoe loob`, Quetzalcoatlus = `ket sahl koh at luss`, Therizinosaurus = `thair ih zeen oh sore us`. Add no others: the owner listens on a real phone first.
4. `buildSpeech(title, sections)`: an ordered list of `{ section, sentence, spoken, kind }`, with the title, each heading and each body sentence.
Test with Node on every story and both levels: joined sentences equal the original, nothing empty, no unit left after a number, and the `T. rex`, `-201 degrees` and `21,196.18 km` cases.

**`readAloud.ts`**:
1. One player for the whole app: `idle`, `playing` or `paused`, plus which story and which item. Functions: `loadOfflineVoices`, `play(list, startAt)`, `pause`, `resume`, `stop`, `subscribe`.
2. The plugin cannot pause. So speak one sentence at a time: pause is `stop` and remembering the sentence, and resume says that sentence again from its start.
3. Each `speak` gets a number. An answer or error with an old number is ignored, because `stop` leaves the old call hanging on Android and gives an error on the web.
4. Wait about 300 ms after the title and each heading.
5. If a sentence has no answer after 10 seconds plus 150 ms per character, or gives an error, go to `idle` and tell the screen it failed. Never crash.
6. Right after the app starts Android may have no voice list yet: try again after 300, 1000 and 3000 ms. The plugin's `voice` is a position in the full list, so save the `voiceURI` and look up its position again before each play.
7. When the app goes to the background, pause. While playing, ask for `navigator.wakeLock` when it exists, inside a guard, so the screen does not go dark in the middle of a story, and give it back on pause and stop.
Run `npm run build`, `npx cap sync android` and `npm run verify:android`.

## Part 2: T5b-3a-2 (the button)
Files: `ArticleReader.tsx`, new `src/components/ReaderBody.tsx`, new `src/components/ReadAloudButton.tsx`, reader CSS, `en.json`.
1. `ArticleReader.tsx` is over 600 lines: first move the story body (headings, paragraphs, More photos) into `ReaderBody.tsx` with no change on screen.
2. Add the button to the reader bar, before the heart, with the class `reader__tool`. It shows a speaker icon, and a pause icon while playing. Labels: `Read to me`, `Pause`, `Keep reading`. It is there only when an offline English voice was found. It must never push the other bar buttons around: find the voices once per app start and keep the answer.
3. It reads the title, headings and story text at the level on screen. The sentence being read gets a soft highlight. Wrap sentences in spans only while the voice is playing or paused, so the text and the layout stay the same. If the sentence is out of view, scroll it in gently, without motion when reduced motion is on. If the kid scrolls away by hand, do not pull the page back until the next section starts.
4. Stop when the story closes (Back, tab tap, Time's Up), when another story opens, when the level changes, and when Make a fact card opens. Photos and the quiz do not stop it.
5. Sound off: the button looks faded, and a tap shows `Sound is off. Turn it on at the top of Explore.` Turning sound off also stops the voice.
6. At the end, show `Now you read it!` with a button `Go to the top`, once, right under the story text. Hide it when the kid taps it, starts the voice again or opens another story.
7. If the voice fails, show `The voice is not working right now.` and go back to the speaker icon.
Tests with the fake voice: the button plays and pauses, and goes on from the same sentence; Back stops it and closes only one level; no voice means no button; a voice that is not offline means no button; a level change stops it; sound off shows the line; the highlight is on the right sentence; the bar fits at 360x740 with Extra large text; listening to the end does not mark the story read.

## Part 3: T5b-3a-3 (settings and Sound Lab)
Files: new `src/storage/voice.ts`, new `src/components/VoicePanel.tsx`, `ParentsGate.tsx`, `SoundLab.tsx`, `en.json`.
1. Save `wonderbook.voice.v1`: `{ speed, voiceURI }` through `localStore.ts`. With nothing saved, Explorer level reads at 0.85 and Scholar level at 1.0. Do not write that default to storage.
2. A `Read Aloud` panel in Parents' Corner: speed `Slower` or `Normal`, the list of offline English voices named `Voice 1`, `Voice 2` with their country, and a `Try it` button that says one short sentence. Close or Back stops it. A saved voice that is gone falls back to the first one.
3. With no offline voice, the panel shows only this note: `This device has no offline English voice. You can add one in Android settings, under Text-to-speech.`
4. Sound Lab: say the animal's name, then play its call. A second tap stops both. With no voice, or after 3 seconds without an answer, play the call at once. Never say the name in Guess the Sound, because it gives the answer away.
Tests: speed and voice are kept after a reload, the note shows without a voice, the name comes before the call, and the game never says a name.

## Part 4: T5b-3b (read one section)
Files: `ReaderBody.tsx`, `readAloud.ts` only if needed, reader CSS, `en.json`.
1. Beside each section heading, a 56px play button with the label `Read this part: <heading>`. It reads that heading and its text, then stops, with no `Now you read it!`.
2. Only one thing plays at a time. Starting a section stops anything else, and the same button pauses and goes on. While a section plays, the bar button pauses it too.
3. The buttons show only when the bar button shows, and headings keep their place and spacing on phone and tablet, also at 360x740 with Extra large text.
Tests: each section button reads only its own section, starting another one stops the first, Back stops the voice.

## Not in this plan
No word by word highlight, no recorded voices, no reading of facts, quiz or Fact Cards, no new app permissions, and no `Read Myself Only` switch (that is T11).
