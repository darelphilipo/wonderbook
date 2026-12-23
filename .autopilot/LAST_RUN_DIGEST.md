# WonderBook Last Run Digest — Run #344
- **Timestamp (UTC):** 2026-12-23T15:39:58.132Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 83 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M TASKS.md
 M public/media/articles/attribution.json
 M public/packs/starter/articles.json
 M public/packs/starter/stories/astronaut-life.json
 M public/packs/starter/stories/black-holes.json
 M public/packs/starter/stories/europa-ocean.json
 M public/packs/starter/stories/great-wall.json
 M public/packs/starter/stories/halleys-comet.json
 M public/packs/starter/stories/international-space-station.json
 M public/packs/starter/stories/james-webb-telescope.json
 M public/packs/starter/stories/northern-lights.json
 M public/packs/starter/stories/pyramids-of-giza.json
 M public/packs/starter/stories/voyager-1.json
 M scripts/pick-starter-photos.mjs
?? public/media/articles/astronaut-life-2-thumb.webp
?? public/media/articles/astronaut-life-2.webp
?? public/media/articles/astronaut-life-3-thumb.webp
?? public/media/articles/astronaut-life-3.webp
?? public/media/articles/black-holes-2-thumb.webp
?? public/media/articles/black-holes-2.webp
?? public/media/articles/black-holes-3-thumb.webp
?? public/media/articles/black-holes-3.webp
?? public/media/articles/europa-ocean-2-thumb.webp
```

## OpenCode Signal / Error Tail
```
 await new Promise(r=>setTimeout(r,500));
- [ ] **T-PHOTO1c (Fetch Extra Photos, 10 Stories per Run):** Do after T-PHOTO4b. Run `node scripts/pick-starter-photos.mjs --extra --only <id>` for 10 stories per run, in pack order, skipping stories that already have 2 extras (a Dinosaurs story with its skeleton from T-PHOTO2b still gets 1 more), then `npm run build`. Open every new photo with the Read tool and check it with the Look Before You Keep list in CONTENT_RULES section 8. If it fails, reject that file with a reason and try the next one. A story may end with 1 or 0 extras when no photo passes every rights and safety rule; never lower the rules to fill the slots. Keep this task in In Progress with a Handoff line `Photos done: <count>/<all stories in the pack>. Next: <id>. Short: <ids with fewer than 2>` until every story in the pack is tried (69 now, with Dogs to Pirates), then move it to Done.
- [ ] **T7a (Sound Lab: Recordings):** Read `.autopilot/research/T7.md` and the sound rules in `CONTENT_RULES.md` first. Bundle real recordings for Blue Whale, Orca, Tiger, Cheetah, Howler Monkey, Cicada, Kookaburra and Owl (no toddler farm animals): 4 to 10 seconds each, same loudness, `.ogg` Opus, with a data file holding animal, habitat, photo, one sourced sound fact and the credit. Skip an animal when no recording passes the license rules, and never lower them. `scripts/validate-content.mjs` fails on a missing file, credit or allowed license. `npm run build` passes.
- [ ] **T-CU1 (Four New Shelves):** Do after T-SCALE7. Add `body`, `earth`, `machines` and `world` to `src/content/shelves.ts` with labels `My Body`, `Wild Earth`, `How It Works` and `Kids Around the World` in `src/i18n/en.json`, one new jewel color token each (add them to DESIGN_SYSTEM section 2 with a contrast check), and a Phosphor duotone icon each. A shelf stays hidden until it has at least 10 stories, so a kid never sees an empty shelf. Badges and the level system pick the new shelves up from the shelf list. Add a check to `npm run build` that fails when `dist` is over 150 MB (Play allows 200 MB). Tests: a hidden shelf has no chip, a seeded shelf with 10 stories shows its chip, card badge color and badge.
146-- Save the top 3 candidates and why each passed or failed in `.content-cache/photos/<id>.json`, so every choice can be checked.
154-- **QA gate:** `scripts/validate-content.mjs` fails on more than 2 extras, a missing file, a bad or missing credit, a wrong file name, a duplicate file, or out-of-range/em-dash `alt` and `caption`.
async function api(params){const u=new URL(API); for(const [k,v] of Object.entries({action:'query',format:'json',formatversion:'2',...params})) u.searchParams.set(k,String(v)); const r=await fetch(u,{headers:UA}); const j=await r.json(); if(j.error) throw new Error(j.error.code+':'+j.error.info); return j;}
async function meta(titles){const out=[];for(let i=0;i<titles.length;i+=25){const batch=titles.slice(i,i+25);const j=await api({prop:'imageinfo',iiprop:'url|size|mime|extmetadata',iiurlwidth:'800',titles:batch.join('|')});for(const p of j.query?.pages||[]){const ii=p.imageinfo?.[0];if(!ii)continue;out.push({title:p.title,w:ii.width,h:ii.height,mime:ii.mime,lic:ii.extmetadata?.LicenseShortName?.value,author:(ii.extmetadata?.Artist?.value||'').replace(/<[^>]*>/g,'').trim().slice(0,60),restrict:ii.extmetadata?.Restrictions?.value,thumb:ii.thumburl,desc:(ii.extmetadata?.ImageDescription?.value||'').replace(/<[^>]*>/g,'').trim().slice(0,120)});}await new Promise(r=>setTimeout(r,600));}return out;}
  await new Promise(r=>setTimeout(r,500));
5429x3612 | Public domain | U.S. Coast Guard photo by Petty Officer 3rd Class Matthew Ab | File:USCGC Bear (WMEC 901) Participates in Operation Nanook (7369387).jpg | Crew members look at the aurora borealis as it's seen from the USCGC Bear (WMEC 901) as it transits northward in Operati
4240x2327 | CC BY 2.0 | NASA's James Webb Space Telescope from Greenbelt, MD, USA | File:A James Webb Space Telescope Mirror Takes a Short Trip (11342363295).jpg | This is the James Webb Space Telescope ETU (engineering test unit) primary mirror segment returning to the cleanroom at 
4233x2854 | CC BY 2.0 | Chris Gunn | File:A "Critical" Lift for the Webb Telescope Mirrors (8000587946).jpg | A forklift gently moves a shipping canister that holds one of the flight mirrors that will fly aboard NASA's James Webb 
2048x1646 | CC BY 2.0 | NASA's James Webb Space Telescope from Greenbelt, MD, USA | File:A "NIRSpec-tacular View" of NASA's Webb Telescope Instrument (14870250567).jpg | A NASA photographer recently captured a "NIRSpec-tacular" photo of an instrument that will fly aboard NASA's James Webb 
1280x1847 | Public domain | NASA's James Webb Space Telescope from Greenbelt, MD, USA | File:55 Cancri e Skies Sparkle Above a Never-Ending Ocean of Lava (46945371062).jpg | Virtually explore the lava oceans of 55 Cancri e via The Exoplanet Travel Bureau's new visualization &amp; poster!  go.n
3053x3816 | CC BY 2.0 | NASA's James Webb Space Telescope from Greenbelt, MD, USA | File:A Clean Tent Over the James Webb Space Telescope (30971672450).jpg | What looks like a teleporter from science fiction being draped over NASA's James Webb Space Telescope, is actually a "cl
4200x2790 | CC BY 2.0 | NASA's James Webb Space Telescope from Greenbelt, MD, USA | File:A "Critical" Lift for the Webb Telescope Mirrors (8023453246).jpg | A forklift gently moves a shipping canister that holds one of the flight mirrors that will fly aboard NASA's James Webb 
1332x900 | CC BY 2.0 | NASA's James Webb Space Telescope from Greenbelt, MD, USA | File:A layer of the James Webb Space Telescope's flight sunshield (25874351971).jpg | This is the Flight Layer 2 membrane of the James Webb Space Telescope sunshield during shape testing, Jan 2016. 
Credit:
1080x720 | CC BY 2.0 | NASA's James Webb Space Telescope from Greenbelt, MD, USA | File:A JWST NIRCam Detector (24852004939).jpg | A James Webb Space Telescope Near Infrared Camera (NIRCam) detector with optical baffles removed. Light is collected in 
8108x2746 | CC BY 2.0 | NASA's James Webb Space Telescope from Greenbelt, MD, USA | File:A FEAST for the eyes (M51 Whirlpool Galaxy) (53151475103).jpg | Ripple effect 🌀
Seen here is a composite image of galaxy M51 (also known as NGC 5194 also known as the Whirlpool) using
2000x2000 | CC BY 4.0 | James Webb Space Telescope | File:29 Cygni b - 55207888170.jpg | A big question about a big object - planet or star?
Webb directly imaged 29 Cygni b, an object 15 times more massive tha
3602x3620 | CC BY 4.0 | James Webb Space Telescope | File:A celebrity cluster in the spotlight - 55062198784.png | Let’s zoom out, like way out! 
In this Webb image of galaxy cluster MACS J1149, we can see over 300 confirmed galaxies (
8791x3336 | CC BY 4.0 | James Webb Space Telescope | File:A dance of dwarf galaxies - 54960149350.jpg | Rockin’ around the galaxies 💃 
Webb took a look at this pair of nearby interacting dwarf galaxies. Dwarf galaxies can g
2104x1781 | CC BY 4.0 | James Webb Space Telescope | File:A fresh look at a classic deep field - 54692963181.png | Hello deep field, our old friend. We've come to look at you again! 👋
Last time we saw this region of the sky, it was th
1280x1309 | CC BY 2.0 | James Webb Space Telescope | File:A duo of starbursts in I Zwicky 18 - 53612916394.jpg | Not all galaxies are spirals!
I Zwicky 18 is an irregular dwarf galaxy smaller than our own, located 59 million light-ye
### extra
1262x831 | Public domain | NASA | File:Crescent Saturn as seen from Voyager 1.jpg | Voyager 1 image of Saturn from 5.3 million km four days after its closest approach. This perspective allows a view of Sa
5469x3383 | FAL | Alchemist-hp (talk) (www.pse-mendelejew.de) | File:Great Sphinx of Giza 9049.jpg | Great Sphinx of Giza.
> build · deepseek-v4.1-flash-free
```
