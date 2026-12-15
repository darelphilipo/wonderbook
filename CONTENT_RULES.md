# WonderBook Content & Media Fetch Ruleset (`CONTENT_RULES.md`)

This document is the build-time contract for `T14a` (60-article Starter Pack), `T14b` (bundled Expansion Packs), and `Wild Sound Lab` audio assets. Every article, photo, and audio clip must pass these rules before compiling into SQLite FTS5 or `public/media/`.

---

## 1. Pipeline Order (Curated First, Automated Second)

1. **Manifest-Driven Only:** Never scrape random or trending Wikipedia pages. Only fetch topics explicitly listed in `content/manifest.json`.
2. **Source Snapshot Cache:** Save raw Wikipedia extracts and media API responses in `.content-cache/` (gitignored, never shipped in the APK/AAB) so every fact and stat is auditable.
3. **Build-Time LLM Structuring Only:** Use an LLM only at build time to rewrite fetched Wikipedia text into the WonderBook schema below. Zero runtime AI, zero AI-generated or AI-edited images.
4. **Automated QA Gate:** Run a build-time validator before writing `public/media/` or compiling SQLite. Any failing entry halts the build for that item until fixed.

---

## 2. Target Audience & Editorial Tone (Ages 6–12)

- **Language:** Clear, warm **US English** (e.g., *color*, *meters/feet*, *favorite*).
- **Zero Em Dashes:** Never use the em dash character (`—`) anywhere in Kid Mode copy (`title`, `hook`, `body`, `scholarBody`, `facts`, `word_to_know`, `mystery`, `quiz`). Use commas, periods, or parentheses instead.
- **Fact-Grounding:** Every number, date, location, and claim in `at_a_glance`, `body`, `scholarBody`, `facts`, and `quiz` must appear in the cached Wikipedia source text. Do not invent facts or exaggerate numbers.
- **No Homework Voice:** Lead with wonder, concrete comparisons (e.g., *"longer than three school buses"*), and surprising twists.

### Reading-Level Guardrails

| Field | Audience | Target Length | Readability Target | Style Rules |
| :--- | :--- | :--- | :--- | :--- |
| `hook` | Both | 6–14 words | Grade 2–4 | One vivid sentence that makes a kid tap. |
| `body` (`explorer`) | Ages 6–8 | 110–160 words | Flesch-Kincaid Grade 2.0–4.5 | Short sentences (max ~14 words), one idea per sentence, concrete everyday words. |
| `scholarBody` (`scholar`) | Ages 9–12 | 200–320 words | Flesch-Kincaid Grade 5.0–7.5 | Richer vocabulary, mechanisms ("how" and "why"), real measurements and dates. |
| `at_a_glance` | Both | 3–4 key-value pairs | Scannable | Short labels (`Size`, `Speed`, `Habitat`, `Age`, `Distance`) + crisp values. |
| `word_to_know` | Both | 1 term + 1-sentence definition | Grade 3–5 | Define one cool science/history word used in the story. |
| `mystery` | Both | 1–2 sentences (20–40 words) | Grade 3–6 | *"Still a mystery!"* — one real question scientists or historians still haven't solved. |
| `quiz` | Both | 1–2 multiple-choice questions | Grade 3–6 | 3 choices, 1 correct answer, plus a gentle 1-sentence explanation for wrong picks. |

---

## 3. Kid-Safety & Google Play Families Policy Filter

Hard-reject or strip any source section containing:
- Graphic violence, gore, human casualties, torture, or war atrocities (e.g., for Pompeii or Vikings, focus on daily life, ships, archaeology, and engineering—never graphic deaths).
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
- **HARD-REJECT:** Any `NC` (NonCommercial), `ND` (NoDerivs), `Fair Use`, `GFDL-only`, `Copyrighted`, or files missing **both** `author` and `license` metadata.
- **No AI Media:** Reject any Wikimedia file tagged `AI-generated`, `Midjourney`, `DALL-E`, `Stable Diffusion`, or `Synthetic`.

### Image Technical Bar
- **Orientation & Resolution:** Landscape (`width > height`, aspect ratio between `1.25:1` and `1.85:1`), source width `>= 800px`.
- **Output Format:** Resize/crop to `800×533` `.webp`, strip all EXIF/GPS metadata, target `< 120 KB` per plate.
- **Visual Rejects:** Reject SVG maps/flags, text-heavy diagrams, collages, watermarked stock photos, dark/blurry night shots, and black-and-white scans (unless historically iconic like Wright Flyer / Apollo).
- **Existing Starter Plates:** Preserve the 12 existing `.webp` plates in `public/media/articles/` (`has_existing_photo: true` in `manifest.json`) unless manually replaced.

### Audio Technical Bar (`Wild Sound Lab`)
- **Sources:** NASA Audio Collection (Public Domain) and Wikimedia Commons animal/nature field recordings (`CC0`, `PD`, `CC BY`, `CC BY-SA`).
- **Format:** Mono `.opus` or `.mp3`, trimmed to `4–10 seconds`, normalized to `-16 LUFS`, `< 90 KB` per clip.

---

## 5. Attribution & QA Gate Checklist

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
- Any asset uses a non-allowlisted license.
