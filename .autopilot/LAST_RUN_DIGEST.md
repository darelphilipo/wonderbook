# WonderBook Last Run Digest — Run #423
- **Timestamp (UTC):** 2026-12-25T22:11:12.606Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 83 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M content/manifest.json
 M content/review/starter-photos.html
 M content/shipped-ids.json
 M content/words-scholar.txt
 M public/media/articles/attribution.json
 M public/packs/starter/articles.json
 M public/packs/starter/index.json
 M public/packs/starter/search-explorer.json
 M public/packs/starter/search-scholar.json
 M scripts/pick-starter-photos.mjs
?? public/media/articles/beating-heart-2-thumb.webp
?? public/media/articles/beating-heart-2.webp
?? public/media/articles/beating-heart-3-thumb.webp
?? public/media/articles/beating-heart-3.webp
?? public/media/articles/beating-heart-thumb.webp
?? public/media/articles/beating-heart.webp
?? public/media/articles/sneezes-2-thumb.webp
?? public/media/articles/sneezes-2.webp
?? public/media/articles/sneezes-3-thumb.webp
?? public/media/articles/sneezes-3.webp
?? public/media/articles/sneezes-thumb.webp
?? public/media/articles/sneezes.webp
?? public/media/articles/your-brain-2-thumb.webp
?? public/media/articles/your-brain-2.webp
```

## OpenCode Signal / Error Tail
```
          reason: candidate.reason || 'duplicate or failed gate',
    } catch (error) {
      console.warn(`Extra category lookup failed for ${article.id}: ${error.message}`);
        outcome: 'fail',
        reason: `category lookup failed: ${error.message}`,
      } catch (error) {
          `Extra search failed for ${article.id}: ${error.message}`,
 if(!r.ok) throw new Error(r.status);
 console.log(cat, JSON.stringify(info.query?.pages?.[0]?.categoryinfo||info.query?.pages?.[0]?.missing||info.error||''));
 await new Promise(r=>setTimeout(r,1500));
$ node --input-type=module <<'EOF'
const UA='WonderBookContentFetcher/1.0 (https://github.com/darelphilipo/wonderbook; contact: content@wonderbook.example)';
const url='https://commons.wikimedia.org/w/api.php?'+new URLSearchParams({action:'query',format:'json',formatversion:'2',maxlag:'5',generator:'categorymembers',gcmtitle:'Category:Heart models',gcmtype:'file',gcmlimit:'50',gcmnamespace:'6',prop:'imageinfo',iiprop:'url|extmetadata|size|mime',iiurlwidth:'1920'});
const res=await fetch(url,{headers:{'User-Agent':UA}});
const data=await res.json();
for(const p of data.query?.pages||[]){
 const ii=p.imageinfo?.[0]||{}; const m=ii.extmetadata||{};
 const lic=m.LicenseShortName?.value||'';
 const author=(m.Artist?.value||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,80);
 const desc=(m.ImageDescription?.value||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,180);
 console.log(p.title,'|',lic,'|',ii.width+'x'+ii.height,'|',author,'|',desc);
}
EOF
File:Didactic model of a fish heart--FMVZ USP-09.jpeg | CC BY-SA 4.0 | 2592x3872 |  Wagner Souza e Silva  | Didactic model of a fish heart. Teaching model representing different parts of the fish heart on display at the Museum of Veterinary Anatomy, FMVZ USP. This file was published as t
File:Didactic model of an avian heart-FMVZ USP-13.jpg | CC BY-SA 4.0 | 2592x3872 |  Wagner Souza e Silva  | Didactic model of an avian heart. Teaching model representing different parts of the heart on display at the Museum of Veterinary Anatomy, FMVZ USP. This file was published as the 
File:Didactic model of an amphibian heart-FMVZ USP-14.jpg | CC BY-SA 4.0 | 2592x3872 |  Wagner Souza e Silva  | Didactic model of a amphibian heart. Teaching model representing different parts of the heart on display at the Museum of Veterinary Anatomy, FMVZ USP. This file was published as t
File:Herz Mensch vereinfacht.jpg | CC BY-SA 4.0 | 737x746 |  Beat Ruest  | Herz des Menschen, vereinfachtes Modell. 1. Linker Vorhof 2. Linke Kammer 3. Rechter Vorhof 4. Rechte Kammer rot: Sauerstoffreiches Blut blau: Sauerstoffarmes Blut violett: Herzkla
File:Heart Anatomy Model (50692880883).jpg | CC BY 2.0 | 3102x3144 |  YVC Biology Department  | Heart Anatomy
File:Heart Anatomy Model (50693707027).jpg | CC BY 2.0 | 3003x4346 |  YVC Biology Department  | Heart Anatomy
File:Heart Anatomy Model (50693708337).jpg | CC BY 2.0 | 3055x3746 |  YVC Biology Department  | Heart Anatomy
File:Heart Anatomy Model (50693628671).jpg | CC BY 2.0 | 2207x3360 |  YVC Biology Department  | Heart Anatomy
File:Heart Anatomy Model (50692889753).jpg | CC BY 2.0 | 2913x3540 |  YVC Biology Department  | Heart Anatomy
File:Heart Anatomy Model (50693629516).jpg | CC BY 2.0 | 2868x3467 |  YVC Biology Department  | Heart Anatomy
File:Didactic model of an avian heart-FMVZ USP-13 (cropped).jpg | CC BY-SA 4.0 | 2400x3200 |  Wagner Souza e Silva  | Didactic model of an avian heart. Teaching model representing different parts of the heart on display at the Museum of Veterinary Anatomy, FMVZ USP. This file was published as the
> build · deepseek-v4.1-flash-free
```
