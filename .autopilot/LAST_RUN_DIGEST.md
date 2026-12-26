# WonderBook Last Run Digest — Run #427
- **Timestamp (UTC):** 2026-12-26T04:39:56.569Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 83 tokens
- **Review:** OFF | **Build:** fail | **Smoke E2E:** skip

## Changed Files
```
M .autopilot/state.json
 M content/manifest.json
 M content/review/starter-photos.html
 M content/shipped-ids.json
 M content/words-scholar.txt
 M public/packs/starter/articles.json
 M scripts/pick-starter-photos.mjs
?? public/media/articles/bones-and-skeleton-thumb.webp
?? public/media/articles/bones-and-skeleton.webp
```

## Build Error Tail
```
> wonderbook@0.1.0 build
> node scripts/validate-content.mjs && node scripts/check-css-tokens.mjs && node scripts/check-grounding.mjs && madge --circular --extensions ts,tsx src && jscpd src --min-lines 8 --min-tokens 60 --threshold 1 && tsc --noEmit && node scripts/build-story-files.mjs && node scripts/build-search-index.mjs && vite build && node scripts/check-dist-size.mjs && node scripts/check-no-story-text.mjs && size-limit
validate-content: 8 problem(s) found:
  - [attribution] photo "bones-and-skeleton.webp" has no attribution record
  - [pack:starter:bones-and-skeleton] missing attribution record in public/media/articles/attribution.json
  - [pack:starter:muscles] missing bundled photo "public/media/articles/muscles.webp"
  - [pack:starter:muscles] missing thumbnail "public/media/articles/muscles-thumb.webp"
  - [pack:starter:muscles] missing attribution record in public/media/articles/attribution.json
  - [pack:starter:skin] missing bundled photo "public/media/articles/skin.webp"
  - [pack:starter:skin] missing thumbnail "public/media/articles/skin-thumb.webp"
  - [pack:starter:skin] missing attribution record in public/media/articles/attribution.json
```

## OpenCode Signal / Error Tail
```
2428-  } catch (error) {
2429-    // The search is often too busy. One good saved photo is better than none.
2431-    throw error;
2460-  if (data?.error) {
2461-    throw wikimediaApiError('Commons search error', data);
2503-  if (data?.error) {
2504-    throw wikimediaApiError('Commons title error', data);
function get(url){return new Promise((res,rej)=>{https.get(url,{headers:{'User-Agent':UA}},r=>{let s='';r.on('data',d=>s+=d);r.on('end',()=>res(s))}).on('error',rej);});}
 await new Promise(r=>setTimeout(r,1100));
267:    error(scope, `shot must be one of ${PHOTO_KINDS.join(', ')}`);
339:    error(scope, `shot must be one of ${PHOTO_KINDS.join(', ')}`);
Plates: 0 kept, 1 picked, 77 skipped, 0 failed
updated
111:  'bones-and-skeleton': 'Model of a skeleton, Europe, 1701-1800 Wellcome L0057348.jpg',
112:  muscles: 'Muscle Tissue Skeletal Muscle Fibers (28089114338).jpg',
113:  skin: 'Skin section.jpg',
123:  'bones-and-skeleton': ['Model of a skeleton Europe 1701-1800 Wellcome'],
124:  muscles: ['Muscle Tissue Skeletal Muscle Fibers Berkshire'],
125:  skin: ['Skin section Pathologist without beard'],
1666:  'bones-and-skeleton': [
1678:  muscles: [
1685:      fileTitle: 'Wax male figure showing the muscles of the body, Florence, I Wellcome L0058030.jpg',
1686:      alt: 'A wax model in a glass case shows the muscles of the body',
1687:      caption: 'A wax model of the body muscles',
1690:  skin: [
1693:      alt: 'A microscope image shows the layers of human skin in gold and brown',
1694:      caption: 'Human skin layers under a microscope',
1697:      fileTitle: 'Histology of collagen of skin - low magnification.jpg',
1698:      alt: 'A microscope image shows the purple outer layer of skin over pink tissue',
1699:      caption: 'The outer layer of skin up close',
> build · deepseek-v4.1-flash-free
$ node scripts/pick-starter-photos.mjs --only bones-and-skeleton
[PICKED] bones-and-skeleton: Model of a skeleton, Europe, 1701-1800 Wellcome L0057348.jpg
WonderBook starter photo picker
Network this run: 2 requests (1 searches, 1 image downloads)
```
