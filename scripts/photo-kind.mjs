/**
 * T-PHOTO3: classify a bundled photo into one of eight visual shot kinds.
 *
 * The kind comes from the Commons file title first (it is the most specific
 * signal), then the Commons categories and description. Every photo gets
 * exactly one of these kinds so the picker can keep a shelf varied and the
 * content validator can check alt text against the file title.
 */

export const PHOTO_KINDS = [
  'alive',
  'model',
  'skeleton',
  'fossil',
  'place',
  'object',
  'space',
  'drawing',
];

const FOSSIL_RE =
  /\b(fossils?|fossilized|fossilised|amber|petrified|coprolites?|ichnofossils?|trace fossils?)\b/i;

const SKELETON_RE =
  /\b(skeletons?|skeletal|bones?|skulls?|holotypes?|mounted specimens?)\b/i;

const MODEL_RE =
  /\b(models?|modeled|modelled|replicas?|reconstructions?|life[- ]?size|statues?|sculptures?|figurines?|animatronics?|dioramas?)\b/i;

const PLACE_RE =
  /\b(castle|wall|walls|pyramids?|giza|petra|treasury|aqueducts?|pont du gard|ruins?|machu picchu|pompeii|vesuvius|crater|craters|stonehenge|moai|ahu\w*|olympia|palaestra|temples?|palaces?|monuments?|landmarks?|canyon|canyons|cliffs?|caves?|islands?|bridges?|cities|city|towns?|streets?|plazas?|arches?|colosseum|parthenon|taj mahal|eiffel tower|volcanos?|volcanoes?)\b/i;

const SPACE_RE =
  /\b(space\w*|astronauts?|cosmos|cosmic|universe|galax(?:y|ies)|nebul(?:a|ae)|stars?|sun|solar|eclipses?|planets?|moons?|mercury|venus|earth|mars|jupiter|saturn|uranus|neptune|pluto|comets?|asteroids?|meteorites?|nasa|esa|hubble|webb|jwst|voyager|cassini|apollo|rovers?|perseverance|lunar|orbits?|aurora|northern lights|black holes?|milky way|supernovas?|exoplanets?|olympus mons|europa|great red spot|blue marble|pia\s*\d+|iss[-\s]?\d+|messier \d+)\b/i;

const OBJECT_RE =
  /\b(armou?r|sarcophagus|coffins?|mummies|mummy|masks?|longships?|ships?|boats?|vessels?|aircraft|airplanes?|planes?|flyers?|wrightflyer|gliders?|locomotives?|trains?|cars?|trucks?|machines?|engines?|robots?|telescopes?|satellites?|stations?|relics?|artifacts?|artefacts?|pottery|vases?|coins?|helmets?|shields?|swords?|tools?|instruments?|devices?|hand warmers?|terracot+as?|army|armies|sculptures?|statues?)\b/i;

const ALIVE_RE =
  /\b(whales?|bluewhale|sharks?|penguins?|cheetahs?|lions?|elephants?|dolphins?|pandas?|cats?|dogs?|pupp(?:y|ies)|kittens?|birds?|fish|bees?|spiders?|squids?|octopus|octopuses|platypus|platypuses|pangolins?|narwhals?|axolotls?|tardigrades?|mantis|mantises|shrimp|firefl(?:y|ies)|insects?|animals?|mammals?|reptiles?|amphibians?|bears?|tigers?|giraffes?|zebras?|monkeys?|foxes?|wolves?|deer|horses?|cattle|cows?|sheep|goats?|rabbits?|mice|mouse|rats?|frogs?|snakes?|lizards?|turtles?|crocodiles?|owls?|eagles?|parrots?|ducks?|geese|swans?|seals?|walruses?|otters?|bats?|krill|coral|sponges?|jellyfish|starfish|crabs?|lobsters?|snails?|worms?|butterfl(?:y|ies)|moths?|beetles?|ants?|mosquitoes|dragonfl(?:y|ies)|plants?|flowers?|trees?|leaves|leaf|moss|fungi|fungus|mushrooms?|photuris|maratus|odontodactylus|tursiops|loxodonta|acinonyx|milnesium|tardigradum|monodon|ornithorhynchus|huendin|siam|lilacpoint|fauna|flora|wildlife|living)\b/i;

/** Title words that must also be named in the photo alt text (T-PHOTO3). */
const TITLE_KIND_HINTS = [
  {
    kind: 'model',
    pattern:
      /\b(models?|replicas?|reconstructions?|statues?|sculptures?)\b/i,
  },
  {
    kind: 'skeleton',
    pattern: /\b(skeletons?|skeletal|bones?|skulls?)\b/i,
  },
  {
    kind: 'fossil',
    pattern: /\b(fossils?|fossilized|fossilised)\b/i,
  },
];

/** Alt words that name the same kind of thing as the file title. */
const ALT_KIND_WORDS = {
  model:
    /\b(models?|replicas?|reconstructions?|statues?|sculptures?)\b/i,
  skeleton: /\b(skeletons?|skeletal|bones?|skulls?|fossils?)\b/i,
  fossil: /\b(fossils?|fossilized|fossilised|amber)\b/i,
};

/** Makers whose medical drawings are clear, free to use and often have no words on them. */
const MEDICAL_ARTIST_RE =
  /\b(blausen|scientific ?animations|3d medical animation|nih bioart|patrick j\.? lynch|servier)/i;

/** Textbook figures. They always carry labels, so they are never used. */
const TEXTBOOK_FIGURE_RE =
  /\b(openstax|anatomy (?:&|&amp;|and) physiology|hegasy|xbio|gray['\u2019]?s anatomy)/i;

/**
 * Says if a picture is a medical drawing: 'allowed', 'textbook' or null. Many
 * do not say "drawing" in the title ("Blausen 0676 Neutrophil"), so give this
 * the title, author, description and categories together.
 */
export function medicalDrawing(text) {
  const value = normalizeForMatch(cleanText(text));
  if (TEXTBOOK_FIGURE_RE.test(value)) return 'textbook';
  return MEDICAL_ARTIST_RE.test(value) ? 'allowed' : null;
}

/** Medical drawings are only for the My Body shelf. */
export function isBodyStory(article, pack = article?.pack) {
  return article?.category === 'body' || pack === 'human-body-brain';
}

function cleanText(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || '')).join(' ');
  return String(value || '');
}

function normalizeForMatch(text) {
  // Keep digits attached in file names (`Amber2`, `Bluewhale877`) from
  // blocking a word boundary while leaving the text otherwise intact.
  return String(text || '').replace(/([A-Za-z])(\d)/g, '$1 $2');
}

function kindFromText(text) {
  if (!text.trim()) return null;
  const normalized = normalizeForMatch(text);
  if (FOSSIL_RE.test(normalized)) return 'fossil';
  if (SKELETON_RE.test(normalized)) return 'skeleton';
  if (MODEL_RE.test(normalized)) return 'model';
  if (SPACE_RE.test(normalized)) return 'space';
  if (PLACE_RE.test(normalized)) return 'place';
  if (OBJECT_RE.test(normalized)) return 'object';
  if (ALIVE_RE.test(normalized)) return 'alive';
  return null;
}

/**
 * Detect one of the shot kinds from a Commons file title, categories
 * and description. Accepts either `(title, categories, description)` or a
 * single `{ title, categories, description }` object.
 */
export function detectPhotoKind(title, categories = [], description = '') {
  if (title && typeof title === 'object') {
    ({ title = '', categories = [], description = '' } = title);
  }
  if (medicalDrawing([title, categories, description].flat())) return 'drawing';
  const titleText = cleanText(title);
  const titleKind = kindFromText(titleText);
  if (titleKind) return titleKind;

  const extraText = `${cleanText(categories)} ${cleanText(description)}`;
  const extraKind = kindFromText(extraText);
  if (extraKind) return extraKind;

  return 'object';
}

/** Returns the title-triggered kinds an alt text must mention. */
export function titlePhotoKindHints(title) {
  const text = normalizeForMatch(cleanText(title));
  if (!text.trim()) return [];
  const kinds = [];
  for (const { kind, pattern } of TITLE_KIND_HINTS) {
    if (pattern.test(text)) kinds.push(kind);
  }
  return kinds;
}

/** True when a "restoration/reconstruction" title is drawn artwork, not a model or fossil. */
export function isPaleoartTitle(title) {
  return /\b(restorations?|reconstructions?)\b/i.test(
    normalizeForMatch(cleanText(title)),
  );
}

/** True when the alt text says the picture is a drawing or painting. */
export function altSaysArtwork(alt) {
  return /\b(drawings?|paintings?|illustrations?|artwork|artist['\u2019]?s?\s+drawing)\b/i.test(
    normalizeForMatch(cleanText(alt)),
  );
}

/** Returns true when an alt text says the same kind of thing as `kind`. */
export function altMentionsPhotoKind(alt, kind) {
  const pattern = ALT_KIND_WORDS[kind];
  if (!pattern) return true;
  return pattern.test(normalizeForMatch(cleanText(alt)));
}
