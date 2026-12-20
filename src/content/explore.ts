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
import { recordTodayStar, recordTodayStory } from '../storage/readingLog';

export const EXPLORE_CATEGORIES = ['animals', 'space', 'history'] as const;

export type ExploreCategory = (typeof EXPLORE_CATEGORIES)[number];

/** Content tier from `content/manifest.json` (cold-start picks use `iconic`). */
export type ExploreTier = 'iconic' | 'weird' | 'mystery';

/**
 * One "Word to know" entry: a science or history word used in the story plus a
 * kid-simple meaning (CONTENT_RULES.md `word_to_know`, Grade 3 to 5).
 */
export type GlossaryEntry = {
  word: string;
  meaning: string;
};

/**
 * One Quick Quiz question (T6a). Every Starter story ships three questions
 * answered only by the story the kid just read. `because` is a short gentle
 * line copied from the story so a wrong pick teaches without a buzzer.
 */
export type QuizQuestion = {
  prompt: string;
  choices: string[];
  /** Index of the correct choice in `choices`. */
  answer: number;
  /** Kid-simple "why" sentence quoted from the story. */
  because: string;
};

export type ExploreArticle = {
  id: string;
  category: ExploreCategory;
  title: string;
  hook: string;
  /**
   * Kid-simple home for the story's subject (`at_a_glance` habitat in the
   * content manifest). T9c-3 prefills the Field Notebook fact card with it;
   * packs that omit it still work and the kid just types the habitat.
   */
  habitat?: string;
  /** Explorer (6–8) text: short sentences, one idea at a time. */
  body: string;
  /** Scholar (9–12) text: longer sentences and richer vocabulary. */
  scholarBody: string;
  /**
   * Optional short section headings (`chunk_headings` in CONTENT_RULES.md).
   * When present, each heading sits above its paragraph in the story text.
   */
  chunk_headings?: string[];
  /**
   * Optional one-sentence size comparison (`size_it_up` in CONTENT_RULES.md),
   * shown as the first row of Quick facts.
   */
  size_it_up?: string;
  /**
   * Optional surprising true fact (`weird_but_true` in CONTENT_RULES.md).
   * The reader shows it as a `Weird but true!` card right after Quick facts;
   * stories without one show no card.
   */
  weird_but_true?: string;
  facts: string[];
  /**
   * Mini-glossary shown near the end of the reader. Starter stories ship one
   * or two entries; a generated pack may omit it, and the reader then shows no
   * glossary card at all.
   */
  glossary?: GlossaryEntry[];
  /**
   * Optional 1 to 2 sentence open question scientists or historians still
   * have not solved (`mystery` in CONTENT_RULES.md). The reader shows a
   * `Still a mystery!` card after Word to know and before Quick quiz when a
   * story ships it; bundled stories without one show no card.
   */
  mystery?: string;
  /** Optional Quick Quiz shown at the end of the story (T6a). */
  quiz?: QuizQuestion[];
  /**
   * Optional Scholar quiz (T-SCHOLAR1b): the same three questions with one
   * harder why or how question swapped in place of a recall question.
   * Falls back to `quiz` when a pack only ships one tier.
   */
  scholarQuiz?: QuizQuestion[];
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
  /**
   * Optional CSS `object-position` focus point (for example `65% 60%`) so a
   * cropped photo keeps its subject in frame in cards and the reader banner.
   */
  photoFocus?: string;
  /**
   * Optional next-read ids for the "Keep exploring" cards at the end of the
   * reader. Unknown ids are skipped and any empty slot fills from the shelf,
   * so a story always offers two real next reads.
   */
  related?: string[];
  /** Content tier from the manifest; cold-start Trail picks show `iconic`. */
  tier?: ExploreTier;
  /** Short topic tags shared with the manifest for the Wonder Trail engine. */
  tags?: string[];
};

/**
 * Local photo path for a story. Bundled with the app, so the radio can stay
 * off; every plate is a real CC0 / PD / CC BY / CC BY-SA photograph listed in
 * `public/media/articles/attribution.json`.
 */
export function articlePhotoSrc(article: ExploreArticle): string {
  return storyPhotoSrc(articlePhotoFile(article));
}

/** Photo file name for a story, saved on a card so its photo can be shown. */
export function articlePhotoFile(article: ExploreArticle): string {
  return article.photo ?? `${article.id}.webp`;
}

/** Local photo path for a bundled story photo file name. */
export function storyPhotoSrc(file: string): string {
  return `${assetBase()}media/articles/${file}`;
}

/** Vite serves assets from a base URL; tests importing content run without it. */
function assetBase(): string {
  return import.meta.env?.BASE_URL ?? '/';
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

const STARTER_ARTICLES_BASE: ExploreArticle[] = [
  {
    id: 'blue-whale',
    category: 'animals',
    title: 'Blue Whale',
    hook: 'The biggest animal that has ever lived.',
    habitat: 'Open ocean',
    photoAlt:
      'A blue whale swimming near the ocean surface',
    photoFocus: '65% 60%',
    body: 'A blue whale is longer than three school buses parked end to end. It eats tiny shrimp-like animals called krill. It can eat thousands of them every day.',
    scholarBody:
      'The blue whale is the largest animal known to have existed, stretching beyond 30 meters and weighing as much as twenty elephants. Instead of teeth it uses plates of baleen to sieve krill from seawater, swallowing several tons in a single summer day. Its low, rumbling song can travel across entire oceans, farther than the call of any other animal.',
    facts: [
      'Its heart is about the size of a small car.',
      'Its deep call can travel for hundreds of kilometers underwater.',
      'A newborn calf gains about 90 kg every day on its mother’s milk.',
    ],
    glossary: [
      {
        word: 'Krill',
        meaning:
          'Krill are tiny shrimp-like animals that swim in huge groups in the ocean.',
      },
      {
        word: 'Baleen',
        meaning:
          'Baleen are brushy plates in a whale mouth that strain food out of the water.',
      },
    ],
  },
  {
    id: 'emperor-penguin',
    category: 'animals',
    title: 'Emperor Penguin',
    hook: 'A dad keeps the egg warm on his feet.',
    habitat: 'Antarctic ice',
    photoAlt:
      'Two adult emperor penguins and a fluffy gray chick standing on snow',
    body: 'In the coldest Antarctic winter, father penguins balance a single egg on their feet under a warm fold of skin. They stand like that for about two months without eating.',
    scholarBody:
      'Emperor penguins breed during the Antarctic winter, when temperatures plunge below −50 °C and blizzards scour the ice. Males balance the egg on their feet beneath a brood pouch for roughly 65 days, huddling in rotating groups so each bird takes a turn on the freezing outside edge. Both parents feed the chick until it grows a waterproof coat and can hunt for itself.',
    facts: [
      'They can dive deeper than 500 meters.',
      'Mothers cross far across the ice to bring back food.',
      'Penguin huddles take turns standing on the windy side.',
    ],
    glossary: [
      {
        word: 'Brood pouch',
        meaning:
          'A brood pouch is a warm fold of skin on a penguin belly where an egg rests.',
      },
      {
        word: 'Huddle',
        meaning:
          'A huddle is a tight group that shares body heat in cold wind.',
      },
    ],
  },
  {
    id: 'axolotl',
    category: 'animals',
    title: 'Axolotl',
    hook: 'A salamander that grows back its legs.',
    habitat: 'Mexican canals',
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
    glossary: [
      {
        word: 'Gills',
        meaning:
          'Gills are soft, feathery parts that help an animal take in air from the water.',
      },
      {
        word: 'Metamorphose',
        meaning:
          'To metamorphose means to change body shape as an animal grows up.',
      },
    ],
  },
  {
    id: 'cheetah',
    category: 'animals',
    title: 'Cheetah',
    hook: 'The fastest runner on land.',
    habitat: 'African grasslands',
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
    glossary: [
      {
        word: 'Sprint',
        meaning: 'A sprint is a short, very fast run.',
      },
      {
        word: 'Rudder',
        meaning:
          'A rudder is a part that steers, like a cheetah tail while it runs.',
      },
    ],
  },
  {
    id: 'saturn-rings',
    category: 'space',
    title: 'Saturn’s Rings',
    hook: 'A planet wearing a hat of ice.',
    habitat: 'Space around Saturn',
    photoAlt:
      'Saturn seen from space with thin bright rings around the planet',
    body: 'Saturn’s rings are made of countless pieces of ice and rock. Some are as small as grains of sand, and others are as big as a house.',
    scholarBody:
      'Saturn’s rings are made of billions of ice fragments, from dust grains to boulders the size of a bus, all orbiting in thin bands shaped by gravity. The Cassini spacecraft found that the planet’s north pole hosts a six-sided jet stream wider than Earth. Ring particles may be the remains of shattered moons, endlessly colliding and clustering again.',
    facts: [
      'The rings stretch about 280,000 km wide.',
      'They are often only about 10 meters thick.',
      'Saturn is so light that it would float in water.',
    ],
    glossary: [
      {
        word: 'Orbit',
        meaning:
          'To orbit means to travel in a circle around something, like a moon around a planet.',
      },
      {
        word: 'Gravity',
        meaning:
          'Gravity is a force that pulls things toward each other.',
      },
    ],
  },
  {
    id: 'moon-footprints',
    category: 'space',
    title: 'Footprints on the Moon',
    hook: 'Prints that stay for millions of years.',
    habitat: 'The Moon',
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
    glossary: [
      {
        word: 'Atmosphere',
        meaning:
          'An atmosphere is the blanket of air around a planet or moon.',
      },
      {
        word: 'Micrometeorite',
        meaning:
          'A micrometeorite is a tiny speck of space rock that hits a surface very fast.',
      },
    ],
  },
  {
    id: 'olympus-mons',
    category: 'space',
    title: 'The Tallest Volcano',
    hook: 'A mountain so wide you cannot see its edge.',
    habitat: 'Mars',
    photoAlt:
      'Olympus Mons, a huge flat volcano on Mars seen from space',
    body: 'Mars is home to Olympus Mons, the tallest volcano we know of. It rises about 22 kilometers above the land around it. That is nearly three times the height of Mount Everest.',
    scholarBody:
      'Olympus Mons rises about 22 kilometers above the surrounding plains and spreads roughly 600 kilometers across, making it the largest volcano in the Solar System. Mars lacks the drifting tectonic plates that constantly rebuild Earth’s volcanoes, so lava kept piling up in the same spot for billions of years. A vast cliff rings its base, and its summit caldera holds several overlapping craters.',
    facts: [
      'It is about as wide as the country of Italy.',
      'Its slopes are so gentle you could walk up them.',
      'Mars has no drifting plates, so lava kept piling up.',
    ],
    glossary: [
      {
        word: 'Caldera',
        meaning:
          'A caldera is a large bowl-shaped pit at the top of a volcano.',
      },
      {
        word: 'Tectonic plates',
        meaning:
          'Tectonic plates are huge moving slabs of rock that make up a planet outer shell.',
      },
    ],
  },
  {
    id: 'honeybee-dance',
    category: 'animals',
    title: 'The Honeybee Dance',
    hook: 'Bees give directions by dancing.',
    habitat: 'Bee hives and gardens',
    photoAlt:
      'A honeybee resting on a yellow flower',
    body: 'A honeybee that finds flowers flies home and dances in a figure of eight. The angle of the dance points toward the flowers, and the wiggling shows how far away they are.',
    scholarBody:
      'Honeybees share directions through a “waggle dance” performed in total darkness on the comb. The angle of the dance measured from vertical reveals the direction of flowers compared with the Sun, while the length of the waggling shows how far away they are. Studies have shown that bees can learn to recognize human faces and even count small numbers of landmarks.',
    facts: [
      'The dance happens in the dark inside the hive.',
      'Bees can recognize human faces.',
      'One bee visits about 100 flowers on a single trip.',
    ],
    glossary: [
      {
        word: 'Waggle dance',
        meaning:
          'A waggle dance is a figure of eight bee dance that shows the way to flowers.',
      },
      {
        word: 'Comb',
        meaning:
          'A comb is the grid of wax cells inside a hive where bees store honey.',
      },
    ],
  },
  {
    id: 'great-wall',
    category: 'history',
    title: 'The Great Wall of China',
    hook: 'Walls longer than a trip around the Earth.',
    habitat: 'Hills of northern China',
    photoAlt:
      'The Great Wall of China winding over green mountain ridges',
    body: 'The Great Wall is not one wall but many, built over more than 2,000 years. Together the walls stretch more than 20,000 kilometers.',
    scholarBody:
      'The Great Wall is a network of walls, trenches and watchtowers built by many dynasties across more than 2,000 years. Soldiers signalled danger with smoke by day and fire by night, passing warnings faster than any rider could travel. Sticky rice was mixed into some Ming-era mortar, helping those walls survive centuries of wind and rain.',
    facts: [
      'Watchtowers sent smoke signals to each other.',
      'Sticky rice was mixed into some of the mortar.',
      'Some walls are now repaired; others are crumbling away.',
    ],
    glossary: [
      {
        word: 'Dynasties',
        meaning:
          'Dynasties are families that ruled China one after another over many years.',
      },
      {
        word: 'Mortar',
        meaning:
          'Mortar is a paste that holds bricks or stones together as it dries.',
      },
    ],
  },
  {
    id: 'pyramids-of-giza',
    category: 'history',
    title: 'The Pyramids of Giza',
    hook: 'Stone buildings older than any other wonder.',
    habitat: 'Egyptian desert',
    photoAlt:
      'The Great Pyramid of Giza rising above the desert sand',
    body: 'The Great Pyramid was built about 4,500 years ago from more than two million stone blocks. For almost 4,000 years it was the tallest building in the world.',
    scholarBody:
      'The Great Pyramid of Giza was built around 4,500 years ago as a tomb for the pharaoh Khufu, using more than two million limestone blocks. Its sides line up almost perfectly with the compass points, and its immense weight rests on a carefully leveled base. Builders dragged stone on sledges along ramps, sometimes wetting the sand ahead to reduce friction.',
    facts: [
      'It was built as a tomb for a king named Khufu.',
      'Its sides line up almost perfectly with north.',
      'Builders used ramps, sledges and river boats.',
    ],
    glossary: [
      {
        word: 'Pharaoh',
        meaning: 'A pharaoh was the king of ancient Egypt.',
      },
      {
        word: 'Limestone',
        meaning:
          'Limestone is a pale rock that builders cut into large blocks.',
      },
    ],
  },
  {
    id: 'petra',
    category: 'history',
    title: 'The Rose-Red City',
    hook: 'A city carved into pink cliffs.',
    habitat: 'Desert cliffs of Jordan',
    photoAlt:
      'The carved pink rock front of the Treasury building in Petra',
    body: 'In Jordan, the city of Petra was cut straight into sandstone cliffs by the Nabataean people. Traders once carried spices and incense through its narrow entrance.',
    scholarBody:
      'Petra was the capital of the Nabataean kingdom, a trading power that grew wealthy from spices, incense and frankincense. Its builders carved monuments directly into the sandstone cliffs, creating tall facades that look like buildings but are solid rock behind. A network of channels and cisterns captured sudden flash floods, keeping a desert city supplied with water all year round.',
    facts: [
      'The entrance is a gorge only a few meters wide.',
      'Its buildings have stood for more than 2,000 years.',
      'Water channels kept the desert city supplied.',
    ],
    glossary: [
      {
        word: 'Sandstone',
        meaning:
          'Sandstone is a rock made of packed sand that people can carve into cliffs.',
      },
      {
        word: 'Cistern',
        meaning:
          'A cistern is a tank or pool built to hold rainwater.',
      },
    ],
  },
  {
    id: 'roman-aqueducts',
    category: 'history',
    title: 'Roman Water Bridges',
    hook: 'Water that ran downhill for a hundred kilometers.',
    habitat: 'Roman cities and farms',
    photoAlt:
      'The Pont du Gard, a tall Roman aqueduct with rows of stone arches',
    body: 'Roman engineers carried water into cities through stone channels called aqueducts. The water flowed the whole way downhill, so the channel needed only a very gentle slope.',
    scholarBody:
      'Roman aqueducts carried water across valleys on arches, following a slope so gentle that the channel dropped only about a meter every kilometer. Engineers checked the gradient with a leveling tool called a chorobates, and covered stretches ran underground to keep water cool and clean. Some aqueducts still feed fountains in modern cities such as Rome and Segovia.',
    facts: [
      'Some aqueducts ran more than 100 km.',
      'Arches let them cross valleys without thick walls.',
      'A few still carry water today.',
    ],
    glossary: [
      {
        word: 'Aqueduct',
        meaning:
          'An aqueduct is a stone channel or bridge that carries water to a city.',
      },
      {
        word: 'Gradient',
        meaning:
          'A gradient is the amount a surface slopes or drops over a distance.',
      },
    ],
  },
];

/**
 * Three Quick Quiz questions for every Starter story (T6a). Each answer comes
 * from the story the kid just read, and `because` is an exact sentence from
 * the story text or quick facts. Answers use the child-friendly 3-choice form;
 * the reader shuffles them on Try again so retries stay fresh.
 */
const STARTER_QUIZZES: Record<string, QuizQuestion[]> = {
  'blue-whale': [
    {
      prompt: 'What does a blue whale eat?',
      choices: ['Krill', 'Seaweed', 'Small fish'],
      answer: 0,
      because: 'It eats tiny shrimp-like animals called krill.',
    },
    {
      prompt: 'What does a blue whale use instead of teeth?',
      choices: ['Long tusks', 'Plates of baleen', 'A sticky tongue'],
      answer: 1,
      because:
        'Instead of teeth it uses plates of baleen to sieve krill from seawater, swallowing several tons in a single summer day.',
    },
    {
      prompt: 'How big is a blue whale\'s heart?',
      choices: [
        'About the size of a marble',
        'About the size of a house',
        'About the size of a small car',
      ],
      answer: 2,
      because: 'Its heart is about the size of a small car.',
    },
  ],
  'emperor-penguin': [
    {
      prompt: 'Which penguin keeps the egg warm on its feet?',
      choices: ['Mother penguins', 'Father penguins', 'The chick'],
      answer: 1,
      because:
        'In the coldest Antarctic winter, father penguins balance a single egg on their feet under a warm fold of skin.',
    },
    {
      prompt:
        'For about how long does a father penguin hold the egg without eating?',
      choices: ['About two days', 'About two months', 'About two years'],
      answer: 1,
      because: 'They stand like that for about two months without eating.',
    },
    {
      prompt: 'How deep can emperor penguins dive?',
      choices: [
        'Deeper than 500 meters',
        'Deeper than 50 meters',
        'Deeper than 5 meters',
      ],
      answer: 0,
      because: 'They can dive deeper than 500 meters.',
    },
  ],
  axolotl: [
    {
      prompt: 'What can an axolotl grow back?',
      choices: [
        'Only its tail',
        'Nothing at all',
        'A lost leg or part of its heart',
      ],
      answer: 2,
      because:
        'If one loses a leg, or even part of its heart, it slowly grows a new one.',
    },
    {
      prompt: 'Where do wild axolotls live?',
      choices: [
        'In canals of one lake in Mexico',
        'In rivers in Canada',
        'In deserts of Africa',
      ],
      answer: 0,
      because: 'Axolotls live in the canals of one lake in Mexico.',
    },
    {
      prompt: 'What stays outside an axolotl\'s body for life?',
      choices: ['Hard scales', 'Feathery gills', 'Long whiskers'],
      answer: 1,
      because:
        'Axolotls never fully metamorphose, so adults keep feathery external gills and a finned tail for their whole lives.',
    },
  ],
  cheetah: [
    {
      prompt: 'How fast can a cheetah run?',
      choices: ['Around 20 km/h', 'Around 100 km/h', 'Around 300 km/h'],
      answer: 1,
      because: 'Its top speed is around 100 km/h.',
    },
    {
      prompt: 'What sound does a cheetah make instead of roaring?',
      choices: [
        'It purrs and chirps',
        'It barks like a dog',
        'It howls at the moon',
      ],
      answer: 0,
      because:
        'Unlike other big cats they cannot roar; they purr and chirp instead.',
    },
    {
      prompt: 'What are the black lines under a cheetah\'s eyes for?',
      choices: [
        'They help it smell',
        'They keep it cool',
        'They cut the glare of the sun',
      ],
      answer: 2,
      because: 'Black “tear lines” help cut the glare of the sun.',
    },
  ],
  'saturn-rings': [
    {
      prompt: 'What are Saturn\'s rings made of?',
      choices: ['Clouds and gas', 'Ice and rock', 'Dry sand only'],
      answer: 1,
      because: 'Saturn’s rings are made of countless pieces of ice and rock.',
    },
    {
      prompt: 'What shape is the jet stream at Saturn\'s north pole?',
      choices: ['Six-sided', 'Triangle', 'Perfect circle'],
      answer: 0,
      because:
        'The Cassini spacecraft found that the planet’s north pole hosts a six-sided jet stream wider than Earth.',
    },
    {
      prompt: 'What would Saturn do if you put it in water?',
      choices: ['Float', 'Sink fast', 'Melt'],
      answer: 0,
      because: 'Saturn is so light that it would float in water.',
    },
  ],
  'moon-footprints': [
    {
      prompt: 'Why do footprints stay on the Moon?',
      choices: [
        'There is always rain',
        'There is no wind or rain',
        'The dust is frozen solid',
      ],
      answer: 1,
      because:
        'The Moon has almost no atmosphere, so there is no wind or rain to smooth its dusty surface.',
    },
    {
      prompt: 'How many people have walked on the Moon?',
      choices: ['Twelve', 'Two', 'One hundred'],
      answer: 0,
      because: 'Twelve people have walked on the Moon.',
    },
    {
      prompt: 'What did astronauts say Moon dust smells like?',
      choices: ['Fresh bread', 'Garden flowers', 'Spent fireworks'],
      answer: 2,
      because: 'Astronauts said Moon dust smells like spent fireworks.',
    },
  ],
  'olympus-mons': [
    {
      prompt: 'On which planet is Olympus Mons?',
      choices: ['Mars', 'Earth', 'Venus'],
      answer: 0,
      because: 'Mars is home to Olympus Mons, the tallest volcano we know of.',
    },
    {
      prompt: 'How tall is Olympus Mons?',
      choices: [
        'About 2 kilometers',
        'About 22 kilometers',
        'About 220 kilometers',
      ],
      answer: 1,
      because: 'It rises about 22 kilometers above the land around it.',
    },
    {
      prompt: 'Why did lava keep piling up in one spot on Mars?',
      choices: [
        'Mars has no drifting plates',
        'Mars has no gravity',
        'Mars is always cold',
      ],
      answer: 0,
      because: 'Mars has no drifting plates, so lava kept piling up.',
    },
  ],
  'honeybee-dance': [
    {
      prompt: 'What shape does a honeybee dance?',
      choices: ['A straight line', 'A big circle', 'A figure of eight'],
      answer: 2,
      because:
        'A honeybee that finds flowers flies home and dances in a figure of eight.',
    },
    {
      prompt: 'What does the wiggling in the dance show?',
      choices: [
        'How far away the flowers are',
        'What color the flowers are',
        'How many bees can come',
      ],
      answer: 0,
      because:
        'The angle of the dance points toward the flowers, and the wiggling shows how far away they are.',
    },
    {
      prompt: 'Where does the waggle dance happen?',
      choices: [
        'In bright sunlight outside',
        'In the dark on the comb',
        'On top of a flower',
      ],
      answer: 1,
      because:
        'Honeybees share directions through a “waggle dance” performed in total darkness on the comb.',
    },
  ],
  'great-wall': [
    {
      prompt: 'How long did it take to build the Great Wall?',
      choices: ['More than 2,000 years', 'About 20 years', 'About 200 days'],
      answer: 0,
      because:
        'The Great Wall is not one wall but many, built over more than 2,000 years.',
    },
    {
      prompt: 'What did soldiers send from watchtowers?',
      choices: [
        'Bells and horns',
        'Painted signs',
        'Smoke by day and fire by night',
      ],
      answer: 2,
      because:
        'Soldiers signalled danger with smoke by day and fire by night, passing warnings faster than any rider could travel.',
    },
    {
      prompt: 'What unusual thing was mixed into some mortar?',
      choices: ['Sticky rice', 'Honey', 'Sea salt'],
      answer: 0,
      because:
        'Sticky rice was mixed into some Ming-era mortar, helping those walls survive centuries of wind and rain.',
    },
  ],
  'pyramids-of-giza': [
    {
      prompt: 'Who was the Great Pyramid built for?',
      choices: ['Queen Cleopatra', 'Pharaoh Khufu', 'A Roman emperor'],
      answer: 1,
      because:
        'The Great Pyramid of Giza was built around 4,500 years ago as a tomb for the pharaoh Khufu, using more than two million limestone blocks.',
    },
    {
      prompt: 'About how many stone blocks hold up the Great Pyramid?',
      choices: [
        'More than two million',
        'About two hundred',
        'About five thousand',
      ],
      answer: 0,
      because:
        'The Great Pyramid was built about 4,500 years ago from more than two million stone blocks.',
    },
    {
      prompt: 'What did builders use to drag the heavy stones?',
      choices: ['Carts with wheels', 'Boats with sails', 'Sledges along ramps'],
      answer: 2,
      because:
        'Builders dragged stone on sledges along ramps, sometimes wetting the sand ahead to reduce friction.',
    },
  ],
  petra: [
    {
      prompt: 'Where is Petra?',
      choices: ['Jordan', 'Egypt', 'Greece'],
      answer: 0,
      because:
        'In Jordan, the city of Petra was cut straight into sandstone cliffs by the Nabataean people.',
    },
    {
      prompt: 'What was Petra carved into?',
      choices: ['A snowy mountain', 'Sandstone cliffs', 'A thick forest'],
      answer: 1,
      because:
        'Its builders carved monuments directly into the sandstone cliffs, creating tall facades that look like buildings but are solid rock behind.',
    },
    {
      prompt: 'What did the water channels and cisterns do for Petra?',
      choices: [
        'Made the buildings taller',
        'Carried spices to the sea',
        'Kept a desert city supplied with water',
      ],
      answer: 2,
      because:
        'A network of channels and cisterns captured sudden flash floods, keeping a desert city supplied with water all year round.',
    },
  ],
  'roman-aqueducts': [
    {
      prompt: 'How did water move through a Roman aqueduct?',
      choices: [
        'It was pumped uphill',
        'It flowed downhill',
        'It was carried in buckets',
      ],
      answer: 1,
      because:
        'The water flowed the whole way downhill, so the channel needed only a very gentle slope.',
    },
    {
      prompt: 'What tool did engineers use to check the slope?',
      choices: ['A chorobates', 'A compass', 'A sundial'],
      answer: 0,
      because:
        'Engineers checked the gradient with a leveling tool called a chorobates, and covered stretches ran underground to keep water cool and clean.',
    },
    {
      prompt: 'About how much did the channel drop every kilometer?',
      choices: ['About 100 meters', 'Not at all', 'About a meter'],
      answer: 2,
      because:
        'Roman aqueducts carried water across valleys on arches, following a slope so gentle that the channel dropped only about a meter every kilometer.',
    },
  ],
};

/**
 * One harder why or how question per Starter story (T-SCHOLAR1b). `index`
 * points at the recall question it replaces in Scholar mode; the other two
 * questions stay the same. Every `because` is still an exact sentence from
 * the story text or quick facts.
 */
type ScholarQuizSwap = { index: number; question: QuizQuestion };

const STARTER_SCHOLAR_SWAPS: Record<string, ScholarQuizSwap> = {
  'blue-whale': {
    index: 0,
    question: {
      prompt: 'How does a blue whale get food from the sea?',
      choices: [
        'It uses baleen plates to sieve krill',
        'It chews fish with sharp teeth',
        'It catches krill with its tail',
      ],
      answer: 0,
      because:
        'Instead of teeth it uses plates of baleen to sieve krill from seawater, swallowing several tons in a single summer day.',
    },
  },
  'emperor-penguin': {
    index: 0,
    question: {
      prompt:
        'Why do emperor penguins take turns standing on the outside edge?',
      choices: [
        'So every bird shares the coldest spot',
        'So they can hide from seals',
        'So chicks can learn to swim',
      ],
      answer: 0,
      because:
        'huddling in rotating groups so each bird takes a turn on the freezing outside edge.',
    },
  },
  axolotl: {
    index: 0,
    question: {
      prompt: 'Why do scientists study axolotls so closely?',
      choices: [
        'They can regrow limbs and heart muscle',
        'They live in every ocean',
        'They can fly between lakes',
      ],
      answer: 0,
      because:
        'Their ability to regrow limbs, spinal cord tissue and even heart muscle makes them a focus for medical research.',
    },
  },
  cheetah: {
    index: 0,
    question: {
      prompt: 'How does a cheetah steer while it sprints?',
      choices: [
        'Its long tail works like a steering wheel',
        'Its spots keep it straight',
        'Its claws grip the sand',
      ],
      answer: 0,
      because: 'Its long tail works like a steering wheel.',
    },
  },
  'saturn-rings': {
    index: 0,
    question: {
      prompt: 'Why do Saturn’s rings stay in thin bands?',
      choices: [
        'Gravity shapes them as they orbit',
        'Wind blows them flat',
        'Ice melts and refreezes',
      ],
      answer: 0,
      because:
        'Saturn’s rings are made of billions of ice fragments, from dust grains to boulders the size of a bus, all orbiting in thin bands shaped by gravity.',
    },
  },
  'moon-footprints': {
    index: 1,
    question: {
      prompt: 'Why do boot prints on the Moon stay sharp for so long?',
      choices: [
        'The Moon has no wind or rain to smooth them',
        'The dust freezes hard at night',
        'Astronauts painted them again',
      ],
      answer: 0,
      because:
        'The Moon has almost no atmosphere, so there is no wind or rain to smooth its dusty surface.',
    },
  },
  'olympus-mons': {
    index: 1,
    question: {
      prompt:
        'Why is Olympus Mons so much bigger than volcanoes on Earth?',
      choices: [
        'Mars has no drifting plates, so lava piled up in one spot',
        'Mars has stronger gravity',
        'Mars has more rain',
      ],
      answer: 0,
      because:
        'Mars lacks the drifting tectonic plates that constantly rebuild Earth’s volcanoes, so lava kept piling up in the same spot for billions of years.',
    },
  },
  'honeybee-dance': {
    index: 0,
    question: {
      prompt: 'How does a honeybee show the way to flowers in the dark?',
      choices: [
        'It dances at an angle from vertical',
        'It hums a loud song',
        'It taps the hive wall',
      ],
      answer: 0,
      because:
        'The angle of the dance measured from vertical reveals the direction of flowers compared with the Sun, while the length of the waggling shows how far away they are.',
    },
  },
  'great-wall': {
    index: 0,
    question: {
      prompt:
        'How did soldiers pass warnings faster than a rider could travel?',
      choices: [
        'They used smoke by day and fire by night',
        'They sent fast horses',
        'They rang bells in every tower',
      ],
      answer: 0,
      because:
        'Soldiers signalled danger with smoke by day and fire by night, passing warnings faster than any rider could travel.',
    },
  },
  'pyramids-of-giza': {
    index: 1,
    question: {
      prompt: 'How did builders make it easier to drag heavy stones?',
      choices: [
        'They dragged sledges along ramps and wet the sand',
        'They rolled stones on round logs',
        'They lifted stones with rope nets',
      ],
      answer: 0,
      because:
        'Builders dragged stone on sledges along ramps, sometimes wetting the sand ahead to reduce friction.',
    },
  },
  petra: {
    index: 0,
    question: {
      prompt: 'How did a desert city like Petra get water all year?',
      choices: [
        'Channels and cisterns caught flash floods',
        'Deep wells were dug in the cliffs',
        'Traders carried water in jars',
      ],
      answer: 0,
      because:
        'A network of channels and cisterns captured sudden flash floods, keeping a desert city supplied with water all year round.',
    },
  },
  'roman-aqueducts': {
    index: 0,
    question: {
      prompt: 'Why could Roman aqueducts use such a gentle slope?',
      choices: [
        'Water flowed downhill on its own the whole way',
        'Pumps pushed the water along',
        'Workers carried water up the hills',
      ],
      answer: 0,
      because:
        'The water flowed the whole way downhill, so the channel needed only a very gentle slope.',
    },
  },
};

/**
 * Manifest tier and topic tags for the bundled 12 Starter stories, copied
 * from `content/manifest.json` (T-RECO1). Kept beside the story seed so the
 * Wonder Trail engine can score local reads and hearts without network calls.
 */
const STARTER_META: Record<
  string,
  { tier: ExploreTier; tags: string[]; related: string[] }
> = {
  'blue-whale': {
    tier: 'iconic',
    tags: ['ocean', 'giants', 'animal-talk'],
    related: ['giant-squid', 'narwhal', 'megalodon'],
  },
  'emperor-penguin': {
    tier: 'iconic',
    tags: ['ice-and-cold', 'ocean', 'survivors'],
    related: ['blue-whale', 'narwhal', 'great-white-shark'],
  },
  cheetah: {
    tier: 'iconic',
    tags: ['speed', 'hunters', 'record-breakers'],
    related: ['great-white-shark', 'saber-toothed-cat', 'tyrannosaurus-rex'],
  },
  'honeybee-dance': {
    tier: 'iconic',
    tags: ['tiny-wonders', 'animal-talk', 'builders'],
    related: ['firefly-glow', 'jumping-spider', 'amber-fossils'],
  },
  'saturn-rings': {
    tier: 'iconic',
    tags: ['planets', 'ice-and-cold', 'record-breakers'],
    related: ['jupiter-red-spot', 'neptune-diamond-rain', 'voyager-1'],
  },
  'moon-footprints': {
    tier: 'iconic',
    tags: ['explorers', 'moon'],
    related: ['international-space-station', 'mars-rovers', 'wright-flyer'],
  },
  'olympus-mons': {
    tier: 'iconic',
    tags: ['volcanoes-and-mountains', 'planets', 'giants'],
    related: ['mars-rovers', 'pompeii', 'jupiter-red-spot'],
  },
  axolotl: {
    tier: 'weird',
    tags: ['super-powers', 'water-life'],
    related: ['tardigrade', 'platypus', 'mantis-shrimp'],
  },
  'great-wall': {
    tier: 'iconic',
    tags: ['builders', 'record-breakers', 'ancient-wonders'],
    related: ['terracotta-army', 'knights-and-castles', 'roman-aqueducts'],
  },
  'pyramids-of-giza': {
    tier: 'iconic',
    tags: ['builders', 'ancient-wonders', 'deep-mysteries'],
    related: ['ancient-egyptian-mummies', 'petra', 'stonehenge'],
  },
  petra: {
    tier: 'iconic',
    tags: ['builders', 'ancient-wonders', 'colors'],
    related: ['pyramids-of-giza', 'machu-picchu', 'ancient-olympics'],
  },
  'roman-aqueducts': {
    tier: 'iconic',
    tags: ['builders', 'water-life', 'ancient-wonders'],
    related: ['pompeii', 'great-wall', 'machu-picchu'],
  },
};

/** Bundled Starter stories with their Explorer and Scholar Quick Quizzes. */
export const STARTER_ARTICLES: ExploreArticle[] = STARTER_ARTICLES_BASE.map(
  (article) => {
    const quiz = STARTER_QUIZZES[article.id] ?? [];
    const swap = STARTER_SCHOLAR_SWAPS[article.id];
    const scholarQuiz = swap
      ? quiz.map((question, index) =>
          index === swap.index ? swap.question : question,
        )
      : quiz;
    const meta = STARTER_META[article.id];
    return {
      ...article,
      ...(meta
        ? { tier: meta.tier, tags: meta.tags, related: meta.related }
        : {}),
      quiz,
      scholarQuiz,
    };
  },
);

/** Pick the Explorer or Scholar quiz for the reader's current tier. */
export function quizForTier(
  article: ExploreArticle,
  tier: ReadingLevel,
): QuizQuestion[] {
  const base = article.quiz ?? [];
  if (tier === 'scholar' && article.scholarQuiz?.length) {
    return article.scholarQuiz;
  }
  return base;
}

/**
 * One bundled story in Today's Discovery rotation, with its own photo,
 * reading-level text and quick facts so the banner and overlay always match.
 */
export type DiscoveryPick = {
  id: string;
  title: string;
  hook: string;
  photoSrc: string;
  photoAlt: string;
  explorerBody: string;
  scholarBody: string;
  facts: string[];
};

/** Every bundled Discovery pick: all Starter stories. */
export const DISCOVERY_ROTATION: DiscoveryPick[] = STARTER_ARTICLES.map(
  (article) => ({
    id: article.id,
    title: article.title,
    hook: article.hook,
    photoSrc: articlePhotoSrc(article),
    photoAlt: articlePhotoAlt(article),
    explorerBody: article.body,
    scholarBody: article.scholarBody,
    facts: article.facts,
  }),
);

/**
 * Local calendar day number so the pick flips at the kid's local midnight
 * (not UTC midnight) and stays stable across cold starts on the same day.
 */
function localDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
}

/** Today's Discovery, deterministic for a local calendar date and offline. */
export function todaysDiscovery(date: Date = new Date()): DiscoveryPick {
  const count = DISCOVERY_ROTATION.length;
  const index = ((localDayNumber(date) % count) + count) % count;
  return DISCOVERY_ROTATION[index];
}

const FAVORITES_KEY = 'wonderbook.favorites.v1';

const ARTICLE_IDS = new Set(STARTER_ARTICLES.map((article) => article.id));

/** Every saved story id, including ones the current pack does not ship. */
function loadStoredFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    return parsed.filter((id): id is string => {
      if (typeof id !== 'string' || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  } catch {
    return [];
  }
}

/** Saved story ids that the current pack ships, for showing on screen. */
export function loadFavorites(): string[] {
  return loadStoredFavorites().filter((id) => ARTICLE_IDS.has(id));
}

/**
 * Saves the shown favorites. Ids from stories that are not loaded right now
 * (a pack not yet restored, a renamed seed) stay in storage untouched, so a
 * heart tap never wipes a kid's favorite for good.
 */
export function saveFavorites(ids: string[]): void {
  try {
    const hidden = loadStoredFavorites().filter((id) => !ARTICLE_IDS.has(id));
    const next = [...hidden, ...ids.filter((id) => !hidden.includes(id))];
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

const READ_KEY = 'wonderbook.read.v1';

/** Reads finished story ids, dropping anything the current pack no longer ships. */
export function loadReadIds(): string[] {
  try {
    const raw = window.localStorage.getItem(READ_KEY);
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

export function saveReadIds(ids: string[]): void {
  try {
    const before = new Set(loadReadIds());
    window.localStorage.setItem(READ_KEY, JSON.stringify(ids));
    for (const id of ids) {
      if (!before.has(id)) recordTodayStory(id);
    }
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

/**
 * Adds a finished story to the permanent read list. The list only grows, so
 * My Trophies and shelf progress never drop back to 1 after the last story.
 */
export function markStoryRead(readIds: string[], id: string): string[] {
  if (!ARTICLE_IDS.has(id) || readIds.includes(id)) return readIds;
  return [...readIds, id];
}

const SCHOLAR_READ_KEY = 'wonderbook.scholar.v1';

/** Story ids the kid read in Scholar mode, dropping unknown or duplicate ones. */
export function loadScholarReadIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SCHOLAR_READ_KEY);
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

export function saveScholarReadIds(ids: string[]): void {
  try {
    window.localStorage.setItem(SCHOLAR_READ_KEY, JSON.stringify(ids));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

/** Adds a Scholar-version read to the list. Like `read.v1`, it only grows. */
export function markScholarRead(ids: string[], id: string): string[] {
  if (!ARTICLE_IDS.has(id) || ids.includes(id)) return ids;
  return [...ids, id];
}

const SURPRISE_KEY = 'wonderbook.surprise.v1';

/** Reads the Surprise Me cycle ids, dropping unknown or duplicate entries. */
export function loadSurpriseIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SURPRISE_KEY);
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

export function saveSurpriseIds(ids: string[]): void {
  try {
    window.localStorage.setItem(SURPRISE_KEY, JSON.stringify(ids));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

const STARS_KEY = 'wonderbook.stars.v1';

type StarStore = {
  version: 1;
  stars: string[];
};

function cleanStarIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.filter((id): id is string => {
    if (typeof id !== 'string' || !id.trim() || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Every story star saved on this device, including pack ids not loaded now. */
export function loadStarIds(): string[] {
  try {
    const raw = window.localStorage.getItem(STARS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return cleanStarIds(parsed);
    if (parsed && typeof parsed === 'object') {
      return cleanStarIds((parsed as Partial<StarStore>).stars);
    }
    return [];
  } catch {
    return [];
  }
}

export function hasEarnedStar(id: string): boolean {
  return loadStarIds().includes(id);
}

/**
 * Saves a Quick Quiz star immediately. Call this on the third answer pick so
 * a freeze or Back press never loses the star; repeating it is harmless.
 */
export function earnStar(id: string): string[] {
  const current = loadStarIds();
  const next = current.includes(id) ? current : [...current, id];
  if (next !== current) {
    try {
      const store: StarStore = { version: 1, stars: next };
      window.localStorage.setItem(STARS_KEY, JSON.stringify(store));
      recordTodayStar(id);
    } catch {
      // Storage unavailable: keep this session usable, just don't persist.
    }
  }
  return next;
}

/**
 * Picks one unread Starter story for Surprise Me. When every story is read it
 * falls back to the whole shelf instead of ever leaving a kid with no button.
 */
export function pickUnreadArticle(
  readIds: string[],
  random: () => number = Math.random,
): ExploreArticle {
  return pickSurpriseStory(readIds, [], random).article;
}

/**
 * Picks a Surprise Me story and updates its own cycle list (kept in
 * `wonderbook.surprise.v1` so the permanent read list never resets). Unread
 * stories outside the cycle come first, then any story outside the cycle, and
 * a finished cycle starts fresh.
 */
export function pickSurpriseStory(
  readIds: string[],
  surpriseIds: string[],
  random: () => number = Math.random,
): { article: ExploreArticle; nextSurpriseIds: string[] } {
  const read = new Set(readIds);
  const cycle = new Set(surpriseIds);
  let pool = STARTER_ARTICLES.filter(
    (article) => !read.has(article.id) && !cycle.has(article.id),
  );
  let base = surpriseIds;
  if (pool.length === 0) {
    pool = STARTER_ARTICLES.filter((article) => !cycle.has(article.id));
  }
  if (pool.length === 0) {
    pool = STARTER_ARTICLES;
    base = [];
  }
  const raw = random();
  const safe = Number.isFinite(raw)
    ? Math.min(Math.max(raw, 0), 0.999999)
    : 0;
  const article = pool[Math.floor(safe * pool.length)];
  return { article, nextSurpriseIds: [...base, article.id] };
}

export type ShelfFilter = {
  query: string;
  category: ExploreCategory | 'all';
  favoritesOnly: boolean;
  favorites: string[];
  readingLevel: ReadingLevel;
};

/** Escapes regex metacharacters so a kid's typing can never break the match. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Shelf names a kid may type when they want every story on that shelf. */
const SHELF_ALIASES: Record<string, ExploreCategory> = {
  animal: 'animals',
  animals: 'animals',
  space: 'space',
  history: 'history',
};

/** Split a title or tag into simple lowercase words for gentle typo matching. */
function storySearchWords(article: ExploreArticle): string[] {
  return [article.title, ...(article.tags ?? [])]
    .flatMap((value) => value.toLowerCase().split(/[^a-z0-9]+/))
    .filter((word) => word.length >= 4);
}

/** True when two words are at most one letter apart (wrong, missing or extra). */
function withinOneEdit(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false;
  let leftIndex = 0;
  let rightIndex = 0;
  let edits = 0;

  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      leftIndex += 1;
      rightIndex += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (left.length > right.length) {
      leftIndex += 1;
    } else if (right.length > left.length) {
      rightIndex += 1;
    } else {
      leftIndex += 1;
      rightIndex += 1;
    }
  }

  if (leftIndex < left.length || rightIndex < right.length) edits += 1;
  return edits <= 1;
}

/**
 * Case-insensitive search that only matches the start of a word, so a short
 * query like `ant` never lands on `elephants` in the middle of a word. It reads
 * the story text for the grown-up's reading level plus the shared title, hook,
 * quick facts, tags and glossary, so the shelf matches what the kid can see.
 * Typed shelf names (for example `space` or `animals`) show the whole shelf,
 * and words of four or more letters also forgive one letter of fuzziness in a
 * story title or tag, so `wale` finds Blue Whale and `pengin` finds Penguin.
 */
export function filterArticles({
  query,
  category,
  favoritesOnly,
  favorites,
  readingLevel,
}: ShelfFilter): ExploreArticle[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return STARTER_ARTICLES.filter((article) => {
      if (category !== 'all' && article.category !== category) return false;
      if (favoritesOnly && !favorites.includes(article.id)) return false;
      return true;
    });
  }

  const shelfAlias = SHELF_ALIASES[needle];
  const wordStart = new RegExp(
    `(?:^|[^a-z0-9])${escapeRegExp(needle)}`,
    'i',
  );
  const allowFuzzy = needle.length >= 4;

  return STARTER_ARTICLES.filter((article) => {
    if (category !== 'all' && article.category !== category) return false;
    if (favoritesOnly && !favorites.includes(article.id)) return false;
    if (shelfAlias) return article.category === shelfAlias;

    const fields = [
      article.title,
      article.hook,
      readerBody(article, readingLevel),
      ...article.facts,
      ...(article.tags ?? []),
      ...(article.glossary ?? []).flatMap((entry) => [entry.word, entry.meaning]),
    ];
    if (fields.some((field) => wordStart.test(field))) return true;
    if (!allowFuzzy) return false;

    return storySearchWords(article).some((word) =>
      withinOneEdit(needle, word),
    );
  });
}

export function countByCategory(category: ExploreCategory): number {
  return STARTER_ARTICLES.filter((article) => article.category === category)
    .length;
}

/**
 * How many stories on one shelf the kid has already opened, read from
 * `wonderbook.read.v1`. The Explore shelf shows this as `2 of 6` so a kid can
 * see progress without opening My Trophies. Unknown ids are ignored.
 */
export function countReadByCategory(
  readIds: string[],
  category: ExploreCategory,
): number {
  const read = new Set(readIds);
  return STARTER_ARTICLES.filter(
    (article) => article.category === category && read.has(article.id),
  ).length;
}

/** How many "Keep exploring" next-read cards the reader shows. */
export const READER_RELATED_COUNT = 2;

/**
 * Two calm next-read cards for the end of a story. A pack can name ids in
 * `related`; any gap fills from the same subject first, then the rest of the
 * shelf. The order is stable for a story, so reopening it never shuffles the
 * cards, and the current story is never suggested back. T-FIX24: optional
 * `excludeIds` skips the story the kid just came from so hops never ping-pong.
 */
export function relatedStories(
  article: ExploreArticle,
  count: number = READER_RELATED_COUNT,
  excludeIds: readonly string[] = [],
): ExploreArticle[] {
  const picked: ExploreArticle[] = [];
  const seen = new Set<string>([article.id, ...excludeIds]);

  const add = (candidate: ExploreArticle | undefined) => {
    if (!candidate || picked.length >= count || seen.has(candidate.id)) return;
    seen.add(candidate.id);
    picked.push(candidate);
  };

  const byId = new Map(
    STARTER_ARTICLES.map((candidate) => [candidate.id, candidate]),
  );
  for (const id of article.related ?? []) add(byId.get(id));

  const sameSubject = STARTER_ARTICLES.filter(
    (candidate) =>
      candidate.category === article.category && candidate.id !== article.id,
  );
  const articleIndex = Math.max(
    0,
    STARTER_ARTICLES.findIndex((candidate) => candidate.id === article.id),
  );
  for (let step = 0; step < sameSubject.length; step += 1) {
    add(sameSubject[(articleIndex + step) % sameSubject.length]);
  }

  // A tiny pack with one story per subject still fills both cards.
  for (const candidate of STARTER_ARTICLES) add(candidate);

  return picked;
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
