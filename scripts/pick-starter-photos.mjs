#!/usr/bin/env node
/**
 * Pick and build the Starter Pack photo plates (T14a-2).
 *
 * Follows CONTENT_RULES.md sections 4, 8 and 9:
 * - keeps the 12 existing plates (except the replaced Emperor Penguin plate)
 * - tries cached Simple/English Wikipedia lead images, then Wikimedia Commons search
 * - accepts only Public Domain / CC0 / CC BY / CC BY-SA media with an author
 * - rejects NC, ND, GFDL-only, Copyrighted, AI, SVG/diagram/collage, living-person
 *   portraits and kid-unsafe imagery
 * - writes 800x533 WebP plates (< 120 KB target, EXIF stripped) to
 *   public/media/articles/, updates attribution.json, saves candidate notes in
 *   .content-cache/photos/<id>.json and writes content/review/starter-photos.html
 * - with `--extra`, picks up to 2 extra `more_photos` plates per story
 *   (`<id>-2.webp`, `<id>-3.webp`), each different from the hero photo, and
 *   adds their `more_photos` copy to public/packs/starter/articles.json
 * - with `--model`, picks a full-body museum-quality life-size model or
 *   museum reconstruction for a Dinosaurs story, moves the old skeleton/fossil
 *   hero to `<id>-2.webp` as the first `more_photos` item, keeps its credit
 *   with the new path, and updates both thumbnails
 * - with `--rerender --only <id-or-file-stem>`, re-renders the same source
 * - with `--review-only`, refreshes the review sheet from saved credits (no network)
 *   from `attribution.json` with the current render rules, updating the plate,
 *   its thumbnail and its `notes` line without picking a new photo
 *
 * Usage:
 *   node scripts/pick-starter-photos.mjs [--only <article-id>] [--refresh]
 *   node scripts/pick-starter-photos.mjs --extra --only <article-id>
 *   node scripts/pick-starter-photos.mjs --model --only <article-id>
 *   node scripts/pick-starter-photos.mjs --rerender --only <id-or-file-stem>
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { writeThumbForPhoto } from './make-thumbs.mjs';
import { isAllowedLicense } from './validate-content.mjs';
import {
  detectPhotoKind,
  isBodyStory,
  medicalDrawing,
  PHOTO_KINDS,
} from './photo-kind.mjs';
import { isOnTopic, topicStems, withoutOwnWords } from './saved-photos.mjs';
import {
  ROUND_SPACE_IDS,
  photoNotesFor,
  renderModeFor,
} from './photo-render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST_PATH = path.join(ROOT, 'content', 'manifest.json');
const CACHE_DIR = path.join(ROOT, '.content-cache');
const SOURCE_DIR = path.join(CACHE_DIR, 'sources');
const MEDIA_CACHE_DIR = path.join(CACHE_DIR, 'media');
const PHOTO_CACHE_DIR = path.join(CACHE_DIR, 'photos');
const SEARCH_CACHE_DIR = path.join(PHOTO_CACHE_DIR, 'search');
const DOWNLOAD_CACHE_DIR = path.join(PHOTO_CACHE_DIR, 'downloads');
const ARTICLES_DIR = path.join(ROOT, 'public', 'media', 'articles');
const ATTRIBUTION_PATH = path.join(ARTICLES_DIR, 'attribution.json');
const PACK_ARTICLES_PATH = path.join(ROOT, 'public', 'packs', 'starter', 'articles.json');
const REVIEW_PATH = path.join(ROOT, 'content', 'review', 'starter-photos.html');

const USER_AGENT =
  'WonderBookContentFetcher/1.0 (https://github.com/darelphilipo/wonderbook; contact: content@wonderbook.example)';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const NASA_API = 'https://images-api.nasa.gov/search';
const MIN_REQUEST_GAP_MS = Number(process.env.WONDERBOOK_FETCH_GAP_MS ?? 1500);
const BACKOFF_MS = (() => {
  const raw = process.env.WONDERBOOK_FETCH_BACKOFF_MS;
  if (raw === undefined) return [10_000, 20_000, 40_000];
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0
    ? [value, value, value]
    : [10_000, 20_000, 40_000];
})();
/** Wikimedia only renders standard thumbnail widths; 1920 matches the saved lists. */
const PHOTO_WIDTH = 1920;
const MIN_CATEGORY_PASSING = 5;
const MAX_CATEGORY_SUBCATEGORIES = 8;
const PLATE_WIDTH = 800;
const PLATE_HEIGHT = 533;
const TARGET_BYTES = 120 * 1024;
const MAX_BYTES = 150 * 1024;

/** Existing plates that must be replaced (the old one is black-and-white and crops heads). */
const REPLACE_EXISTING = new Set(['emperor-penguin']);

/** Owner-curated file picks (still checked against every rights and safety gate). */
const PREFERRED_FILES = {
  'emperor-penguin': 'EmperorPenguin 2005 2592.JPG',
  'viking-longships': 'VIKING LONGSHIP "SEA STALLION" ARRIVES IN DUBLIN.jpg',
  'woolly-mammoth': 'Siegsdorfer Mammut.jpg',
  'chicxulub-asteroid': 'Meteor Crater (153703723).jpeg',
  'giant-squid':
    'Museo Nacional de Ciencias Naturales (Madrid)-Architeuthis.jpg',
  pompeii: 'Forum (Pompeii) and the Vesuvio.jpg',
  'terracotta-army': '2016 Qin Shihuang Terracotta Warriors, Pit 1.jpg',
  therizinosaurus: 'Therizinosaurus 6 by johnson mortimer-da8hjx0.jpg',
  'mars-rovers': "PIA24836 Perseverance's Selfie at Rochette.jpg",
  'how-planes-fly': 'American Boeing 737-800 N923NN DCA VA1.jpg',
  rockets: 'Atlantis taking off on STS-27.jpg',
  submarines: 'AtlantisVIISubmarineClip3494.jpg',
  'microraptor': 'ROM green Microraptor gui model 3491.jpg',
  'voyager-1': 'Voyager.jpg',
  'pangolin': 'Philippine Pangolins by Gregg Yan.jpg',
  'jumping-spider': 'Maratus volans 152652557.jpg',
  'cats': 'Siam lilacpoint.jpg',
  'pirates': 'Pirate Ship (10257622805).jpg',
  'kids-life-india': 'Dosa Classic.jpg',
  'kids-life-iceland': 'Islandská kuchyně.jpg',
  'kids-life-australia': 'Fish and Chips Ocean Foods Drummoyne.jpg',
  'kids-life-kenya': 'Kenyan swahili dish.jpg',
  'kids-life-mexico': '001 Tacos de carnitas, carne asada y al pastor.jpg',
  'kids-life-china': 'Baozi Chengdu.JPG',
  'kids-life-canada': 'MapleSyrupProduction.jpg',
  'kids-life-norway': 'Får i kål.jpg',
  'kids-life-mongolia': 'Buuz.jpg',
  'kids-life-morocco': 'Moroccan tajine with meat.jpg',
  'kids-life-indonesia': 'Bali fruit stall 2.JPG',
  'kids-life-italy': 'Championship Gelato.jpg',
  'kids-life-nigeria': 'Jollof rice and Dodo.jpg',
  'kids-life-greenland': 'Nuuk, Greenland (P-070650-00-07).jpg',
  'kids-life-new-zealand': 'Pavlova garnished with cream and strawberries.jpg',
  'kids-life-vietnam': 'Vietnamese family daily meal.jpg',
  'kids-life-argentina': 'Empanadas argentinas de carne cortada a cuchillo y al horno.jpg',
  'kids-life-finland': 'Lohikeitto.jpg',
  'kids-life-nepal': 'Plateful of Momo in Nepal.jpg',
  'kids-life-philippines': 'Pansit canton.jpg',
  'kids-life-ethiopia': 'Injera with eight kinds of stew.jpg',
  'kids-life-chile': 'Empanada de pino.jpg',
  'kids-life-turkey': 'Manti of Kayseri.jpg',
  'kids-life-ireland': 'Irish Beef Stew (34046928633).jpg',
  'homes-around-the-world': 'Jurty na stepie pomiędzy Ułan Bator a Karakorum 03.JPG',
  'school-lunches': 'Home made Bento.jpg',
  'games-kids-play': 'DeltaKite.JPG',
  'how-kids-get-to-school': 'Blue Bird TC2000RE.jpg',
  'saying-hello': '1 namaste greeting statue in Bali Indonesia.jpg',
  'festivals-of-light': 'Yi peng sky lantern festival San Sai Thailand.jpg',
  'money-around-the-world': 'Frankfurt, Geldmuseum, Rai stone.jpg',
  'breakfasts-around-the-world': 'Waffles with Strawberries.jpg',
  'pets-around-the-world': 'Melopsittacus undulatus - English Budgie and American Parakeets.jpg',
  'kids-day-celebrations': '150425 Koinobori Chizu Tottori pref Japan01bs.jpg',
  'sneezes': 'Sneeze.JPG',
  'beating-heart': 'Dresden, Deutsches Hygiene-Museum, anatomisches Modell, Herz.jpg',
  'your-brain': 'Model of a human brain, Europe, 1801-1850 Wellcome L0057095.jpg',
  'how-memory-works': 'Anatomical model of human brain, Wellcome L0010008.jpg',
  'sleep-and-dreams': 'Door open; empty bed with pillow and side pillow 01.jpg',
  blood: 'Humanrbc1000x.jpg',
  'bones-and-skeleton': 'Homo sapiens skeleton - MUSE.JPG',
  muscles: 'Wax male figure showing the muscles of the body, Florence, I Wellcome L0058030.jpg',
  skin: 'Hand of a Teenage Boy.png',
  'eyes-and-color': 'Human eye with limbal ring, anterior view.jpg',
  'ears-and-balance': "Close up of man's ear.jpg",
  'taste-and-tongue': 'Vietnamese fruit.jpg',
  teeth: '06-10-06smile.jpg',
  'gut-microbes': 'Lactobacillus (Gram+).jpg',
  'germs-and-immune-system': 'Human neutrophil ingesting MRSA.jpg',
  hiccups: 'A glass of water (Flickr f0fd7f52)',
  yawning: 'Bristol.zoo.lion.yawns.arp.jpg',
  reflexes: 'Airmen perform flight medicine exams 120502-F-YG608-016.jpg',
  fingerprints: 'Fingerprint detail on male finger in Třebíč, Třebíč District.jpg',
  dna: 'Estrazione DNA (cropped).jpg',
  'hair-and-nails': 'Blackhair10.jpg',
  'lungs-and-breathing':
    'Things About Me - Thinktank Birmingham Science Museum - lungs (8614750864).jpg',
  goosebumps: '2003-09-17 Goose bumps.jpg',
  'left-or-right-handed': 'Leftie crochet.jpg',
  'body-water': 'DicWater.jpg',
  'your-voice': 'Human Larynx Model (50692885828).jpg',
  earthquakes: 'Kluft-photo-Carrizo-Plain-Nov-2007-Img 0327.jpg',
  'ice-caves': 'Inside an icecave (2005).jpg',
  'mariana-trench': 'Limiting Factor floating on the water surface.jpg',
  rainbows: 'Double-alaskan-rainbow.jpg',
  'inside-the-earth':
    'Lherzolite mantle xenolith in basalt (Afton Basalt Flow Upper Pleistocene, 15-20 ka; Kilbourne Hole Crater, Aden-Afton Basalt Field, Potrillo Volcanic Field, southwestern New Mexico, USA) (15013320336).jpg',
  'sahara-desert':
    'Libya 4608 Idehan Ubari Dunes Luca Galuzzi 2007.jpg',
  'amazon-rainforest': 'Amazon CIAT (2).jpg',
  crystals: 'Citrine 1 (Russie).jpg',
  diamonds: 'HopeDiamondwithLighting2.JPG',
  'grand-canyon': 'Grand Canyon NP-Arizona-USA.jpg',
  'mount-everest': 'Close Up View of Mount Everest from Kala Patthar (5644 m) in 2023-IMG-3485.jpg',
  antarctica: 'Fryxellsee Opt.jpg',
  'galapagos-islands': 'Galapagos (47395199751).jpg',
  'zombie-ant-fungi': 'Ophiocordyceps unilateralis - Denis Zabin - 407452035.jpeg',
  quicksand: 'Quicksand in Courthouse Wash (9737357112).jpg',
  'rogue-waves': 'Wea03621 - Flickr - NOAA Photo Library.jpg',
  'salt-flats': 'Salar de Uyuni-5 (53641294827).jpg',
  'suspension-bridges': 'Golden Gate Bridge as seen from Battery East.jpg',
  'maglev-trains': 'A maglev train coming out, Pudong International Airport, Shanghai.jpg',
  'how-gps-works': 'GPS-0012 San Diego Air & Space Museum.jpg',
  elevators: 'Schindler 330A hydraulic elevator interior with cascading doors.jpg',
  'undersea-tunnels': 'TGV TMST 3011-2 - Sortie Tunnel sous la Manche à Coquelles.jpg',
  bicycles: 'Loaded touring bicycle.JPG',
  'x-rays': 'X-RayOfNeedlefish-1.jpg',
  penicillin: 'Il Penicillium in piastra.jpg',
  'microwave-oven': '1971rr4.jpg',
  'sticky-notes': 'Postitmosiac.jpg',
  'silly-putty': 'Big dsc05433.jpg',
  braille: 'Reading Braille.jpg',
  earmuffs: 'Velvet mink earmuffs (1).jpg',
  trampoline: 'Trampoline with enclosure.jpg',
  'light-bulbs': 'Carbonfilament.jpg',
  batteries: 'Pila di Volta.jpg',
  fridges: 'Open refrigerator with food at night.jpg',
  zippers: 'Two Way Open Ended Zipper.jpg',
  'printing-press': 'Gutenberg press.png',
  telescopes: 'Hubble telescope 2009.jpg',
  clocks: 'Matthew Norman carriage clock with winding key.jpg',
};

/** Extra Commons searches for topics whose generic query returns drawings only. */
const EXTRA_QUERIES = {
  'giant-squid': ['Giant squid model museum'],
  'pangolin': ['Philippine Pangolins'],
  'jumping-spider': ['Maratus volans'],
  'how-memory-works': ['anatomical model human brain Wellcome', 'brain model museum'],
  'sleep-and-dreams': ['bedroom bed pillow', 'sleeping cat bed'],
};

/** Files that look like photos at a glance but are hand-drawn or off-topic. */
const REJECT_FILE_KEYS = new Map([
  ['viking longship.png', 'hand-drawn illustration, not a photo'],
  [
    'reconstrucción del felino dientes de cimitarra.jpg',
    'scimitar-toothed cat, not a Smilodon, so its long teeth are missing',
  ],
  ['asteroid mining (7680749368).jpg', 'off-topic equipment photo'],
  [
    'sfearthquake3b.jpg',
    'burning city with people after the 1906 earthquake, not kid-safe',
  ],
  [
    'shown here may 22, 2013, is an aerial view of homes destroyed by a tornado in moore, okla 130522-f-ie715-379.jpg',
    'destroyed homes after a tornado, not kid-safe',
  ],
  [
    'robin williams (6451555147).jpg',
    'person with a mascot costume, not an emperor penguin',
  ],
  [
    'robin williams (6451568981).jpg',
    'person with a mascot costume, not an emperor penguin',
  ],
  [
    'cheetah in habitat at national zoo 02.jpg',
    'cheetah feeding on meat behind a fence',
  ],
  [
    'zoolog. inst. hro-20160411 195759.jpg',
    'museum plaque, not a bee photo',
  ],
  ['braun max 1850 rostock 1.jpg', 'museum plaque, not a bee photo'],
  [
    'great white shark (14730744390).jpg',
    'tail is cut off at the right edge',
  ],
  ['nature timespiral.png', 'timeline diagram, not a tardigrade photo'],
  ['occhio canocchia.png', 'labeled eye diagram, not a photo'],
  [
    'when sand is your home (5285862938).jpg',
    'photo of a fish, not a mantis shrimp',
  ],
  [
    'odontodactylus scyllarus 108286947.jpg',
    'watermark over the photo',
  ],
  [
    'odontodactylus scyllarus (14326467056).jpg',
    'watermark over the photo',
  ],
  [
    '2016, wakatobi, the zoo, peacock mantis shrimp (31350506661).jpg',
    'watermark over the photo',
  ],
  [
    'taxidermied pangolin, held by polish customs authorities, warsaw chopin airport, april, 2019.jpg',
    'taxidermy behind glass with a museum label',
  ],
  ['manis javanica 101596.jpg', 'watermark over the photo'],
  [
    'grrlscientistnhmlondonspiritcollectiontour.jpg',
    'tentacle sucker close-up in a jar, not clear at thumbnail size',
  ],
  [
    'giant squid paper - animals exhibition, british library.jpg',
    'museum display with a text label, not a squid photo',
  ],
  [
    'narwhal tusk tubule.jpg',
    'microscope close-up of a tusk opening, not clear for kids',
  ],
  [
    'ice in the kane basin, greenland (modis 2019-06-03).jpg',
    'satellite ice image, does not show a narwhal',
  ],
  [
    'martian impact crater karzok based on day themis.png',
    'labeled crater map with an inset globe, not a clear photo',
  ],
  [
    'calderas of olympus mons based on themis day ir.png',
    'labeled caldera map with an inset globe, not a clear photo',
  ],
  [
    'layers in a scarp on olympus mons on mars (43112638185).jpg',
    'computer render (Rendered using Autodesk Maya), not a photo',
  ],
  [
    'close-up of jupiter’s great red spot (december 2023 to march 2024) (heic2412a).jpg',
    'labeled eight-panel montage with text',
  ],
  ['aldrin apollo 11 original.jpg', 'helmet top touches the photo edge'],
  ['first flight3.jpg', 'same first-flight scene as the hero photo'],
  ['firstflight 2 cropped.jpg', 'second shot of the same first-flight scene as the hero'],
  ['roman space telescope to scale with tyrannosaurus rex (svs14856 - new color t-rex for scale).jpg', 'digital space visualization with a 3D T. rex model, not a photo'],
  ['thomas tyrannosaurus skull.jpg', 'open-jaw teeth close-up fills the frame, too scary for kids'],
  ['large adult t rex skull - custer rex - museum of the rockies.jpg', 'open-jaw skull close-up with teeth fills the frame, too scary for kids'],
  ['inferred tyrannosaurus rex footprint (laramie formation, upper cretaceous; parfet prehistoric preserve, golden, colorado, usa) 1.jpg', 'footprint shape is not clear at thumbnail size'],
  ['triceratops royal tyrrell (retouched).jpg', 'another white-background skeleton, too close to the skeleton extra'],
  [
    'wdc - ankylosaurus tail club.jpg',
    'museum anatomy label with text and glass reflection beside the fossil',
  ],
  [
    'hell creek dinosaurs and pterosaurs by durbed.jpg',
    'digital painting collage of many species, not one clear Ankylosaurus view',
  ],
  [
    'maastrichtian american dino size 01.jpg',
    'labeled size comparison chart with a grid and many animals',
  ],
  [
    'maastrichtian american dino size 02.jpg',
    'labeled size comparison chart with a grid and many animals',
  ],
  [
    'ankylosaurus estimated size 01.png',
    'size comparison diagram with a human silhouette and text',
  ],
  [
    'ankylosaurus size.jpg',
    'size comparison chart with a human silhouette and text',
  ],
  [
    'ankylosaurus scale.png',
    'size comparison diagram with a human silhouette and text',
  ],
  [
    'size comparsion between a saurophaganax and an ankylosaurus.jpg',
    'size comparison chart with text labels',
  ],
  [
    'upper cretaceous hell creek dinosaur census.png',
    'pie chart diagram, not a dinosaur photo',
  ],
  [
    'hell creek formation fauna.png',
    'labeled diagram of many species, not a clear Ankylosaurus view',
  ],
  [
    'hell creek formation fauna - bluetrike.png',
    'labeled diagram of many species, not a clear Ankylosaurus view',
  ],
  [
    'cladogram ankylosauridae.jpg',
    'cladogram diagram, not a dinosaur photo',
  ],
  [
    'akainacephalus cladogram1.jpg',
    'cladogram diagram, not a dinosaur photo',
  ],
  [
    'akainacephalus cladogram2.jpg',
    'cladogram diagram, not a dinosaur photo',
  ],
  [
    'zipelta sanjuanensis 0108804 g006.png',
    'cladogram diagram, not a dinosaur photo',
  ],
  [
    'ankylosaurus armor.png',
    'osteoderm placement diagram, not a dinosaur photo',
  ],
  [
    'ankylosaurus head 47.jpg',
    'partial head drawing, not a full-body view',
  ],
  [
    'ankylosaurus, brown 1908- fig. 18.png',
    'old scientific figure of bones on a plain background, not a clear photo',
  ],
  [
    'anodontosaurus and (b) ankylosaurus tail clubs.jpeg',
    'two-panel labeled fossil diagram, not a clear photo',
  ],
  [
    'ankylosaurus excavation.jpg',
    'black-and-white excavation shot with annotations, not a clear fossil view',
  ],
  [
    'ankylosaurus magniventris armor plate - museum of the rockies.jpg',
    'close-up of a single fossil plate on black, hard to tell what it is at thumbnail size',
  ],
  [
    'hatzegopteryx-witton-and-naish-2017.png',
    'labeled multi-panel diagram of a different pterosaur, not Quetzalcoatlus',
  ],
  [
    'arambourgiania, nyctosaurus and quetzalcoatlus scale.jpg',
    'size comparison chart of several pterosaurs',
  ],
  [
    'pterosauria infobox panoply.png',
    'collage of six pterosaurs with labels, not one clear photo',
  ],
  [
    'pterosauria journal.pbio.2001663.g020.png',
    'scientific multi-panel figure with labels and graphs',
  ],
  [
    'azhdarchwingshapewittonnaish2008.png',
    'labeled wing-shape diagram, not a clear photo',
  ],
  [
    'azhdarchwingshapewittonnaish2008-ar.png',
    'labeled wing-shape diagram with text, not a clear photo',
  ],
  [
    'quetzscale1.png',
    'size comparison diagram with a human silhouette and text',
  ],
  [
    'quetzscale1-ru.png',
    'size comparison diagram with a human silhouette and text',
  ],
  [
    'soaring styles.png',
    'size comparison and soaring diagram, not a clear photo',
  ],
  [
    'national fossil day 2018 artwork.png',
    'poster logo artwork with text, not a clear photo',
  ],
  [
    'hell creek dinosaurs.jpg',
    'collage of many dinosaurs and pterosaurs, not one clear Quetzalcoatlus',
  ],
  [
    'ttt cretaceous (2).png',
    'group scene with many animals, not one clear Quetzalcoatlus',
  ],
  [
    'aff quetzalcoatlus - longrich et al 2018.png',
    'multi-panel labeled vertebra figure, not a clear animal view',
  ],
  [
    'quetzalcoatlus northropi arm.jpg',
    'partial wing bone fossil, not a clear whole animal view',
  ],
  [
    'cast of quetzalcoatlus northropi humerus 01 - pterosaurs flight in the age of dinosaurs.jpg',
    'close-up of a single fossil arm bone, not clear for kids',
  ],
  [
    'cast of quetzalcoatlus northropi humerus 02 - pterosaurs flight in the age of dinosaurs (45709583652).jpg',
    'close-up of a single fossil arm bone, not clear for kids',
  ],
  [
    'cast of quetzalcoatlus northropi humerus 03 - pterosaurs flight in the age of dinosaurs (45759908831).jpg',
    'close-up of a single fossil arm bone, not clear for kids',
  ],
  [
    'placa de la réplica del quetzalcoatlus northropi en el museo del meteorito (progreso, yucatán).jpg',
    'museum sign plaque, not a clear Quetzalcoatlus view',
  ],
  [
    'life restoration of a group of giant azhdarchids, quetzalcoatlus northropi, foraging on a cretaceous fern prairie.png',
    'scene shows a caught baby dinosaur, not calm for kids',
  ],
  [
    'ankylosaurus; from offensive weapons and means of defense of fossil vertebrates (abel 1908).png',
    'old black-and-white scientific drawing, not a clear view',
  ],
  [
    'therizinosaurus size.png',
    'numbered size comparison chart with a grid and labels',
  ],
  [
    'therizinosaurus scale.png',
    'size comparison chart with a human silhouette and grid',
  ],
  [
    'therizinosauridae size comparison.png',
    'size comparison chart of several species with a human silhouette',
  ],
  [
    'largesttheropods - highlight tyrannosaur.png',
    'size comparison chart with many dinosaurs and text',
  ],
  [
    'therizinosaurus by johnson mortimer-da8hjr5.jpg',
    'dark close-up of a head on a dark background, not a bright full view',
  ],
  [
    'therizinosaurus, tylocephale & adasaurus.jpg',
    'group scene with three different dinosaurs, not one clear Therizinosaurus',
  ],
  [
    'therizinosaur skeletons.jpg',
    'skeletons-to-scale diagram comparing several animals',
  ],
  [
    'therizinosaurus ungual specimens.png',
    'labeled scientific diagram of isolated bones, not a clear photo',
  ],
  [
    'therizinosaurus igm 100 45 diagram.png',
    'labeled skeletal diagram, not a clear photo',
  ],
  [
    'therizinosaurus arm diagram.png',
    'labeled scientific arm diagram, not a clear photo',
  ],
  [
    'therizinosaurus ungual morphology.png',
    'close-up bone diagram figure, not clear for kids',
  ],
  [
    'therizinosauria unguals comparison.png',
    'comparison figure with several bone photos and labels',
  ],
  [
    'therizinosaurus ungual functional test.jpg',
    'biomechanics test diagram, not a clear photo',
  ],
  [
    'therizinosaurus-kralle.jpg',
    'small label card with text and scale drawing below the claw',
  ],
  [
    'therizinosaurus td.png',
    'black background with the head near the top edge, not a bright full view',
  ],
  [
    'therizinosaurus cheloniformis.jpg',
    'fossil behind glass glare with a museum label card beside it',
  ],
  [
    'therizinosaurus.png',
    'transparent cutout on black with head and tail near the edges',
  ],
  [
    'therizinosaurus claws lateral.jpg',
    'dark museum shot of a mounted claw, not bright or clear',
  ],
  [
    'therizinosaurus.jpg',
    'washed-out museum arm fossil behind metal rods, same view as the hero',
  ],
  [
    'therizinosaurus claw.jpg',
    'glass display case with reflections and a museum text label',
  ],
  [
    'grünau i almtal welserhütte karrenfeld unidentified megalodus unidentified lichens.jpg',
    'rock with lichens and a bivalve shell, not a shark tooth',
  ],
  [
    'megalodon shell.jpg',
    'fossil bivalve shell, not the Megalodon shark',
  ],
  [
    'phacops e megalodon.jpg',
    'trilobite and bivalve fossils, not the Megalodon shark',
  ],
  [
    'kuhtrittmuscheln dachstein.jpg',
    'fossil bivalve shells in rock, not the Megalodon shark',
  ],
  [
    'fossili delle dolomiti - muse.jpg',
    'museum display of several small fossils, not a shark tooth',
  ],
  [
    'megalodonten.jpg',
    'bivalve shell fossils in stone, not the Megalodon shark',
  ],
  [
    '20160829 megalodont, steinernes meer, nationalpark berchtesgaden (dsc06620).jpg',
    'bivalve fossil in rock, not the Megalodon shark',
  ],
  [
    '20160829 megalodont, steinernes meer, nationalpark berchtesgaden (dsc06621).jpg',
    'bivalve fossil in rock, not the Megalodon shark',
  ],
  [
    'megalodon marianii.jpg',
    'bivalve fossil, not the Megalodon shark',
  ],
  [
    'las grandes bestias marinas - museo de historia natural.jpg',
    'museum sign with sea animal models, not a shark tooth fossil',
  ],
  [
    'fossile di megalodon nella gola del torrente novella.jpg',
    'bivalve fossil in rock, not the Megalodon shark',
  ],
  [
    'megalodon sp - dolomia principale.jpg',
    'bivalve fossil, not the Megalodon shark',
  ],
  ['stegosaurus willow sculpture - coates english willow visitor centre 2025-07-26.jpg', 'outdoor willow art sculpture with a sign, not a museum model'],
  ['ultrasauros scapulocoracoid 1.jpg', 'fossil bone in a glass case with a label, not clear for kids'],
  [
    'apollo 11 lunar module cropped and shaded.jpg',
    'cropped and shaded edit with the module cut off at the bottom',
  ],
  [
    "ingenuity on perseverance rover's belly.jpg",
    'black frame edges and the folded helicopter is hard to see',
  ],
  ['neptune full.jpg', 'same full-disk view as the hero photo'],
  [
    'maratus mungaich jean and fred hort 3.jpg',
    'legs are cut off at the left photo edge',
  ],
  [
    'jpegpia13576.jpg',
    'labeled comet-size collage with scale arrows, not a clear photo',
  ],
  [
    'comet halley arc-1986-ac86-0720-4~orig.jpg',
    'second shot of the hero scene from the same night',
  ],
  [
    'comet neowise (16 july 2020) 1 (50121426166).jpg',
    "different comet (NEOWISE), not Halley's Comet",
  ],
  [
    'comet halley by pioneer 12 118532main ac86-0107-5.jpg',
    'pixelated false-color heat image, not clear for kids',
  ],
  [
    'voyager 1 entering heliosheath region.jpg',
    'labeled diagram with arrows, not a photo',
  ],
  [
    'voyager 1 entering heliosheath region cat.jpg',
    'labeled Catalan diagram with arrows, not a photo',
  ],
  [
    'james webb space telescope "pathfinder" backplane\'s path to nasa (14711591550).jpg',
    'cargo plane with a container, does not show the telescope',
  ],
  [
    'james webb space telescope instrument installation (26613388744).jpg',
    'close-up of a person in a clean room, not the telescope',
  ],
  [
    'deployment of the secondary mirror boom (17069792135).jpg',
    'busy clean-room scene with people and a lift, telescope not clear',
  ],
  [
    "the webb telescope's 'golden spider' (7881887874).jpg",
    'tangled gold foil frame, hard to tell what it is',
  ],
  [
    'webb mirrors on wheels (8003588313).jpg',
    'wrapped container with workers, not the gold mirrors',
  ],
  [
    "albumblad met zes foto's. linksboven jenny visser-hooft en ph.c. visser in oude, bestanddeelnr 24 7.jpg",
    'album page with six small photos and numbers, not one clear photo',
  ],
  [
    'egypt (23).jpg',
    'old creased print with a torn border and tiny people and camels in front',
  ],
  [
    '01895jfroads orion pilar limay bataan bridge landmarksfvf 01.jpg',
    'road and water tower in a town, not a Roman aqueduct',
  ],
  [
    'schwetzingen - schlossgarten - großer weiher - westende mit brücke im herbst 2.jpg',
    'park pond and small wooden bridge, not a Roman aqueduct',
  ],
  [
    'aqua claudia 04.jpg',
    'wire fence posts and wires cross in front of the aqueduct arches',
  ],
  [
    'machu picchu, 2023 (047).jpg',
    'close-up of rocks and grass, the ruins are not visible',
  ],
  [
    'exhibition hall of the terracotta army 20240806.jpg',
    'museum building entrance with signs, not the clay warriors',
  ],
  [
    'imax cinema at scac-20250813.jpg',
    'cinema lobby with an IMAX sign and a white statue, not the Terracotta Army',
  ],
  [
    'interieur van het casa dei fornai te pompeï, rp-f-00-4197.jpg',
    'book page with a wide margin and printed caption, not a clean photo',
  ],
  [
    'gezicht op de ruïnes van pompeï, rp-p-2004-473.jpg',
    'old engraved print, not a photograph',
  ],
  [
    'velociraptor willow sculpture - coates english willow visitor centre 2025-07-26.jpg',
    'outdoor willow art sculpture with a sign and two open-jaw models, not a museum model',
  ],
  [
    'furculae wiki.jpg',
    'labeled scientific montage with letter labels and scale bars, not a clear photo',
  ],
  [
    'jurassic world fallen kingdom japan premiere red carpet j. a. bayona (42383350394).jpg',
    'red carpet photo with a living person and a movie sign, not a museum model',
  ],
  [
    'jurassic world fallen kingdom japan premiere red carpet bryce dallas howard (41290643550).jpg',
    'red carpet photo with a living person and a movie sign, not a museum model',
  ],
  [
    'velociraptor specimen igm.jpg',
    'dim museum case with glass glare and a metal circle over the fossil',
  ],
  [
    'raptor taming (28733059873).jpg',
    'outdoor movie prop with open jaw and a sign, not a museum model',
  ],
  [
    'raptor taming (28733062543).jpg',
    'outdoor movie prop with open jaw and a sign, not a museum model',
  ],
  [
    'felipeda miramarensis huellas de smilodon.jpg',
    'fossil footprints with a museum label sign, not a clear animal view',
  ],
  [
    'juvenile glyptotherium texanum skull with bite marks 2.jpg',
    'skull of a different animal, not a saber-toothed cat',
  ],
  [
    'juvenile glyptotherium texanum skull with bite marks.jpg',
    'skull of a different animal, not a saber-toothed cat',
  ],
  [
    'juvenile glyptotherium texanum skull with bite marks (cropped).jpg',
    'skull of a different animal, not a saber-toothed cat',
  ],
  [
    'memorial de la quinta extinción - a1.jpg',
    'museum building and sign with text, not a clear view of the impact or crater',
  ],
  [
    'memorial de la quinta extinción - a2.jpg',
    'museum building and sign with text, not a clear view of the impact or crater',
  ],
  [
    'chicxulub radar topography.jpg',
    'shaded relief map with labels, not a photo',
  ],
  [
    'chicxulub.jpg',
    'shaded relief map comparison, not a clear photo',
  ],
  [
    'chicxulub impact crater, gulf of mexico (33789560443).jpg',
    'satellite view of a coastline does not show the crater clearly',
  ],
  [
    'santo domingo - museo de ámbar 0651.jpg',
    'dark museum display case with a text label sign',
  ],
  [
    '636782 malbork zamek wystawa monet i bursztynu 07.jpg',
    'amber piece on pins in a dim display, not a clear trapped fossil view',
  ],
  [
    'canoe dogs close up (7018895681).jpg',
    'people in canoes are the main subject, dogs are tiny in the water',
  ],
  [
    'dogs habitat.jpg',
    'right edge cuts off part of the older dog',
  ],
  [
    'schotse hooglander zoekt verkoeling in het water. locatie, natuurgebied delleboersterheide – catspoele 02.jpg',
    'highland cow in water, not a cat',
  ],
  [
    '101 african bush elephant face close-up in etosha national park photo by giles laurent.jpg',
    'extreme gray face close-up crops the elephant and hides its eyes',
  ],
  ['water dolphin.jpg', 'water drop splash, not a dolphin'],
  [
    'spanish galleon replica mar ccsd 02 2018.jpg',
    'dim gun deck with ropes and a lamp in front, not a clear ship view',
  ],
  [
    'clearwater beach pirate ship excursion.jpg',
    'dark ship silhouette at sunset, not a bright clear view',
  ],
  [
    'golden hinde, galleon, southwark.jpg',
    'narrow ship between blurred side bars with modern buildings',
  ],
  [
    'fernandina original site, fl, us (07).jpg',
    'historical marker sign full of text, not a pirate photo',
  ],
  [
    '2026-10-03 10 35 49 pirate-themed portion of the kids castle playground within central park in doyletown township, bucks county, pennsylvania.jpg',
    'modern playground structure, not a real pirate ship or history photo',
  ],
  [
    'comparison between ogle-tr-122b, jupiter and the sun.jpg',
    'labeled size comparison chart with text, not a photo',
  ],
  ['ahmed samir.jpg', 'dark harbor skyline at sunset, not a clear Sun view'],
  [
    'sts-134 eva4 view to the russian orbital segment.jpg',
    'space station hardware fills the foreground, Earth is not the main thing',
  ],
  [
    'acd20-0044-003.jpg',
    'side-by-side Earth and Mars composite, includes Mars',
  ],
  [
    'having a whale of a time.... oh wait.jpg',
    'dolphin is tiny in the frame with blurred side bars',
  ],
  [
    'chengdu sichuan china panda-breeding-and-research-center-01.jpg',
    'stone panda statue with a text plaque, not a real panda',
  ],
  [
    'giant panda (ailuropoda melanoleuca), giant panda habitat, ocean park hong kong - 20130808-02.jpg',
    'dim indoor shot behind logs and glass, panda not clear',
  ],
]);

/**
 * T-PHOTO2a: visually checked model candidates that break the dinosaur model
 * safety rules (people/fence/sign in front or open-jaw close-up). Metadata on
 * Commons did not name these problems, so they stay rejected by file title.
 */
const MODEL_REJECT_FILE_KEYS = new Map([
  [
    'tyrannosaurus rex model of the natural history museum london.jpg',
    'open-jaw close-up, not a full-body model',
  ],
  [
    'tyrannosaurus model at nhm.jpg',
    'open-jaw museum model, not a calm full-body view',
  ],
  [
    'tyrannosaurus model, dino parque, lourinhã, portugal julesvernex2.jpg',
    'outdoor park model with open jaw and tree blocking it',
  ],
  [
    'tyrannosaurus reconstruction - muja.jpg',
    'outdoor model with open jaw and sign',
  ],
  [
    'tyrannosaurus limbs biomechanical model.png',
    'digital scientific model, not a museum display',
  ],
  [
    'tyrannosaurus floating model.png',
    'digital floating model, not a museum display',
  ],
  [
    'tyrannosaurus rex model of the natural history museum 2026-09-03.jpg',
    'people and a barrier in front of the model',
  ],
  [
    'tyrannosaurus model dinosaur valley state park texas 2023.jpg',
    'fence in front of the model',
  ],
  [
    'tyrannosaurus rex - geograph.org.uk - 1545485.jpg',
    'fence in front of the model',
  ],
  [
    'life-size t. rex - geograph.org.uk - 4325121.jpg',
    'person in front and open-jaw close-up',
  ],
  [
    'model of a tyrannosaurus rex, 1936.jpg',
    'people standing in front of the model',
  ],
  [
    'tyrannosaurus rex, expo dinosaurios 2023 - a740970.jpg',
    'open-jaw close-up and signs',
  ],
  [
    'tyrannosaurus rex, expo dinosaurios 2023 - a740976.jpg',
    'other model and open jaw in front',
  ],
  [
    'tyrannosaurus rex, expo dinosaurios 2023 - a740966.jpg',
    'rope barrier in front of the model',
  ],
  [
    'tyrannosaurus rex, expo dinosaurios 2023 - a740998.jpg',
    'rope barrier and signs in front of the model',
  ],
  [
    'tyrannosaurus rex a74002320250204.jpg',
    'people, barriers and signs in front of the model',
  ],
  [
    'tyrannosaurus rex juvenil a74002620250204.jpg',
    'barrier and sign in front of the model',
  ],
  [
    'mowlam metalcraft stegosaurus dinosaur sculpture.jpg',
    'scrap metal yard sculpture with a car in front, not a museum model',
  ],
  [
    'brachiosaurus model at valdecevillo enciso.jpg',
    'outdoor model with a child, people and fences in front',
  ],
  [
    'brachiosaurus sp. sauropod dinosaur (morrison formation, upper jurassic; felch quarry 1, near garden park, central colorado, usa) (15212180048).jpg',
    'skull replica close-up, not a full-body dinosaur model',
  ],
  [
    'brachiosaurus at jurassic research center.jpg',
    'outdoor exhibits with a crane and buildings and bodies cut off',
  ],
  [
    'ankylosaurus, expo dinosaurios 2023 - a741023.jpg',
    'expo display with rope barriers, a sign and dark lighting',
  ],
  [
    'ankylosaurus, expo dinosaurios 2023 - a740940.jpg',
    'expo display with rope barriers, a sign and dark lighting',
  ],
  [
    'megalodon reconstruction.jpg',
    'dark exhibit with open-jaw close-up and a label in front',
  ],
  [
    'rekonstruktion carcharocles megalodon w. kraus.jpg',
    'close-up head with a person in red standing beside it',
  ],
  [
    '2022 megalodon.jpg',
    'wide open-jaw close-up, not a calm full-body view',
  ],
  [
    'hellevoetsluis; historyland; oeroceaan; megalodon poort.jpg',
    'partial view with open mouth and signs in the room',
  ],
  [
    'carcharodon megalodon reconstruction.jpg',
    'jaw reconstruction in a glass case, not a full-body model',
  ],
  [
    'smilodon fatalis 3.jpg',
    'skeleton behind glass with people beside it',
  ],
  [
    'smilodon fatalis 4.jpg',
    'skeleton behind glass with people beside it',
  ],
]);

const ONLY_INDEX = process.argv.indexOf('--only');
const ONLY_ID = ONLY_INDEX >= 0 ? process.argv[ONLY_INDEX + 1] : null;
const REFRESH = process.argv.includes('--refresh');
const EXTRA_MODE = process.argv.includes('--extra');
const MODEL_MODE = process.argv.includes('--model');
const RERENDER_MODE = process.argv.includes('--rerender');
const REVIEW_ONLY = process.argv.includes('--review-only');

/**
 * T-PHOTO1a-2: owner-curated extra photo titles for the first stories with
 * `more_photos`. Each file still goes through every rights, size and safety
 * gate; the search fallback picks the next passing candidate when one fails.
 */
// A medical drawing (My Body only) also needs `drawing: true`, and an alt and
// caption that say `drawing`.
export const EXTRA_PICKS = {
  'kids-life-vietnam': [
    {
      fileTitle: 'Mì Quảng, Da Nang, Vietnam.jpg',
      alt: 'A white bowl of wide noodles topped with meat, peanuts, herbs and a slice of egg',
      caption: 'A bowl of noodles in Da Nang',
    },
    {
      fileTitle: 'Xôi ngũ sắc.JPG',
      alt: 'A round cake of sticky rice shows patches of yellow, pink, purple and white rice on a green leaf',
      caption: 'Five-color sticky rice',
    },
  ],
  'kids-life-south-korea': [
    {
      fileTitle: 'Korean.tea-Daechucha-01.jpg',
      alt: 'Two pale green cups of dark tea with floating jujube slices sit on matching saucers',
      caption: 'Daechucha, a warm Korean tea',
    },
    {
      fileTitle: 'Korean noodles-Kongguksu-01.jpg',
      alt: 'A silver bowl holds thin white noodles in pale broth with carrot and cucumber strips',
      caption: 'Kongguksu, a cold noodle soup',
    },
  ],
  'kids-life-ghana': [
    {
      fileTitle: 'Waakye 2.jpg',
      alt: 'A leaf holds rice and beans with spaghetti, sauce and a boiled egg',
      caption: 'Waakye, rice cooked with beans',
    },
    {
      fileTitle: 'Grilled tilapia with banku.jpg',
      alt: 'A grilled fish topped with peppers and onions lies beside two white mounds of banku',
      caption: 'Grilled tilapia with banku',
    },
  ],
  'kids-life-argentina': [
    {
      fileTitle: 'Kaa mate.JPG',
      alt: 'A metal straw rests in a mate cup filled with green yerba mate leaves',
      caption: 'Mate, a drink sipped through a metal straw',
    },
    {
      fileTitle: 'Flan casero con dulce de leche.JPG',
      alt: 'A white plate holds a golden custard topped with caramel sauce',
      caption: 'Flan with dulce de leche',
    },
  ],
  'kids-life-finland': [
    {
      fileTitle: 'Midsummer bonfire closeup.jpg',
      alt: 'Bright orange flames rise from a pile of burning logs',
      caption: 'A Midsummer bonfire in Finland',
    },
    {
      fileTitle: 'Leipäjuusto cheese with cloudberry jam.jpg',
      alt: 'A round cheese with toasted brown spots sits on a dark plate with orange jam',
      caption: 'Cloudberry jam with bread cheese',
    },
  ],
  'kids-life-nepal': [
    {
      fileTitle: 'Nepali dal-bhat-tarkari.jpg',
      alt: 'A brass plate holds rice, lentil soup, vegetable curry, greens and yogurt',
      caption: 'A dal bhat tarkari meal',
    },
    {
      fileTitle: 'Sel Roti.jpg',
      alt: 'Golden ring-shaped rice breads are stacked on a metal plate',
      caption: 'Sel roti rings stacked on a plate',
    },
  ],
  'kids-life-philippines': [
    {
      fileTitle: 'All-In-One Filipino Merienda.jpg',
      alt: 'A banana leaf holds an assortment of Filipino rice cakes and fried snacks with a cup of sweet coconut dessert',
      caption: 'A spread of Filipino merienda treats',
    },
    {
      fileTitle: 'Adobong Sitaw and garlic 01.jpg',
      alt: 'A plate of green beans cooked in adobo sauce with garlic',
      caption: 'Adobong sitaw, a green bean adobo',
    },
  ],
  'kids-life-ethiopia': [
    {
      fileTitle: 'Ethiopian wat.jpg',
      alt: 'A bowl of red Ethiopian stew with a boiled egg on top sits on injera',
      caption: 'A bowl of spicy wat with a boiled egg',
    },
    {
      fileTitle: 'Gomen besiga.jpg',
      alt: 'Chopped greens and pieces of meat with carrots and onions fill a platter ringed by rolled injera',
      caption: 'Gomen besiga, a greens and beef dish with injera',
    },
  ],
  'kids-life-chile': [
    {
      fileTitle: 'Mote con huesillo.jpg',
      alt: 'A clear cup of amber drink holds wheat grains at the bottom and a large peach',
      caption: 'Mote con huesillo, a sweet wheat and peach drink',
    },
    {
      fileTitle: 'Sopaipillas chilenas.jpg',
      alt: 'A white plate is piled with golden fried dough patties beside a bowl of brown sauce',
      caption: 'Sopaipillas on a plate with sweet sauce',
    },
  ],
  'kids-life-turkey': [
    {
      fileTitle: 'Breakfast in Turkey.jpg',
      alt: 'A table is spread with simit bread rings, white cheese, olives, tomatoes, greens, nuts, and tea',
      caption: 'A Turkish breakfast spread with simit and tea',
    },
    {
      fileTitle: 'Baklava - Turkish special, 80-ply.JPEG',
      alt: 'Three golden pieces of layered baklava pastry sit on a white plate with forks',
      caption: 'Baklava, a sweet layered pastry with nuts',
    },
  ],
  'kids-life-ireland': [
    {
      fileTitle: 'Brown Bread and Irish Butter.JPG',
      alt: 'Slices of brown soda bread stand in a basket with small butter packets',
      caption: 'Brown soda bread with butter',
    },
    {
      fileTitle: 'Colcannon (5532418361).jpg',
      alt: 'A white bowl is filled with creamy mashed potatoes mixed with dark green leaves',
      caption: 'Colcannon, a traditional Irish potato dish',
    },
  ],
  'homes-around-the-world': [
    {
      fileTitle: 'Tonle Sap stilt houses.JPG',
      alt: 'Tall wooden posts hold thatched houses above a muddy riverbank where wooden boats rest',
      caption: 'Stilt houses beside a river in Cambodia',
    },
    {
      fileTitle: 'Igloo interior.JPG',
      alt: 'The curved snow walls of an igloo surround a round entrance glowing with blue light',
      caption: 'Inside an igloo made of snow blocks',
    },
  ],
  'how-kids-get-to-school': [
    {
      fileTitle: 'NannyVan20060727-DSCN4031.jpg',
      alt: 'A white and yellow nanny van with a yellow stripe sits under green trees',
      caption: 'A nanny van used to carry kids to school',
    },
    {
      fileTitle: 'Country District School Wagon.jpg',
      alt: 'A black-and-white photo shows a horse beside an old wooden school wagon',
      caption: 'An old horse-drawn school wagon',
    },
  ],
  'games-kids-play': [
    {
      fileTitle: 'Amarelinhacefet.jpg',
      alt: 'A hopscotch court made of pale mosaic stones is set into a stone pavement',
      caption: 'A hopscotch court built into a walkway',
    },
    {
      fileTitle: 'Lachender Drachen in Sternform.JPG',
      alt: 'A teal star-shaped kite with a smiling face floats in a pale blue sky',
      caption: 'A smiling star-shaped kite in the sky',
    },
  ],
  'saying-hello': [
    {
      fileTitle: 'WELCOME (Flickr d689b50f)',
      alt: 'Dark letters spell the word welcome in many languages on glass',
      caption: 'A welcome wall in many languages',
    },
  ],
  'pets-around-the-world': [
    {
      fileTitle: 'Cocoa the Hedgehog.jpg',
      alt: 'A small brown and white pet hedgehog rests on a person hand',
      caption: 'A pet hedgehog held in a hand',
    },
    {
      fileTitle: 'Black Labrador Retriever - Male IMG 3323 (cropped).jpg',
      alt: 'A black Labrador Retriever stands in grass and looks to the side',
      caption: 'A black Labrador Retriever, a pet dog',
    },
  ],
  'kids-day-celebrations': [
    {
      fileTitle: 'Kashiwa-mochi 001.jpg',
      alt: 'Two white rice cakes wrapped in leaves sit on a blue striped plate',
      caption: 'Kashiwa mochi with red bean filling',
    },
    {
      fileTitle: "Children's Festival Dolls.jpg",
      alt: 'Samurai dolls and miniature armor stand in front of a painted screen',
      caption: 'Samurai dolls displayed for Children\'s Day',
    },
  ],
  'breakfasts-around-the-world': [
    {
      fileTitle: 'Englishbreakfast.jpg',
      alt: 'A full English breakfast plate holds eggs, sausage, bacon, beans, and toast',
      caption: 'A full English breakfast',
    },
    {
      fileTitle: 'Tamagokake-gohan.JPG',
      alt: 'A bowl of white rice is topped with a raw egg and soy sauce',
      caption: 'Rice with egg, a Japanese breakfast dish',
    },
  ],
  'money-around-the-world': [
    {
      fileTitle: 'SOLS0344 (10722050956).jpg',
      alt: 'Small shell rings and shell money lie arranged on a mat',
      caption: 'Shell money from the Solomon Islands',
    },
    {
      fileTitle: 'Euro coins and banknotes (cropped).jpg',
      alt: 'Euro coins and paper banknotes lie spread on a white surface',
      caption: 'Euro coins and banknotes used in Europe',
    },
  ],
  'festivals-of-light': [
    {
      fileTitle: 'DiwaliOilLampCrop.JPG',
      alt: 'A small clay oil lamp glows with a bright flame on a dark surface',
      caption: 'A clay diya lamp lit for Diwali',
    },
    {
      fileTitle: 'Classic Hanukkah sufganiyot.JPG',
      alt: 'Powdered jelly doughnuts sit in a row on a white plate',
      caption: 'Sufganiyot jelly doughnuts for Hanukkah',
    },
  ],
  'school-lunches': [
    {
      fileTitle: 'A South Korean school lunch.jpg',
      alt: 'A metal tray holds rice, kimchi, seasoned meat, vegetables, and dark soup',
      caption: 'A South Korean school lunch tray',
    },
    {
      fileTitle: 'Lunch at DC Public Schools on 2012-10-09.jpg',
      alt: 'A white plate holds a burger, potato wedges, melon, sprouts, and a carton of milk',
      caption: 'A school lunch plate in Washington, D.C.',
    },
  ],
  'kids-life-new-zealand': [
    {
      fileTitle: 'Whitecliffs Sheep.jpg',
      alt: 'A flock of white sheep grazes on green hills with tall mountains behind',
      caption: 'Sheep grazing near Whitecliffs',
    },
    {
      fileTitle: 'Hāngi dinner.jpg',
      alt: 'A plate of meat, potatoes, carrots and salad sits on a woven mat',
      caption: 'A hangi meal on a plate',
    },
  ],
  'kids-life-greenland': [
    {
      fileTitle: 'Dried ammasat upernavik 2007-07-08.jpg',
      alt: 'A pile of dried silver fish lies on a black plate beside crispy snacks',
      caption: 'Dried capelin, called ammassat',
    },
    {
      fileTitle: 'Nuuk, Greenland (P-070650-00-21).jpg',
      alt: 'A steep rocky mountain rises above blue-green water with a glacier behind',
      caption: 'A glacier above the Nuuk fjord',
    },
  ],
  'kids-life-nigeria': [
    {
      fileTitle: 'A Plate of Pounded Yam (Iyan) served in Birmingham UK.JPG',
      alt: 'A smooth white mound of pounded yam sits beside red stew and leafy greens',
      caption: 'Pounded yam served with stew',
    },
    {
      fileTitle: 'Akamu and Akara 01.jpg',
      alt: 'Golden fried bean cakes sit beside a bowl of pale pap porridge',
      caption: 'Akara and pap for breakfast',
    },
  ],
  'kids-life-italy': [
    {
      fileTitle: '(Pasta) by David Adam Kess (pic.2).jpg',
      alt: 'Nests of yellow, green and gray fresh pasta fill a dark basket',
      caption: 'Different shapes of fresh Italian pasta',
    },
    {
      fileTitle: 'Bucatini allamatriciana.jpg',
      alt: 'A white bowl holds curly pasta in red tomato sauce with a cherry tomato',
      caption: 'Pasta with tomato sauce and cheese',
    },
  ],
  'kids-life-indonesia': [
    {
      fileTitle: 'Bumbu dan Rempah - rempah.jpg',
      alt: 'Fresh red chilies, ginger, garlic and pale seeds fill a dark table',
      caption: 'Spices used in Indonesian cooking',
    },
    {
      fileTitle: 'Food Sundanese Restaurant, Jakarta.jpg',
      alt: 'A table spread of grilled fish, fried snacks, rice and bowls of sauce',
      caption: 'A Sundanese meal from Jakarta',
    },
  ],
  velociraptor: [
    {
      fileTitle: 'Fighting dinosaurs (2).jpg',
      alt: 'A museum slab shows a Velociraptor and Protoceratops fossil locked together',
      caption: 'The famous Velociraptor and Protoceratops fossil',
    },
    {
      fileTitle: 'Fred Wierum Velociraptor.png',
      alt: 'A painted Velociraptor covered in feathers with a long stiff tail',
      caption: 'A painted Velociraptor with feathers',
    },
  ],
  'wright-flyer': [
    {
      fileTitle: '1903 Wright Flyer (Full size Mock-up) (48128313278).jpg',
      alt: 'A full-size model of the Wright Flyer hangs high in a museum',
      caption: 'A full-size model of the Wright Flyer',
    },
    {
      fileTitle: '1903 Wright Flyer engine section.jpg',
      alt: 'A close look at the engine and chain drive of the Wright Flyer',
      caption: 'The engine that powered the first flight',
    },
  ],
  'how-planes-fly': [
    {
      fileTitle: 'Antonov An-2 in Vitebsk.jpg',
      alt: 'A green biplane with a spinning propeller flies through a blue sky',
      caption: 'A propeller plane climbs through the clouds',
    },
    {
      fileTitle: 'Otto Lilienthal gliding experiment ppmsca.02546.jpg',
      alt: 'An old sepia photograph shows Otto Lilienthal hanging below his glider',
      caption: 'Otto Lilienthal tests a glider long ago',
    },
  ],
  submarines: [
    {
      fileTitle: 'AtlantisSubInterior3497.JPG',
      alt: 'People look out of big round windows inside a blue-lit tourist submarine',
      caption: 'Inside a tourist submarine under the sea',
    },
  ],
  rockets: [
    {
      fileTitle: 'CRS-8 first stage landing (25787998624).jpg',
      alt: 'A silver rocket booster lowers itself with a bright flame above a floating platform',
      caption: 'A rocket booster lands on a floating platform at sea',
    },
  ],
  'suspension-bridges': [
    {
      fileTitle: 'Chains on Clifton Suspension Bridge, Bristol.jpg',
      alt: 'A stone tower holds long metal chains on Clifton Suspension Bridge',
      caption: 'The chains and tower of Clifton Suspension Bridge',
    },
    {
      fileTitle: 'Manhattan Bridge 2007.jpg',
      alt: 'A blue-gray suspension bridge with tall towers rises above trees and city buildings',
      caption: 'The Manhattan Bridge in New York City',
    },
  ],
  'maglev-trains': [
    {
      fileTitle: 'Changsha Maglev Express Train.jpg',
      alt: 'A red and white maglev train rides an elevated concrete guideway under a blue sky',
      caption: 'The Changsha Maglev Express in China',
    },
    {
      fileTitle: 'Linimo approaching Banpaku Kinen Koen, towards Fujigaoka Station.jpg',
      alt: 'A silver and green maglev train rides an elevated track with wooded hills behind it',
      caption: 'The Linimo line in Aichi, Japan',
    },
  ],
  'how-gps-works': [
    {
      fileTitle: '160921-F-0000U-001.jpg',
      alt: 'A gold GPS satellite with its solar panels open sits inside a dark test chamber',
      caption: 'A GPS Block II satellite tested for space',
    },
    {
      fileTitle: 'Navigation Technology Satellite – II.jpg',
      alt: 'A satellite covered with dark solar panels stands inside a bright laboratory',
      caption: 'An early GPS test satellite in a clean room',
    },
  ],
  robots: [
    {
      fileTitle: 'Shadow Hand Bulb large.jpg',
      alt: 'A black robot hand holds a clear light bulb with care',
      caption: 'A robot hand holds a light bulb',
    },
    {
      fileTitle: 'FANUC 6-axis welding robots.jpg',
      alt: 'Yellow factory robot arms weld metal frames inside a bright workshop',
      caption: 'Robot arms weld metal car frames',
    },
  ],
  'wind-turbines': [
    {
      fileTitle: 'Wb deichh drei kuhs.jpg',
      alt: 'Three brown and white cows stand in a green field with a wind turbine behind them',
      caption: 'Cows graze in a field near a wind turbine',
    },
    {
      fileTitle: 'آسباد نشتیفان.jpg',
      alt: 'Tall clay windmills with wooden blades stand in a row under a blue sky',
      caption: 'Old windmills in Nashtifan, Iran',
    },
  ],
  '3d-printers': [
    {
      fileTitle: '23DPrinter-34.jpg',
      alt: 'A huge gantry 3D printer stands inside a large research workshop',
      caption: "The world's largest 3D printer at the University of Maine",
    },
    {
      fileTitle: '3D Print of Lion Face 1.jpg',
      alt: 'A golden 3D-printed lion face with a curly mane sits on a table',
      caption: 'A golden lion face made by a 3D printer',
    },
  ],
  elevators: [
    {
      fileTitle: 'Etowerpulley.jpg',
      alt: 'A giant yellow pulley wheel sits high inside the iron beams of the Eiffel Tower',
      caption: 'The pulley wheel that lifts an Eiffel Tower elevator',
    },
    {
      fileTitle: 'Kone EcoDisc.jpg',
      alt: 'A big green elevator motor spins a drive wheel inside a shaft with steel ropes',
      caption: 'A compact motor that lifts an elevator without a machine room',
    },
  ],
  'undersea-tunnels': [
    {
      fileTitle: 'TBM S-210 Alptransit Faido East.jpg',
      alt: 'A worker stands beside the huge round cutter head of a tunnel boring machine',
      caption: 'The giant cutter head of a tunnel boring machine',
    },
    {
      fileTitle: 'Channel Tunnel service road midpoint.jpg',
      alt: 'A train streaks past a service road inside a long concrete tunnel',
      caption: 'Inside the service tunnel of the Channel Tunnel',
    },
  ],
  bicycles: [
    {
      fileTitle: 'Draisine or Laufmaschine, around 1820. Archetype of the Bicycle. Pic 01.jpg',
      alt: 'A yellow wooden running machine has two wheels, a seat and no pedals',
      caption: 'The wooden running machine from around 1820',
    },
    {
      fileTitle: 'American Star, 51 inch, HB Smith Machine Company, Smithfield, NJ, 1885.JPG',
      alt: 'An old high-wheel bicycle has one giant front wheel and one tiny back wheel',
      caption: 'A penny-farthing made in 1885',
    },
  ],
  'x-rays': [
    {
      fileTitle: 'Color X-ray photogram.jpg',
      alt: 'A colorful X-ray still life shows a wine bottle, glass, flower vase and candle',
      caption: 'An X-ray picture can show hidden parts of everyday objects',
    },
    {
      fileTitle: "Crookes' type discharge tubes Wellcome M0015832EA.jpg",
      alt: 'A tall clear glass Crookes tube has two glass arms and metal caps',
      caption: 'A Crookes tube used in early X-ray experiments',
    },
  ],
  penicillin: [
    {
      fileTitle: '9A 400x.jpg',
      alt: 'Tiny pink brush-like stalks of Penicillium mold are shown under a microscope',
      caption: 'A microscope shows the brush-like stalks of Penicillium mold',
    },
    {
      fileTitle: 'Penicillium 20200526a.jpg',
      alt: 'Blue-green mold covers most of the orange peel in a close-up',
      caption: 'Penicillium mold growing on an orange',
    },
  ],
  'knights-and-castles': [
    {
      fileTitle: '2023 Turaida castle 2.jpg',
      alt: 'Two tall red brick towers of Turaida Castle under clouds',
      caption: 'The red brick towers of Turaida Castle',
    },
    {
      fileTitle: 'GreatHall TretowerCourt.jpg',
      alt: 'Tables with bowls and benches inside an old castle hall',
      caption: 'A table set in a castle hall',
    },
  ],
  'tyrannosaurus-rex': [
    {
      fileTitle: 'AMNH Trex.jpg',
      alt: 'A full Tyrannosaurus rex skeleton shown on a plain white background',
      caption: 'The whole Tyrannosaurus skeleton',
    },
  ],
  'triceratops': [
    {
      fileTitle: 'Triceratops horridus skull, Tellus Science Museum 1.jpg',
      alt: 'A Triceratops skull with three horns seen from the front',
      caption: 'A Triceratops skull from the front',
    },
  ],
  'stegosaurus': [
    {
      fileTitle: 'Stegosaurus stenops skull cast - Natural History Museum of Utah - DSC07228.JPG',
      alt: 'A Stegosaurus skull cast with a small beak and tiny teeth',
      caption: 'The small skull of a Stegosaurus',
    },
  ],
  'brachiosaurus': [
    {
      fileTitle: 'Brachiosaurus skull cast Denver 1.jpg',
      alt: 'A Brachiosaurus skull cast with a high arch and spoon teeth',
      caption: 'The skull of a Brachiosaurus',
    },
  ],
  'pompeii': [
    {
      fileTitle:
        'Aerial image of Pompeii and Mount Vesuvius (view from the southeast).jpg',
      alt: 'Pompeii seen from the air, with towns around it and Mount Vesuvius behind',
      caption: 'Pompeii seen from the air',
    },
    {
      fileTitle: 'Forum Pompei red columns.jpg',
      alt: 'Red brick columns stand across the open forum ruins at Pompeii',
      caption: 'Red brick columns in the forum',
    },
  ],
  'terracotta-army': [
    {
      fileTitle: 'Qin Terracotta Warriors, Pit 1 Horses & Soldiers.jpg',
      alt: 'Clay horses and soldiers stand close together in a pit at the Terracotta Army',
      caption: 'Clay horses and soldiers in a pit',
    },
    {
      fileTitle: '51714-Terracota-Army.jpg',
      alt: 'Rows of clay soldiers standing inside the Terracotta Army pit',
      caption: 'Long rows of clay soldiers in a pit',
    },
  ],
  'machu-picchu': [
    {
      fileTitle: 'Machu Picchu from the Sun Gate.jpg',
      alt: 'A stone path leads to the ruins of Machu Picchu high in green mountains',
      caption: 'Machu Picchu seen from the Sun Gate',
    },
    {
      fileTitle: 'Machu Picchu, 2023 (048).jpg',
      alt: 'Stone walls and big rocks of the Machu Picchu ruins on a hillside',
      caption: 'Stone walls at Machu Picchu',
    },
  ],
  'roman-aqueducts': [
    {
      fileTitle: 'Aqueduct of Segovia 01.jpg',
      alt: 'Tall stone arches of the Roman aqueduct in Segovia under a blue sky',
      caption: 'The Roman aqueduct in Segovia',
    },
    {
      fileTitle: 'Aqua Claudia 05.jpg',
      alt: 'Long rows of old Roman aqueduct arches stand across a green field',
      caption: 'Old arches of the Aqua Claudia',
    },
  ],
  'petra': [
    {
      fileTitle: 'Sandstone ridges at Petra, Jordan, 2018.jpg',
      alt: 'Red sandstone cliffs and sandy ground at Petra under a blue sky',
      caption: 'Sandstone hills of Petra',
    },
    {
      fileTitle: 'Monument in a rocky valley seen from above, Petra, Jordan, 2018.jpg',
      alt: 'A carved rock monument sits in a valley between tall cliffs at Petra',
      caption: 'A carved monument in the Petra valley',
    },
  ],
  'pyramids-of-giza': [
    {
      fileTitle: 'Giseh 13.jpg',
      alt: 'The Great Pyramid of Giza fills the view under a clear blue sky',
      caption: 'The Great Pyramid of Giza up close',
    },
    {
      fileTitle: 'Giseh 14.jpg',
      alt: 'A huge pyramid at Giza stands behind horses and people on the sand',
      caption: 'A Giza pyramid across the sandy plateau',
    },
  ],
  'blue-whale': [
    {
      fileTitle: 'Blue whale tail fluke.JPG',
      alt: 'A blue whale lifts its wide tail fluke out of the ocean',
      caption: 'A blue whale shows its tail',
    },
    {
      fileTitle: 'Blow of a blue whale in the Arctic sea.jpg',
      alt: 'A blue whale blows a tall spray of water into the air',
      caption: 'A blue whale blows air and water',
    },
  ],
  platypus: [
    {
      fileTitle:
        'Platypus sitting outside burrow - DPLA - b21b1010b82bc33fade766135725ecd2.jpg',
      alt: 'A brown platypus resting on dirt beside its burrow',
      caption: 'A platypus rests by its burrow',
    },
    {
      fileTitle:
        'Duck-billed platypus (Ornithorhynchus anatinus) Scottsdale 4.jpg',
      alt: 'A platypus swimming in shallow water shows its bill and tail',
      caption: 'A close look at a platypus',
    },
  ],
  'black-holes': [
    {
      fileTitle: 'Sag A*.jpg',
      alt: 'A glowing orange ring of gas around a dark center, the black hole Sagittarius A*',
      caption: 'Sagittarius A* seen by the Event Horizon Telescope',
    },
    {
      fileTitle: 'Black Hole Outflows From Centaurus A.jpg',
      alt: 'The galaxy Centaurus A with a bright center and an orange jet of material',
      caption: 'Jets powered by the black hole in Centaurus A',
    },
  ],
  'voyager-1': [
    {
      fileTitle: 'Record is attached to Voyager 1.jpg',
      alt: 'Two workers in white suits attach the golden record to Voyager 1',
      caption: 'Putting the golden record on Voyager 1',
    },
    {
      fileTitle: 'Voyager 1 reencapsulated.jpg',
      alt: 'The Voyager 1 spacecraft with its wide white dish antenna',
      caption: 'Voyager 1 during assembly',
    },
  ],
  'international-space-station': [
    {
      fileTitle:
        'Dramatic Views of Hurricane Florence from the International Space Station From 9 12 (42828603210) (cropped).jpg',
      alt: 'A giant swirl of white storm clouds over blue ocean seen from space',
      caption: 'Hurricane Florence seen from the space station',
    },
    {
      fileTitle: 'STS-135 final flyaround of ISS 1.jpg',
      alt: "The International Space Station with its solar panels above Earth's blue edge",
      caption: 'The space station in orbit above Earth',
    },
  ],
  'james-webb-telescope': [
    {
      fileTitle:
        'Critical Deployment of NASA Webb\u2019s Secondary Mirror a Success (48474280047).jpg',
      alt: 'Gold hexagonal mirrors and a round secondary mirror on the Webb telescope',
      caption: 'The gold mirrors of the Webb telescope',
    },
    {
      fileTitle: 'HDR JWST Full-scale model (8518333481).jpg',
      alt: 'A full-size model of the Webb telescope with gold hexagon mirrors and a wide sunshield',
      caption: 'A full-size model of the Webb telescope',
    },
  ],
  'europa-ocean': [
    {
      fileTitle: 'PIA19048 realistic color Europa mosaic edited.jpg',
      alt: "A close view of Europa's icy globe covered with red-brown cracks",
      caption: "Europa's cracked icy surface",
    },
    {
      fileTitle: 'Europa Ice Rafts.jpg',
      alt: "Broken plates of gray ice on Europa's surface seen from above",
      caption: "Broken plates of ice on Europa's crust",
    },
  ],
  'great-wall': [
    {
      fileTitle: '2018-10-17-Great Wall of China.jpg',
      alt: 'A stone watchtower and the Great Wall run along green and autumn hills',
      caption: 'The Great Wall winds over the hills during autumn',
    },
    {
      fileTitle:
        'Great Wall of China crossing hilly terrain, China, ca.1917-1923 (IMP-YDS-RG224-OV1-0000-0010).jpg',
      alt: 'An old hand-colored photo of the Great Wall with two stone watchtowers',
      caption: 'The Great Wall as it looked over 100 years ago',
    },
  ],
  'emperor-penguin': [
    {
      fileTitle: 'Penguin in Antarctica jumping out of the water.jpg',
      alt: 'An emperor penguin leaps from the sea onto the ice',
      caption: 'A penguin jumps onto the ice',
    },
    {
      fileTitle:
        'Aptenodytes forsteri -Snow Hill Island, Antarctica -adults and juvenile-8.jpg',
      alt: 'Two emperor penguins stand beside a fluffy gray chick',
      caption: 'Two parents and a fluffy chick',
    },
  ],
  cheetah: [
    {
      fileTitle:
        '037 Cheetah close-up in the Serengeti National Park Photo by Giles Laurent.jpg',
      alt: "A cheetah's spotted face and dark eye stripes in close-up",
      caption: "Close look at a cheetah's face",
    },
    {
      fileTitle:
        'Cheetah standing in grass close up - DPLA - 6a8c9737c1e0bccbd163371eccdb98e6.jpg',
      alt: 'A cheetah stands alert in tall green grass',
      caption: 'Cheetah standing in the grass',
    },
  ],
  'honeybee-dance': [
    {
      fileTitle: 'Honey Bees on Comb 1.jpg',
      alt: 'Many honeybees crawl over a bright yellow honeycomb',
      caption: 'Bees busy on honeycomb',
    },
    {
      fileTitle: 'European honey bee extracts nectar.jpg',
      alt: 'A fuzzy honeybee covered in yellow pollen rests on a purple flower',
      caption: 'A pollen-covered bee on a purple flower',
    },
  ],
  'great-white-shark': [
    {
      fileTitle: 'Guadalupe Island Great White Shark Up Close.jpg',
      alt: 'A great white shark glides through bright blue water',
      caption: 'Great white shark in blue water',
    },
    {
      fileTitle: 'Carcharodon carcharias, Gansbaai (South Africa).jpg',
      alt: 'A great white shark swims at the surface in green water',
      caption: 'Shark swimming at the surface',
    },
  ],
  axolotl: [
    {
      fileTitle: 'Lake Xochimilco in Southern Mexico.jpg',
      alt: 'Lake Xochimilco in Mexico City with green trees and water',
      caption: 'Lake Xochimilco in Mexico',
    },
    {
      fileTitle: '2leucistic axolotls.jpg',
      alt: 'Two pale pink axolotls with feathery gills rest under a log',
      caption: 'Two pale axolotls under a log',
    },
  ],
  tardigrade: [
    {
      fileTitle:
        'Tardigrado del orden Echiniscoidea en campo claro.jpg',
      alt: 'A tiny water bear seen under a light microscope on a white background',
      caption: 'A water bear under a microscope',
    },
    {
      fileTitle: 'Isohypibius malawiensis Paratype.jpg',
      alt: "A close-up shows a water bear's hooked claws and round body",
      caption: 'A close look at a water bear',
    },
  ],
  'mantis-shrimp': [
    {
      fileTitle:
        'Mantis shrimp at Sodwana Bay, South Africa (3059956183).jpg',
      alt: 'A green and blue peacock mantis shrimp rests on a coral reef',
      caption: 'A peacock mantis shrimp on the reef',
    },
    {
      fileTitle: 'Odontodactylus scyllarus (26121064084).jpg',
      alt: 'A pale banded mantis shrimp walks across a sandy seabed',
      caption: 'A mantis shrimp on the sand',
    },
  ],
  pangolin: [
    {
      fileTitle:
        'Trenggiling Sunda Sunda Pangolin Manis javanica.jpg',
      alt: 'A Sunda pangolin with dark scales climbs through green branches',
      caption: 'A pangolin climbs in a tree',
    },
    {
      fileTitle: 'Manis javanica 544775179.jpg',
      alt: 'A scaly pangolin walks across pale sand toward the camera',
      caption: 'Pangolin walking on sand',
    },
  ],
  'giant-squid': [
    {
      fileTitle: 'Giant squid model, Muséum de Toulouse 02.jpg',
      alt: 'A giant squid model with long tentacles hangs over a museum hall',
      caption: 'Giant squid model with its longest arms',
    },
    {
      fileTitle: 'Giant Squid Replica.jpg',
      alt: 'A bright red giant squid model hangs from a museum ceiling',
      caption: 'Giant squid model in Tokyo',
    },
  ],
  'mimic-octopus': [
    {
      fileTitle: 'Mimic Octopus2.jpg',
      alt: 'A mimic octopus curls its long striped arms on the sand',
      caption: 'A mimic octopus on the sand',
    },
    {
      fileTitle: 'Mimic Octopus3.jpg',
      alt: 'A brown mimic octopus rests its arms on the sandy sea floor',
      caption: 'Mimic octopus resting on the sand',
    },
  ],
  narwhal: [
    {
      fileTitle: 'Narwhal tail above surface.jpg',
      alt: 'Two narwhals lift their speckled tails high beside floating sea ice',
      caption: 'Narwhal tails beside the ice',
    },
    {
      fileTitle: 'Нарвал в Арктике.jpg',
      alt: 'A narwhal swims below dark blue water seen from above',
      caption: 'A narwhal seen from above',
    },
  ],
  'firefly-glow': [
    {
      fileTitle: '202505 黑翅螢發光特寫 01.jpg',
      alt: 'A firefly rests on a green leaf with its tail glowing yellow',
      caption: 'A firefly lights up its tail',
    },
    {
      fileTitle: 'Firefly, Cladodes sp., Lampyridae with fan like antenna.jpg',
      alt: 'A firefly with orange wings spreads feathery antennae on a leaf',
      caption: 'A firefly with feathery antennae',
    },
  ],
  'jumping-spider': [
    {
      fileTitle: 'Maratus speculifer - Flickr - jeans Photos.jpg',
      alt: 'A small gray jumping spider peers forward from the tip of a dry leaf',
      caption: 'A jumping spider on a dry leaf',
    },
    {
      fileTitle: 'Maratus mungaich by Jean Hort.jpg',
      alt: 'A colorful peacock spider climbs a thin green stem',
      caption: 'A peacock spider on a stem',
    },
  ],
  'saturn-rings': [
    {
      fileTitle:
        'Top view of the rings of Saturn by Cassini - October 10, 2013.jpg',
      alt: "Saturn's bright rings circle the planet with a dark shadow across them",
      caption: "Saturn's rings seen from above",
    },
    {
      fileTitle: 'Saturn eclipse.jpg',
      alt: 'The dark disk of Saturn backlights its thin glowing rings',
      caption: 'Saturn blocks the Sun behind its rings',
    },
  ],
  'moon-footprints': [
    {
      fileTitle: 'Aldrin Looks Back at Tranquility Base - GPN-2000-001102.jpg',
      alt: 'An astronaut walks on the gray Moon toward the lunar module and a flag',
      caption: 'Walking on the Moon',
    },
    {
      fileTitle: 'Apollo 11 lunar module.jpg',
      alt: 'The Apollo 11 lunar module flies above the gray Moon with Earth in the black sky',
      caption: 'The lunar module above the Moon',
    },
  ],
  'olympus-mons': [
    {
      fileTitle: 'Mars - Cloudy Olympus Mons - ESA Mars Express (54558998471).jpg',
      alt: 'A round Mars volcano with pale clouds drifting over its slopes',
      caption: 'Olympus Mons with clouds around it',
    },
    {
      fileTitle: 'Mariner 9 - Olympus Mons (26148888017).png',
      alt: 'A black and white view of the huge volcano Olympus Mons from space',
      caption: 'Olympus Mons seen by Mariner 9',
    },
  ],
  'mars-rovers': [
    {
      fileTitle:
        "NASA's Ingenuity helicopter on Mars by Perseverance Mastcam-Z, Sol 768 (53475637956).jpg",
      alt: 'A small helicopter with two wide rotors rests on dusty red Mars rocks',
      caption: 'Ingenuity helicopter on Mars',
    },
    {
      fileTitle: 'Mastcam-Z Gives Ingenuity a Close-up.jpg',
      alt: 'A close-up shows the small helicopter with folded rotors and thin legs on red dirt',
      caption: 'A closer look at Ingenuity',
    },
  ],
  'solar-eclipse': [
    {
      fileTitle: 'Diamond ring of a total solar eclipse.jpg',
      alt: 'A bright point of sunlight shines from behind the dark Moon during an eclipse',
      caption: 'The diamond ring at totality',
    },
    {
      fileTitle: 'Solar eclipse from space 29 Mar 2006.jpg',
      alt: "A dark round shadow from the Moon covers part of Earth seen from space",
      caption: "The Moon's shadow on Earth from space",
    },
  ],
  'jupiter-red-spot': [
    {
      fileTitle: 'Great Red Spot of Jupiter.jpg',
      alt: 'Jupiter shows its swirling clouds and the Great Red Spot near the top',
      caption: 'Jupiter and the Great Red Spot',
    },
    {
      fileTitle:
        'An Ancient Storm in the Jovian Atmosphere - GPN-2000-000910.jpg',
      alt: "Jupiter's tan and white cloud bands swirl around the Great Red Spot",
      caption: 'Swirling clouds around the Great Red Spot',
    },
  ],
  'neptune-diamond-rain': [
    {
      fileTitle:
        "Composite Image - Neptune and Triton - Nasa's Voyager 2 - 1989 (52381110506).png",
      alt: 'The blue curve of Neptune fills the corner below its moon Triton',
      caption: 'Neptune and its moon Triton',
    },
    {
      fileTitle:
        "Vortex on Neptune - Nasa's Voyager 2 - 1989 (52380678431).png",
      alt: 'A pale storm swirls inside a dark blue patch on Neptune',
      caption: 'A storm swirls on Neptune',
    },
  ],
  'viking-longships': [
    {
      fileTitle: 'Viking Longship.jpg',
      alt: 'A colorful wooden Viking longship rests by a grassy green bank',
      caption: 'A colorful Viking longship on the water',
    },
    {
      fileTitle: 'Дракар Гунгнір (2020).jpg',
      alt: 'Two people paddle a wooden Viking longship on a calm lake',
      caption: 'A wooden Viking longship on a lake',
    },
  ],
  'ancient-egyptian-mummies': [
    {
      fileTitle: 'Golden mask of Tutankhamun.jpg',
      alt: 'The gold and blue mask of King Tutankhamun',
      caption: 'The golden mask of King Tut',
    },
    {
      fileTitle:
        'Gilded face of an Ancient Egyptian anthropoid coffin, Musée de la civilisation.jpg',
      alt: 'A gold-painted face on an ancient Egyptian coffin',
      caption: 'A gold coffin face with stripes',
    },
  ],
  'samurai-armor': [
    {
      fileTitle: "Queen's Gallery 2023 - Japan - Samurai armour, 1600-1750.jpg",
      alt: 'A full dark samurai armor stands on a white display pedestal',
      caption: 'Samurai armor on display',
    },
    {
      fileTitle:
        'Armor in Do-Maru style, Japan, 19th century, view 2 (helmet in Kamakura style) - Glenbow Museum - DSC00785.JPG',
      alt: 'A golden samurai helmet with two tall horn-like crests',
      caption: 'A golden samurai helmet',
    },
  ],
  stonehenge: [
    {
      fileTitle: '2 trilithons at Stonehenge.jpg',
      alt: 'Two huge pairs of standing stones at Stonehenge',
      caption: 'Huge standing stones at Stonehenge',
    },
    {
      fileTitle: 'Stonehenge - 4006196474.jpg',
      alt: 'Dark stones of Stonehenge stand against a glowing sunset sky',
      caption: 'Stonehenge at sunset',
    },
  ],
  'easter-island-moai': [
    {
      fileTitle: 'Moai rano raraku.jpg',
      alt: 'A single stone moai statue stands on a grassy hillside under blue sky',
      caption: 'A moai statue on a grassy hillside',
    },
    {
      fileTitle: 'Ahu, Rano Raraku, Rapa Nui.jpg',
      alt: 'A tall moai statue stands near fallen rocks on a green hillside',
      caption: 'Moai statues on the grassy hillside',
    },
  ],
  'ancient-olympics': [
    {
      fileTitle: 'Ancient Olympia Stadium in Greece (51224128585).jpg',
      alt: 'A long dirt running track lies across the ancient Olympic stadium',
      caption: 'The stadium at ancient Olympia',
    },
    {
      fileTitle: 'Temple of Hera in Olympia (2019).jpg',
      alt: 'Tall stone columns stand among the ruins of the Temple of Hera',
      caption: 'The Temple of Hera at Olympia',
    },
  ],
  therizinosaurus: [
    {
      fileTitle: 'Therizinosaurus arms.jpg',
      alt: 'Therizinosaurus arm bones in a museum',
      caption: 'Arm bones of Therizinosaurus',
    },
    {
      fileTitle: 'Therizinosaurus clawcast aus.jpg',
      alt: 'A cast of a Therizinosaurus claw on a dark gray wall',
      caption: 'A cast of a Therizinosaurus giant claw',
    },
  ],
  megalodon: [
    {
      fileTitle: 'Megalodon tooth fossil, Florida, USA.jpg',
      alt: 'A dark Megalodon tooth fossil with a pointed crown on white',
      caption: 'A Megalodon tooth fossil from Florida',
    },
  ],
  'saber-toothed-cat': [
    {
      fileTitle: 'Smilodon fatalis.jpg',
      alt: 'A painting of a brown spotted saber-toothed cat walking with long teeth on white',
      caption: "An artist's painting of a saber-toothed cat",
    },
  ],
  'chicxulub-asteroid': [
    {
      fileTitle: 'Chicxulub impact - artist impression.jpg',
      alt: 'A painting of an asteroid hitting the sea with pterosaurs flying above',
      caption: "A painting of the Chicxulub impact",
    },
  ],
  'amber-fossils': [
    {
      fileTitle: 'Eridechse in Bernstein.jpg',
      alt: 'A golden piece of amber holds a tiny lizard inside on a pale gray background',
      caption: 'A small lizard trapped in amber',
    },
    {
      fileTitle: 'AmberLeavesMusSanCris.JPG',
      alt: 'A polished dark piece of amber with plant pieces inside on white',
      caption: 'Plant pieces trapped in amber',
    },
  ],
  dogs: [
    {
      fileTitle: 'Dalmatian fetching a stick.jpg',
      alt: 'A black and white Dalmatian dog leaps with a stick in its mouth',
      caption: 'A Dalmatian dog leaps across dry grass',
    },
    {
      fileTitle: 'Close-up two sled dogs.jpg',
      alt: 'Two sled dogs in harness stand on snow under a blue sky',
      caption: 'Two sled dogs rest on snow',
    },
  ],
  cats: [
    {
      fileTitle: 'Felis catus-cat on snow.jpg',
      alt: 'A brown tabby cat walks across white snow and looks back',
      caption: 'A tabby cat walking in snow',
    },
    {
      fileTitle: 'Red Kitten 01.jpg',
      alt: 'A small orange kitten lies on a wooden deck in sunlight',
      caption: 'A tiny orange kitten resting',
    },
  ],
  elephants: [
    {
      fileTitle:
        'Elephants at Amboseli national park against Mount Kilimanjaro.jpg',
      alt: 'A herd of elephants walks across dry grass with a snow capped mountain behind',
      caption: 'Elephants walking below Mount Kilimanjaro',
    },
    {
      fileTitle: 'Elephant near ndutu.jpg',
      alt: 'A large elephant faces forward in tall green grass with wide ears',
      caption: 'An elephant standing in green grass',
    },
  ],
  pirates: [
    {
      fileTitle: 'Golden Hind S Marmaris 05-1993.jpg',
      alt: 'A wooden galleon with a red flag sails in a busy harbor',
      caption: 'A wooden galleon in the harbor',
    },
    {
      fileTitle: 'Ship Batavia 1.jpg',
      alt: 'A tall wooden sailing ship with masts sits beside a wooden pier',
      caption: 'A wooden sailing ship at a pier',
    },
  ],
  'planet-earth': [
    {
      fileTitle: 'NASA-Apollo8-Dec24-Earthrise.jpg',
      alt: 'Earth rises as a blue and white marble above the gray Moon horizon',
      caption: 'Earth rising over the Moon',
    },
    {
      fileTitle: 'Lights of Java.jpg',
      alt: 'Bright orange city lights glow along the dark coast of Java at night',
      caption: 'City lights on Earth at night',
    },
  ],
  sun: [
    {
      fileTitle: 'FilamentEruptSun.jpg',
      alt: 'A fiery orange Sun shows bright swirling active regions on black space',
      caption: 'The Sun glowing bright orange',
    },
    {
      fileTitle: 'Eruptive prominence.jpg',
      alt: 'A bright red column of plasma rises from the Sun curved edge',
      caption: 'An eruption on the Sun edge',
    },
  ],
  'giant-pandas': [
    {
      fileTitle: 'Panda Cub from Wolong, Sichuan, China.JPG',
      alt: 'A giant panda looks up at the camera beside green grass',
      caption: 'A close look at a giant panda',
    },
    {
      fileTitle:
        'Chengdu Sichuan China Panda-breeding-and-research-center-02.jpg',
      alt: 'A giant panda walks across grass near bamboo poles and a wall',
      caption: 'A giant panda walking on grass',
    },
  ],
  dolphins: [
    {
      fileTitle:
        'Bottle-nose dolphin close up - DPLA - 2b26c5d03e30ed9fd6000d1fad487e73.jpg',
      alt: 'A gray bottlenose dolphin swims at the surface of pale green water',
      caption: 'A bottlenose dolphin at the surface',
    },
    {
      fileTitle: 'Florida Dolphin Up Close (8561335).jpeg',
      alt: 'A gray dolphin lifts its head from bright blue water with mouth open',
      caption: 'A dolphin peeks out of blue water',
    },
  ],
  'your-brain': [
    {
      fileTitle: 'Model of a human brain, France, 1801-1850 Wellcome L0057743.jpg',
      alt: 'A model of a human brain cut open on a black stand',
      caption: 'A brain model with its inside showing',
    },
    {
      fileTitle: 'Anatomical model of human brain, Wellcome L0010009.jpg',
      alt: 'A black and white photo of a brain model from below',
      caption: 'A brain model seen from underneath',
    },
  ],
  'beating-heart': [
    {
      fileTitle: 'Health Health - Stethoscope - 50191694581.jpg',
      alt: 'A stethoscope lies beside a small wooden heart on a dark table',
      caption: 'A stethoscope and a wooden heart',
    },
    {
      fileTitle: 'Human Heart (NIH BioArt 228 - 630872).png',
      alt: 'A drawing of a human heart with blue and red blood vessels',
      caption: 'A drawing of the heart and its blood vessels',
      drawing: true,
    },
  ],
  sneezes: [
    {
      fileTitle: 'Hibiscus Pollen 05.jpg',
      alt: 'A pale pink hibiscus flower with yellow pollen in its center',
      caption: 'Pollen dust from flowers makes some people sneeze',
    },
  ],
  smell: [
    {
      fileTitle: "(Toulouse) L'Odorat (La Dame à la licorne) - Musée de Cluny Paris.jpg",
      alt: 'A woven tapestry shows a lady between a lion and a unicorn among flowers',
      caption: 'A tapestry shows the sense of smell',
    },
  ],
  laughing: [
    {
      fileTitle: 'Laughing Kookaburra (Flickr 88f96a16)',
      alt: "A close-up shows a kookaburra's pale spiky head and open dark beak",
      caption: 'A kookaburra holds its beak open',
    },
    {
      fileTitle: 'Laughing Kookaburra (Flickr 5a07cbed)',
      alt: 'A kookaburra perches on a thin branch with a pale chest and blue wing spots',
      caption: 'A kookaburra rests on a tree branch',
    },
  ],
  digestion: [
    {
      fileTitle: 'Venus Flytrap showing trigger hairs.jpg',
      alt: 'The red trap of a Venus flytrap is open with thin trigger hairs inside',
      caption: 'A Venus flytrap shows tiny trigger hairs',
    },
  ],
  'how-memory-works': [
    {
      fileTitle: 'Human brain 01.jpg',
      alt: 'A teaching model of a human brain in a museum',
      caption: 'A brain model on display in a museum',
    },
    {
      fileTitle: 'Human brain 02.jpg',
      alt: 'A pink model of a human brain sits on a white base',
      caption: 'A brain model on a white stand',
    },
  ],
  'sleep-and-dreams': [
    {
      fileTitle: 'Sleeping cat named Kimchi.jpg',
      alt: 'A black and white cat sleeps with its head resting on a bed',
      caption: 'Many animals sleep too, like this cat',
    },
    {
      fileTitle: 'December 2008 sleeping cat and dog.jpg',
      alt: 'A cat and a dog sleep side by side on a blanket',
      caption: 'A cat and a dog nap side by side',
    },
  ],
  blood: [
    {
      fileTitle: 'DHM image of human red blood cells.jpg',
      alt: 'A microscope image shows many bright red blood cells on black',
      caption: 'Red blood cells seen up close',
    },
    {
      fileTitle: 'Electron microscopy of surface of red blood corpuscle. Photograph taken March 11, 1965. John H. Lawrence Collection-4851. (Photograph by- Unknown) - DPLA - d106dcb1bfd486d353321e358f67db49.jpg',
      alt: 'An electron microscope image shows the bumpy surface of a red blood cell',
      caption: 'A close look at one red blood cell',
    },
  ],
  'bones-and-skeleton': [
    {
      fileTitle: 'Is it a planet? Or is it an osteonic compact bone as seen under a microscope...? (13617752203).jpg',
      alt: 'A microscope image shows the round tubes inside compact bone',
      caption: 'Tiny bone tubes seen under a microscope',
    },
  ],
  muscles: [
    {
      fileTitle: 'Muscle Tissue Skeletal Muscle Fibers (28089114338).jpg',
      alt: 'A microscope image shows long striped skeletal muscle fibers',
      caption: 'Skeletal muscle fibers seen up close',
    },
  ],
  skin: [
    {
      fileTitle: 'Piel de humano.jpg',
      alt: 'A microscope image shows a thin slice of human skin',
      caption: 'A close look at the layers of skin',
    },
  ],
  'eyes-and-color': [
    {
      fileTitle: 'Eye orbit anatomy anterior2.jpg',
      alt: 'A medical drawing shows the eye and its muscles in the skull',
      caption: 'A drawing of the eye in its bony socket',
      drawing: true,
    },
    {
      fileTitle: 'Fundus photograph of normal right eye.jpg',
      alt: 'A round photo shows the orange retina with thin red blood vessels',
      caption: 'The retina at the back of the eye',
    },
  ],
  'ears-and-balance': [
    {
      fileTitle: 'Normal ear drum.jpg',
      alt: 'A close-up photo shows the healthy eardrum deep inside the ear canal',
      caption: 'The eardrum sits at the end of the ear canal',
    },
  ],
  'taste-and-tongue': [
    {
      fileTitle: 'Tongue and taste buds.jpg',
      alt: 'A close-up photo shows the tiny bumps called papillae on a tongue',
      caption: 'Tiny bumps on a tongue hold taste buds',
    },
    {
      fileTitle: 'Histological section of tongue, with zoom.jpg',
      alt: 'A microscope image shows pink layers of tissue inside a tongue',
      caption: 'Tongue tissue seen under a microscope',
    },
  ],
  teeth: [
    {
      fileTitle: 'Toothbrush 20050716 004.jpg',
      alt: 'A close-up photo shows the soft bristles of a blue toothbrush',
      caption: 'A toothbrush helps clean plaque off teeth',
    },
  ],
  'gut-microbes': [
    {
      fileTitle: 'Lactobacillus spp Sauerkraut 2.jpg',
      alt: 'A close-up photo shows small round bacterial colonies on lab gel',
      caption: 'Small colonies grow on nutrient gel',
    },
    {
      fileTitle: 'Bacteria growing in interesting structures 20200214 145246 01.jpg',
      alt: 'A microscope image shows colorful patterns made by growing bacterial colonies',
      caption: 'Bacteria form wavy colonies as they grow',
    },
  ],
  'germs-and-immune-system': [
    {
      fileTitle: 'SEM blood cells.jpg',
      alt: 'A microscope image in gray tones shows round blood cells of several kinds',
      caption: 'Blood carries red and white blood cells',
    },
    {
      fileTitle: 'Neutrophils.jpg',
      alt: 'A stained microscope image shows several neutrophils with dark lobed centers',
      caption: 'Neutrophils are a common kind of white blood cell',
    },
  ],
  hiccups: [
    {
      fileTitle: '3D Medical Animation Diaphragm Structure.jpg',
      alt: 'A medical drawing shows the diaphragm sheet beneath the heart and lungs',
      caption: 'A drawing of the diaphragm',
      drawing: true,
    },
  ],
  yawning: [
    {
      fileTitle: 'Hippo yawning.JPG',
      alt: 'A hippo opens its huge mouth wide in a yawn',
      caption: 'A hippo gives a big yawn',
    },
    {
      fileTitle: 'Beagle yawning.jpg',
      alt: 'A beagle dog yawns with its mouth wide open',
      caption: 'A beagle dog gives a big yawn',
    },
  ],
  reflexes: [
    {
      fileTitle: 'The knee jerk Wellcome L0022447.jpg',
      alt: 'A black-and-white drawing shows a seated person having their knee tapped with a hammer',
      caption: 'An old drawing of the knee-jerk test',
      drawing: true,
    },
    {
      fileTitle: 'Reflex hammer.jpg',
      alt: 'A wooden reflex hammer lies on a plain background',
      caption: 'A reflex hammer used to test knees',
    },
  ],
  fingerprints: [
    {
      fileTitle: 'Fingerprints taken by William James Herschel 1859-1860.jpg',
      alt: 'An old sheet shows inked fingerprints and palm print samples collected in the 1800s',
      caption: 'Early fingerprint samples collected by William Herschel',
    },
    {
      fileTitle: 'Dacty poederen.JPG',
      alt: 'A person dusts powder on a surface to reveal a fingerprint',
      caption: 'Powder helps make a hidden print visible',
    },
  ],
  dna: [
    {
      fileTitle: 'Pencil sketch of the DNA double helix by Francis Crick Wellcome L0051225.jpg',
      alt: 'A hand-drawn pencil sketch shows a spiral DNA helix with loops for bases',
      caption: 'Francis Crick drew the DNA helix by hand',
      drawing: true,
    },
    {
      fileTitle: 'Maclyn McCarty with Francis Crick and James D Watson - 10.1371 journal.pbio.0030341.g001-O.jpg',
      alt: 'Three scientists stand together beside a model of the DNA double helix',
      caption: 'McCarty, Crick and Watson with a DNA model',
    },
  ],
  'hair-and-nails': [
    {
      fileTitle: 'CSIRO ScienceImage 8115 Human hair and Merino wool fibre.jpg',
      alt: 'A microscope photo shows a thick human hair below a thin wool fiber',
      caption: 'A human hair (bottom) is much thicker than wool',
    },
    {
      fileTitle: 'Fingernails2.jpg',
      alt: 'A hand shows four short natural fingernails against a dark background',
      caption: 'Short natural fingernails on a hand',
    },
  ],
  'lungs-and-breathing': [
    {
      fileTitle: 'Alveolar duct2.JPG',
      alt: 'A microscope image shows the tiny air sacs inside a human lung',
      caption: 'Tiny air sacs seen through a microscope',
    },
    {
      fileTitle: 'Human Lungs (NIH BioArt 231 - 630892).png',
      alt: 'A medical drawing shows the lungs and their branching airways',
      caption: 'A drawing of the lungs and airways',
      drawing: true,
    },
  ],
  goosebumps: [
    {
      fileTitle: 'Goose bumps.jpg',
      alt: 'Fine hairs stand up along the edge of an arm against a dark background',
      caption: 'Hairs stand up on a person\'s arm',
    },
    {
      fileTitle: 'Goosebumps in cat.jpg',
      alt: 'A small orange and white kitten crouches on a stone ledge with fluffy fur',
      caption: 'A kitten\'s fur fluffs up on a ledge',
    },
  ],
  'left-or-right-handed': [
    {
      fileTitle: 'SantaCruz-CuevaManos-P2210651b.jpg',
      alt: 'A rock wall is covered with many old painted hand shapes',
      caption: 'Old hand paintings in a cave in Argentina',
    },
    {
      fileTitle: 'Reißbrettbesen-246.jpg',
      alt: 'A wooden brush with pale bristles lies flat on a green cloth',
      caption: 'A brush made for left-handed artists',
    },
  ],
  'body-water': [
    {
      fileTitle: 'Bubbles in glass of water.jpg',
      alt: 'Tiny bubbles fill a clear glass of water in a close-up photo',
      caption: 'Bubbles rising in a glass of water',
    },
    {
      fileTitle: '20250702 Drinking water fountain Taborno 01.jpg',
      alt: 'A stone drinking water fountain with a metal tap stands in a rocky garden',
      caption: 'A drinking water fountain in Taborno, Tenerife',
    },
  ],
  'your-voice': [
    {
      fileTitle: 'Human Larynx Model (50692887438).jpg',
      alt: 'A view from above looks inside the open larynx model at its red and white parts',
      caption: 'Looking down inside the larynx model',
    },
  ],
  earthquakes: [
    {
      fileTitle: 'Kinemetrics seismograph.jpg',
      alt: 'A seismograph in an open case holds a roll of wavy paper',
      caption: 'A seismograph records shaking as wavy lines',
    },
    {
      fileTitle: 'Viewing of Develocorder Film.jpg',
      alt: 'A person views a reel of film that records signals from many seismometers',
      caption: 'A person reads earthquake records on film',
    },
  ],
  tornadoes: [
    {
      fileTitle: 'A tornado near Anadarko, Oklahoma, on May 3, 1999.jpg',
      alt: 'A thin gray funnel cloud reaches from dark storm clouds to a flat field',
      caption: 'A thin rope tornado over open land',
    },
    {
      fileTitle: 'Punta Gorda waterspout.jpg',
      alt: 'A white waterspout reaches from dark clouds down to the sea behind trees',
      caption: 'A waterspout over water near a green park',
    },
  ],
  lightning: [
    {
      fileTitle: 'CC lightning, Albury NSW.JPG',
      alt: 'Bright white lightning branches spread across a dark purple night sky',
      caption: 'Cloud-to-cloud lightning branches across the sky',
    },
    {
      fileTitle: 'Lightning 2012.jpg',
      alt: 'Lightning branches spread across a stormy sky behind a tall pale building',
      caption: 'Lightning lights the sky behind a tall building',
    },
  ],
  hurricanes: [
    {
      fileTitle: 'Maysak seen from the ISS 3.jpg',
      alt: 'A dark oval eye sits in a pale blue blanket of clouds',
      caption: 'The calm eye of Typhoon Maysak from space',
    },
    {
      fileTitle: 'Maria, Bopha and Saomai 2006-08-07 0435Z.jpg',
      alt: 'Three white swirling storms spin over dark blue ocean near green islands',
      caption: 'Three typhoons spinning over the Pacific Ocean',
    },
  ],
  hailstones: [
    {
      fileTitle: 'Hagelkorn mit Anlagerungsschichten.jpg',
      alt: 'A sliced hailstone shows pale rings around a cloudy center on wood',
      caption: 'A cut hailstone shows its onion-like layers',
    },
    {
      fileTitle: 'Record hailstone Vivian, SD.jpg',
      alt: 'A large white spiky hailstone lies beside a ruler on a towel',
      caption: 'A record hailstone measured next to a ruler',
    },
  ],
  rainbows: [
    {
      fileTitle: 'Ring-billed gull and a rainbow (52910).jpg',
      alt: 'A gull flies past a soft rainbow over misty water and buildings',
      caption: 'A gull flies past a rainbow in the mist',
    },
    {
      fileTitle: 'Supernumerary-rainbows-jb.jpg',
      alt: 'A bright rainbow with faint pastel bands glows behind a dark tree',
      caption: 'Extra pale bands inside a bright rainbow',
    },
  ],
  glaciers: [
    {
      fileTitle: 'TitlisIceCracksDeep.jpg',
      alt: 'Deep cracks cut through pale gray ice on a glacier',
      caption: 'Cracks and ridges on the Titlis Glacier',
    },
    {
      fileTitle: 'MorainesLakeLouise.JPG',
      alt: 'Piles of gray rock and gravel spread below steep snowy mountains',
      caption: 'Rock piles left behind by a glacier',
    },
  ],
  'ice-caves': [
    {
      fileTitle: 'Wannian Ice Cave.JPG',
      alt: 'White frost and ice cover the ceiling above wooden stairs inside an ice cave',
      caption: 'Ice and frost above a cave stairway',
    },
    {
      fileTitle: 'Ice Cave Arches Over the Meltwater of Athabasca Glacier.jpg',
      alt: 'A pale blue ice arch curves over fast meltwater from a glacier',
      caption: 'An ice arch over meltwater at Athabasca Glacier',
    },
  ],
  geysers: [
    {
      fileTitle: 'Fountain geyser.jpg',
      alt: 'A wide fan of white water sprays sideways from a steaming pool',
      caption: 'Fountain Geyser sends water in a wide fan',
    },
    {
      fileTitle: 'Steamboat Geyser in Yellowstone.jpg',
      alt: 'White water jets and gray steam rise behind orange and gray mineral rock',
      caption: 'Steamboat Geyser erupts beyond colorful mineral rock',
    },
  ],
  'caves-and-stalactites': [
    {
      fileTitle: 'Stalactite-drop.jpg',
      alt: 'A single water drop hangs from the tip of a stone stalactite',
      caption: 'A drop of water slowly builds a stalactite',
    },
    {
      fileTitle: 'Domica Cave 22.jpg',
      alt: 'Warm orange light falls on hanging stalactites above a still cave pool',
      caption: 'Stalactites glow above a quiet pool in Domica Cave',
    },
  ],
  'coral-reefs': [
    {
      fileTitle: 'Meandrina meandrites (Maze Coral).jpg',
      alt: 'A round yellow-green maze coral with curving ridges sits on a dark reef',
      caption: 'The curving ridges of a maze coral',
    },
    {
      fileTitle: 'Green turtle John Pennekamp.jpg',
      alt: 'A sea turtle swims in clear water above a coral reef',
      caption: 'A green sea turtle near the reef',
    },
  ],
  'mariana-trench': [
    {
      fileTitle: 'Bathyscaphe Trieste.jpg',
      alt: 'A black-and-white photo of a deep-sea vessel hanging from cables above the sea',
      caption: 'The bathyscaphe Trieste, first to reach Challenger Deep',
    },
    {
      fileTitle: 'Challenger Deep Dive 071222 by V Vescovo in DSV Limiting Factor - Southern Wall of Western Pool.jpg',
      alt: 'Pale rocks on a deep blue slope, seen through a round window',
      caption: 'Rocks in the Challenger Deep, seen from a deep-sea boat',
    },
  ],
  'inside-the-earth': [
    {
      fileTitle: 'Peridotite (Baja California, Mexico) 5.jpg',
      alt: 'A bright green peridotite rock glitters with dark and yellow crystals',
      caption: 'A close-up of a green peridotite rock',
    },
    {
      fileTitle: 'Seismogram at Weston Observatory.JPG',
      alt: 'A white paper drum is covered with wavy black earthquake lines',
      caption: 'A seismograph drum records earthquake waves',
    },
  ],
  'sahara-desert': [
    {
      fileTitle: 'Libya 5391 Ubari Lakes Luca Galuzzi 2007.jpg',
      alt: 'Palm trees and green reeds grow beside a blue lake in the desert',
      caption: 'An oasis lake among the dunes of Libya',
    },
    {
      fileTitle:
        'Libya 5101 Fozzigiaren Arch Tadrart Acacus Luca Galuzzi 2007.jpg',
      alt: 'A huge natural rock arch stands over pale sand under a blue sky',
      caption: 'A natural rock arch in the Sahara of Libya',
    },
  ],
  'amazon-rainforest': [
    {
      fileTitle:
        'Many parrots -Anangu, Yasuni National Park, Ecuador -clay lick-8.jpg',
      alt: 'Many green and blue parrots cling to a steep red clay bank',
      caption: 'Parrots gather at a clay bank in Ecuador',
    },
    {
      fileTitle: 'Purus Red Howler Monkey.jpg',
      alt: 'A red howler monkey with a long tail moves through green vines',
      caption: 'A red howler monkey climbs through the rainforest',
    },
  ],
  crystals: [
    {
      fileTitle: 'Ice crystals.jpg',
      alt: 'Feathery ice crystals spread across a dark window in pale gold',
      caption: 'Frost crystals branch across a cold window',
    },
    {
      fileTitle: 'Gallium crystals.jpg',
      alt: 'A cluster of shiny silver crystals with flat faces sits on a pale surface',
      caption: 'Shiny gallium metal forms blocky crystals',
    },
  ],
  diamonds: [
    {
      fileTitle: 'Diamond face trigons scale.jpg',
      alt: 'A magnified diamond face shows tiny triangle patterns on a silvery surface',
      caption: 'Tiny triangle marks cover the flat face of a rough diamond',
    },
    {
      fileTitle: 'Diamond Polisher.jpg',
      alt: 'A craftsperson holds a small diamond against a spinning polishing wheel',
      caption: 'A diamond polisher shapes a gem on a spinning wheel',
    },
  ],
  'floating-rock-pumice': [
    {
      fileTitle:
        "Airfall pumice (~1065 A.D. eruption of Medicine Lake Volcano's Glass Mountain eruptive center, northern California, USA).jpg",
      alt: 'Pale pumice rocks with many small holes lie packed together in a pile',
      caption: 'Light pumice rocks covered in tiny air holes',
    },
    {
      fileTitle: 'Pumice stone detail444.jpg',
      alt: 'A close-up shows many small holes across a rough pale pumice stone',
      caption: 'Tiny gas bubbles left holes in this pumice',
    },
  ],
  meteorites: [
    {
      fileTitle: 'Meteorito Marília.jpg',
      alt: 'A dark brown stony meteorite with a pale broken corner rests on white',
      caption: 'A stony meteorite shows its dark outer crust',
    },
    {
      fileTitle: 'NWA869Meteorite.jpg',
      alt: 'A cut meteorite shows a speckled gray and rust interior on a white background',
      caption: 'Inside a stony meteorite full of tiny grains',
    },
  ],
  'grand-canyon': [
    {
      fileTitle: 'Nankoweap.JPG',
      alt: 'Old stone granaries sit high on a cliff above the winding Colorado River',
      caption: 'Ancestral Puebloan granaries above the Colorado River',
    },
    {
      fileTitle: 'Californian Condor 50 MC.jpg',
      alt: 'A California condor with numbered wing tags spreads its dark wings in flight',
      caption: 'A tagged California condor flying near the canyon',
    },
  ],
  'mount-everest': [
    {
      fileTitle: 'Everest North Face toward Base Camp Tibet Luca Galuzzi 2006.jpg',
      alt: 'The white snow-covered north face of Mount Everest rises above a brown rocky valley',
      caption: 'The north face of Mount Everest from Tibet',
    },
    {
      fileTitle: 'Everest Base Camp on a Stormy Day.jpg',
      alt: 'Rows of tents stand on rocky ground under dark clouds below Mount Everest',
      caption: 'Everest Base Camp on a cloudy day',
    },
  ],
  antarctica: [
    {
      fileTitle: 'Wilhelmina Bay Antarctica Humpback Whale 6 (46421727295).jpg',
      alt: 'A humpback whale lifts its dark tail flukes above blue water near snowy Antarctic mountains',
      caption: 'A humpback whale tail near Antarctica',
    },
    {
      fileTitle: 'Underwater mcmurdo sound.jpg',
      alt: 'An underwater view shows sea urchins and scallops on the seafloor beside a tall blue ice wall',
      caption: 'Sea life under the ice in McMurdo Sound',
    },
  ],
  'galapagos-islands': [
    {
      fileTitle: 'Galapagos Tortoise Closeup.jpg',
      alt: 'A large gray Galapagos giant tortoise stands on green grass with its long neck stretched up',
      caption: 'A giant tortoise of the Galapagos Islands',
    },
    {
      fileTitle: '20180808-Galápagos sea lion-2 at Santiago (9781).jpg',
      alt: 'A close-up shows the face and long whiskers of a Galapagos sea lion',
      caption: 'A close-up of a Galapagos sea lion',
    },
  ],
  'zombie-ant-fungi': [
    {
      fileTitle: 'Casent0901895 p 1 high.jpg',
      alt: 'A close-up shows dark carpenter ants with fuzzy gray hair on pale wood',
      caption: 'Carpenter ants, the fungus host',
    },
  ],
  quicksand: [
    {
      fileTitle: 'Kangerlussuaq-quicksands-greenland.jpg',
      alt: 'Wide sand flats and pale blue water spread below green hills in Greenland',
      caption: 'Sand flats at a Greenland estuary',
    },
    {
      fileTitle: 'Treibsand auf Spiekeroog.jpg',
      alt: 'Dark storm clouds hang over a wet beach and a shallow pool of water',
      caption: 'Tidal sand flats under storm clouds on Spiekeroog',
    },
  ],
  'rogue-waves': [
    {
      fileTitle: 'Ship1175 - Flickr - NOAA Photo Library.jpg',
      alt: 'A tall blue wave rolls past the stern of a research ship in the open ocean',
      caption: 'A large wave behind the NOAA ship Delaware II',
    },
    {
      fileTitle: 'Wea00800,1.jpg',
      alt: 'A black and white photo shows a huge wave beside a merchant ship at sea',
      caption: 'A towering wave beside a merchant ship in the Bay of Biscay',
    },
  ],
  'salt-flats': [
    {
      fileTitle: 'Piles of Salt Salar de Uyuni Bolivia Luca Galuzzi 2006 a.jpg',
      alt: 'Conical piles of white salt sit in shallow water on a wide flat plain',
      caption: 'Salt piles drying on the Salar de Uyuni',
    },
    {
      fileTitle: 'Reflection on the Salar de Uyuni, bolivia.jpg',
      alt: 'A white off-road car stands on a mirror-like salt flat under a pastel sky',
      caption: 'A car reflects on the flooded salt flat at sunset',
    },
  ],
  'microwave-oven': [
    {
      fileTitle: 'Wall of microwaves.JPG',
      alt: 'Many old microwave ovens are stacked in rows against a wooden wall',
      caption: 'Many microwave ovens gathered in one place',
    },
    {
      fileTitle: 'RainbowDVD.jpg',
      alt: 'A rainbow-colored DVD has a web of dark cracks across its shiny surface',
      caption: "A DVD's thin metal film cracked inside a microwave",
    },
  ],
  'sticky-notes': [
    {
      fileTitle: 'Post-it note adhesive.jpg',
      alt: 'A black-and-white microscope image shows many tiny round beads and thin strands',
      caption: 'The reusable glue on a sticky note seen up close',
    },
    {
      fileTitle: 'Structured Data on Commons data modelling session at the Wikimania 2019 Hackathon - post it notes 02.jpg',
      alt: 'Green and pink sticky notes are spread across two white posters on a wall',
      caption: 'Sticky notes help a group share ideas',
    },
  ],
  'silly-putty': [
    {
      fileTitle: 'Silly putty dripping.jpg',
      alt: 'A gray loop of putty stretches down through a hole in a glass table',
      caption: 'Silly Putty slowly flows like a thick liquid',
    },
  ],
  slinky: [
    {
      fileTitle: 'It is a Wonderful Wonderful Toy (5113040257).jpg',
      alt: 'A silver metal Slinky hangs stretched downward against a pale wall and blue trim',
      caption: 'A stretched Slinky hangs with its shadow behind it',
    },
    {
      fileTitle: 'Silver Slinky Toy.jpg',
      alt: 'A silver metal Slinky arches beside its purple Original Slinky box',
      caption: 'An original Slinky arch beside its purple box',
    },
  ],
  velcro: [
    {
      fileTitle: 'Burdock Hooks.jpg',
      alt: 'Several brown burdock burrs covered with tiny hooked spines on a green stem',
      caption: 'Burdock burrs that gave de Mestral his idea',
    },
    {
      fileTitle: 'Velcro Loops.jpg',
      alt: 'A fuzzy black loop side of a fastener strip on a gray background',
      caption: 'The soft loop side that catches the tiny hooks',
    },
  ],
  popsicle: [
    {
      fileTitle: 'Your Popsicle\'s Melting (Flickr ab051412)',
      alt: 'An orange ice pop with a frosty coating sits on a wooden stick',
      caption: 'A bright orange ice pop on its wooden stick',
    },
    {
      fileTitle: 'Cucumber, elderflower and mint ice pop from Nicepops (18159920902).jpg',
      alt: 'A hand holds a green mint ice pop on a wooden stick',
      caption: 'A cold green ice pop on a stick',
    },
  ],
  braille: [
    {
      fileTitle: 'Hall-Braille writer (Martin Howard Collection).jpg',
      alt: 'A black and silver braille writer machine with wooden keys on white',
      caption: 'A braille writer lets a person type raised dots',
    },
  ],
  trampoline: [
    {
      fileTitle: 'Minitrampoline.jpg',
      alt: 'A small round black exercise trampoline on short metal legs indoors',
      caption: 'A mini trampoline for gentle exercise at home',
    },
    {
      fileTitle: 'Water trampoline.jpg',
      alt: 'A round blue and white floating trampoline rests on a calm lake',
      caption: 'A floating trampoline for bouncing on the water',
    },
  ],
  'light-bulbs': [
    {
      fileTitle: 'Tungsten filament in halogen lamp.JPG',
      alt: 'A coiled metal filament runs through a clear glass halogen bulb',
      caption: 'The coiled tungsten filament inside a halogen bulb',
    },
    {
      fileTitle: 'Light bulb with bayonet base.JPG',
      alt: 'A frosted white light bulb shows two metal pins on its base',
      caption: 'A bulb with a bayonet base and two metal pins',
    },
  ],
  batteries: [
    {
      fileTitle: '6x AA battery holder with DC plug.jpg',
      alt: 'Six AA batteries sit in a black holder with red and black wires',
      caption: 'A battery holder joins six AA cells together',
    },
    {
      fileTitle: 'AA batteries.JPG',
      alt: 'Four AA batteries in different colors lie on a white surface',
      caption: 'AA batteries are a common size for small devices',
    },
  ],
  fridges: [
    {
      fileTitle: 'Antique refrigerator - Hemingway House.jpg',
      alt: 'A white antique refrigerator with a round cooling unit on top',
      caption: 'An old refrigerator with a round top unit',
    },
  ],
  zippers: [
    {
      fileTitle: 'Reissverschluss Helix.jpg',
      alt: 'A black and white close-up shows metal zipper teeth closing together',
      caption: 'A close look at zipper teeth locking',
    },
    {
      fileTitle: 'Plastic watertight drysuit zipper tooth and seal edge detail P8110020.jpg',
      alt: 'A close-up shows thick black zipper teeth beside a rubber seal',
      caption: 'A watertight zipper seal for a dry suit',
    },
  ],
  'printing-press': [
    {
      fileTitle: 'Letter Press all ready for printing (Flickr 2969a281)',
      alt: 'Metal type sits locked in a press form above a red ink roller',
      caption: 'Metal letters are locked in a form ready to print',
    },
    {
      fileTitle: "One of Toledo Blade's Big Presses, Toledo, Ohio - DPLA - ac45dd72060a183713cbf7f487305972 (page 1) (cropped).jpg",
      alt: 'A worker stands beside a huge old newspaper press with a roll of paper',
      caption: 'A huge newspaper press prints a long roll of paper',
    },
  ],
  telescopes: [
    {
      fileTitle: 'Hubble mirror polishing.jpg',
      alt: 'A huge round mirror sits in a lab beside a polishing machine and a worker',
      caption: "Hubble's huge mirror is polished in a lab",
    },
    {
      fileTitle: 'Newton telescope replica 1668.jpg',
      alt: 'A replica of an old brass and wooden telescope rests on a round wooden stand',
      caption: "A replica of Newton's first reflecting telescope",
    },
  ],
  clocks: [
    {
      fileTitle: 'Digital-clock-radio-basic hf.jpg',
      alt: 'A black digital clock radio shows 12:17 in bright red numbers on a wooden table',
      caption: 'A digital clock shows the time with glowing numbers',
    },
    {
      fileTitle: 'Garden sundial MN 2007.JPG',
      alt: 'A round stone sundial stands in a garden with small green plants around it',
      caption: 'A sundial tells time by the shadow of the Sun',
    },
  ],
  'kids-life-japan': [
    {
      fileTitle: 'Lake Kawaguchiko Sakura Mount Fuji 3.JPG',
      alt: 'Snow-capped Mount Fuji rises behind pink cherry blossoms beside a calm lake',
      caption: 'Mount Fuji behind cherry blossoms and a lake',
    },
    {
      fileTitle: 'Green Wagashi 04.jpg',
      alt: 'Green Japanese sweets with red bean paste sit beside a white kettle',
      caption: 'Green sweets filled with red bean paste',
    },
  ],
  'kids-life-brazil': [
    {
      fileTitle: 'Brazilian pastel.jpg',
      alt: 'Two golden fried pastries sit in a paper wrapper, one broken open with melted cheese',
      caption: 'Fried pastries filled with melted cheese',
    },
    {
      fileTitle: 'Churrasco carioca.jpg',
      alt: 'Skewers of meat and chicken grill over hot coals with bread and sausages',
      caption: 'Meat skewers cooking on a Brazilian grill',
    },
  ],
  'kids-life-egypt': [
    {
      fileTitle: 'Egyptian-food-13.jpg',
      alt: 'A slice of golden layered Egyptian pastry sits on a white plate',
      caption: 'Flaky layered pastry served on a plate',
    },
    {
      fileTitle: 'Egypt bookofthedead.jpg',
      alt: 'An ancient Egyptian painting on a scroll shows figures making offerings beside rows of symbols',
      caption: 'An ancient Egyptian painting with figures and symbols',
    },
  ],
  'kids-life-india': [
    {
      fileTitle: 'Kheer.jpg',
      alt: 'A white bowl of creamy rice pudding is topped with nuts',
      caption: 'Sweet rice pudding with nuts',
    },
    {
      fileTitle: 'Bisi Bele Bath (Bisibelebath).JPG',
      alt: 'A plate of rice, lentils and vegetables is served with a crisp side',
      caption: 'Rice, lentils and vegetables on one plate',
    },
  ],
  'kids-life-iceland': [
    {
      fileTitle: 'IcelandicHorseInWinter.jpg',
      alt: 'A stocky brown horse with a long golden mane stands in patchy snow with mountains behind',
      caption: 'An Icelandic horse standing in thin snow',
    },
    {
      fileTitle: 'Laufabrauð before and after frying.jpg',
      alt: 'Two round leaf breads show cut patterns before and after frying',
      caption: 'Leaf bread before and after frying',
    },
  ],
  'kids-life-australia': [
    {
      fileTitle: 'Golden-wattle.jpg',
      alt: 'Bright yellow golden wattle blossoms cover a branch beside a river',
      caption: 'Golden wattle, Australia\'s national flower',
    },
    {
      fileTitle: 'Fairy Bread.jpg',
      alt: 'Triangles of white bread covered with colorful sprinkles sit on a plate',
      caption: 'Fairy bread, a favorite party treat',
    },
  ],
  'kids-life-peru': [
    {
      fileTitle: 'Alfajores.JPG',
      alt: 'Round golden cookies filled with caramel and dusted with powdered sugar',
      caption: 'Sweet alfajores filled with caramel',
    },
    {
      fileTitle: 'Ceviche del Perú.jpg',
      alt: 'A plate of white fish ceviche with red onion and lime',
      caption: 'Ceviche with onion and lime',
    },
  ],
  'kids-life-kenya': [
    {
      fileTitle: 'Kenyan breakfast 2.jpg',
      alt: 'A wooden table holds plates of bread, beans and fruit beside cups of tea',
      caption: 'A Kenyan breakfast with tea and fruit',
    },
    {
      fileTitle: 'Tanzania Food Ugali and Mlenda.jpg',
      alt: 'A plate of white ugali beside green mlenda leaves',
      caption: 'Ugali served with green leaves',
    },
  ],
  'kids-life-mexico': [
    {
      fileTitle: 'Museo de Arte Popular- pinata of traditional doll.jpg',
      alt: 'A brightly painted traditional doll pinata hangs in a museum display',
      caption: 'A colorful traditional pinata doll',
    },
    {
      fileTitle: 'Concha (pan dulce mexicano) 02.JPG',
      alt: 'Round golden Mexican sweet bread rolls with patterned sugar toppings',
      caption: 'Concha sweet bread rolls',
    },
  ],
  'kids-life-china': [
    {
      fileTitle: 'Egg custard tarts.jpg',
      alt: 'Small golden egg custard tarts with shiny yellow centers sit on paper liners',
      caption: 'Sweet egg custard tarts',
    },
    {
      fileTitle: 'Chinese New Year Lion Dance.jpg',
      alt: 'A colorful lion dance costume with bright red and gold details fills the frame',
      caption: 'A bright lion dance costume',
    },
  ],
  'kids-life-morocco': [
    {
      fileTitle: 'Moroccan mint tea on a traditional tray.jpg',
      alt: 'A silver teapot pours amber mint tea into a patterned glass on a silver tray',
      caption: 'Mint tea served on a silver tray',
    },
    {
      fileTitle: 'Place-el-haouta-fountain-chefchaouen-morocco.jpg',
      alt: 'A white and bright blue fountain stands in a sunny stone square with blue houses and green mountains behind',
      caption: 'Place El Haouta in Chefchaouen',
    },
  ],
  'kids-life-mongolia': [
    {
      fileTitle: 'Mongolian Cuisine 02.JPG',
      alt: 'A white plate holds steamed dumplings beside two golden fried meat pastries',
      caption: 'Buuz dumplings and fried khuushuur pastries',
    },
    {
      fileTitle: 'Amarbayasgalant monastery temple 01.JPG',
      alt: 'A colorful wooden temple with a red roof stands on a grassy hill under a bright sky',
      caption: 'Amarbayasgalant monastery temple',
    },
  ],
  'kids-life-norway': [
    {
      fileTitle: 'Krumkaker.JPG',
      alt: 'Golden rolled cookies dusted with powdered sugar rest on a wooden board',
      caption: 'Krumkaker rolled cookies with powdered sugar',
    },
    {
      fileTitle: 'Bryggen (6-2007).jpg',
      alt: 'Colorful wooden wharf buildings stand behind boats in a harbor under a blue sky',
      caption: 'Bryggen wharf in Bergen',
    },
  ],
  'kids-life-canada': [
    {
      fileTitle: 'Inuit bannock.JPG',
      alt: 'A round golden bannock flat bread sits on a white plate with a smaller piece on top',
      caption: 'Fresh baked bannock bread',
    },
    {
      fileTitle: 'Date Squares.jpg',
      alt: 'Three crumbly oat topped date square bars sit on a white plate',
      caption: 'Sweet date square bars',
    },
  ],
};

/**
 * Commons file pages whose author sits outside the machine-readable infobox
 * (checked by hand on the file page). The license still comes from metadata.
 */
const SAVED_AUTHOR_FALLBACKS = new Map([
  ['kinemetrics seismograph.jpg', 'Yamaguchi先生'],
]);

/** Extra searches for the first stories, each query aiming at a different view. */
const EXTRA_MEDIA_QUERIES = {
  'blue-whale': ['Blue whale tail fluke', 'Blue whale blow', 'Blue whale'],
  platypus: ['Platypus burrow', 'Duck-billed platypus Scottsdale', 'Platypus swimming'],
  'emperor-penguin': [
    'Emperor penguin jumping',
    'Emperor penguin chick',
    'Emperor penguin',
  ],
  'halleys-comet': [
    'Giotto Halley nucleus',
    'Halley comet 1986',
    "Halley's Comet",
  ],
  'northern-lights': [
    'Aurora borealis Iceland',
    'Northern lights over lake',
    'Aurora borealis',
  ],
};

const EXTRA_COPY_BY_KEY = new Map();
for (const picks of Object.values(EXTRA_PICKS)) {
  for (const pick of picks) {
    EXTRA_COPY_BY_KEY.set(stemKey(pick.fileTitle), {
      alt: pick.alt,
      caption: pick.caption,
    });
  }
}

let nextRequestAt = 0;
let apiRequests = 0;
let downloads = 0;
let searchRequests = 0;
let browser = null;
let page = null;

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Stopped'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Stopped'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function shortHash(value) {
  return crypto.createHash('sha1').update(value).digest('hex').slice(0, 12);
}

function normalizeFileKey(fileTitle) {
  return String(fileTitle)
    .replace(/^File:/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** File title without its extension, for finding the same photo across fields. */
function stemKey(fileTitle) {
  return normalizeFileKey(fileTitle).replace(/\.[a-z0-9]+$/i, '');
}

function slugify(value) {
  return (
    String(value)
      .replace(/^File:/i, '')
      .replace(/\.[a-z0-9]+$/i, '')
      .normalize('NFKD')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 90)
      .toLowerCase() || 'item'
  );
}

function cleanFileTitle(fileTitle) {
  return String(fileTitle || '')
    .replace(/^File:/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalFileTitle(fileTitle) {
  const cleaned = cleanFileTitle(fileTitle);
  return cleaned ? `File:${cleaned}` : '';
}

function decodeEntities(value) {
  return String(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(Number(dec));
      } catch {
        return '';
      }
    });
}

function htmlToText(value) {
  if (value === null || value === undefined) return '';
  return decodeEntities(
    String(value)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTracking(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    parsed.search = '';
    return parsed.toString();
  } catch {
    return String(url).split('?')[0];
  }
}

function slugFromMime(mime, url) {
  const byMime = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
  };
  if (byMime[mime]) return byMime[mime];
  const match = String(url).match(/\.([a-z0-9]+)(?:\?|$)/i);
  return match ? `.${match[1].toLowerCase()}` : '.img';
}

function commonsFilePathUrl(fileTitle, host = 'commons.wikimedia.org', width = PHOTO_WIDTH) {
  return `https://${host}/wiki/Special:FilePath/${encodeURIComponent(
    cleanFileTitle(fileTitle),
  )}?width=${width}`;
}

function parseRetryAfter(value) {
  if (value === null || value === undefined || value === '') return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return null;
}

function wikimediaApiError(label, data) {
  const code = String(data?.error?.code || '');
  const info = String(data?.error?.info || '');
  if (/maxlag|too[- ]?busy|rate.?limit|too many/i.test(`${code} ${info}`)) {
    return new Error('Wikimedia asked us to wait');
  }
  return new Error(`${label} ${code}: ${info}`.trim());
}

async function politeFetchNow(url, label, options = {}) {
  const { signal } = options;
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt += 1) {
    if (signal?.aborted) throw new Error('Stopped');
    const wait = nextRequestAt - Date.now();
    if (wait > 0) await sleep(wait, signal);
    nextRequestAt = Date.now() + MIN_REQUEST_GAP_MS;
    let response;
    try {
      apiRequests += 1;
      response = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json,image/*,*/*',
        },
        redirect: 'follow',
        signal,
      });
    } catch (error) {
      if (signal?.aborted) throw new Error('Stopped');
      if (attempt >= BACKOFF_MS.length) throw error;
      const delay = BACKOFF_MS[attempt];
      console.warn(`Network error for ${label}: ${error.message}; waiting ${delay / 1000}s`);
      await sleep(delay, signal);
      continue;
    }
    if (response.status === 429 || response.status >= 500) {
      if (attempt < BACKOFF_MS.length) {
        const retryAfter = parseRetryAfter(response.headers?.get?.('retry-after'));
        const delay = retryAfter !== null ? retryAfter : BACKOFF_MS[attempt];
        console.warn('Wikimedia asked us to wait');
        await sleep(delay, signal);
        continue;
      }
      throw new Error('Wikimedia asked us to wait');
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response;
  }
  throw new Error(`Failed to fetch ${label}`);
}

let requestQueue = Promise.resolve();

/** One request at a time, waiting between requests and honoring Retry-After. */
function politeFetch(url, label, options = {}) {
  const run = requestQueue.then(() => politeFetchNow(url, label, options));
  requestQueue = run.catch(() => {});
  return run;
}

const AI_TERMS = /(ai[- ]?generated|midjourney|dall[- ]?e|stable diffusion|synthetic)/i;

const LICENSE_REJECT_PHRASES = [
  'non commercial',
  'noncommercial',
  'non-commercial',
  'no derivative',
  'noderiv',
  'no derivative works',
  'fair use',
  'all rights reserved',
  'copyrighted',
  'copyright',
];

function licenseRejected(license) {
  const canonical = String(license || '')
    .toLowerCase()
    .replace(/[-_/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!canonical) return true;
  if (/\b(nc|nd)\b/.test(canonical)) return true;
  if (LICENSE_REJECT_PHRASES.some((phrase) => canonical.includes(phrase))) return true;
  if (canonical.includes('gfdl') && !canonical.includes('cc by')) return true;
  if (AI_TERMS.test(canonical)) return true;
  return !isAllowedLicense(license);
}

const REJECT_TEXT_PATTERNS = [
  [/\b(ai[- ]?generated|midjourney|dall[- ]?e|stable diffusion|synthetic)\b/i, 'AI-generated media'],
  [/\b(svg|diagram|map|maps|chart|graph|collage|watermark|logo|logos|coat of arms|flag|flags|stamp|currency|banknote)\b/i, 'diagram/logo/map/collage'],
  [/\b(render|renders|rendered|rendering|cgi|3d|3d model|3d model view|3-d|computer[- ]generated|digital render|digital model)\b/i, 'computer render or CGI'],
  [/\b(drawing|drawings|painting|paintings|illustration|illustrations|engraving|lithograph|woodcut|cartoon|poster|paleoart|artist(?:['’]s|s['’]|s)? impression|papyrus|scroll)\b/i, 'illustration/diagram'],
  [/\b(watermark|stock photo|shutterstock|getty images|alamy|dreamstime|123rf)\b/i, 'watermarked stock photo'],
  [/\bjwstart\b|\bart\.science\.gallery\b/i, 'art exhibit photo, not the telescope'],
  [/\bunboxing\b/i, 'crate unboxing photo, not the subject'],
  [/\b(nude|naked|nudity|sex|sexual|erotic|genital|genitalia|lingerie|topless|camwhor\w*|whores?|fuck\w*|shit\w*|bitch\w*)\b/i, 'adult content'],
  [/\b(gore|gory|blood|bloody|bleeding|wound|wounded|corpse|corpses|carcass|decapitat|dismember)\b/i, 'graphic content'],
  [/\b(mummy|mummies|unwrapped|human remains|dead body|dead bodies|grave|graves|tomb|tombs|burial|burials)\b/i, 'human remains or burial'],
  [/\b(slaughter|massacre|genocide|torture|execution|victims|casualties|death toll)\b/i, 'violence'],
  [/\b(kill|kills|killed|killing|prey|feeding|feeding on|eating|eating a|devouring|attack|attacks|attacking|attack scene|battle|battles|war|warfare|siege)\b/i, 'violence or predator kill'],
  [/(?<!-)\bportrait\b|\bliving people\b|\bpersonality rights\b|\bpeople posing\b|\bman in\b|\bwoman in\b|\bgirl in\b|\bboy in\b|\bcrowd of people\b|\bmission manager\b|\btakes a selfie\b|\bcelebrating employees\b|\bred carpet\b|\bpremiere\b|\bcosplay\b|\bfilm still\b|\bmovie still\b/i, 'living people or portrait'],
  [/\b(museum label|scale bar|text-heavy|infographic|screenshot)\b/i, 'text-heavy image'],
];

/**
 * T-PHOTO2a: Dinosaurs main photos should be calm, full-body, museum-quality
 * life-size models or museum reconstructions. These gates reject toy-like or
 * theme-park figures, cartoons/drawings/renders, people or fences in front,
 * signs as the main thing, open-jaw shots and close-up or partial views.
 */
function inspectModelRejectReason(meta, key) {
  if (MODEL_REJECT_FILE_KEYS.has(key)) return MODEL_REJECT_FILE_KEYS.get(key);
  const title = cleanFileTitle(meta.fileTitle).toLowerCase();
  const haystack = [
    title,
    meta.description || '',
    (meta.categories || []).join(' '),
  ]
    .join(' ')
    .toLowerCase();

  if (
    /\b(toy|toys|toy[- ]?like|lego|legos|plush|stuffed|action figures?|figurines?|dolls?|playmobil|funko|papier[- ]?mache|inflatable|balloons?|mascot|costume|puppet|mini[- ]?golf|adventure golf|amusement|theme park|carnival|funfair|dinopark|dino park|prehistoric park|jurassic park|jurassic forest|zoo)\b/.test(
      haystack,
    ) ||
    /\binaccurate dinosaur(?: models?| restorations?)?\b/.test(haystack)
  ) {
    return 'toy-like, inaccurate or theme-park model';
  }
  if (
    /\b(scrap|scrapyard|junkyard|metalcraft|junk art|roadside|car park|parking lot)\b/.test(
      haystack,
    )
  ) {
    return 'scrap yard or roadside sculpture, not a museum-quality model';
  }
  if (
    /\b(cartoon|cartoony|comic|toon|chibi|kawaii|drawn|drawing|drawings|sketch|sketches|illustration|illustrations|painting|paintings|paleoart|paleo-art|artist'?s impression|life reconstruction|life restoration|life restorations?|3d|3-d|render|rendered|cgi|computer[- ]generated|digital art|digital reconstruction|vector|pixel art|animation|animated|film still|movie|video game|game asset)\b/.test(
      haystack,
    )
  ) {
    return 'cartoon, drawn or digital model';
  }
  if (
    /\b(people|person|persons|visitor|visitors|tourist|tourists|crowd|crowds|child|children|kid|kids|toddler|toddlers|boy|boys|girl|girls|man|men|woman|women|family|families|guest|guests|onlooker|onlookers|spectator|spectators|school group|someone)\b/.test(
      haystack,
    )
  ) {
    return 'people in front of the model';
  }
  if (
    /\b(fence|fences|fencing|railing|railings|guardrail|guardrails|barrier|barriers|barred|stanchion|stanchions|rope|ropes|behind glass|glass case|display case|cage|caged|enclosure)\b/.test(
      haystack,
    )
  ) {
    return 'fence or barrier in front of the model';
  }
  if (
    /\b(sign|signs|signage|signboard|signboards|placard|placards|plaque|plaques|notice|noticeboard|information board|info board|interpretive sign|label|labels|billboard|poster|posters|banner|banners|advertisement|advertising|ticket booth)\b/.test(
      haystack,
    )
  ) {
    return 'sign or label is the main thing';
  }
  if (
    /\b(open[- ]?jaws?|open[- ]?jawed|open[- ]?mouth|open[- ]?mouthed|mouth open|jaws? open|roaring|roars?|snarling|snarls?|baring|bared|gaping|gape|gnashing)\b/.test(
      haystack,
    )
  ) {
    return 'open-jaw view, not a calm model';
  }
  if (
    /\b(close[- ]?up|closeup|macro|headshot|head[- ]?shot|portrait|detail shot)\b/.test(
      haystack,
    )
  ) {
    return 'close-up, not a full-body model';
  }
  if (
    /\b(skull|skulls|head|heads|jaw|jaws|teeth|tooth|claw|claws|skeleton|skeletons|bone|bones|fossil|fossils)\b/.test(
      title,
    )
  ) {
    return 'partial view, not a full-body model';
  }
  const physical =
    /\b(models?|life[- ]?size|replica|statue|sculpture|animatronic)\b/.test(
      haystack,
    ) ||
    (/\breconstruction\b/.test(haystack) &&
      /\b(museum|exhibit|display|gallery)\b/.test(haystack) &&
      !/\blife reconstruction\b/.test(haystack));
  if (!physical) return 'not a physical model or museum reconstruction';
  return null;
}

export function inspectRejectReason(meta, article, options = {}) {
  const title = cleanFileTitle(meta.fileTitle);
  const key = normalizeFileKey(meta.fileTitle);
  if (REJECT_FILE_KEYS.has(key)) return REJECT_FILE_KEYS.get(key);
  const haystack = [title, meta.description || '', (meta.categories || []).join(' ')]
    .join(' ')
    .trim();
  const dinosaurExtra =
    options.extra && article.category === 'dinosaurs';
  const dinosaurPaleoart =
    dinosaurExtra &&
    /\b(paleoart|paleo-art|paleo illustration|artist'?s impression|life restorations?|restorations?|reconstructions?)\b/i.test(
      haystack,
    ) &&
    !/\b(svg|diagram|map|maps|chart|graph|collage|watermark|logo|logos|coat of arms|flag|flags|stamp|currency|banknote|cartoon|drawing|drawings|poster|papyrus|scroll)\b/i.test(
      haystack,
    );
  const rockArtPhoto =
    options.extra &&
    article.id === 'left-or-right-handed' &&
    /\b(rock paintings?|cave paintings?|rock art|cave art)\b/i.test(haystack) &&
    /\b(hands?|fingers?)\b/i.test(haystack);

  if (AI_TERMS.test(haystack)) return 'AI-generated or synthetic media';
  if (meta.restrictions) return `restrictions: ${meta.restrictions}`;
  if (meta.mime && !/^image\/(jpeg|png|webp)$/i.test(meta.mime)) {
    return `unsupported mime ${meta.mime}`;
  }
  if (/\.(svg|gif|tif|tiff|bmp|pdf|webm|ogv)$/i.test(title)) {
    return `unsupported file type (${path.extname(title).slice(1)})`;
  }
  if (/\.svg$/i.test(meta.descriptionUrl || '')) return 'SVG file';
  if (options.model) {
    const modelReason = inspectModelRejectReason(meta, key);
    if (modelReason) return modelReason;
  }

  // Medical drawings: only for My Body, only as an extra, only chosen by hand
  // after opening the picture (`drawing: true` in EXTRA_PICKS).
  const medical = medicalDrawing(`${haystack} ${meta.author || ''}`);
  if (medical === 'textbook') return 'textbook figure with labels';
  if (medical && !isBodyStory(article)) return 'medical drawing, only for My Body';
  if (medical && !(options.extra && options.drawing)) {
    return 'medical drawing, open it and pick it by hand as an extra';
  }

  const checked = withoutOwnWords(haystack, article.id);
  for (const [pattern, reason] of REJECT_TEXT_PATTERNS) {
    const match = checked.match(pattern);
    if (!match) continue;
    if (reason === 'illustration/diagram' && (dinosaurPaleoart || rockArtPhoto)) continue;
    if (medical && /^(illustration|computer render)/.test(reason)) continue;
    return `${reason} ("${match[0]}")`;
  }
  if (
    /\blife restorations?\b/i.test(haystack) &&
    !/\b(museum|models?)\b/i.test(haystack) &&
    !dinosaurPaleoart
  ) {
    return 'life restoration illustration';
  }
  if (/\brestoration\.(svg|png|jpe?g)$/i.test(title)) {
    return 'restoration illustration';
  }

  // Yellow-flag extra checks from manifest safe_angle notes.
  const safeAngle = `${article.safe_angle || ''}`.toLowerCase();
  if (article.id === 'black-holes' && /devils hole|pupfish|death valley|black rabbit/i.test(haystack)) {
    return 'off-topic photo, not about black holes in space';
  }
  if (article.id === 'great-wall' && /rp-f-f12882|beeldengalerij/i.test(haystack)) {
    return 'old stereo card with two panels, not a single photo';
  }
  if (article.id === 'emperor-penguin' &&
    /black.and.white|monochrome/i.test(haystack)
  ) {
    return 'black and white photo';
  }
  if (article.id === 'halleys-comet' && /\bneowise\b/i.test(haystack)) {
    return "different comet (NEOWISE), not Halley's Comet";
  }
  if (
    article.id === 'northern-lights' &&
    !/aurora|northern lights|polar light/i.test(haystack)
  ) {
    return 'does not show northern lights';
  }
  if (article.id === 'ancient-olympiad' && /nude|vase/i.test(haystack)) {
    return 'unsafe angle for ancient olympics';
  }
  if (article.id === 'pompeii' && /body cast|cast of a victim|plaster cast/i.test(haystack)) {
    return 'body cast';
  }
  if (article.id === 'saber-toothed-cat' && /attack|hunting/i.test(haystack)) {
    return 'attack scene';
  }
  if (article.id === 'giant-squid' && /dead|stranded|carcass|specimen/i.test(haystack)) {
    return 'dead specimen';
  }
  if (article.id === 'megalodon' && /attack|surfing|bite victim/i.test(haystack)) {
    return 'shark attack';
  }
  if (article.id === 'great-white-shark' && /jaw|teeth|feeding|attack/i.test(haystack)) {
    return 'unsafe shark angle';
  }
  if (article.id === 'samurai-armor' && /portrait|warrior in|man in|battle/i.test(haystack)) {
    return 'needs museum armor photo, not a person portrait';
  }
  if (article.id === 'wright-flyer' && /portrait|orville wright alone|wilbur wright alone/i.test(haystack)) {
    return 'use the first-flight photo, not a portrait';
  }
  if (
    article.id === 'wright-flyer' &&
    options.extra &&
    /first flight|firstflight|wrightflyer|wright first flight|first flight3/i.test(haystack)
  ) {
    return 'same first-flight scene as the hero photo';
  }
  if (article.id === 'honeybee-dance' && /beehive|apiary|honey jar|beekeeper/i.test(haystack)) {
    return 'not a clear bee photo';
  }
  if (
    safeAngle.includes('no unwrapped') &&
    meta.description &&
    /unwrapped/i.test(meta.description)
  ) {
    return 'unwrapped remains';
  }
  return null;
}

function authorText(meta) {
  const author = htmlToText(meta.artist || meta.credit || '');
  if (!author) return '';
  return author
    .replace(/\s*\u2014>\s*/g, ', ')
    .replace(/\u2014/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

function normalizeLicense(meta) {
  const rawCandidates = [
    meta.license,
    htmlToText(meta.licenseShortName),
    htmlToText(meta.usageTerms),
  ].filter(Boolean);
  for (const candidate of rawCandidates) {
    const cleaned = String(candidate).replace(/\s+/g, ' ').trim();
    if (!licenseRejected(cleaned)) {
      let licenseUrl = stripTracking(meta.licenseUrl || '');
      if (!licenseUrl && /^cc by/i.test(cleaned)) {
        const match = cleaned.match(/cc by(-sa)?\s*(\d(?:\.\d)?)/i);
        if (match) {
          licenseUrl = `https://creativecommons.org/licenses/${match[1] ? 'by-sa' : 'by'}/${match[2]}/`;
        }
      }
      return { license: cleaned, licenseUrl };
    }
  }
  return null;
}

function candidateFromMediaRecord(record, sourceType, article) {
  const meta = {
    fileTitle: record.fileTitle || record.resolvedTitle || '',
    descriptionUrl: record.descriptionUrl || '',
    url: record.url || '',
    width: record.width || null,
    height: record.height || null,
    mime: record.mime || null,
    license: record.license || '',
    licenseShortName: record.license || '',
    licenseUrl: record.licenseUrl || '',
    usageTerms: record.usageTerms || '',
    artist: record.artist || '',
    credit: record.credit || '',
    restrictions: record.restrictions || '',
    description: record.description || '',
    categories: Array.isArray(record.categories) ? record.categories : [],
  };
  return buildCandidate(meta, sourceType, article);
}

function candidateFromSearchPage(pageRecord, article, options = {}) {
  const info = pageRecord.imageinfo?.[0] ?? null;
  if (!info) return null;
  const extmetadata = info.extmetadata || {};
  const field = (name) => extmetadata[name]?.value;
  const textField = (name) => htmlToText(field(name));
  const categoriesRaw = textField('Categories');
  const categories = categoriesRaw
    ? categoriesRaw.split('|').map((v) => v.trim()).filter(Boolean)
    : [];
  const meta = {
    fileTitle: pageRecord.title || '',
    descriptionUrl: info.descriptionurl || '',
    url: info.thumburl || info.url || '',
    width: info.width || null,
    height: info.height || null,
    mime: info.mime || null,
    license: textField('LicenseShortName') || textField('UsageTerms') || '',
    licenseShortName: textField('LicenseShortName'),
    licenseUrl: textField('LicenseUrl'),
    usageTerms: textField('UsageTerms'),
    artist:
      textField('Artist') ||
      SAVED_AUTHOR_FALLBACKS.get(normalizeFileKey(pageRecord.title || '')) ||
      '',
    credit: textField('Credit'),
    restrictions: textField('Restrictions'),
    description: textField('ImageDescription'),
    categories,
  };
  return buildCandidate(
    meta,
    options.sourceType || 'commons-search',
    article,
    options,
  );
}

function buildCandidate(meta, sourceType, article, options = {}) {
  const key = normalizeFileKey(meta.fileTitle);
  const candidate = {
    sourceType,
    fileTitle: canonicalFileTitle(meta.fileTitle),
    key,
    descriptionUrl: meta.descriptionUrl,
    downloadUrl: meta.url,
    width: meta.width,
    height: meta.height,
    mime: meta.mime,
    description: (meta.description || '').slice(0, 300),
    categories: (meta.categories || []).slice(0, 12),
    author: authorText(meta),
    licenseInfo: null,
    aspect: meta.width && meta.height ? meta.width / meta.height : null,
    model: Boolean(options.model),
    photoKind: detectPhotoKind(
      canonicalFileTitle(meta.fileTitle),
      meta.categories,
      meta.description,
    ),
    outcome: 'pending',
    reason: '',
  };

  if (!candidate.fileTitle) {
    candidate.outcome = 'fail';
    candidate.reason = 'missing file title';
    return candidate;
  }
  if (!meta.width || !meta.height) {
    candidate.outcome = 'fail';
    candidate.reason = 'missing dimensions';
    return candidate;
  }
  if (meta.width < 640) {
    candidate.outcome = 'fail';
    candidate.reason = `too small (${meta.width}px wide, need 640+)`;
    return candidate;
  }
  if (meta.height < 320) {
    candidate.outcome = 'fail';
    candidate.reason = `too short (${meta.height}px high)`;
    return candidate;
  }
  if (!candidate.author) {
    candidate.outcome = 'fail';
    candidate.reason = 'missing author';
    return candidate;
  }
  const licenseInfo = normalizeLicense({
    license: meta.license,
    licenseShortName: meta.licenseShortName ?? meta.license,
    usageTerms: meta.usageTerms,
    licenseUrl: meta.licenseUrl,
  });
  if (!licenseInfo) {
    candidate.outcome = 'fail';
    candidate.reason = `license not allowed (${meta.license || 'missing'})`;
    return candidate;
  }
  candidate.licenseInfo = licenseInfo;
  const rejectReason = inspectRejectReason(
    {
      fileTitle: candidate.fileTitle,
      description: candidate.description,
      categories: candidate.categories,
      restrictions: meta.restrictions,
      mime: candidate.mime,
      descriptionUrl: candidate.descriptionUrl,
      author: candidate.author,
    },
    article,
    options,
  );
  if (rejectReason) {
    candidate.outcome = 'fail';
    candidate.reason = rejectReason;
    return candidate;
  }
  candidate.outcome = 'pass';
  candidate.reason = 'passes rights, size and safety gates';
  return candidate;
}

function loadCachedLeadCandidates(article) {
  const candidates = [];
  const seen = new Set();
  for (const wiki of ['simple', 'en']) {
    const source = readJson(path.join(SOURCE_DIR, wiki, `${article.id}.json`));
    const image = source?.leadImage;
    if (!image?.fileTitle) continue;
    const key = normalizeFileKey(image.fileTitle);
    if (seen.has(key)) continue;
    seen.add(key);
    const mediaPath = path.join(
      MEDIA_CACHE_DIR,
      `${slugify(image.fileTitle)}-${shortHash(key)}.json`,
    );
    const record = readJson(mediaPath);
    if (!record) continue;
    const candidate = candidateFromMediaRecord(
      record,
      `lead-${wiki}`,
      article,
    );
    if (candidate) candidates.push(candidate);
  }
  return candidates;
}

const ENOUGH_SAVED_PHOTOS = 3;

/** Photos saved once by scripts/download-pack-content.mjs that fit the topic. */
export function savedPhotoList(article, query, root = ROOT) {
  const saved = readJson(path.join(root, 'content', 'photo-lists', `${article.id}.json`));
  const stems = topicStems(article);
  const pages = (saved?.searches?.[query] ?? []).filter((page) => isOnTopic(page, stems));
  const passing = pages.filter((page) => {
    const candidate = candidateFromSearchPage(page, article);
    return (
      candidate?.outcome === 'pass' &&
      preferLandscape({ ...candidate, articleId: article.id })
    );
  }).length;
  return { pages, passing };
}

/** Extra photo choices from the saved list, best first, no two alike. */
export function savedExtraChoices(article, { root = ROOT, canUse, avoidKind = null } = {}) {
  const candidates = savedPhotoList(article, article.media_query, root)
    .pages.map((page) =>
      candidateFromSearchPage(page, article, { extra: true, sourceType: 'saved-list' }),
    )
    .filter(Boolean)
    .map((candidate, index) =>
      Object.assign(candidate, {
        articleId: article.id,
        searchRank: index,
        searchQuery: article.media_query,
      }),
    )
    .filter((candidate) => canUse(candidate) && preferLandscape(candidate));
  const names = new Set();
  return sortCandidates(candidates, avoidKind).filter((candidate) => {
    // "Geyser 1", "Geyser 2" and "Geyser (Flickr 0bd4)" are the same scene.
    const name = cleanFileTitle(candidate.fileTitle)
      .replace(/\([^)]*\)|\.\w{3,4}$|\d+/g, ' ')
      .replace(/\W+/g, ' ')
      .trim()
      .toLowerCase();
    if (names.has(name)) return false;
    names.add(name);
    return true;
  });
}

async function commonsSearch(article, query) {
  const saved = REFRESH ? { pages: [], passing: 0 } : savedPhotoList(article, query);
  if (saved.passing >= ENOUGH_SAVED_PHOTOS) return saved.pages;
  try {
    return [...saved.pages, ...(await searchCommons(article, query))];
  } catch (error) {
    // The search is often too busy. One good saved photo is better than none.
    if (saved.passing > 0) return saved.pages;
    throw error;
  }
}

async function searchCommons(article, query) {
  const cachePath = path.join(SEARCH_CACHE_DIR, `${article.id}-${shortHash(query)}.json`);
  if (!REFRESH) {
    const cached = readJson(cachePath);
    if (cached && Array.isArray(cached.pages)) return cached.pages;
  }
  const url = new URL(COMMONS_API);
  const params = {
    action: 'query',
    format: 'json',
    formatversion: '2',
    maxlag: '5',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: '15',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|size|mime',
    iiurlwidth: String(PHOTO_WIDTH),
  };
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }
  const response = await politeFetch(url.toString(), `commons search for ${article.id}`);
  const data = await response.json();
  if (data?.error) {
    throw wikimediaApiError('Commons search error', data);
  }
  const pages = data?.query?.pages ?? [];
  writeJson(cachePath, {
    article: article.id,
    query,
    fetchedAt: new Date().toISOString(),
    pages,
  });
  return pages;
}

async function commonsTitles(article, fileTitles) {
  const canonical = fileTitles.map((title) => canonicalFileTitle(title));
  const cacheKey = shortHash(canonical.join('|'));
  const cachePath = path.join(
    SEARCH_CACHE_DIR,
    `${article.id}-extra-titles-${cacheKey}.json`,
  );
  if (!REFRESH) {
    const cached = readJson(cachePath);
    if (cached && Array.isArray(cached.pages)) return cached.pages;
  }
  const url = new URL(COMMONS_API);
  const params = {
    action: 'query',
    format: 'json',
    formatversion: '2',
    maxlag: '5',
    titles: canonical.join('|'),
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|size|mime',
    iiurlwidth: String(PHOTO_WIDTH),
  };
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }
  const response = await politeFetch(
    url.toString(),
    `commons file metadata for ${article.id}`,
  );
  const data = await response.json();
  if (data?.error) {
    throw wikimediaApiError('Commons title error', data);
  }
  const pages = data?.query?.pages ?? [];
  writeJson(cachePath, {
    article: article.id,
    titles: canonical,
    fetchedAt: new Date().toISOString(),
    pages,
  });
  return pages;
}

/** T-PHOTO4b: text search is a fallback only when category files are too few. */
export function shouldSearchAfterCategory(passingCount) {
  return passingCount < MIN_CATEGORY_PASSING;
}

const MISSING_CATEGORY_CODES = new Set([
  'missingtitle',
  'nosuchcategories',
  'invalidtitle',
  'badvalue',
  'unknown_title',
]);

async function commonsCategoryMembers(article, categoryTitle, memberType, options = {}) {
  const deps = options.deps || {};
  const cacheDir = deps.cacheDir || SEARCH_CACHE_DIR;
  const refresh = options.refresh ?? REFRESH;
  const requestJson =
    deps.requestJson ||
    (async (url, label) => {
      const response = await politeFetch(url, label);
      return response.json();
    });
  const cachePath = path.join(
    cacheDir,
    `${article.id}-category-${memberType}-${shortHash(categoryTitle)}.json`,
  );
  if (!refresh) {
    const cached = readJson(cachePath);
    if (cached && Array.isArray(cached.pages)) {
      return { pages: cached.pages, missing: Boolean(cached.missing) };
    }
  }
  const url = new URL(COMMONS_API);
  const params = {
    action: 'query',
    format: 'json',
    formatversion: '2',
    maxlag: '5',
    generator: 'categorymembers',
    gcmtitle: categoryTitle,
    gcmtype: memberType,
    gcmlimit: '50',
    gcmnamespace: memberType === 'subcat' ? '14' : '6',
  };
  if (memberType === 'file') {
    params.prop = 'imageinfo';
    params.iiprop = 'url|extmetadata|size|mime';
    params.iiurlwidth = String(PHOTO_WIDTH);
  } else {
    params.prop = 'categoryinfo';
  }
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }
  const label = `Commons category ${memberType} for ${article.id} (${categoryTitle})`;
  let data;
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt += 1) {
    try {
      data = await requestJson(url.toString(), label);
      break;
    } catch (error) {
      if (attempt >= BACKOFF_MS.length) throw error;
      const delay = BACKOFF_MS[attempt];
      console.warn(`Category fetch failed for ${article.id}: ${error.message}; waiting ${delay / 1000}s`);
      await sleep(delay);
    }
  }
  if (data?.error) {
    if (MISSING_CATEGORY_CODES.has(String(data.error.code || '').toLowerCase())) {
      writeJson(cachePath, {
        article: article.id,
        category: categoryTitle,
        memberType,
        missing: true,
        fetchedAt: new Date().toISOString(),
        pages: [],
      });
      return { pages: [], missing: true };
    }
    throw wikimediaApiError('Commons category error', data);
  }
  const pages = data?.query?.pages ?? [];
  const missing = pages.length === 0;
  writeJson(cachePath, {
    article: article.id,
    category: categoryTitle,
    memberType,
    missing,
    fetchedAt: new Date().toISOString(),
    pages,
  });
  return { pages, missing };
}

/**
 * T-PHOTO4b: list files in `Category:<topic>` and up to 8 of its
 * subcategories, then run every file through the same rights, size and safety
 * gates as text search. A category that does not exist simply yields no files.
 */
export async function loadCategorySource(article, options = {}) {
  const categoryName = String(
    options.categoryName || article.en_wiki || article.title || '',
  ).trim();
  const result = {
    categoryName,
    categoriesChecked: [],
    subcategories: [],
    pages: [],
    candidates: [],
    passing: [],
  };
  if (!categoryName) return result;
  const deps = options.deps || {};
  const candidateOptions = {
    ...(options.candidateOptions || {}),
    sourceType: options.sourceType || 'commons-category',
  };
  const memberOptions = { deps, refresh: options.refresh };
  const maxSubcategories = options.maxSubcategories ?? MAX_CATEGORY_SUBCATEGORIES;
  const mainTitle = `Category:${categoryName}`;

  const subcatResult = await commonsCategoryMembers(
    article,
    mainTitle,
    'subcat',
    memberOptions,
  );
  const subcategories = subcatResult.pages
    .filter((page) => page && !page.missing && page.title)
    .map((page) => page.title)
    .filter((title) => title !== mainTitle)
    .slice(0, maxSubcategories);
  result.subcategories = subcategories;

  const seenTitles = new Set();
  for (const categoryTitle of [mainTitle, ...subcategories]) {
    const fileResult = await commonsCategoryMembers(
      article,
      categoryTitle,
      'file',
      memberOptions,
    );
    result.categoriesChecked.push(categoryTitle);
    for (let rank = 0; rank < fileResult.pages.length; rank += 1) {
      const page = fileResult.pages[rank];
      if (!page?.title) continue;
      const key = normalizeFileKey(page.title);
      if (seenTitles.has(key)) continue;
      seenTitles.add(key);
      result.pages.push(page);
      const candidate = candidateFromSearchPage(page, article, candidateOptions);
      if (!candidate) continue;
      candidate.articleId = article.id;
      candidate.categoryTitle = categoryTitle;
      candidate.categoryRank = rank;
      result.candidates.push(candidate);
      if (candidate.outcome === 'pass') result.passing.push(candidate);
    }
  }
  return result;
}

/**
 * T-PHOTO4b: category files first, then text search only when the category
 * step gave fewer than 5 passing files.
 */
export async function collectCommonsCandidates(article, options = {}) {
  const deps = options.deps || {};
  const candidateOptions = options.candidateOptions || {};
  let categorySource = {
    categoryName: '',
    categoriesChecked: [],
    subcategories: [],
    pages: [],
    candidates: [],
    passing: [],
  };
  const logs = [];
  try {
    categorySource = await loadCategorySource(article, {
      categoryName: options.categoryName,
      candidateOptions,
      deps,
    });
  } catch (error) {
    console.warn(`Category source failed for ${article.id}: ${error.message}`);
    logs.push({
      sourceType: candidateOptions.sourceType || 'commons-category',
      outcome: 'fail',
      reason: `category lookup failed: ${error.message}`,
    });
  }
  const candidates = categorySource.candidates.map((candidate) => ({ ...candidate }));
  logs.push(
    ...candidates.map((candidate) => ({
      sourceType: candidate.sourceType,
      fileTitle: cleanFileTitle(candidate.fileTitle),
      author: candidate.author,
      license: candidate.licenseInfo?.license || '',
      outcome: candidate.outcome,
      reason: candidate.reason,
      category: candidate.categoryTitle,
    })),
  );
  const categoryPassing = categorySource.passing.length;
  const usedSearch = shouldSearchAfterCategory(categoryPassing);
  const searchCandidates = [];
  if (usedSearch) {
    const queries = options.searchQueries || [];
    const fetchSearchPages =
      options.fetchSearchPages || ((query) => commonsSearchWithRetry(article, query));
    for (const query of queries) {
      let pages = [];
      try {
        pages = await fetchSearchPages(query);
      } catch (error) {
        console.warn(`Commons search failed for ${article.id}: ${error.message}`);
        logs.push({
          sourceType: candidateOptions.sourceType || 'commons-category',
          searchQuery: query,
          outcome: 'fail',
          reason: `search failed: ${error.message}`,
        });
        continue;
      }
      const fromQuery = (pages || [])
        .map((pageRecord) => candidateFromSearchPage(pageRecord, article, candidateOptions))
        .filter(Boolean);
      fromQuery.forEach((candidate, index) => {
        candidate.articleId = article.id;
        candidate.searchRank = index;
        candidate.searchQuery = query;
      });
      searchCandidates.push(...fromQuery);
      logs.push(
        ...fromQuery.slice(0, 3).map((candidate) => ({
          sourceType: candidate.sourceType,
          fileTitle: cleanFileTitle(candidate.fileTitle),
          author: candidate.author,
          license: candidate.licenseInfo?.license || '',
          outcome: candidate.outcome,
          reason: candidate.reason,
          searchQuery: query,
        })),
      );
    }
  }
  return {
    categoryName: categorySource.categoryName,
    categoriesChecked: categorySource.categoriesChecked,
    subcategories: categorySource.subcategories,
    categoryPassing,
    usedSearch,
    searchedCategory: categorySource.pages.length > 0,
    candidates: [...candidates, ...searchCandidates],
    searchCandidates,
    logs,
  };
}

async function nasaSearch(article, query) {
  const cachePath = path.join(SEARCH_CACHE_DIR, `${article.id}-nasa-${shortHash(query)}.json`);
  if (!REFRESH) {
    const cached = readJson(cachePath);
    if (cached && Array.isArray(cached.items)) return cached.items;
  }
  const url = new URL(NASA_API);
  url.searchParams.set('media_type', 'image');
  url.searchParams.set('q', query);
  searchRequests += 1;
  const response = await politeFetch(url.toString(), `NASA search for ${article.id}`);
  const data = await response.json();
  const items = data?.collection?.items ?? [];
  writeJson(cachePath, {
    article: article.id,
    query,
    fetchedAt: new Date().toISOString(),
    items,
  });
  return items;
}

function searchScore(candidate) {
  let score = 0;
  const text = `${candidate.fileTitle} ${candidate.description} ${candidate.categories.join(' ')}`.toLowerCase();
  if (/featured pictures|quality images|valued images|featured picture|quality image/.test(text)) {
    score += 30;
  }
  if (candidate.width >= 1600) score += 10;
  if (candidate.width >= 2400) score += 5;
  if (candidate.aspect && candidate.aspect >= 1.25 && candidate.aspect <= 2.2) score += 20;
  else if (candidate.aspect && candidate.aspect >= 1.05) score += 8;
  if (candidate.aspect && candidate.aspect > 2.5) score -= 12;
  if (candidate.description) score += 2;
  if (/nasa/i.test(candidate.author)) score += 4;
  if (candidate.model) {
    const modelText =
      `${candidate.fileTitle} ${candidate.description} ${candidate.categories.join(' ')}`.toLowerCase();
    if (/\b(natural history museum|museum|smithsonian|royal tyrrell|field museum|american museum)\b/.test(modelText)) {
      score += 25;
    }
    if (/\blife[- ]?size\b/.test(modelText)) score += 8;
    if (/\b(park|state park|dino\s*park|dinopark|outdoor|garden|expo|exhibition|convention|comic con|fair|festival|mall|golf|zoo)\b/.test(modelText)) {
      score -= 30;
    }
  }
  if (typeof candidate.searchRank === 'number') {
    score += Math.max(0, 18 - candidate.searchRank * 1.2);
  }
  if (candidate.searchQuery) {
    const tokens = candidate.searchQuery
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length >= 3);
    const titleText = candidate.fileTitle.toLowerCase();
    const bodyText = `${candidate.description} ${candidate.categories.join(' ')}`.toLowerCase();
    for (const token of new Set(tokens)) {
      if (titleText.includes(token)) score += 6;
      else if (bodyText.includes(token)) score += 2;
    }
  }
  return score;
}

function preferLandscape(candidate) {
  if (!candidate.aspect) return false;
  if (ROUND_SPACE_IDS.has(candidate.articleId)) return candidate.width >= 640 && candidate.height >= 640;
  return candidate.aspect >= 1.25 && candidate.width >= 640 && candidate.height >= 350;
}

/**
 * T-PHOTO3: when half or more of a shelf's main photos share one kind, move
 * passing candidates of other kinds ahead of that kind. Only passing
 * candidates are ever ranked, so a photo that fails a rule is never promoted.
 */
function preferDifferentKind(candidates, avoidKind = null) {
  if (!avoidKind) return [...candidates];
  const different = candidates.filter(
    (candidate) => candidate.photoKind !== avoidKind,
  );
  const same = candidates.filter(
    (candidate) => candidate.photoKind === avoidKind,
  );
  return [...different, ...same];
}

function sortCandidates(candidates, avoidKind = null) {
  return preferDifferentKind(candidates, avoidKind).sort((a, b) => {
    const scoreDiff = searchScore(b) - searchScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    return (b.width || 0) - (a.width || 0);
  });
}

/**
 * Main-photo shot kinds already on each shelf (manifest category). Returns
 * category -> the kind that appears half or more of the time, if any.
 */
function shelfDominantKinds(manifest, attribution) {
  const categoryById = new Map(
    (manifest?.starter_articles || [])
      .filter((article) => article?.id && article?.category)
      .map((article) => [article.id, article.category]),
  );
  const countsByCategory = new Map();
  for (const entry of attribution || []) {
    if (!entry?.article) continue;
    const isMain =
      path.basename(entry.file || '') === `${entry.article}.webp`;
    if (!isMain) continue;
    const category = categoryById.get(entry.article);
    if (!category) continue;
    const kind = PHOTO_KINDS.includes(entry.shot)
      ? entry.shot
      : detectPhotoKind(entry.title || '');
    if (!countsByCategory.has(category)) {
      countsByCategory.set(category, new Map());
    }
    const counts = countsByCategory.get(category);
    counts.set(kind, (counts.get(kind) || 0) + 1);
  }
  const dominant = new Map();
  for (const [category, counts] of countsByCategory) {
    let total = 0;
    let kind = null;
    let best = 0;
    for (const candidateKind of PHOTO_KINDS) {
      const count = counts.get(candidateKind) || 0;
      total += count;
      if (count > best) {
        best = count;
        kind = candidateKind;
      }
    }
    if (kind && best * 2 >= total) dominant.set(category, kind);
  }
  return dominant;
}

export async function downloadImage(candidate, article, options = {}) {
  const root = options.root ?? ROOT;
  const refresh = options.refresh ?? REFRESH;
  const signal = options.signal;
  const downloadDir = path.join(root, '.content-cache', 'photos', 'downloads');
  ensureDir(downloadDir);
  const key = candidate.key || normalizeFileKey(candidate.fileTitle);
  const ext = slugFromMime(candidate.mime, candidate.downloadUrl);
  const cacheFile = path.join(downloadDir, `${key}-${shortHash(key)}${ext}`);

  let buffer = null;
  if (!refresh && fs.existsSync(cacheFile) && fs.statSync(cacheFile).size > 2000) {
    buffer = fs.readFileSync(cacheFile);
  }
  if (!buffer) {
    let url = candidate.downloadUrl;
    if (!url || String(candidate.sourceType || '').startsWith('lead-')) {
      const host = candidate.descriptionUrl
        ? new URL(candidate.descriptionUrl).host
        : 'commons.wikimedia.org';
      url = commonsFilePathUrl(candidate.fileTitle, host, PHOTO_WIDTH);
    }
    downloads += 1;
    const response = await politeFetch(url, `photo ${article.id}`, { signal });
    buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 2000) throw new Error(`downloaded image too small (${buffer.length} bytes)`);
    fs.writeFileSync(cacheFile, buffer);
  }
  return buffer;
}

async function encodePlate(imageBuffer, mime, options) {
  const dataUrl = `data:${mime || 'image/jpeg'};base64,${imageBuffer.toString('base64')}`;
  const render = await page.evaluate(
    async ({ src, width, height, mode, background, fill, qualities, anchorY }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const sourceW = img.naturalWidth || img.width;
      const sourceH = img.naturalHeight || img.height;
      if (!sourceW || !sourceH) return { error: 'could not decode image' };

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      let backgroundKind = 'solid';
      // A transparent PNG cutout (for example a hand on a clear background)
      // looks blank if cropped or drawn on transparency. Fit the whole picture
      // on a plain white plate so every part of the subject stays in frame.
      let sourceTransparent = false;
      {
        const N = 64;
        const sample = document.createElement('canvas');
        sample.width = N;
        sample.height = N;
        const sctx = sample.getContext('2d', { willReadFrequently: true });
        sctx.drawImage(img, 0, 0, N, N);
        const data = sctx.getImageData(0, 0, N, N).data;
        let clear = 0;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 250) clear += 1;
        }
        sourceTransparent = clear / (N * N) > 0.02;
      }
      const effectiveMode = sourceTransparent ? 'contain' : mode;
      const effectiveFill = sourceTransparent ? 'solid' : fill;
      const effectiveBackground = sourceTransparent ? '#FFFFFF' : background;

      if (effectiveMode === 'contain') {
        if (effectiveFill === 'auto') {
          // Sample the source border at low resolution. When almost all edge
          // pixels share one plain color (for example a studio white sweep),
          // fill with that color instead of blur.
          const plain = (() => {
            const N = 48;
            const sample = document.createElement('canvas');
            sample.width = N;
            sample.height = N;
            const sctx = sample.getContext('2d', { willReadFrequently: true });
            sctx.drawImage(img, 0, 0, N, N);
            const data = sctx.getImageData(0, 0, N, N).data;
            const pixels = [];
            for (let x = 0; x < N; x += 1) {
              pixels.push(x * 4, ((N - 1) * N + x) * 4);
            }
            for (let y = 0; y < N; y += 1) {
              pixels.push(y * N * 4, (y * N + N - 1) * 4);
            }
            const channels = [[], [], []];
            for (const index of pixels) {
              channels[0].push(data[index]);
              channels[1].push(data[index + 1]);
              channels[2].push(data[index + 2]);
            }
            const median = channels.map((values) => {
              const sorted = [...values].sort((a, b) => a - b);
              return sorted[Math.floor(sorted.length / 2)];
            });
            let inlierCount = 0;
            const sums = [0, 0, 0];
            for (const index of pixels) {
              const r = data[index];
              const g = data[index + 1];
              const b = data[index + 2];
              if (
                Math.abs(r - median[0]) <= 32 &&
                Math.abs(g - median[1]) <= 32 &&
                Math.abs(b - median[2]) <= 32
              ) {
                inlierCount += 1;
                sums[0] += r;
                sums[1] += g;
                sums[2] += b;
              }
            }
            if (inlierCount / pixels.length < 0.92) return null;
            return sums.map((sum) => Math.round(sum / inlierCount));
          })();
          if (plain) {
            backgroundKind = 'plain';
            ctx.fillStyle = `rgb(${plain[0]}, ${plain[1]}, ${plain[2]})`;
            ctx.fillRect(0, 0, width, height);
          } else {
            backgroundKind = 'blur';
            const coverScale = Math.max(width / sourceW, height / sourceH) * 1.08;
            const blurW = sourceW * coverScale;
            const blurH = sourceH * coverScale;
            ctx.save();
            ctx.filter = 'blur(28px)';
            ctx.drawImage(
              img,
              (width - blurW) / 2,
              (height - blurH) / 2,
              blurW,
              blurH,
            );
            ctx.restore();
            ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
            ctx.fillRect(0, 0, width, height);
          }
        } else {
          ctx.fillStyle = effectiveBackground;
          ctx.fillRect(0, 0, width, height);
        }
        const maxHeight = sourceTransparent ? (width * 9) / 16 : height;
        const scale = Math.min(width / sourceW, maxHeight / sourceH);
        const drawW = sourceW * scale;
        const drawH = sourceH * scale;
        ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
      } else {
        // Cover crop. Wide sources crop the sides (centered). Tall sources keep
        // the top third so heads, faces and building tops stay fully in frame.
        const targetAspect = width / height;
        const srcAspect = sourceW / sourceH;
        let sx = 0;
        let sy = 0;
        let sw = sourceW;
        let sh = sourceH;
        if (srcAspect > targetAspect) {
          sw = sourceH * targetAspect;
          sx = (sourceW - sw) / 2;
        } else if (srcAspect < targetAspect) {
          sh = sourceW / targetAspect;
          sy = (sourceH - sh) * (anchorY ?? 0.22);
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
      }

      const results = [];
      for (const quality of qualities) {
        const out = canvas.toDataURL('image/webp', quality);
        const base64 = out.split(',')[1] || '';
        results.push({ quality, base64, bytes: Math.floor((base64.length * 3) / 4) });
      }
      return {
        results,
        sourceW,
        sourceH,
        backgroundKind,
        mode: effectiveMode,
        fill: effectiveFill,
        background: effectiveBackground,
      };
    },
    {
      src: dataUrl,
      width: PLATE_WIDTH,
      height: PLATE_HEIGHT,
      mode: options.mode,
      background: options.background,
      fill: options.fill,
      qualities: options.qualities || [0.78, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3],
      anchorY: options.anchorY,
    },
  );

  if (!render || render.error) {
    throw new Error(render?.error || 'image render failed');
  }
  const pick =
    render.results.find((item) => item.bytes <= TARGET_BYTES) ||
    render.results.find((item) => item.bytes <= MAX_BYTES) ||
    render.results.reduce((best, item) => (item.bytes < best.bytes ? item : best), render.results[0]);
  return {
    buffer: Buffer.from(pick.base64, 'base64'),
    quality: pick.quality,
    bytes: pick.bytes,
    sourceWidth: render.sourceW,
    sourceHeight: render.sourceH,
    backgroundKind: render.backgroundKind,
    mode: render.mode,
    fill: render.fill,
    background: render.background,
  };
}

/** Carries any render choice changed while decoding (for example a white plate). */
function decodedRenderInfo(renderMode, encoded) {
  return {
    ...renderMode,
    mode: encoded.mode || renderMode.mode,
    fill: encoded.fill ?? renderMode.fill,
    background: encoded.background ?? renderMode.background,
    quality: encoded.quality,
    backgroundKind: encoded.backgroundKind,
  };
}

function buildAttributionEntry(
  article,
  candidate,
  renderInfo,
  fileName = `${article.id}.webp`,
) {
  return {
    file: `public/media/articles/${fileName}`,
    article: article.id,
    title: cleanFileTitle(candidate.fileTitle),
    author: candidate.author,
    license: candidate.licenseInfo.license,
    licenseUrl: candidate.licenseInfo.licenseUrl || '',
    source: candidate.descriptionUrl || '',
    shot: medicalDrawing(candidate.author)
      ? 'drawing'
      : detectPhotoKind(
          candidate.fileTitle,
          candidate.categories,
          candidate.description,
        ),
    notes: photoNotesFor(renderInfo),
  };
}

async function pickForArticle(
  article,
  existingAttribution,
  existingNotes,
  shelfDominantKind = null,
) {
  const candidates = [];
  const notes = [];

  if (article.has_existing_photo && !REPLACE_EXISTING.has(article.id)) {
    const platePath = path.join(ARTICLES_DIR, `${article.id}.webp`);
    if (fs.existsSync(platePath) && existingAttribution) {
      const notesPath = path.join(PHOTO_CACHE_DIR, `${article.id}.json`);
      if (!REFRESH && fs.existsSync(notesPath)) {
        return { action: 'kept', entry: existingAttribution, notes: readJson(notesPath) };
      }
      const note = {
        article: article.id,
        title: article.title,
        pickedAt: new Date().toISOString(),
        action: 'kept-existing-plate',
        candidates: [
          {
            sourceType: 'existing-plate',
            fileTitle: existingAttribution.title,
            author: existingAttribution.author,
            license: existingAttribution.license,
            outcome: 'pass',
            reason: 'existing bundled plate preserved (CONTENT_RULES section 4/8)',
          },
        ],
      };
      writeJson(notesPath, note);
      return { action: 'kept', entry: existingAttribution, notes: note };
    }
  }

  const leadCandidates = loadCachedLeadCandidates(article);
  for (const candidate of leadCandidates) candidate.articleId = article.id;
  candidates.push(...leadCandidates);

  const preferredTitle = PREFERRED_FILES[article.id];
  if (preferredTitle) {
    let preferredPages = [];
    try {
      preferredPages = await commonsTitlesWithRetry(article, [preferredTitle]);
    } catch (error) {
      console.warn(`Could not fetch preferred photo for ${article.id}: ${error.message}`);
    }
    for (const pageRecord of preferredPages) {
      const candidate = candidateFromSearchPage(pageRecord, article, {
        sourceType: 'commons-preferred',
      });
      if (candidate) {
        candidate.articleId = article.id;
        candidates.push(candidate);
      }
    }
  }

  const leadPassing =
    preferDifferentKind(
      leadCandidates.filter(
        (candidate) => candidate.outcome === 'pass' && preferLandscape(candidate),
      ),
      shelfDominantKind,
    )[0] || null;
  const preferredKey = PREFERRED_FILES[article.id]
    ? normalizeFileKey(PREFERRED_FILES[article.id])
    : null;
  const preferredInLead = preferredKey
    ? leadCandidates.find((candidate) => candidate.key === preferredKey && candidate.outcome === 'pass')
    : null;

  const queries = [article.media_query, ...(EXTRA_QUERIES[article.id] || [])];
  let searchCandidates = [];
  if (!leadPassing || (preferredKey && !preferredInLead)) {
    searchRequests += 1;
    for (const query of queries) {
      let pages = [];
      for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt += 1) {
        try {
          pages = await commonsSearch(article, query);
          break;
        } catch (error) {
          if (attempt >= BACKOFF_MS.length) throw error;
          const delay = BACKOFF_MS[attempt];
          console.warn(
            `Commons search failed for ${article.id}: ${error.message}; waiting ${delay / 1000}s`,
          );
          await sleep(delay);
        }
      }
      const fromQuery = pages
        .map((pageRecord) => candidateFromSearchPage(pageRecord, article))
        .filter(Boolean);
      fromQuery.forEach((candidate, index) => {
        candidate.searchRank = index;
        candidate.searchQuery = query;
      });
      searchCandidates.push(...fromQuery);
    }
    for (const candidate of searchCandidates) candidate.articleId = article.id;
    candidates.push(...searchCandidates);
  }

  const unique = [];
  const seenKeys = new Set();
  for (const candidate of candidates) {
    if (!candidate || seenKeys.has(candidate.key)) continue;
    seenKeys.add(candidate.key);
    candidate.articleId = article.id;
    unique.push(candidate);
  }

  const passing = unique.filter((candidate) => candidate.outcome === 'pass');
  const preferredCandidate = preferredKey
    ? unique.find((candidate) => candidate.key === preferredKey)
    : null;
  const preferredPass =
    preferredCandidate && preferredCandidate.outcome === 'pass' ? preferredCandidate : null;
  const landscapePassing = passing.filter((candidate) =>
    preferLandscape(candidate),
  );
  const sortedLandscape = sortCandidates(landscapePassing, shelfDominantKind);

  let chosen = null;
  let renderMode = null;

  // Lead images keep their source order (simple lead, then English lead) when
  // they already pass all gates. Search results are ranked by quality.
  if (preferredPass) {
    chosen = preferredPass;
  } else if (leadPassing) {
    chosen = leadPassing;
  } else if (sortedLandscape.length > 0) {
    chosen = sortedLandscape[0];
  } else if (passing.length > 0) {
    chosen = sortCandidates(passing, shelfDominantKind)[0];
  }

  if (!chosen && article.category === 'space') {
    // NASA Image Library fallback: Public Domain, real space photos.
    const nasaItems = await nasaSearch(article, article.media_query || article.title);
    for (const item of nasaItems.slice(0, 8)) {
      const data = item.data?.[0] || {};
      const link = item.links?.[0]?.href || '';
      if (!link || !data.nasa_id) continue;
      const title = data.title || data.nasa_id;
      const meta = {
        fileTitle: `${title} (NASA ${data.nasa_id})`,
        descriptionUrl: `https://images.nasa.gov/details/${encodeURIComponent(data.nasa_id)}`,
        url: link,
        width: 1200,
        height: 800,
        mime: 'image/jpeg',
        license: 'Public domain',
        licenseShortName: 'Public domain',
        licenseUrl: '',
        usageTerms: '',
        artist: 'NASA',
        credit: data.center || 'NASA',
        restrictions: '',
        description: data.description || '',
        categories: [],
      };
      const candidate = buildCandidate(meta, 'nasa', article);
      candidate.articleId = article.id;
      candidate.key = `nasa-${data.nasa_id}`;
      if (candidate.outcome === 'pass') {
        unique.push(candidate);
        chosen = candidate;
        break;
      }
      unique.push(candidate);
    }
  }

  if (!chosen) {
    const failed = unique.slice(0, 10).map((c) => ({
      sourceType: c.sourceType,
      fileTitle: cleanFileTitle(c.fileTitle),
      outcome: c.outcome,
      reason: c.reason,
    }));
    const note = {
      article: article.id,
      title: article.title,
      pickedAt: new Date().toISOString(),
      action: 'failed',
      candidates: failed,
    };
    writeJson(path.join(PHOTO_CACHE_DIR, `${article.id}.json`), note);
    return { action: 'failed', notes: note, error: 'no candidate passed all gates' };
  }

  renderMode = renderModeFor(article, chosen);
  let imageBuffer;
  try {
    imageBuffer = await downloadImage(chosen, article);
  } catch (error) {
    // Retry with the next passing candidate if download fails.
    const rest = sortCandidates(
      passing.filter((candidate) => candidate !== chosen),
      shelfDominantKind,
    );
    let rescued = false;
    for (const fallback of rest) {
      try {
        imageBuffer = await downloadImage(fallback, article);
        fallback.articleId = article.id;
        chosen = fallback;
        renderMode = renderModeFor(article, fallback);
        rescued = true;
        break;
      } catch {
        // try next
      }
    }
    if (!rescued) {
      const note = {
        article: article.id,
        title: article.title,
        pickedAt: new Date().toISOString(),
        action: 'failed',
        candidates: unique.map((c) => ({
          sourceType: c.sourceType,
          fileTitle: cleanFileTitle(c.fileTitle),
          outcome: c.outcome,
          reason: c.reason,
        })),
        error: `download failed: ${error.message}`,
      };
      writeJson(path.join(PHOTO_CACHE_DIR, `${article.id}.json`), note);
      return { action: 'failed', notes: note, error: note.error };
    }
  }

  let encoded;
  try {
    encoded = await encodePlate(imageBuffer, chosen.mime, renderMode);
  } catch (error) {
    const note = {
      article: article.id,
      title: article.title,
      pickedAt: new Date().toISOString(),
      action: 'failed',
      candidates: unique.slice(0, 10).map((c) => ({
        sourceType: c.sourceType,
        fileTitle: cleanFileTitle(c.fileTitle),
        outcome: c.outcome,
        reason: c.reason,
      })),
      error: `encode failed: ${error.message}`,
    };
    writeJson(path.join(PHOTO_CACHE_DIR, `${article.id}.json`), note);
    return { action: 'failed', notes: note, error: note.error };
  }

  ensureDir(ARTICLES_DIR);
  const platePath = path.join(ARTICLES_DIR, `${article.id}.webp`);
  fs.writeFileSync(platePath, encoded.buffer);
  // T-SCALE5: every saved photo gets its small card thumbnail too.
  await writeThumbForPhoto(platePath);

  const renderInfo = decodedRenderInfo(renderMode, encoded);
  const entry = buildAttributionEntry(article, chosen, renderInfo);
  if (encoded.bytes > MAX_BYTES) {
    entry.notes += ' Over 150 KB after quality reduction.';
  }

  const candidateLog = (chosen
    ? [
        {
          sourceType: chosen.sourceType,
          fileTitle: cleanFileTitle(chosen.fileTitle),
          title: chosen.title,
          author: chosen.author,
          license: chosen.licenseInfo.license,
          width: chosen.width,
          height: chosen.height,
          outcome: 'pass',
          chosen: true,
          reason: `chosen (${renderInfo.mode}, quality ${encoded.quality}, ${encoded.bytes} bytes)`,
        },
      ]
    : []
  ).concat(
    sortCandidates(
      unique.filter((c) => c !== chosen),
      shelfDominantKind,
    )
      .slice(0, 3)
      .map((c) => ({
        sourceType: c.sourceType,
        fileTitle: cleanFileTitle(c.fileTitle),
        author: c.author,
        license: c.licenseInfo?.license || '',
        width: c.width,
        height: c.height,
        outcome: c.outcome,
        reason: c.reason,
      })),
  );

  const note = {
    article: article.id,
    title: article.title,
    pickedAt: new Date().toISOString(),
    action: REPLACE_EXISTING.has(article.id) ? 'replaced-existing-plate' : 'picked',
    chosen: {
      sourceType: chosen.sourceType,
      fileTitle: cleanFileTitle(chosen.fileTitle),
      author: chosen.author,
      license: chosen.licenseInfo.license,
      licenseUrl: chosen.licenseInfo.licenseUrl || '',
      source: chosen.descriptionUrl,
      width: chosen.width,
      height: chosen.height,
      mode: renderInfo.mode,
      quality: encoded.quality,
      bytes: encoded.bytes,
    },
    candidates: candidateLog,
    searchedCommons: searchCandidates.length > 0 || !leadPassing,
  };
  writeJson(path.join(PHOTO_CACHE_DIR, `${article.id}.json`), note);
  return { action: note.action, entry, notes: note };
}

/** Main attribution record per story (never an extra photo record). */
function mainAttributionByArticle(entries) {
  const map = new Map();
  for (const entry of entries) {
    if (!entry?.article) continue;
    const isMain = path.basename(entry.file || '') === `${entry.article}.webp`;
    if (isMain || !map.has(entry.article)) map.set(entry.article, entry);
  }
  return map;
}

async function commonsTitlesWithRetry(article, fileTitles) {
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt += 1) {
    try {
      return await commonsTitles(article, fileTitles);
    } catch (error) {
      if (attempt >= BACKOFF_MS.length) throw error;
      const delay = BACKOFF_MS[attempt];
      console.warn(
        `Commons metadata failed for ${article.id}: ${error.message}; waiting ${delay / 1000}s`,
      );
      await sleep(delay);
    }
  }
  return [];
}

async function commonsSearchWithRetry(article, query) {
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt += 1) {
    try {
      return await commonsSearch(article, query);
    } catch (error) {
      if (attempt >= BACKOFF_MS.length) throw error;
      const delay = BACKOFF_MS[attempt];
      console.warn(
        `Commons search failed for ${article.id}: ${error.message}; waiting ${delay / 1000}s`,
      );
      await sleep(delay);
    }
  }
  return [];
}

function extraQueriesFor(article) {
  if (Array.isArray(EXTRA_MEDIA_QUERIES[article.id])) {
    return EXTRA_MEDIA_QUERIES[article.id];
  }
  const title = article.title;
  const queries = [`${title} close up`, `${title} habitat`];
  if (article.category === 'dinosaurs') {
    queries.push(`${title} fossil`, `${title} skeleton`);
  } else {
    queries.push(title);
  }
  return [...new Set(queries)];
}

function clampWords(words, min, max, filler) {
  const clean = words.map((word) => String(word || '').trim()).filter(Boolean);
  const out = clean.slice(0, max);
  for (const word of filler) {
    if (out.length >= min) break;
    if (word) out.push(String(word));
  }
  while (out.length < min) out.push('photo');
  return out.slice(0, max).join(' ');
}

/** Fallback extra copy from the real Commons file title when no curated copy exists. */
function fallbackExtraCopy(article, candidate) {
  const stem = cleanFileTitle(candidate.fileTitle)
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^A-Za-z0-9' -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const titleWords = stem
    .split(' ')
    .filter((word) => word && !/^\d+$/.test(word));
  const subject = titleWords.length > 0 ? titleWords : [article.title];
  return {
    alt: clampWords(['A', 'photo', 'of', ...subject], 5, 20, ['in', 'the', 'wild']),
    caption: clampWords(subject, 3, 12, [article.title, 'photo', 'view']),
  };
}

/**
 * T-PHOTO1a-2: pick up to 2 extra photos for one story, dropping any slot
 * that cannot pass every rights and safety gate. Each extra comes from a
 * different facet (preferred pick or search query) so it never repeats the
 * hero photo or the other extra.
 */
async function pickExtrasForArticle(
  article,
  packArticle,
  attribution,
  usedStems,
  shelfDominantKind = null,
) {
  const existing = Array.isArray(packArticle.more_photos)
    ? packArticle.more_photos
    : [];
  if (existing.length >= 2) {
    return { action: 'kept', photos: [], entries: [], notes: null };
  }
  const slots = 2 - existing.length;

  const mainEntry = attribution.find(
    (entry) =>
      entry?.article === article.id &&
      path.basename(entry.file || '') === `${article.id}.webp`,
  );
  if (mainEntry?.title) usedStems.add(stemKey(mainEntry.title));

  const candidateLog = [];
  const chosen = [];
  const chosenKeys = new Set();
  const chosenFacets = new Set();

  const canUse = (candidate) => {
    if (!candidate || candidate.outcome !== 'pass') return false;
    if (usedStems.has(stemKey(candidate.fileTitle))) return false;
    if (chosenKeys.has(candidate.key)) return false;
    return true;
  };

  const preferred = (EXTRA_PICKS[article.id] || []).filter(
    (pick) => !usedStems.has(stemKey(pick.fileTitle)),
  );
  if (preferred.length > 0) {
    // A pick from the saved list (Commons, NASA or Flickr) needs no request.
    const savedPages = savedPhotoList(article, article.media_query).pages;
    const pages = savedPages.filter((page) =>
      preferred.some((pick) => normalizeFileKey(page.title) === normalizeFileKey(pick.fileTitle)),
    );
    const missing = preferred.filter(
      (pick) =>
        !pages.some((page) => normalizeFileKey(page.title) === normalizeFileKey(pick.fileTitle)),
    );
    try {
      if (missing.length > 0) {
        pages.push(
          ...(await commonsTitlesWithRetry(
            article,
            missing.map((pick) => pick.fileTitle),
          )),
        );
      }
    } catch (error) {
      console.warn(`Could not fetch preferred extras for ${article.id}: ${error.message}`);
    }
    const pageByKey = new Map(
      pages.map((pageRecord) => [normalizeFileKey(pageRecord.title), pageRecord]),
    );
    for (let index = 0; index < preferred.length; index += 1) {
      if (chosen.length >= slots) break;
      const pick = preferred[index];
      const page =
        pageByKey.get(normalizeFileKey(`File:${pick.fileTitle}`)) ||
        pageByKey.get(normalizeFileKey(pick.fileTitle));
      if (!page) {
        candidateLog.push({
          sourceType: 'commons-extra',
          fileTitle: pick.fileTitle,
          outcome: 'fail',
          reason: 'preferred extra file not returned by Commons',
        });
        continue;
      }
      const candidate = candidateFromSearchPage(page, article, {
        extra: true,
        drawing: pick.drawing === true,
        sourceType: 'commons-extra',
      });
      if (!candidate) continue;
      candidate.articleId = article.id;
      candidate.extraFacet = `preferred-${index}`;
      if (!canUse(candidate)) {
        candidateLog.push({
          sourceType: candidate.sourceType,
          fileTitle: cleanFileTitle(candidate.fileTitle),
          author: candidate.author,
          license: candidate.licenseInfo?.license || '',
          outcome: candidate.outcome,
          reason: candidate.reason || 'duplicate or failed gate',
        });
        continue;
      }
      const curated = EXTRA_COPY_BY_KEY.get(stemKey(candidate.fileTitle));
      candidate.extraCopy = curated || { alt: pick.alt, caption: pick.caption };
      chosen.push(candidate);
      chosenKeys.add(candidate.key);
      chosenFacets.add(candidate.extraFacet);
    }
  }

  for (const pick of savedExtraChoices(article, { canUse, avoidKind: shelfDominantKind })) {
    if (chosen.length >= slots) break;
    pick.extraCopy =
      EXTRA_COPY_BY_KEY.get(stemKey(pick.fileTitle)) || fallbackExtraCopy(article, pick);
    pick.extraFacet = `saved-${chosen.length}`;
    chosen.push(pick);
    chosenKeys.add(pick.key);
    chosenFacets.add(pick.extraFacet);
  }

  let searchedCommons = false;
  let searchedCategory = false;
  let categoryName = '';
  let categoryPassing = 0;
  if (chosen.length < slots) {
    try {
      const categorySource = await loadCategorySource(article, {
        candidateOptions: { extra: true, sourceType: 'commons-category' },
      });
      categoryName = categorySource.categoryName;
      searchedCategory = categorySource.pages.length > 0;
      categoryPassing = categorySource.passing.length;
      for (const candidate of categorySource.candidates.slice(0, 3)) {
        candidateLog.push({
          sourceType: candidate.sourceType,
          fileTitle: cleanFileTitle(candidate.fileTitle),
          author: candidate.author,
          license: candidate.licenseInfo?.license || '',
          outcome: candidate.outcome,
          reason: candidate.reason,
        });
      }
      const usable = categorySource.candidates.filter(canUse);
      const landscape = usable.filter((candidate) => preferLandscape(candidate));
      const ranked = sortCandidates(
        landscape.length > 0 ? landscape : usable,
        shelfDominantKind,
      );
      for (const pick of ranked) {
        if (chosen.length >= slots) break;
        if (chosenKeys.has(pick.key)) continue;
        if (usedStems.has(stemKey(pick.fileTitle))) continue;
        const curated = EXTRA_COPY_BY_KEY.get(stemKey(pick.fileTitle));
        pick.extraCopy = curated || fallbackExtraCopy(article, pick);
        pick.extraFacet = `category-${pick.categoryRank ?? 0}`;
        chosen.push(pick);
        chosenKeys.add(pick.key);
        chosenFacets.add(pick.extraFacet);
      }
    } catch (error) {
      console.warn(`Extra category lookup failed for ${article.id}: ${error.message}`);
      candidateLog.push({
        sourceType: 'commons-category',
        outcome: 'fail',
        reason: `category lookup failed: ${error.message}`,
      });
    }
  }
  if (chosen.length < slots && shouldSearchAfterCategory(categoryPassing)) {
    const queries = extraQueriesFor(article);
    for (let queryIndex = 0; queryIndex < queries.length; queryIndex += 1) {
      if (chosen.length >= slots) break;
      const facet = `search-${queryIndex}`;
      if (chosenFacets.has(facet)) continue;
      searchedCommons = true;
      searchRequests += 1;
      let pages = [];
      try {
        pages = await commonsSearchWithRetry(article, queries[queryIndex]);
      } catch (error) {
        console.warn(
          `Extra search failed for ${article.id}: ${error.message}`,
        );
        continue;
      }
      const fromQuery = pages
        .map((pageRecord) =>
          candidateFromSearchPage(pageRecord, article, {
            extra: true,
            sourceType: 'commons-extra',
          }),
        )
        .filter(Boolean);
      fromQuery.forEach((candidate, index) => {
        candidate.articleId = article.id;
        candidate.searchRank = index;
        candidate.searchQuery = queries[queryIndex];
        candidate.extraFacet = facet;
      });
      for (const candidate of fromQuery.slice(0, 3)) {
        candidateLog.push({
          sourceType: candidate.sourceType,
          fileTitle: cleanFileTitle(candidate.fileTitle),
          author: candidate.author,
          license: candidate.licenseInfo?.license || '',
          outcome: candidate.outcome,
          reason: candidate.reason,
        });
      }
      const passing = fromQuery.filter(canUse);
      const landscape = passing.filter((candidate) => preferLandscape(candidate));
      const ranked = sortCandidates(
        landscape.length > 0 ? landscape : passing,
        shelfDominantKind,
      );
      const pick = ranked[0];
      if (pick) {
        const curated = EXTRA_COPY_BY_KEY.get(stemKey(pick.fileTitle));
        pick.extraCopy = curated || fallbackExtraCopy(article, pick);
        chosen.push(pick);
        chosenKeys.add(pick.key);
        chosenFacets.add(facet);
      }
    }
  }

  const photos = [];
  const entries = [];
  let fileIndex = existing.length + 2;
  for (const candidate of chosen) {
    if (photos.length >= slots) break;
    try {
      const imageBuffer = await downloadImage(candidate, article);
      const renderMode = renderModeFor(article, candidate);
      const encoded = await encodePlate(imageBuffer, candidate.mime, renderMode);
      const renderInfo = decodedRenderInfo(renderMode, encoded);
      const fileName = `${article.id}-${fileIndex}.webp`;
      const platePath = path.join(ARTICLES_DIR, fileName);
      fs.writeFileSync(platePath, encoded.buffer);
      await writeThumbForPhoto(platePath);
      const entry = buildAttributionEntry(
        article,
        candidate,
        renderInfo,
        fileName,
      );
      if (encoded.bytes > MAX_BYTES) {
        entry.notes += ' Over 150 KB after quality reduction.';
      }
      const copy = candidate.extraCopy || fallbackExtraCopy(article, candidate);
      photos.push({ file: fileName, alt: copy.alt, caption: copy.caption });
      entries.push(entry);
      candidateLog.push({
        sourceType: candidate.sourceType,
        fileTitle: cleanFileTitle(candidate.fileTitle),
        author: candidate.author,
        license: candidate.licenseInfo.license,
        width: candidate.width,
        height: candidate.height,
        outcome: 'pass',
        chosen: true,
        reason: `chosen as extra ${fileIndex - 1} (${renderInfo.mode}, quality ${encoded.quality}, ${encoded.bytes} bytes)`,
      });
      fileIndex += 1;
    } catch (error) {
      candidateLog.push({
        sourceType: candidate.sourceType,
        fileTitle: cleanFileTitle(candidate.fileTitle),
        outcome: 'fail',
        reason: `extra download/encode failed: ${error.message}`,
      });
    }
  }

  const note = {
    article: article.id,
    title: article.title,
    pickedAt: new Date().toISOString(),
    action: photos.length > 0 ? 'picked-extras' : 'no-extra',
    existingExtras: existing.length,
    chosen: photos.map((photo, index) => ({
      file: photo.file,
      alt: photo.alt,
      caption: photo.caption,
      source: entries[index]?.source || '',
      fileTitle: entries[index]?.title || '',
    })),
    candidates: candidateLog.slice(0, 12),
    searchedCategory,
    category: categoryName,
    categoryPassing,
    searchedCommons: searchedCommons && shouldSearchAfterCategory(categoryPassing),
  };
  writeJson(path.join(PHOTO_CACHE_DIR, `${article.id}-extra.json`), note);
  return { action: note.action, photos, entries, notes: note };
}

const MODEL_BONES_CAPTION = 'Its real bones in a museum';

/** Dinosaur model searches: life-size models and museum reconstructions only. */
function modelQueriesFor(article) {
  const name = String(article.en_wiki || article.title || '').trim();
  return [`${name} model`, `${name} life-size`, `${name} reconstruction`];
}

function attributionLooksLikeModel(entry) {
  const title = entry?.title || '';
  if (
    /\b(skeleton|skeletal|fossil|fossils|bone|bones|skull|skulls|jaw|jaws|holotype)\b/i.test(
      title,
    )
  ) {
    return false;
  }
  return /\b(model|life[- ]?size|replica|statue|sculpture|reconstruction|animatronic)\b/i.test(
    title,
  );
}

/**
 * T-PHOTO2a: pick a calm, full-body museum-quality model for a Dinosaurs
 * story. On success the model becomes `<id>.webp`, the old skeleton plate is
 * copied to `<id>-2.webp` as the first `more_photos` item with its credit kept,
 * and both thumbnails are rewritten. When nothing passes, keep the skeleton.
 */
async function pickModelForArticle(
  article,
  packArticle,
  attribution,
  usedStems,
  shelfDominantKind = null,
) {
  const mainFile = `${article.id}.webp`;
  const skeletonFile = `${article.id}-2.webp`;
  const mainIndex = attribution.findIndex(
    (entry) =>
      entry?.article === article.id &&
      path.basename(entry.file || '') === mainFile,
  );
  const mainEntry = mainIndex >= 0 ? attribution[mainIndex] : null;
  const skeletonIndex = attribution.findIndex(
    (entry) =>
      entry?.article === article.id &&
      path.basename(entry.file || '') === skeletonFile,
  );
  if (mainEntry && attributionLooksLikeModel(mainEntry) && skeletonIndex >= 0) {
    return { action: 'kept-model', photos: [], entries: [], notes: null };
  }
  if (!mainEntry) {
    return {
      action: 'skipped',
      photos: [],
      entries: [],
      notes: null,
      reason: 'missing main attribution entry',
    };
  }
  const existingExtras = attribution.filter(
    (entry) =>
      entry?.article === article.id &&
      path.basename(entry.file || '') !== mainFile,
  );
  const existingMore = Array.isArray(packArticle.more_photos)
    ? packArticle.more_photos
    : [];
  if (existingExtras.length > 0 || existingMore.length > 0) {
    return {
      action: 'skipped',
      photos: [],
      entries: [],
      notes: null,
      reason: 'story already has extra photos',
    };
  }

  const queries = modelQueriesFor(article);
  const candidateLog = [];
  const seen = new Set();
  const candidates = [];
  const collected = await collectCommonsCandidates(article, {
    candidateOptions: { model: true, sourceType: 'commons-category' },
    searchQueries: queries,
  });
  candidateLog.push(...collected.logs);
  for (const candidate of collected.candidates) {
    if (seen.has(candidate.key)) continue;
    seen.add(candidate.key);
    candidates.push(candidate);
  }
  if (collected.usedSearch) searchRequests += queries.length;

  const passing = candidates.filter(
    (candidate) =>
      candidate.outcome === 'pass' &&
      !usedStems.has(stemKey(candidate.fileTitle)),
  );
  const pick = sortCandidates(passing, shelfDominantKind)[0] || null;
  const baseNote = {
    article: article.id,
    title: article.title,
    pickedAt: new Date().toISOString(),
    queries,
    category: collected.categoryName,
    categoryPassing: collected.categoryPassing,
    searchedCategory: collected.searchedCategory,
    searchedCommons: collected.usedSearch,
    candidates: candidateLog.slice(0, 30),
  };
  if (!pick) {
    const note = {
      ...baseNote,
      action: 'no-model',
      passing: passing.length,
    };
    writeJson(path.join(PHOTO_CACHE_DIR, `${article.id}-model.json`), note);
    return {
      action: 'no-model',
      photos: [],
      entries: [],
      notes: note,
      reason: 'no model passed the rights and safety gates',
    };
  }

  const oldMainPath = path.join(ARTICLES_DIR, mainFile);
  const skeletonPath = path.join(ARTICLES_DIR, skeletonFile);
  try {
    if (!fs.existsSync(oldMainPath)) {
      throw new Error(`old main plate ${mainFile} is missing`);
    }
    const imageBuffer = await downloadImage(pick, article);
    const renderMode = renderModeFor(article, pick);
    const encoded = await encodePlate(imageBuffer, pick.mime, renderMode);
    const renderInfo = decodedRenderInfo(renderMode, encoded);
    fs.copyFileSync(oldMainPath, skeletonPath);
    await writeThumbForPhoto(skeletonPath);
    fs.writeFileSync(oldMainPath, encoded.buffer);
    await writeThumbForPhoto(oldMainPath);

    const entry = buildAttributionEntry(
      article,
      pick,
      renderInfo,
      mainFile,
    );
    if (encoded.bytes > MAX_BYTES) {
      entry.notes += ' Over 150 KB after quality reduction.';
    }
    const skeletonEntry = {
      ...mainEntry,
      article: article.id,
      file: `public/media/articles/${skeletonFile}`,
      shot:
        mainEntry.shot && mainEntry.shot !== 'model'
          ? mainEntry.shot
          : detectPhotoKind(mainEntry.title || ''),
    };
    attribution.splice(mainIndex, 1, entry, skeletonEntry);
    usedStems.add(stemKey(entry.title));

    const skeletonAlt =
      (typeof packArticle.photoAlt === 'string' &&
        packArticle.photoAlt.trim()) ||
      `A ${article.title} skeleton in a museum`;
    const skeletonItem = {
      file: skeletonFile,
      alt: skeletonAlt,
      caption: MODEL_BONES_CAPTION,
    };
    packArticle.more_photos = [skeletonItem];

    const note = {
      ...baseNote,
      action: 'picked-model',
      chosen: {
        file: mainFile,
        fileTitle: cleanFileTitle(pick.fileTitle),
        author: pick.author,
        license: pick.licenseInfo.license,
        source: pick.descriptionUrl,
        width: pick.width,
        height: pick.height,
        mode: renderMode.mode,
        quality: encoded.quality,
        bytes: encoded.bytes,
      },
      skeleton: {
        file: skeletonFile,
        title: skeletonEntry.title,
        alt: skeletonAlt,
        caption: MODEL_BONES_CAPTION,
      },
    };
    writeJson(path.join(PHOTO_CACHE_DIR, `${article.id}-model.json`), note);
    return {
      action: 'picked-model',
      photos: [skeletonItem],
      entries: [entry, skeletonEntry],
      notes: note,
    };
  } catch (error) {
    const note = {
      ...baseNote,
      action: 'failed',
      error: error.message,
    };
    writeJson(path.join(PHOTO_CACHE_DIR, `${article.id}-model.json`), note);
    return {
      action: 'failed',
      photos: [],
      entries: [],
      notes: note,
      reason: error.message,
    };
  }
}

function commonsTitleFromAttribution(entry) {
  const source = String(entry?.source || '');
  const match = source.match(/\/wiki\/(File:[^?#]+)/);
  if (match) {
    return decodeURIComponent(match[1]).replace(/_/g, ' ');
  }
  const title = cleanFileTitle(entry?.title || '');
  if (!title) return '';
  return /\.(jpe?g|png|webp|gif)$/i.test(title) ? `File:${title}` : `File:${title}.jpg`;
}

/**
 * T-PHOTO4a: re-render one existing photo from its saved attribution record
 * and its Commons source file. No new candidate is picked, and the credit
 * fields stay as they are; only the plate, thumbnail and notes line change.
 */
async function runRerenderMode(manifest) {
  if (!ONLY_ID) {
    throw new Error('--rerender needs --only <id-or-file-stem>');
  }
  ensureDir(PHOTO_CACHE_DIR);
  ensureDir(SEARCH_CACHE_DIR);
  ensureDir(DOWNLOAD_CACHE_DIR);
  ensureDir(ARTICLES_DIR);

  const attribution = readJson(ATTRIBUTION_PATH);
  if (!Array.isArray(attribution)) {
    throw new Error('attribution.json is missing or not an array');
  }
  const targets = attribution.filter((entry) => {
    if (!entry?.file) return false;
    const stem = path.basename(entry.file).replace(/\.webp$/i, '');
    return stem === ONLY_ID || entry.article === ONLY_ID;
  });
  if (targets.length === 0) {
    console.warn(`No attribution photo found for --only ${ONLY_ID}`);
    process.exitCode = 1;
    return;
  }

  const articleById = new Map(
    manifest.starter_articles.map((article) => [article.id, article]),
  );
  browser = await chromium.launch();
  page = await browser.newPage();
  let changed = 0;

  for (const entry of targets) {
    const article = articleById.get(entry.article);
    if (!article) {
      throw new Error(`No story found for attribution entry "${entry.article}"`);
    }
    const fileTitle = commonsTitleFromAttribution(entry);
    if (!fileTitle) {
      throw new Error(`No Commons file title for ${entry.file}`);
    }
    const pages = await commonsTitlesWithRetry(article, [fileTitle]);
    const pageRecord = pages.find(
      (record) => record?.imageinfo?.[0]?.width && record?.imageinfo?.[0]?.height,
    );
    if (!pageRecord) {
      throw new Error(`Commons metadata missing for ${fileTitle}`);
    }
    const info = pageRecord.imageinfo[0];
    const candidate = {
      sourceType: 'rerender',
      fileTitle: pageRecord.title || fileTitle,
      key: normalizeFileKey(pageRecord.title || fileTitle),
      descriptionUrl: info.descriptionurl || entry.source || '',
      downloadUrl: info.url || '',
      width: info.width,
      height: info.height,
      mime: info.mime || 'image/jpeg',
      aspect: info.width / info.height,
    };
    const imageBuffer = await downloadImage(candidate, article);
    const renderMode = renderModeFor(article, candidate);
    const encoded = await encodePlate(imageBuffer, candidate.mime, renderMode);
    const renderInfo = decodedRenderInfo(renderMode, encoded);
    const platePath = path.join(ROOT, entry.file);
    fs.writeFileSync(platePath, encoded.buffer);
    await writeThumbForPhoto(platePath);
    entry.notes = photoNotesFor(renderInfo);
    if (encoded.bytes > MAX_BYTES) {
      entry.notes += ' Over 150 KB after quality reduction.';
    }
    changed += 1;
    console.log(
      `[RERENDERED] ${path.basename(entry.file)}: ${renderInfo.mode} (${renderInfo.fill === 'auto' ? encoded.backgroundKind : renderInfo.background}), quality ${encoded.quality}, ${encoded.bytes} bytes`,
    );
  }

  await browser.close();
  browser = null;
  if (changed > 0) writeJson(ATTRIBUTION_PATH, attribution);
  console.log('');
  console.log(`WonderBook photo rerender: ${changed} photo(s) updated`);
  console.log(
    `Network this run: ${apiRequests} requests (${searchRequests} searches, ${downloads} image downloads)`,
  );
}

async function runModelMode(manifest) {
  const articles = manifest.starter_articles;
  ensureDir(PHOTO_CACHE_DIR);
  ensureDir(SEARCH_CACHE_DIR);
  ensureDir(DOWNLOAD_CACHE_DIR);
  ensureDir(ARTICLES_DIR);

  const attribution = readJson(ATTRIBUTION_PATH);
  if (!Array.isArray(attribution)) {
    throw new Error(`Could not read ${ATTRIBUTION_PATH}`);
  }
  const pack = readJson(PACK_ARTICLES_PATH);
  const packArticles = Array.isArray(pack) ? pack : pack?.articles;
  if (!Array.isArray(packArticles)) {
    throw new Error(`No pack articles found in ${PACK_ARTICLES_PATH}`);
  }
  const packById = new Map(
    packArticles
      .filter((article) => article?.id)
      .map((article) => [article.id, article]),
  );
  const usedStems = new Set(
    attribution
      .filter((entry) => entry?.title)
      .map((entry) => stemKey(entry.title)),
  );
  const dominantKinds = shelfDominantKinds(manifest, attribution);

  let attributionChanged = false;
  let packChanged = false;
  let processed = 0;
  browser = await chromium.launch();
  page = await browser.newPage();
  try {
    for (const article of articles) {
      if (ONLY_ID && article.id !== ONLY_ID) continue;
      if (article.category !== 'dinosaurs') continue;
      processed += 1;
      const packArticle = packById.get(article.id);
      if (!packArticle) {
        console.warn(`No pack article found for ${article.id}`);
        continue;
      }
      const outcome = await pickModelForArticle(
        article,
        packArticle,
        attribution,
        usedStems,
        dominantKinds.get(article.category) || null,
      );
      if (outcome.action === 'picked-model') {
        attributionChanged = true;
        packChanged = true;
      }
      let label = outcome.action;
      if (outcome.action === 'picked-model') {
        label = `${outcome.notes.chosen.fileTitle} (skeleton moved to ${article.id}-2.webp)`;
      } else if (outcome.reason) {
        label = `${outcome.action} (${outcome.reason})`;
      }
      console.log(`[${outcome.action.toUpperCase()}] ${article.id}: ${label}`);
    }
  } finally {
    await browser.close();
    browser = null;
  }

  if (attributionChanged) writeJson(ATTRIBUTION_PATH, attribution);
  if (packChanged) writeJson(PACK_ARTICLES_PATH, pack);

  console.log('');
  console.log('WonderBook dinosaur model photo picker');
  console.log(
    `Dinosaurs processed: ${processed}, attribution updated: ${attributionChanged ? 'yes' : 'no'}, story extras updated: ${packChanged ? 'yes' : 'no'}`,
  );
  console.log(
    `Network this run: ${apiRequests} requests (${searchRequests} searches, ${downloads} image downloads)`,
  );
  if (ONLY_ID && processed === 0) {
    console.warn(`No Dinosaurs story found for --only ${ONLY_ID}`);
    process.exitCode = 1;
  }
}

async function runExtraMode(manifest) {
  const articles = manifest.starter_articles;
  ensureDir(PHOTO_CACHE_DIR);
  ensureDir(SEARCH_CACHE_DIR);
  ensureDir(DOWNLOAD_CACHE_DIR);
  ensureDir(ARTICLES_DIR);

  const attribution = readJson(ATTRIBUTION_PATH);
  if (!Array.isArray(attribution)) {
    throw new Error(`Could not read ${ATTRIBUTION_PATH}`);
  }
  const pack = readJson(PACK_ARTICLES_PATH);
  const packArticles = Array.isArray(pack) ? pack : pack?.articles;
  if (!Array.isArray(packArticles)) {
    throw new Error(`No pack articles found in ${PACK_ARTICLES_PATH}`);
  }
  const packById = new Map(
    packArticles.filter((article) => article?.id).map((article) => [article.id, article]),
  );
  const usedStems = new Set(
    attribution
      .filter((entry) => entry?.title)
      .map((entry) => stemKey(entry.title)),
  );
  const dominantKinds = shelfDominantKinds(manifest, attribution);

  let attributionChanged = false;
  let packChanged = false;
  let processed = 0;
  browser = await chromium.launch();
  page = await browser.newPage();
  try {
    for (const article of articles) {
      if (ONLY_ID && article.id !== ONLY_ID) continue;
      const packArticle = packById.get(article.id);
      if (!packArticle) {
        console.warn(`No pack article found for ${article.id}`);
        continue;
      }
      processed += 1;
      const outcome = await pickExtrasForArticle(
        article,
        packArticle,
        attribution,
        usedStems,
        dominantKinds.get(article.category) || null,
      );
      if (outcome.entries?.length) {
        for (const entry of outcome.entries) {
          const existingIndex = attribution.findIndex(
            (item) => item?.file === entry.file,
          );
          if (existingIndex >= 0) attribution[existingIndex] = entry;
          else attribution.push(entry);
          attributionChanged = true;
          if (entry.title) usedStems.add(stemKey(entry.title));
        }
        packArticle.more_photos = [
          ...(Array.isArray(packArticle.more_photos)
            ? packArticle.more_photos
            : []),
          ...outcome.photos,
        ];
        packChanged = true;
      }
      const label = outcome.entries?.length
        ? outcome.entries.map((entry) => entry.title).join('; ')
        : outcome.action;
      console.log(`[${outcome.action.toUpperCase()}] ${article.id}: ${label}`);
    }
  } finally {
    await browser.close();
    browser = null;
  }

  if (attributionChanged) writeJson(ATTRIBUTION_PATH, attribution);
  if (packChanged) writeJson(PACK_ARTICLES_PATH, pack);

  console.log('');
  console.log('WonderBook extra photo picker');
  console.log(
    `Stories processed: ${processed}, attribution updated: ${attributionChanged ? 'yes' : 'no'}, story extras updated: ${packChanged ? 'yes' : 'no'}`,
  );
  console.log(
    `Network this run: ${apiRequests} requests (${searchRequests} searches, ${downloads} image downloads)`,
  );
  if (ONLY_ID && processed === 0) {
    console.warn(`No story found for --only ${ONLY_ID}`);
    process.exitCode = 1;
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function writeReviewHtml(manifest, attributionByArticle, notesById) {
  ensureDir(path.dirname(REVIEW_PATH));
  const cards = [];
  for (const article of manifest.starter_articles) {
    const entry = attributionByArticle.get(article.id);
    const note = notesById.get(article.id);
    const safeAngle =
      article.safe_angle ||
      'Bright, clear, kid-safe photo. Check heads, faces and building tops stay fully in frame.';
    const src = `../../public/media/articles/${article.id}.webp`;
    const status = note?.action || (article.has_existing_photo ? 'kept-existing-plate' : 'picked');
    const chosenMode = note?.chosen?.mode ? ` (${note.chosen.mode})` : '';
    const bytes = note?.chosen?.bytes ? `, ${Math.round(note.chosen.bytes / 1024)} KB` : '';
    cards.push(`    <article class="card" data-article="${escapeHtml(article.id)}">
      <a class="thumb" href="${escapeHtml(src)}" target="_blank" rel="noopener">
        <img src="${escapeHtml(src)}" width="400" height="267" loading="lazy" alt="${escapeHtml(article.title)} photo">
      </a>
      <div class="meta">
        <p class="eyebrow">${escapeHtml(article.category)} / ${escapeHtml(article.tier)}</p>
        <h2>${escapeHtml(article.title)}</h2>
        <p class="photo-title">${escapeHtml(entry?.title || 'Missing attribution')}</p>
        <p><strong>By:</strong> ${escapeHtml(entry?.author || 'Unknown')}</p>
        <p><strong>License:</strong> ${escapeHtml(entry?.license || 'Unknown')}</p>
        <p><strong>Source:</strong> <span class="url">${escapeHtml(entry?.source || '')}</span></p>
        <p><strong>Status:</strong> ${escapeHtml(status)}${escapeHtml(chosenMode)}${escapeHtml(bytes)}</p>
        <p class="safe"><strong>Check:</strong> ${escapeHtml(safeAngle)}</p>
      </div>
    </article>`);
  }

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>WonderBook Starter Photos Review</title>
  <style>
    :root { color-scheme: light; }
    body { margin: 0; padding: 24px; font-family: "Atkinson Hyperlegible", system-ui, sans-serif; background: #FFFDF7; color: #2B2118; }
    h1 { margin: 0 0 8px; font-size: 28px; }
    .intro { max-width: 760px; margin: 0 0 24px; line-height: 1.45; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 18px; }
    .card { background: #FFF9EC; border: 2px solid #E4D2B4; border-radius: 16px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .thumb img { display: block; width: 100%; height: auto; border-radius: 10px; }
    h2 { margin: 2px 0 6px; font-size: 20px; }
    .eyebrow { margin: 0; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; color: #6B5740; }
    .meta p { margin: 4px 0; font-size: 14px; line-height: 1.35; }
    .photo-title { font-weight: 700; }
    .url { overflow-wrap: anywhere; color: #6B5740; }
    .safe { background: #F4E7D0; border-radius: 8px; padding: 8px; }
  </style>
</head>
<body>
  <h1>WonderBook Starter Photos</h1>
  <p class="intro">Owner check sheet for the ${manifest.starter_articles.length} Starter Pack photos (see P-CONTENT). Every plate is a real 800x533 WebP photo. Email/URLs here are for owner review only. Check that each photo is clear, friendly and right for ages 6 to 12, and that heads, faces and building tops stay fully in frame.</p>
  <main class="grid">
${cards.join('\n')}
  </main>
</body>
</html>
`;
  fs.writeFileSync(REVIEW_PATH, html, 'utf8');
}

async function main() {
  const manifest = readJson(MANIFEST_PATH);
  const articles = manifest?.starter_articles;
  if (!Array.isArray(articles) || articles.length === 0) {
    throw new Error(`No starter_articles found in ${MANIFEST_PATH}`);
  }
  ensureDir(photoCacheDir());
  ensureDir(SEARCH_CACHE_DIR);
  ensureDir(DOWNLOAD_CACHE_DIR);

  if (REVIEW_ONLY) {
    const existingAttribution = readJson(ATTRIBUTION_PATH) || [];
    const notesById = new Map();
    for (const article of manifest.starter_articles) {
      const note = readJson(path.join(PHOTO_CACHE_DIR, `${article.id}.json`));
      if (note) notesById.set(article.id, note);
    }
    writeReviewHtml(
      manifest,
      mainAttributionByArticle(existingAttribution),
      notesById,
    );
    console.log('WonderBook photo review sheet updated (no network).');
    return;
  }

  if (RERENDER_MODE) {
    await runRerenderMode(manifest);
    return;
  }

  if (MODEL_MODE) {
    await runModelMode(manifest);
    return;
  }

  if (EXTRA_MODE) {
    await runExtraMode(manifest);
    return;
  }

  const existingAttribution = readJson(ATTRIBUTION_PATH) || [];
  const attributionByArticle = mainAttributionByArticle(existingAttribution);
  const dominantKinds = shelfDominantKinds(manifest, existingAttribution);

  browser = await chromium.launch();
  page = await browser.newPage();

  const results = [];
  for (const article of articles) {
    if (ONLY_ID && article.id !== ONLY_ID) {
      results.push({
        article,
        action: 'skipped',
        entry: attributionByArticle.get(article.id),
        notes: readJson(path.join(PHOTO_CACHE_DIR, `${article.id}.json`)),
      });
      continue;
    }
    const outcome = await pickForArticle(
      article,
      attributionByArticle.get(article.id),
      null,
      dominantKinds.get(article.category) || null,
    );
    if (outcome.entry) attributionByArticle.set(article.id, outcome.entry);
    results.push({ article, ...outcome });
    const tag = outcome.action === 'failed' ? 'FAIL' : outcome.action.toUpperCase();
    const chosenTitle = outcome.notes?.chosen?.fileTitle || outcome.entry?.title || '';
    console.log(
      `[${tag}] ${article.id}: ${chosenTitle}${outcome.error ? ` (${outcome.error})` : ''}`,
    );
  }

  await browser.close();
  browser = null;

  // Rebuild attribution in manifest order so the file stays easy to diff.
  const extrasByArticle = new Map();
  for (const entry of existingAttribution) {
    if (!entry?.article) continue;
    if (path.basename(entry.file || '') === `${entry.article}.webp`) continue;
    if (!extrasByArticle.has(entry.article)) extrasByArticle.set(entry.article, []);
    extrasByArticle.get(entry.article).push(entry);
  }
  const orderedAttribution = [];
  for (const article of articles) {
    const entry = attributionByArticle.get(article.id);
    if (entry) orderedAttribution.push(entry);
    for (const extra of extrasByArticle.get(article.id) || []) {
      orderedAttribution.push(extra);
    }
  }
  if (ONLY_ID) {
    const entry = attributionByArticle.get(ONLY_ID);
    if (entry) {
      const mainFile = `${ONLY_ID}.webp`;
      const existingIndex = existingAttribution.findIndex(
        (item) =>
          item?.article === ONLY_ID &&
          path.basename(item.file || '') === mainFile,
      );
      const nextAttribution =
        existingIndex >= 0
          ? existingAttribution.map((item, index) =>
              index === existingIndex ? entry : item,
            )
          : [...existingAttribution, entry];
      writeJson(ATTRIBUTION_PATH, nextAttribution);
    }
  } else {
    writeJson(ATTRIBUTION_PATH, orderedAttribution);
  }

  const notesById = new Map();
  for (const article of articles) {
    const note = results.find((r) => r.article.id === article.id)?.notes;
    if (note) notesById.set(article.id, note);
    else {
      const cached = readJson(path.join(PHOTO_CACHE_DIR, `${article.id}.json`));
      if (cached) notesById.set(article.id, cached);
    }
  }
  writeReviewHtml(manifest, attributionByArticle, notesById);

  const failed = results.filter((r) => r.action === 'failed');
  const picked = results.filter((r) => r.action === 'picked' || r.action === 'replaced-existing-plate');
  const kept = results.filter((r) => r.action === 'kept');
  const skipped = results.filter((r) => r.action === 'skipped');
  console.log('');
  console.log('WonderBook starter photo picker');
  console.log(
    `Plates: ${kept.length} kept, ${picked.length} picked, ${skipped.length} skipped, ${failed.length} failed`,
  );
  console.log(
    `Network this run: ${apiRequests} requests (${searchRequests} searches, ${downloads} image downloads)`,
  );
  if (failed.length > 0) {
    for (const item of failed) {
      console.log(`- ${item.article.id}: ${item.error}`);
    }
    process.exitCode = 1;
  }
}

function photoCacheDir() {
  return PHOTO_CACHE_DIR;
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((error) => {
    if (browser) browser.close().catch(() => {});
    console.error(`pick-starter-photos failed: ${error.message}`);
    process.exitCode = 1;
  });
}
