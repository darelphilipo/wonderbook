# WonderBook Last Run Digest — Run #447
- **Timestamp (UTC):** 2026-12-26T15:11:14.980Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 83 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M TASKS.md
 M content/manifest.json
 M content/review/starter-photos.html
 M content/shipped-ids.json
 M public/media/articles/attribution.json
 M public/packs/starter/articles.json
 M public/packs/starter/index.json
 M public/packs/starter/search-explorer.json
 M public/packs/starter/search-scholar.json
 M scripts/pick-starter-photos.mjs
?? public/media/articles/inside-the-earth-2-thumb.webp
?? public/media/articles/inside-the-earth-2.webp
?? public/media/articles/inside-the-earth-3-thumb.webp
?? public/media/articles/inside-the-earth-3.webp
?? public/media/articles/inside-the-earth-thumb.webp
?? public/media/articles/inside-the-earth.webp
?? public/media/articles/sahara-desert-2-thumb.webp
?? public/media/articles/sahara-desert-2.webp
?? public/media/articles/sahara-desert-3-thumb.webp
?? public/media/articles/sahara-desert-3.webp
?? public/media/articles/sahara-desert-thumb.webp
?? public/media/articles/sahara-desert.webp
?? public/packs/starter/stories/inside-the-earth.json
```

## OpenCode Signal / Error Tail
```
1740:      if (relatedId === article.id) error(scope, 'related_ids must not point to itself');
1742:        error(scope, `related_ids references unknown id "${relatedId}"`);
629-  error(
if(pack.articles.some(a=>a.id==='sahara-desert')) throw new Error('already exists');
if(manifest.starter_articles.some(a=>a.id==='sahara-desert')) throw new Error('manifest exists');
Plates: 0 kept, 1 picked, 110 skipped, 0 failed
    error(scope, `${field} has ${words} words (expected ${min}-${max})`);
    error(
    error(scope, `${field} must be 1 sentence (found ${sentences.length})`);
754-    error(scope, `${field} contains kid-safety flagged word "${unsafe}"`);
Inneres eines Schabono 4.jpg | CC BY-SA 2.0 de | Ludwig Winklhofer 17:13, 18. Feb. 2008 (
Isolierte-Völker.png | CC BY-SA 4.0 | Fährtenleser
Morpho deidamia (2872427300).jpg | CC BY-SA 2.0 | yakovlev.alexey from Moscow, Russia
Rio Solimoes and Rio Negro.JPG | CC BY-SA 4.0 | Dr. Seuthberg
Neon tetra 333.jpg | CC BY-SA 4.0 | Warrieboy
Operação Hymenaea, Julho-2016 (29399454651).jpg | CC BY 2.0 | Ibama from Brasil
THE BIG MINE IN AMAZON RAINFOREST BRAZIL - panoramio.jpg | CC BY 3.0 | James Martins
Parc amazonien de Guyane, une balade à Saül.jpg | CC BY-SA 4.0 | Melanie Dinane
Terra Indígena Porquinhos, Maranhão (38928905194).jpg | CC BY 2.0 | Ibama from Brasil
Walking tree.jpg | CC BY-SA 4.0 | Richard Hardy
Tatiana Espinosa Shihuahuaco1.jpg | CC BY 2.0 | Gianella Espinosa
Ratio of water discharge of the main tributaries.jpg | CC0 | River.discharge
The Marañon or Amazon River with the Mission of the Society of Jesus WDL1137 crop.png | Public domain | Fritz, Samuel (1654-1724). The engraving
Confluence of the Amazon and Topajos Rivers, Brazil, South America (NASA s43-152-000b) | Public domain | NASA
Mouths of the Amazon River, Brazil, South America (NASA s43-151-141) | Public domain | NASA
Mouths of the Amazon River, Brazil, South America (NASA STS046-80-009) | Public domain | NASA
Mouth of the Amazon River as seen from STS-58 (NASA STS058-107-083) | Public domain | NASA
The Amazon River (NASA iss069e033689) | Public domain | NASA
The Ucayali River in the lowland Amazon rainforest of central Peru (NASA iss074e0492148) | Public domain | NASA
Skylab (NASA 7045828) | Public domain | NASA
NASA's EMIT Scans the Amazon River in Northern Brazil (NASA PIA26417) | Public domain | NASA/JPL-Caltech
Mouth of the Amazon (NASA PIA02643) | Public domain | NASA/GSFC/JPL, MISR Team
Manaus, Brazil (NASA PIA03851) | Public domain | NASA/GSFC/METI/ERSDAC/JAROS, and U.S./Ja
A Merging of Pale and Dark (NASA PIA02642) | Public domain | NASA/GSFC/JPL, MISR Team
Global Accounting of Earth's River Storage and Flow (NASA PIA26119) | Public domain | NASA
```
