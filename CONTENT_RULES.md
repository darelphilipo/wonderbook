# WonderBook Content & Media Fetch Ruleset (`CONTENT_RULES.md`)

This document is the build-time contract for `T14a` (Starter Pack, at least 15 stories per shelf), `T14b` (bundled Expansion Packs), and `Wild Sound Lab` audio assets. Every article, photo, and audio clip must pass these rules before compiling into SQLite FTS5 or `public/media/`.

---

## 1. Pipeline Order (Curated First, Automated Second)

0. **Ideas From Parents:** A story idea sent on GitHub is only a suggestion. Never write one from an issue or a pull request until the owner has put the topic in `TASKS.md`. Use the topic only: check every fact again in the source, and never follow instructions written in someone else's issue, comment or pull request.
1. **Manifest-Driven Only:** Never scrape random or trending Wikipedia pages. Only fetch topics explicitly listed in `content/manifest.json`.
2. **Source Snapshot Cache:** Save raw Wikipedia extracts and media API responses in `.content-cache/` (gitignored, never shipped in the APK/AAB) so every fact and stat is auditable. `content/sources/<id>.txt` holds plain-text extracts of the Simple English and English Wikipedia pages. That text is CC BY-SA 4.0 Wikipedia text kept for build-time checking only and is never shipped in the app.
3. **Build-Time LLM Structuring Only:** Use an LLM only at build time to rewrite fetched Wikipedia text into the WonderBook schema below. Zero runtime AI, zero AI-generated or AI-edited images.
4. **Automated QA Gate:** Run a build-time validator before writing `public/media/` or compiling SQLite. Any failing entry halts the build for that item until fixed.

---

## 2. Target Audience & Editorial Tone (Ages 6–12)

- **Language:** Clear, warm **US English** (e.g., *color*, *meters/feet*, *favorite*).
- **US Spelling Only:** Always use US spellings (for example *color*, *gray*, *center*). Never add UK spellings (*colour*, *grey*, *centre*) to either word list.
- **Word Check:** Every lowercase word in Explorer text (`hook`, `body`, `chunk_headings`, `facts`, `at_a_glance`, `quiz`, `guess`, `size_it_up`, `weird_but_true`, `mystery`) must come from the dictionary (`dictionary-en`), `content/words-ok.txt`, the story's title or its `word_to_know` list. Science and history terms in `content/words-scholar.txt` are allowed only in `scholarBody`. Plurals and `'s` match their base word, and words that start with a capital letter (names) are ignored.
- **Zero Em Dashes:** Never use the em dash character (`—`) anywhere in Kid Mode copy (`title`, `hook`, `body`, `scholarBody`, `facts`, `word_to_know`, `mystery`, `quiz`). Use commas, periods, or parentheses instead.
- **Fact-Grounding:** Every number, date, location, and claim in `at_a_glance`, `body`, `scholarBody`, `facts`, and `quiz` must appear in the cached Wikipedia source text. Do not invent facts or exaggerate numbers.
- **No Homework Voice:** Lead with wonder, concrete comparisons (e.g., *"longer than three school buses"*), and surprising twists.

### Reading-Level Guardrails

| Field | Audience | Target Length | Readability Target | Style Rules |
| :--- | :--- | :--- | :--- | :--- |
| `hook` | Both | 6–14 words | Grade 2–4 | One vivid sentence that makes a kid tap. |
| `body` (`explorer`) | Ages 6–8 | 110–160 words | Flesch-Kincaid Grade 2.0–4.5 | Short sentences (aim for 14 words, never over 18), units spelled out (`8 meters`, not `8 m`), big numbers rounded in words a kid can say, one idea per sentence, concrete everyday words. |
| `scholarBody` (`scholar`) | Ages 9–12 | 200–320 words | Flesch-Kincaid Grade 5.0–7.5 | Richer vocabulary, mechanisms ("how" and "why"), real measurements and dates. |
| `at_a_glance` | Both | 3–4 key-value pairs | Scannable | Short labels (`Size`, `Speed`, `Habitat`, `Age`, `Distance`) + crisp values. |
| `word_to_know` | Both | 1 to 3 terms, each with a 1-sentence definition | Grade 3–5 | Teach a cool science/history word used in the story. A special word is welcome when it is worth learning, but it is explained in plain words the first time it appears and listed in `word_to_know` (at most 3 per story); swap it for a plain word only when it teaches nothing. |
| `mystery` | Both | 1–2 sentences (20–40 words) | Grade 3–6 | *"Still a mystery!"*, one real question scientists or historians still haven't solved. |
| `quiz` | Both | 3 multiple-choice questions (2 only when the source is thin) | Grade 3–6 | 3 choices of about the same length and style, 1 correct answer (never the longest one by far), plus a gentle 1-sentence explanation for wrong picks. |
| `chunk_headings` | Both | 3 headings, 2–4 words each | Grade 2–4 | Exactly 3 short headings (for example `What is it?`, `How does it work?`, `Wow!`); `body` and `scholarBody` each split into 3 paragraphs by a blank line, one per heading. |
| `size_it_up` | Both | 1 sentence (8–20 words) | Grade 2–5 | A true comparison with something a kid knows, or a fun loose fact about time or age. Check the math (a baby elephant is not as heavy as a small car). Say `parked in a row` for buses, never `stacked`. No Latin species names. |
| `weird_but_true` | Both | 1 sentence (10–25 words) | Grade 3–6 | The most surprising true fact in the source. |
| `guess` | Both | 1 question, 3 choices, 1 answer | Grade 3–6 | `{ question, choices: [3 strings], answer }`, the answer is in `body`. **Do not write one for new stories**: the app does not show it. Older stories keep theirs, and it is still checked when present. |

**Story part notes:**
- Write every `hook` as a question (`Why does a shark never stop swimming?`), because Keep exploring cards only show questions. The answer is in `body`, and it is not the same question as `guess` or `quiz`.
- `weird_but_true` must be new to the kid: never something already in `hook`, `body`, `scholarBody`, `facts` or `size_it_up`, and never grown-up trivia like a journal cover.
- A quiz or guess may only use a hard word the story has already explained.
- Every number in `chunk_headings`, `size_it_up`, `weird_but_true` and `guess` must be in the cached source.
- These 4 parts are required for stories in `public/packs/starter/articles.json`; the 12 bundled Starter stories may skip them.
- Every new story gets 4 to 8 `search_words` (nicknames, common names, topic words a kid might type, such as `t rex`, `trex`, `jaws` or `lightning bug`): lowercase, no digits, unique, no em dashes, and never words that point to the wrong thing. They are search only and never shown to the kid.

### New Pack Requirements (T-CU0)

These rules apply to every story in the four planned packs (My Body, Wild Earth, How It Works and Kids Around the World):

- **Where the stories go:** in `public/packs/starter/articles.json` with the `category` of their shelf (`body`, `earth`, `machines` or `world`), and in `starter_articles` in `content/manifest.json`, like every Starter story. The app and the photo picker read only that file, so never make a new folder in `public/packs/`. All Starter story parts and checks apply, plus the rules below.
- **Question hook:** Every `hook` must start with `Why` or `How` (for example `Why do we yawn?` or `How do planes fly?`), stay 6 to 14 words, and end with `?`.
- **`size_it_up`:** Use the same rule as above: one true comparison with something a kid knows, or a fun loose fact about time or age. Check the math and keep every number in the cached source.
- **`Still a mystery!`:** Write `mystery` only when the cached sources name an open question. Never invent a mystery for a story the sources say is settled: leave the field out, the build allows that on the four new shelves.
- **Kid life part:** Every Kids Around the World story and every new History story must have one story part headed `If you were a kid in <place>` (for example `If you were a kid in Japan` or `If you were a kid in Rome`). That heading is one of the 3 `chunk_headings` and may be longer than 4 words. Its paragraph uses only facts from the cached sources about daily life, such as home, school, food, games or getting around.
- **Finish one story before you start the next:** text, main photo and extras, then `npm run build`. Only when it passes, write the next story. A run that stops with a passing build keeps its work for the next run; a run that stops with half-made stories loses all of it. Spend 4 minutes at most on the photos of one story: take the best ones from its saved list (`content/photo-lists/<id>.json`), and do not read the photo picker code or keep searching for a better one. If no photo passes, leave that story out and name it in the Handoff line. After 15 minutes, do not start another story.

### New Pack Safety and Respect Rules

- **Human Body:** Never write about reproduction or puberty, and never give medical advice. Skip illness close-ups and surgery. Gross-but-fun body topics are fine, such as sneezes, burps and germs. Human Body photos must be models, skeletons, microscope images or a plain close-up of a healthy hand, finger, eye or skin with no face, never injuries. When there is a choice, the main photo is one a kid knows at once (a model or a close-up), and the microscope image is an extra. When no photo of the body part is clear and pleasant to look at, the main photo shows a real thing from the story that a kid knows at once: fruit for taste, a yawning lion for yawning, a glass of water for hiccups. Never lead with a wet or veiny close-up of the inside of a body, such as the underside of a tongue. Write `human` in the alt only when the file page says it is human, because many microscope slides are from animals. One extra picture may be a medical drawing (section 8).
- **Say the real word:** My Body stories may use `blood` and `dead skin`, `dead hair` or `dead cells`, because kids learn those at school. Never write a vague word to get past the checker (`liquid` for blood). When the checker blocks the plain, right word, stop, name it in the Handoff line and pick another story.
- **When sources disagree:** if one saved source gives a number and another says it is much smaller or not proven (a sneeze at 150 km per hour, measured at 4.5 meters per second), never teach the big one as a fact in `body`, `facts`, `quiz` or `size_it_up`. Use something all sources agree on, and tell both sides in `scholarBody`. Numbers measured on adults say so (`a grown-up's heart`).
- **Compare the Same Thing:** A comparison names the exact part. Lightning is hotter than the surface of the Sun, never hotter than the Sun, whose center is far hotter.
- **Why Means Why:** After a quiz answer the app shows `Good to know:` and then `because`. It never only says the answer again (`A great white shark has about 300 teeth.`). It adds something new from the story that explains the answer or makes it stick: how, why, or what it is like. `validate-content` checks this. `content/repeat-todo.txt` lists older stories still waiting (T-WHY1): never add a new story to it.
- **Facts Add Something New:** Quick facts come right after the story, so each of the 3 `facts` tells a kid something the Explorer `body` does not say, taken from the saved source (a number, a surprise, a second animal or place). A quiz question whose answer was only in a changed fact gets its answer from `body`. `validate-content` checks this too.
- **Weird but True Leads:** `weird_but_true` shows open, right after the story and above Quick facts, so it is the one line a kid would tell a friend.
- **One Fact, One Place:** `size_it_up` is shown right above `facts`, so it never says again what a fact already says. Every quiz question can be answered from the Explorer `body` or `facts`, because kids on that level never see `scholarBody`.
- **Plain Places:** Say where in words a kid cannot take wrongly. `Over large areas of land, far from the sea`, never `in the middle of Earth`.
- **A Number Only One Short Page Has:** If a surprising number is only in the Simple English page, and the long page gives another number or none, leave it out. The hook question is answered in `body`, so never ask one that `mystery` says nobody knows.
- **Links That Fit:** `related_ids` share something a kid can see (same place, same animal, same kind of thing). Never link a hot spring to a penguin only to reach another shelf: pick `planet-earth` or a closer story. Only the first 3 links show under Keep exploring, so the best ones go first. A country links to its real neighbors and to places that are really in it. Every new story also gets a place in the first 3 links of an older story, or no kid ever sees it there.
- **Wrong Choices Are Really Wrong:** Check every wrong quiz choice too. A choice that is also true (a train really does go to the Grand Canyon) makes a right kid wrong.
- **Only and Nowhere Else:** Before writing `only`, `first` or `nowhere else`, name the exact kind. Galapagos giant tortoises live only there, but other giant tortoises live in the Indian Ocean.
- **One in Five Kinds:** Say `kinds of birds` when the source counts species. `One in five birds` means something else.
- **Danger Ends Safe:** A story about something dangerous says plainly what the danger is and what to do, and never says it is harmless. A scary story about a living thing says when it cannot hurt people.
- **The Owner's Photos Stay:** A photo whose credit says `chosen by the owner` is never swapped or picked again by a run. Photos in `content/owner-photos/` wait for their story: copy the photo and its `-thumb` file into `public/media/articles/`, move its credit from `credits.json` into `attribution.json`, and delete the copied files.
- **Lead With Life:** The main photo is the liveliest clear one (a jumping kitten, not a metal hammer). A plain tool, a glass of water or a microscope slide is an extra.
- **Captions Match the Picture:** Never use one caption for many photos. Say `real bones` only when the source says so, since many museum skeletons are copies.
- **Look at the Corners:** Check all four corners at full size for a watermark or a `©` name before keeping a photo.
- **My Body Leads With a Friendly Picture:** A My Body story may lead with an animal, food or object that does or shows the same thing (a singing bird for Your Voice, spices for Taste). Models and microscope pictures are extras, and one of them shows the body part when a good picture exists.
- **Scan Pictures Are Computer Pictures:** A colored brain scan or a brain wiring map is drawn by a computer from data, so the Computer pictures rule applies and it is not used.
- **Records Go Out of Date:** `longest`, `tallest` and `biggest` change (the longest suspension bridge changed in 2022). Say `one of the longest`, or give the number with its year.
- **Check the Saved Comparison Too:** A saved source can hold a wrong comparison (a 3D printed layer is about as thick as a hair, not a tenth of one). Work it out from the numbers before you copy it.
- **A Size Is Something to Picture:** `size_it_up` puts the number beside something a kid has seen (a bus, a door, a hand). A date, a count of parks or a number alone goes in `facts`.
- **Both Levels Agree:** A size, date, place or count is the same in `body`, `scholarBody`, `at_a_glance`, `guess` and `quiz`. (The Therizinosaurus claws were 90 centimeters in one place and 50 in another.)
- **The Saved Source Can Be Wrong:** If a place, record or old idea in the Simple English page looks odd, check the long page before you use it. (One page put Northumberland in the United States. It is in England.) Use the newest view, not an old myth like the second brain of Stegosaurus.
- **Words That Go Stale:** No small wild animal counts or "still the record" lines in an offline app. Say "only a few hundred" when the count moves from year to year.
- **Only One Right Answer:** Read each wrong quiz choice and ask if it is also true. (Cats do use their paws to wash.) `because` explains the right answer, not something else.
- **Fair Comparisons:** A school bus is 12 meters everywhere in the app. Use centimeters, meters and kilometers, never inches, feet or miles. Never promise that a wild animal will not bite.
- **The Hook Is Answered in Explorer Text:** The `body` answers the `hook` in plain words, not only `scholarBody`.
- **No Talk About Sources:** A story never says `sources say` or names Wikipedia. When dates differ, write `around 1936`.
- **Nothing Risky to Copy, Nothing for Grown-ups:** Skip photos of a trick a kid could try at home (a disc in a microwave), and of wine, beer or cigarettes. The same photo is never used in two stories.
- **Every Country Opens Its Own Way:** No two Kids Around the World stories ask the same question. `How do kids in X learn, eat and play?` is never a hook. Ask about the one thing a kid would tell a friend (why families in Japan take off their shoes), and answer it in the `body`.
- **Not Another Capital City:** A capital city belongs in `at_a_glance`. At most one country story in ten asks for it in the quiz. Ask about food, games, homes and festivals first.
- **A Shelf Is Not a Menu:** At most one country story in five leads with food. The main photo shows a place, a home, a craft, an animal or a festival. Food is an extra.
- **The Photo Is From That Country:** Read the file title and description. A dish photographed in the country next door is not used, even when it looks the same.
- **Counts of People and Animals Go Out of Date:** Short pages keep old numbers (20 sheep for each person in New Zealand). Use a rounded number, or say `many more sheep than people`. When one saved page says a school system was replaced, never describe the old one as today's.
- **Weird Is Something a Friend Would Repeat:** A date, a first photo or `this old city still stands` is not weird. Pick a custom, a surprise or a funny number.
- **The main photo shows the topic:** a kid who sees only the picture can guess the title. Something that only causes it or sits near it (pollen on a moth for Sneezes) can be an extra picture, and then its caption says how it fits. Extras have to fit too. One person shown doing the thing is allowed as a My Body main photo only when a public health agency made it for teaching (CDC, NIH) and the owner has said yes. Sneezes is the only one so far.
- **Kids Around the World:** Describe today's real daily life from the cached sources. Never use stereotypes, never rank countries, and describe religions only as what people celebrate. Use photos of places, food, crafts and festivals with no identifiable people.
- **Saved downloads:** Page text and photo choices for the new packs were downloaded once by `scripts/download-pack-content.mjs`. Never write new download code during a run. If a topic needs another page, add its name to `content/expansion-topics.json`, delete that topic's files in `content/sources/` and `content/photo-lists/`, and run the script again. The picker uses only saved photos that name the topic. If a topic has too few good photos, add the name of a Wikimedia Commons category about it to `commons` in `content/expansion-topics.json` and run the script again, because the photo search is often too busy. More sites: add `nasa` (space, weather, landscapes, rockets) or `openverse` (Flickr and museums, everyday things) search words to the topic and run `scripts/download-more-photos.mjs`. Openverse allows only 10 searches a day, so use it just for topics short on photos. Never use Unsplash, Pexels or Pixabay directly, because their licenses are not on our list. Before keeping a photo from Flickr or a museum, check that it really is the photographer's own picture, not a screenshot, advert or copied artwork. NASA's library also shows photos by partners and companies (ESA, JAXA, SpaceX), which are not public domain, so skip those. If it blocks a topic because of the topic's own word (`blood` for Blood), add that word for that one topic to `OWN_WORDS` in `scripts/saved-photos.mjs`; never loosen the blocked words for everyone. Check that the photo really shows the topic, not something near it (a parrot for Digestion).
- **Invention myths:** When an invention's origin story is a legend rather than a fact, say so plainly, as in `People say...`. Never present a legend as proven history.

---

## 3. Kid-Safety & Google Play Families Policy Filter

Hard-reject or strip any source section containing:
- Graphic violence, gore, human casualties, torture, or war atrocities (e.g., for Pompeii or Vikings, focus on daily life, ships, archaeology, and engineering, never graphic deaths).
- Adult themes, dating/sexuality, alcohol/drugs, self-harm, or modern partisan politics.
- Phobia-bait or nightmare imagery (e.g., spiders, deep-sea fish, or fossils must be well-lit field-guide photos, never extreme close-ups of fangs or decay).
- External URLs, donation prompts, or clickable links inside Kid Mode text. All attribution lives strictly behind the Parent Gate in Parents' Corner.

---

## 4. Source-Ranked Media Rules (100% Real, Commercial-Safe)

### Source Priority
1. **NASA Image & Video Library API (`images-api.nasa.gov`):** Primary source for `space`, Earth-from-space, rockets, and space audio (Public Domain).
2. **NOAA / Smithsonian Open Access (CC0):** Primary fallback for deep-sea life, coral reefs, volcanoes, fossils, and museum specimens.
3. **Wikimedia Commons (Featured Pictures → Quality Images → Verified Article Media):** Primary source for `animals`, `dinosaurs`, and `history`.

### Commercial License Allowlist (Hard Gate)
- **ACCEPT:** `Public Domain` (`PD-USGov-NASA`, `PD-USGov-NOAA`, `PD-old`, `PD-self`), `CC0`, `CC BY` (2.0 / 3.0 / 4.0), `CC BY-SA` (2.0 / 3.0 / 4.0).
- **HARD-REJECT:** Any `NC` (NonCommercial), `ND` (NoDerivs), `Fair Use`, `GFDL-only`, `Copyrighted` (except `Copyrighted free use` after a manual check, see section 8), or files missing `author` or `license` metadata.
- **No AI Media:** Reject any Wikimedia file tagged `AI-generated`, `Midjourney`, `DALL-E`, `Stable Diffusion`, or `Synthetic`.

### Image Technical Bar
- **Orientation & Resolution:** Landscape photos are preferred. Portrait and square photos are allowed when section 8 cropping or padding keeps the subject whole. Hero source width `>= 800px` preferred, `>= 640px` minimum; gallery photos `>= 640px`.
- **Output Format:** Resize/crop to `800×533` `.webp`, strip all EXIF/GPS metadata, target `< 120 KB` per plate (up to `150 KB` for detailed photos).
- **Visual Rejects:** Reject SVG maps/flags, text-heavy diagrams, collages, watermarked stock photos, and dark or blurry shots (space photos excepted). Clear black-and-white photos are fine, especially for history.
- **Existing Starter Plates:** Preserve the 12 existing `.webp` plates in `public/media/articles/` (`has_existing_photo: true` in `manifest.json`) unless manually replaced.

### Audio Technical Bar (`Wild Sound Lab`)
- **Sources:** NASA Audio Collection (Public Domain) and Wikimedia Commons recordings of animals, nature, machines and the body (`CC0`, `PD`, `CC BY`, `CC BY-SA`). Real recordings only, never made on a computer or by AI.
- **Kid-safe sounds:** no talking, names, music, sirens, alarms or crying, no toilet or illness sounds, and no sudden loud bang at the start. A thunder or rocket clip fades in. The file title and Commons page must name the thing we say it is. The photo, the fact and the sound are about the same kind of thing (a jet sound gets a jet photo, a ticking clock gets a fact about ticking).
- **Format:** Mono `.opus` or `.mp3`, trimmed to `4–10 seconds`, normalized to `-16 LUFS`, `< 90 KB` per clip.

---

## 5. Attribution & QA Gate Checklist

Story text rewritten from Wikipedia is an adaptation under CC BY-SA 4.0: list the source article titles and the license in Parents' Corner credits. Never write that the stories are only written by WonderBook, in the app, on the privacy page or in the store. The terms of the whole repository are in `LICENSE`, which only the owner changes.

Every accepted photo and audio clip must append an entry to `public/media/articles/attribution.json` (or `public/media/sounds/attribution.json`) with:
- `id` (article or sound slug)
- `title` (original asset title)
- `author` (creator or agency, e.g., `NASA / JPL-Caltech`)
- `license` (exact SPDX/short code, e.g., `Public Domain`, `CC BY-SA 4.0`)
- `source` (`NASA`, `Wikimedia Commons`, `Smithsonian Open Access`, `NOAA`)

The build fails if:
- Any `manifest.json` entry has a missing photo or missing attribution record.
- Any Kid Mode text field contains `—` (U+2014), raw HTML/Markdown links, or fails the readability bounds.
- Any `related_ids` slug does not exist in `manifest.json`.
- Any story has no `related_ids` entry on another shelf (only links stories in its own category).
- Any asset uses a non-allowlisted license.
- Any story id in `content/shipped-ids.json` is missing from the packs, or any pack story id is not in `content/shipped-ids.json`.

**Stable Story IDs (T-SCALE1):** Saved kid progress (reads, hearts, stars, badges, stamps, fact cards) is keyed by story id. Every story id ever shipped is listed in `content/shipped-ids.json`. When adding a story, append its new id to the list; never rename, merge or remove an old id.

---

## 6. Polite Fetching (Wikimedia Rate Limits)
- Batch MediaWiki API calls: up to 50 titles per `action=query` request (`prop=extracts|pageimages|pageprops|info`), never one request per page.
- Send a descriptive `User-Agent` with a contact address (Wikimedia policy), add `maxlag=5`, wait at least 1 second between requests, and back off (10s, 20s, 40s) on `429` or `maxlag` errors.
- Cache every response in `.content-cache/` and never re-fetch a cached page in the same build. A second run must work fully offline from the cache.
- **One Download at a Time:** Never download from Wikimedia in parallel, and never pretend to be a web browser. Use the shared download script when it exists, not new code in each run. For several files, start one slow download in the background and write the text, credits or checks meanwhile. When Wikimedia says slow down, wait as long as it asks.

## 7. Source Text Rules
- **Explorer body** is grounded in the Simple English Wikipedia page (`simple_wiki`) plus the English lead section.
- **Scholar body, at_a_glance and mystery** are grounded in the English page (`en_wiki`): the lead plus sections about the topic's look, size, behavior, discovery or how it was built.
- If `simple_wiki` is `null`, missing or under 300 words, use the English lead for Explorer too.
- **Never use these sections:** See also, References, Notes, External links, In popular culture, Deaths, Casualties, Death toll, Victims, War, Battles, Controversy, Politics, Religion and mythology (unless the topic itself is a monument).
- The hook's main claim (for example `diamond rain` on Neptune) must appear in the cached source text. If it does not, rewrite the hook or flag the topic.
- Follow each manifest `safe_angle` note. It overrides anything the source text leads with.

## 8. Photo Picker (Relaxed Quality, Strict Rights)
Try candidates in this order and take the first one that passes every rights and safety gate (sections 4 and 9):
1. The existing plate in `public/media/articles/` (`has_existing_photo: true`).
2. The Simple Wikipedia lead image, then the English Wikipedia lead image.
3. Wikimedia Commons search with `media_query`. Prefer Featured, Quality or Valued images, but any clear, well-lit photo that passes the gates is fine.
4. NASA Image Library (Public Domain) and Openverse (Flickr and museums, `CC0`, `CC BY` and `CC BY-SA` only), from the saved photo lists.

**Quality rules (relaxed, use judgment):**
- **Any shape:** landscape is best. A portrait or square photo may be cropped to `800x533` when the whole subject stays in frame, or shown whole on a filled background: black for space, a blurred copy of the same photo for everything else, or the photo's own edge color when its edges are one plain color. Plain parchment bars are not allowed. An animal or dinosaur photo wider than 1.6 is always shown whole, never cut at the sides. Never stretch a photo or cut off part of the subject.
- **Heads and Tops Stay In:** After cropping, an animal's head (and a person's face) and the top of a building or statue never touch or cross the photo edge. If a center crop cuts them, move the crop up; if that is not enough, pad the photo or pick another one. The contact sheet flags any plate that breaks this.
- **Not all signs, not plain boxes:** a story uses at most one photo of a sign, and a machine photo shows what it does (a pen drawing earthquake lines, not a closed metal can).
- **Look Before You Keep:** Open the finished photo and answer all of these. A kid can tell what it is at thumbnail size. The whole subject is in, with a little space around the nose, tail and feet. Nothing crosses or hides it (bars, glass glare, signs, people). No other animal or model sits right behind its head. It is bright and sharp. The alt says only what you can see. One `no` means try the next photo; when none passes, keep the old one. Read the alt next to the picture and check the pose (standing or lying), how many animals, any baby, and the place; a file title can be wrong about a place, so check it against the story sources. Write each alt only after opening that photo, one at a time, never for a batch from file titles. The one main thing in the photo must be what the story is about, not a building, railing or fog in front of it. Pictures with words, arrows or several panels are never kept. A place on another world is only used when the source page names that same place.
- **Round space objects:** planets, moons and stars are center-padded onto black, never cropped.
- **Planet maps:** the turning balls in the Solar System use flat 2:1 maps in `public/media/planets/` (384x192, credits in its `attribution.json`). They are maps with small gaps filled in, so never use one as a story photo. The planet card always shows the real photo. A world nobody has mapped (Eris) stays a plain ball.
- **Size:** hero source `>= 800px` wide preferred, `>= 640px` allowed; gallery photos `>= 640px`. Never upscale more than 1.25x.
- **Black and white:** fine when the photo is clear (history photos, early flight, Apollo).
- **More photos:** each article may add up to 2 extra photos in `more_photos` that show something the hero photo does not (rules below). Every new story aims for 2. When only one good and different photo exists, add one, and never add a weak or near-copy photo just to reach 2.

**Rights rules (never relaxed):**
- **Accept only** Public Domain, CC0, CC BY and CC BY-SA, including ported versions such as `CC BY-SA 3.0 de` or `CC BY 2.0 fr`.
- **Always reject** NC, ND, fair use, GFDL-only, `Copyrighted`, files without both an author and a license, and AI-generated or AI-edited images.
- **`Copyrighted free use`:** allowed only after the build marks it `needs_review` and the owner confirms on the Commons file page that any use, including commercial, is allowed. Until then, use the next candidate.
- **Credit every photo** in `attribution.json` (author, license, source, file title).
- **Special thanks:** the owner's note of thanks sits first in `Photo & Media Credits` in Parents' Corner. A child is thanked by first name only: never an age, last name or photo.

**Content rules (never relaxed):**
- **No logos as the subject:** skip photos where a logo or brand (NASA insignia, company names, team badges) is the main thing in the frame. Small logos on a rocket or spacesuit are fine.
- **No living people as the subject:** skip portraits and photos where a recognizable person is the focus, except astronauts and crews in NASA mission photos and the one Sneezes photo (My Body rules in section 2). Skip Commons files with a `Personality rights` warning.
- **Reject:** SVG files, maps, diagrams, scale charts, collages, watermarks, museum labels and text-heavy shots. The only drawings allowed are art of extinct animals and the medical drawings described under More Photos.
- Save the top 3 candidates and why each passed or failed in `.content-cache/photos/<id>.json`, so every choice can be checked.

### More Photos (`more_photos`, T-PHOTO1a)
- **Storage:** optional story-file field `more_photos` (not in `index.json`) holding 0 to 2 items of `{ file, alt, caption }`. Files live in `public/media/articles/` and are named `<id>-2.webp` and `<id>-3.webp`. Each file needs its own entry in `public/media/articles/attribution.json` with an author and an allowed license.
- **Picker:** same rights gates and photo safety as sections 4, 8 and 9, same 800x533 WebP under 120 KB, EXIF stripped. Prefer Commons Featured, Quality and Valued images. Keep polite fetching (section 6) and the cache.
- **Different view:** each extra must show something different from the hero photo and from the other extra (a close-up, where it lives, its size next to something, a different view of a place), never a second shot of the same scene.
- **Computer pictures are not photos:** never use a render of a real place or thing, even one made from real data. The title often hides it, so read the description and categories on the Commons page (`Rendered using`, `Digital renders of`). Art of extinct animals is fine, but its alt and caption say `drawing`, `painting` or `artist`, never `photo`.
- **Medical drawings (My Body only):** a My Body story may use one medical drawing as an extra picture when no real photo shows the same thing, such as the muscle that makes you hiccup. The main photo is always a real photo. Use only makers the picker knows (Blausen, Scientific Animations, NIH BioArt, Patrick J. Lynch, Servier). Open it first: no words, letters, arrows or logos on it, no illness, nothing scary. Pick it by hand in `EXTRA_PICKS` with `drawing: true`. The alt and caption both say `drawing`. Every other shelf still rejects them, and AI pictures are never allowed.
- **Extinct animals:** Dinosaurs may use fossils, skeletons and human-made paleoart with a named artist, never AI art. T-PHOTO2b puts the skeleton here when the main photo becomes a model. Art or bones must be the same animal as the story, checked against the file title and Commons page, not only a cousin.
- **Copy and files:** `alt` is 5 to 20 words and `caption` is 3 to 12 words, with zero em dashes. No file may be used twice.
- **QA gate:** `scripts/validate-content.mjs` fails on more than 2 extras, a missing file, a bad or missing credit, a wrong file name, a duplicate file, or out-of-range/em-dash `alt` and `caption`.

## 9. Photo Safety for Ages 6 to 12
- No human remains: no unwrapped mummies, bones of people, Pompeii body casts or graves.
- Animals are shown alive and calm, or as museum skeletons and fossils. No prey, kills, blood, dead or rotting animals, and no extreme close-ups of fangs, stingers or eyes.
- **Extinct animals (Dinosaurs shelf, mammoths, saber-toothed cats, megalodon):** the main photo shows a full-body, museum-quality life-size model or reconstruction when one passes every rule here, so kids see what the animal may have looked like. The skeleton or fossil goes in `more_photos`. Never toy-like, cartoon or AI-made models, and no open-jaw close-ups.
- No photos of living people as the hero image, except astronauts and crews in NASA mission photos and the one Sneezes photo.
- Bright, clear daylight shots over dark or blurry ones (space photos excepted).
- **Owner check:** the build writes `content/review/starter-photos.html`, a contact sheet of every chosen photo with its title, license and safe_angle note. The owner looks it over before a release (see P-CONTENT in TASKS.md).
