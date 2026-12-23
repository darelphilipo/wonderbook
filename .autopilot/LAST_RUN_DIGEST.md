# WonderBook Last Run Digest — Run #351
- **Timestamp (UTC):** 2026-12-23T18:52:05.004Z
- **Outcome:** `main` | **Duration:** 259s | **Exit:** 1
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** 83 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M public/media/articles/attribution.json
 M public/packs/starter/articles.json
 M public/packs/starter/stories/spinosaurus.json
 M public/packs/starter/stories/velociraptor.json
 M scripts/pick-starter-photos.mjs
?? public/media/articles/spinosaurus-3-thumb.webp
?? public/media/articles/spinosaurus-3.webp
?? public/media/articles/velociraptor-2-thumb.webp
?? public/media/articles/velociraptor-2.webp
?? public/media/articles/velociraptor-3-thumb.webp
?? public/media/articles/velociraptor-3.webp
```

## OpenCode Signal / Error Tail
```
}).catch(e=>console.error(e));
  * gate; the search fallback picks the next passing candidate when one fails.
$ timeout 240 node scripts/pick-starter-photos.mjs --extra --only velociraptor 2>&1 | tail -30
      "outcome": "fail",
257:    error(scope, `shot must be one of ${PHOTO_KINDS.join(', ')}`);
1260:    error(scope, 'missing attribution record in public/media/articles/attribution.json');
1499:    error('attribution', 'public/media/articles/attribution.json must be an array');
1520:          error('attribution', `photo "${file}" has no attribution record`);
1536:        error(scope, 'manifest marks has_existing_photo but no attribution record exists');
$ timeout 240 node scripts/pick-starter-photos.mjs --extra --only spinosaurus 2>&1 | tail -30
Error: Free usage limit reached. Connect a provider or subscribe to OpenCode Go to keep going, or switch models.
$ grep -n "more-photo\|photo-row\|aspect-ratio" src/styles/reader.css | head -30
395:  aspect-ratio: 3 / 2;
989:  aspect-ratio: 3 / 2;
> build · deepseek-v4.1-flash-free
$ node -e "
const a=require('./public/packs/starter/articles.json');
const arr=Array.isArray(a)?a:(a.articles||Object.values(a));
console.log(JSON.stringify(arr.find(s=>s.id==='spinosaurus').more_photos,null,2));
console.log('photoAlt', arr.find(s=>s.id==='spinosaurus').photoAlt);
"
[
  {
    "file": "spinosaurus-2.webp",
    "alt": "A Spinosaurus skeleton with a tall sail on its back",
    "caption": "Its real bones in a museum"
  }
]
photoAlt A life-size Spinosaurus model with a tall sail on its back in front of a museum
[PICKED-EXTRAS] spinosaurus: Spinosaurus life restoration based on fossil reconstruction.png
WonderBook extra photo picker
Stories processed: 1, attribution updated: yes, story extras updated: yes
Network this run: 8 requests (0 searches, 1 image downloads)
```
