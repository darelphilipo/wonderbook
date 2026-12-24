# WonderBook Last Run Digest — Run #388
- **Timestamp (UTC):** 2026-12-24T20:20:32.930Z
- **Outcome:** `no-op` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** OFF | **Build:** skip | **Smoke E2E:** skip

## Changed Files
```
M .autopilot/state.json
```

## OpenCode Signal / Error Tail
```
  const { story, error } = useStory(article.id);
    "error": "The animal sounds could not be loaded right now.",
  "error": {
- [ ] **T-CU1 (Four New Shelves):** Do after T-SCALE7. Add `body`, `earth`, `machines` and `world` to `src/content/shelves.ts` with labels `My Body`, `Wild Earth`, `How It Works` and `Kids Around the World` in `src/i18n/en.json`, one new jewel color token each (add them to DESIGN_SYSTEM section 2 with a contrast check), and a Phosphor duotone icon each. A shelf stays hidden until it has at least 10 stories, so a kid never sees an empty shelf. Badges and the level system pick the new shelves up from the shelf list. Add a check to `npm run build` that fails when `dist` is over 150 MB (Play allows 200 MB). Tests: a hidden shelf has no chip, a seeded shelf with 10 stories shows its chip, card badge color and badge.
- [ ] **T-FETCH1a (One Shared Download Script):** Do after T-CU1, before any T-CU2 task. `scripts/fetch-starter-sources.mjs` and `scripts/pick-starter-photos.mjs` each have their own download code, and sounds have none (run #376 wrote new code each time, got `429` errors and ran out of time). Move the waiting, retry, `Retry-After`, cache and `User-Agent` code into one `scripts/lib/wikimedia.mjs` and use it in both scripts. It sends one request at a time across the whole process, asks for up to 50 files in one request for licenses, authors and sizes, and asks for photos only in the standard sizes listed at https://w.wiki/GHai. Add `scripts/download-media.mjs <list.json>` for photo and sound files, which can run in the background, writes to `.content-cache/` and skips files already there. When Wikimedia says slow down, print `Wikimedia asked us to wait`, never the words `429` or `too many requests`, because the workflow reads those as the AI model's own limit and adds a 30 minute rest. Tests use a fake server, no real network: two calls never overlap, a wait is respected, 51 files make 2 requests, a second run makes none. Both old scripts still give the same output from cache.
- [ ] **T-FETCH1b (Page Names & Early Download):** Do after T-FETCH1a. (1) Give each of the 130 topics in the four new packs in `content/manifest.json` its `id`, `en_wiki` and `simple_wiki` page names, looked up 50 at a time with redirects followed. Check that each page is about the topic and not a list of meanings, and use `null` when there is no Simple page. (2) Add `scripts/prefetch-content.mjs`. The workflow already runs it before the 22 minute clock when the file exists. It reads `TASKS.md`; if the next task (In Progress first, then the top of the Queue) is not a T-CU2 task it exits at once. Otherwise it takes the next 3 topics with no story yet from that pack and downloads their page text and photo candidates through `scripts/lib/wikimedia.mjs`. It writes only to `.content-cache/`, stops by itself after 4 minutes, keeps what it has, and always exits 0, so a slow network never stops a run. Tests with a small fake `TASKS.md` and manifest: a normal task downloads nothing, a T-CU2a task picks the right 3 topics, a failed download still exits 0.
- Each list in content carries a "source" field; validate-content fails a list without one. No external links in Kid Mode.
    src=open(f,errors='ignore').read().replace('\n',' ')
    src=open(p,errors='ignore').read().replace('\n',' ')
    src=open(f'content/sources/{id}.txt',errors='ignore').read().replace('\n',' ')
 - by the pirate captain Samuel Bellamy. The wreck was found off the coast of Cape Cod, Massachusetts, buried under 10 ft to 50 ft feet of sand, in depths ranging from 16 ft to 30 ft feet deep, spread for four miles, parallel to the 
## planet-earth
 - untains, valleys, and trenches. The deepest place is the Mariana Trench in the Pacific Ocean, about 10,925 meters (35,843 feet) below sea level. The tallest mountain on land is Mount Everest, rising 8,848 meters (
 - ountains, deserts, plains, plateaus, and other landforms. The lowest exposed point is the Dead Sea, 418 meters (1,371 feet) below sea level. The highest point is Mount Everest, which rises 8,848 meters (29,029
 - we are conscious of is the Challenger Deep in the Mariana Trench in the Pacific Ocean. It is about 10971 m below sea level, but, again, there are probably places at the bottom of the Arctic Oc
 - lateaus, and a globe-spanning mid-ocean ridge system. The terrain of the ocean floor has an average depth of roughly 3.8 km. A compositing|composite image of Earth with an opaque cloud cover, making the
## pompeii
 - e and buildings of Pompeii were covered in up to twelve different layers of tephra, in total, up to 6 m deep. Archaeology in 2023 showed that some buildings collapsed due to one or more ea
## pyramids-of-giza
 - of the three main chambers and the only one dug into the bedrock beneath the pyramid. Located about 27 m below base level, it measures roughly 16 royal cubit north-south by 27 royal cubit ea
 - aft or Perring's Shaft. The uppermost part may have ancient origins, about 2 m squared in width and 1.5 m in depth, diagonally aligned with the chamber. Caviglia and Salt enlarged it to the dept
 - h of about 3 m. In 1837 Vyse directed the shaft to be sunk to a depth of 50 ft, in hopes of discovering the chamber encompassed by water that Herodotus allude
## roman-aqueducts
 - ection conduits, approximately 0.7 m (2.3 ft) wide and 1.5 m (5 ft) high internally, running 0.5 to 1 m beneath the ground surface, with inspection-and-access covers at regular intervals. Con
## saturn-rings
 - re mass than the Earth's core. Above the core is a thicker layer of metallic hydrogen that is about 30000 km deep. Above that layer is a region of liquid hydrogen and helium. Saturn has a natu
 - B Ring is the largest, brightest, and most massive of the rings. Its thickness is estimated as 5 to 15 m and its optical depth varies from 0.4 to greater than 5, meaning that >99% of the light passing throu
## stonehenge
 - joints – a woodworking method, again. Each standing stone was around 4.11 m high, 2.13 m wide, and 1.06 m deep, weighing around 26tons. Each had clearly been worked with the final visual eff
 - ous related monuments. Also included in the discovery is that the cursus track is terminated by two 5 m wide, extremely deep pits, whose purpose is still a mystery. In July 2020, a study led by David Nas
## terracotta-army
 - ce exposed to Xi'an's dry air and can flake off in just four minutes. Four main pits approximately 7 m deep have since been uncovered in the site excavations. These are located approximat
## viking-longships
 - rn Jutland. It measured 77 feet (23.5 m) long, a little over 11 feet (3.5 m) wide and about 4 feet (1.2 m) deep. The ship was sunk(and filled with weapons between 350 and 400 AD. Unlike the H
> build · deepseek-v4.1-flash-free
```
