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

export const EXPLORE_CATEGORIES = ['animals', 'space', 'history'] as const;

export type ExploreCategory = (typeof EXPLORE_CATEGORIES)[number];

export type ExploreArticle = {
  id: string;
  category: ExploreCategory;
  title: string;
  hook: string;
  body: string;
  facts: string[];
};

export const STARTER_ARTICLES: ExploreArticle[] = [
  {
    id: 'blue-whale',
    category: 'animals',
    title: 'Blue Whale',
    hook: 'The biggest animal that has ever lived.',
    body: 'A blue whale is longer than three school buses parked end to end. It eats tiny shrimp-like animals called krill — thousands of them every single day.',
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
    body: 'In the coldest Antarctic winter, father penguins balance a single egg on their feet under a warm fold of skin. They stand like that for about two months without eating.',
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
    body: 'Axolotls live in the canals of one lake in Mexico. If one loses a leg, or even part of its heart, it slowly grows a new one.',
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
    body: 'A cheetah can go from standing still to highway speed in about three seconds. It can only hold that pace for a short sprint.',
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
    body: 'Saturn’s rings are made of countless pieces of ice and rock. Some are as small as grains of sand, and others are as big as a house.',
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
    body: 'The Moon has no wind and almost no air, so nothing blows footprints away. Marks left by Apollo astronauts may last for millions of years.',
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
    body: 'Mars is home to Olympus Mons, the tallest volcano we know of. It rises about 22 kilometres above the land around it — nearly three times the height of Mount Everest.',
    facts: [
      'It is about as wide as the country of Italy.',
      'Its slopes are so gentle you could walk up them.',
      'Mars has no drifting plates, so lava kept piling up.',
    ],
  },
  {
    id: 'honeybee-dance',
    category: 'space',
    title: 'The Honeybee Dance',
    hook: 'Bees give directions by dancing.',
    body: 'A honeybee that finds flowers flies home and dances in a figure of eight. The angle of the dance points toward the flowers, and the wiggling shows how far away they are.',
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
    body: 'The Great Wall is not one wall but many, built over more than 2,000 years. Together the walls stretch more than 20,000 kilometres.',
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
    body: 'The Great Pyramid was built about 4,500 years ago from more than two million stone blocks. For almost 4,000 years it was the tallest building in the world.',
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
    body: 'In Jordan, the city of Petra was cut straight into sandstone cliffs by the Nabataean people. Traders once carried spices and incense through its narrow entrance.',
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
    body: 'Roman engineers carried water into cities through stone channels called aqueducts. The water flowed the whole way downhill, so the channel needed only a very gentle slope.',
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

/** Case-insensitive search across title, hook, body and quick facts. */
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

    return [article.title, article.hook, article.body, ...article.facts]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });
}

export function countByCategory(category: ExploreCategory): number {
  return STARTER_ARTICLES.filter((article) => article.category === category)
    .length;
}
