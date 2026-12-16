/**
 * Explore shelf model: bundled Starter content + the kid's local Favorites.
 *
 * Stories ship inside the bundle so Explore works with the radio off. T14a/T14b
 * will replace this seed with generated packs (real CC0/CC BY photos, separate
 * Explorer/Scholar text) without touching the shelf UI, so nothing here is
 * fetched at runtime. Favorites live under a versioned key and are read
 * defensively, because private-mode WebViews can throw on localStorage; T4
 * migrates them into SQLite without wiping a family's saved stories.
 */

import type { ReadingLevel } from '../storage/preferences';

export const EXPLORE_CATEGORIES = ['animals', 'space', 'history'] as const;

export type ExploreCategory = (typeof EXPLORE_CATEGORIES)[number];

export type ExploreArticle = {
  id: string;
  category: ExploreCategory;
  title: string;
  hook: string;
  /** Explorer (6–8) text: short sentences, one idea at a time. */
  body: string;
  /** Scholar (9–12) text: longer sentences and richer vocabulary. */
  scholarBody: string;
  facts: string[];
  /**
   * Optional file name inside `public/media/articles/`. Starter stories ship
   * `<id>.webp`, so a generated T14a/T14b pack can point at any bundled plate
   * without touching the shelf UI. Never a remote URL: Explore stays offline.
   */
  photo?: string;
  /**
   * Kid-simple description of what the bundled photo shows, read aloud by
   * screen readers in the reader hero. Packs that omit it fall back to the
   * story title via `articlePhotoAlt`.
   */
  photoAlt?: string;
};

/**
 * Local photo path for a story. Bundled with the app, so the radio can stay
 * off; every plate is a real CC0 / PD / CC BY / CC BY-SA photograph listed in
 * `public/media/articles/attribution.json`.
 */
export function articlePhotoSrc(article: ExploreArticle): string {
  return `${import.meta.env.BASE_URL}media/articles/${
    article.photo ?? `${article.id}.webp`
  }`;
}

/**
 * Screen-reader description for a story photo. Stories ship a hand-written
 * `photoAlt`; a pack that omits it still gets a spoken label from the title
 * instead of an empty image.
 */
export function articlePhotoAlt(article: ExploreArticle): string {
  const alt = article.photoAlt?.trim();
  return alt ? alt : `${article.title} photo`;
}

export const STARTER_ARTICLES: ExploreArticle[] = [
  {
    id: 'blue-whale',
    category: 'animals',
    title: 'Blue Whale',
    hook: 'The biggest animal that has ever lived.',
    photoAlt:
      'A blue whale swimming near the ocean surface',
    body: 'A blue whale is longer than three school buses parked end to end. It eats tiny shrimp-like animals called krill. It can eat thousands of them every day.',
    scholarBody:
      'The blue whale is the largest animal known to have existed, stretching beyond 30 metres and weighing as much as twenty elephants. Instead of teeth it uses plates of baleen to sieve krill from seawater, swallowing several tonnes in a single summer day. Its low, rumbling song can travel across entire oceans, farther than the call of any other animal.',
    facts: [
      'Its heart is about the size of a small car.',
      'Its deep call can travel for hundreds of kilometres underwater.',
      'A newborn calf gains about 90 kg every day on its mother’s milk.',
    ],
  },
  {
    id: 'emperor-penguin',
    category: 'animals',
    title: 'Emperor Penguin',
    hook: 'A dad keeps the egg warm on his feet.',
    photoAlt:
      'Two adult emperor penguins and a fluffy gray chick standing on snow',
    body: 'In the coldest Antarctic winter, father penguins balance a single egg on their feet under a warm fold of skin. They stand like that for about two months without eating.',
    scholarBody:
      'Emperor penguins breed during the Antarctic winter, when temperatures plunge below −50 °C and blizzards scour the ice. Males balance the egg on their feet beneath a brood pouch for roughly 65 days, huddling in rotating groups so each bird takes a turn on the freezing outside edge. Both parents feed the chick until it grows a waterproof coat and can hunt for itself.',
    facts: [
      'They can dive deeper than 500 metres.',
      'Mothers cross far across the ice to bring back food.',
      'Penguin huddles take turns standing on the windy side.',
    ],
  },
  {
    id: 'axolotl',
    category: 'animals',
    title: 'Axolotl',
    hook: 'A salamander that grows back its legs.',
    photoAlt:
      'A pale pink axolotl resting with feathery gills on its head',
    body: 'Axolotls live in the canals of one lake in Mexico. If one loses a leg, or even part of its heart, it slowly grows a new one.',
    scholarBody:
      'Axolotls never fully metamorphose, so adults keep feathery external gills and a finned tail for their whole lives. Their ability to regrow limbs, spinal cord tissue and even heart muscle makes them a focus for medical research. Wild populations survive in only a few remaining canals near Mexico City, where habitat loss and introduced fish are serious threats.',
    facts: [
      'Feathery gills stay outside its body for life.',
      'Its name comes from an Aztec word for “water monster”.',
      'Wild axolotls are endangered, but many live in aquariums.',
    ],
  },
  {
    id: 'cheetah',
    category: 'animals',
    title: 'Cheetah',
    hook: 'The fastest runner on land.',
    photoAlt:
      'A cheetah standing in dry grass with dark spots and tear lines',
    body: 'A cheetah can go from standing still to highway speed in about three seconds. It can only hold that pace for a short sprint.',
    scholarBody:
      'Cheetahs accelerate to roughly 100 km/h in about three seconds, using a flexible spine and a long tail like a rudder to steer while sprinting. Unlike other big cats they cannot roar; they purr and chirp instead. Their spotted coats break up their outline in tall grass, and dark tear marks under each eye cut the sun’s glare so prey stands out from far away.',
    facts: [
      'Its top speed is around 100 km/h.',
      'Black “tear lines” help cut the glare of the sun.',
      'Its long tail works like a steering wheel.',
    ],
  },
  {
    id: 'saturn-rings',
    category: 'space',
    title: 'Saturn’s Rings',
    hook: 'A planet wearing a hat of ice.',
    photoAlt:
      'Saturn seen from space with thin bright rings around the planet',
    body: 'Saturn’s rings are made of countless pieces of ice and rock. Some are as small as grains of sand, and others are as big as a house.',
    scholarBody:
      'Saturn’s rings are made of billions of ice fragments, from dust grains to boulders the size of a bus, all orbiting in thin bands shaped by gravity. The Cassini spacecraft found that the planet’s north pole hosts a six-sided jet stream wider than Earth. Ring particles may be the remains of shattered moons, endlessly colliding and clustering again.',
    facts: [
      'The rings stretch about 280,000 km wide.',
      'They are often only about 10 metres thick.',
      'Saturn is so light that it would float in water.',
    ],
  },
  {
    id: 'moon-footprints',
    category: 'space',
    title: 'Footprints on the Moon',
    hook: 'Prints that stay for millions of years.',
    photoAlt:
      'A boot print left by an Apollo 11 astronaut in gray Moon dust',
    body: 'The Moon has no wind and almost no air, so nothing blows footprints away. Marks left by Apollo astronauts may last for millions of years.',
    scholarBody:
      'The Moon has almost no atmosphere, so there is no wind or rain to smooth its dusty surface. That is why boot prints from the Apollo missions of 1969–1972 still look sharp, and they may survive for millions of years before micrometeorites slowly wear them away. Lunar dust is sharp and clingy, which made it a nuisance for astronauts inside their spacecraft.',
    facts: [
      'Twelve people have walked on the Moon.',
      'The Moon is about 384,000 km from Earth.',
      'Astronauts said Moon dust smells like spent fireworks.',
    ],
  },
  {
    id: 'olympus-mons',
    category: 'space',
    title: 'The Tallest Volcano',
    hook: 'A mountain so wide you cannot see its edge.',
    photoAlt:
      'Olympus Mons, a huge flat volcano on Mars seen from space',
    body: 'Mars is home to Olympus Mons, the tallest volcano we know of. It rises about 22 kilometres above the land around it. That is nearly three times the height of Mount Everest.',
    scholarBody:
      'Olympus Mons rises about 22 kilometres above the surrounding plains and spreads roughly 600 kilometres across, making it the largest volcano in the Solar System. Mars lacks the drifting tectonic plates that constantly rebuild Earth’s volcanoes, so lava kept piling up in the same spot for billions of years. A vast cliff rings its base, and its summit caldera holds several overlapping craters.',
    facts: [
      'It is about as wide as the country of Italy.',
      'Its slopes are so gentle you could walk up them.',
      'Mars has no drifting plates, so lava kept piling up.',
    ],
  },
  {
    id: 'honeybee-dance',
    category: 'animals',
    title: 'The Honeybee Dance',
    hook: 'Bees give directions by dancing.',
    photoAlt:
      'A honeybee resting on a yellow flower',
    body: 'A honeybee that finds flowers flies home and dances in a figure of eight. The angle of the dance points toward the flowers, and the wiggling shows how far away they are.',
    scholarBody:
      'Honeybees share directions through a “waggle dance” performed in total darkness on the comb. The angle of the dance measured from vertical reveals the direction of flowers compared with the Sun, while the length of the waggling shows how far away they are. Studies have shown that bees can learn to recognise human faces and even count small numbers of landmarks.',
    facts: [
      'The dance happens in the dark inside the hive.',
      'Bees can recognise human faces.',
      'One bee visits about 100 flowers on a single trip.',
    ],
  },
  {
    id: 'great-wall',
    category: 'history',
    title: 'The Great Wall of China',
    hook: 'Walls longer than a trip around the Earth.',
    photoAlt:
      'The Great Wall of China winding over green mountain ridges',
    body: 'The Great Wall is not one wall but many, built over more than 2,000 years. Together the walls stretch more than 20,000 kilometres.',
    scholarBody:
      'The Great Wall is a network of walls, trenches and watchtowers built by many dynasties across more than 2,000 years. Soldiers signalled danger with smoke by day and fire by night, passing warnings faster than any rider could travel. Sticky rice was mixed into some Ming-era mortar, helping those walls survive centuries of wind and rain.',
    facts: [
      'Watchtowers sent smoke signals to each other.',
      'Sticky rice was mixed into some of the mortar.',
      'Some walls are now repaired; others are crumbling away.',
    ],
  },
  {
    id: 'pyramids-of-giza',
    category: 'history',
    title: 'The Pyramids of Giza',
    hook: 'Stone buildings older than any other wonder.',
    photoAlt:
      'The Great Pyramid of Giza rising above the desert sand',
    body: 'The Great Pyramid was built about 4,500 years ago from more than two million stone blocks. For almost 4,000 years it was the tallest building in the world.',
    scholarBody:
      'The Great Pyramid of Giza was built around 4,500 years ago as a tomb for the pharaoh Khufu, using more than two million limestone blocks. Its sides line up almost perfectly with the compass points, and its immense weight rests on a carefully levelled base. Builders dragged stone on sledges along ramps, sometimes wetting the sand ahead to reduce friction.',
    facts: [
      'It was built as a tomb for a king named Khufu.',
      'Its sides line up almost perfectly with north.',
      'Builders used ramps, sledges and river boats.',
    ],
  },
  {
    id: 'petra',
    category: 'history',
    title: 'The Rose-Red City',
    hook: 'A city carved into pink cliffs.',
    photoAlt:
      'The carved pink rock front of the Treasury building in Petra',
    body: 'In Jordan, the city of Petra was cut straight into sandstone cliffs by the Nabataean people. Traders once carried spices and incense through its narrow entrance.',
    scholarBody:
      'Petra was the capital of the Nabataean kingdom, a trading power that grew wealthy from spices, incense and frankincense. Its builders carved monuments directly into the sandstone cliffs, creating tall facades that look like buildings but are solid rock behind. A network of channels and cisterns captured sudden flash floods, keeping a desert city supplied with water all year round.',
    facts: [
      'The entrance is a gorge only a few metres wide.',
      'Its buildings have stood for more than 2,000 years.',
      'Water channels kept the desert city supplied.',
    ],
  },
  {
    id: 'roman-aqueducts',
    category: 'history',
    title: 'Roman Water Bridges',
    hook: 'Water that ran downhill for a hundred kilometres.',
    photoAlt:
      'The Pont du Gard, a tall Roman aqueduct with rows of stone arches',
    body: 'Roman engineers carried water into cities through stone channels called aqueducts. The water flowed the whole way downhill, so the channel needed only a very gentle slope.',
    scholarBody:
      'Roman aqueducts carried water across valleys on arches, following a slope so gentle that the channel dropped only about a metre every kilometre. Engineers checked the gradient with a levelling tool called a chorobates, and covered stretches ran underground to keep water cool and clean. Some aqueducts still feed fountains in modern cities such as Rome and Segovia.',
    facts: [
      'Some aqueducts ran more than 100 km.',
      'Arches let them cross valleys without thick walls.',
      'A few still carry water today.',
    ],
  },
];

const FAVORITES_KEY = 'wonderbook.favorites.v1';

const ARTICLE_IDS = new Set(STARTER_ARTICLES.map((article) => article.id));

/** Reads saved story ids, dropping anything the current pack no longer ships. */
export function loadFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    return parsed.filter((id): id is string => {
      if (typeof id !== 'string' || !ARTICLE_IDS.has(id) || seen.has(id)) {
        return false;
      }
      seen.add(id);
      return true;
    });
  } catch {
    return [];
  }
}

export function saveFavorites(ids: string[]): void {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

export type ShelfFilter = {
  query: string;
  category: ExploreCategory | 'all';
  favoritesOnly: boolean;
  favorites: string[];
};

/** Case-insensitive search across both reading tiers, hook and quick facts. */
export function filterArticles({
  query,
  category,
  favoritesOnly,
  favorites,
}: ShelfFilter): ExploreArticle[] {
  const needle = query.trim().toLowerCase();

  return STARTER_ARTICLES.filter((article) => {
    if (category !== 'all' && article.category !== category) return false;
    if (favoritesOnly && !favorites.includes(article.id)) return false;
    if (!needle) return true;

    return [
      article.title,
      article.hook,
      article.body,
      article.scholarBody,
      ...article.facts,
    ]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });
}

export function countByCategory(category: ExploreCategory): number {
  return STARTER_ARTICLES.filter((article) => article.category === category)
    .length;
}

/** The story text for the grown-up's global reading level. */
export function readerBody(
  article: ExploreArticle,
  level: ReadingLevel,
): string {
  return level === 'scholar' ? article.scholarBody : article.body;
}

/** Reader text sizes measured in root ems; index 1 matches the app baseline. */
export const READER_FONT_SCALES = [0.9, 1, 1.15, 1.3] as const;

export const READER_SCALE_DEFAULT = 1;

/**
 * The kid's local reader text size. The reading level is no longer stored per
 * story: it always comes from the grown-up's global preference, so the reader
 * has no Explorer / Scholar switch to take up vertical space.
 */
export type ReaderSettings = {
  scaleIndex: number;
};

const READER_KEY = 'wonderbook.reader.v1';

/**
 * Loads the kid's text size. Saves written before T-UX1 also carried `level`
 * and `baseLevel`; those extra fields are ignored instead of wiping the size.
 */
export function loadReaderSettings(): ReaderSettings {
  const fallback: ReaderSettings = { scaleIndex: READER_SCALE_DEFAULT };

  try {
    const raw = window.localStorage.getItem(READER_KEY);
    if (!raw) return fallback;

    const parsed = JSON.parse(raw) as Partial<ReaderSettings> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const scaleIndex =
      typeof parsed.scaleIndex === 'number' &&
      Number.isInteger(parsed.scaleIndex) &&
      parsed.scaleIndex >= 0 &&
      parsed.scaleIndex < READER_FONT_SCALES.length
        ? parsed.scaleIndex
        : READER_SCALE_DEFAULT;

    return { scaleIndex };
  } catch {
    return fallback;
  }
}

export function saveReaderSettings(settings: ReaderSettings): void {
  try {
    window.localStorage.setItem(READER_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}
