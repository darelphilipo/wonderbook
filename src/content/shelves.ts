/**
 * One shelf list for Explore, badges and progress (T-SCALE3a).
 *
 * Adding a shelf is one entry here plus its `src/i18n/en.json` labels and
 * jewel color token. Everything else reads this list, so the ids and order
 * stay in one place.
 */
import type { CSSProperties } from 'react';

export type ShelfIcon =
  | 'PawPrint'
  | 'Planet'
  | 'Bank'
  | 'Footprints'
  | 'Heartbeat'
  | 'Leaf'
  | 'Gear'
  | 'Globe';

/**
 * T-CU1: a shelf stays hidden everywhere until it has at least this many
 * bundled stories. One shared rule prevents empty or half-stocked shelves
 * from showing a chip, a progress row, stamps or an Expert badge.
 */
export const MIN_SHELF_STORIES = 10;

/** True when a shelf has enough bundled stories to show up in the app. */
export function shelfIsOpen(storyCount: number): boolean {
  return Number.isFinite(storyCount) && storyCount >= MIN_SHELF_STORIES;
}

/** Filter a shelf list to the shelves that meet the shared 10-story rule. */
export function openShelves<T extends Pick<ShelfDefinition, 'id'>>(
  shelves: readonly T[],
  countFor: (id: string) => number,
): T[] {
  return shelves.filter((shelf) => shelfIsOpen(countFor(shelf.id)));
}

export type ShelfDefinition = {
  id: string;
  /** Key under `explore.categories` and `trophies.shelves` in `en.json`. */
  labelKey: string;
  /** Stem of the shelf jewel color tokens (`--<colorToken>-light|dark|lip`). */
  colorToken: string;
  /** Icon name mapped to a Phosphor icon by the shelf chips. */
  icon: ShelfIcon;
  /** True when fact cards on this shelf show the Speed picker. */
  speed: boolean;
  /** Words a kid can type in search to show this whole shelf. */
  searchAliases: readonly string[];
  /** A real story on this shelf whose photo fills its ring photo. */
  photoStory: string;
};

export const SHELVES = [
  {
    id: 'animals',
    labelKey: 'animals',
    colorToken: 'jewel-explore',
    icon: 'PawPrint',
    speed: true,
    searchAliases: ['animal', 'animals'],
    photoStory: 'lions',
  },
  {
    id: 'space',
    labelKey: 'space',
    colorToken: 'jewel-notebook',
    icon: 'Planet',
    speed: false,
    searchAliases: ['space'],
    photoStory: 'saturn-rings',
  },
  {
    id: 'history',
    labelKey: 'history',
    colorToken: 'jewel-wonders',
    icon: 'Bank',
    speed: false,
    searchAliases: ['history'],
    photoStory: 'samurai-armor',
  },
  {
    id: 'dinosaurs',
    labelKey: 'dinosaurs',
    colorToken: 'jewel-dino',
    icon: 'Footprints',
    speed: true,
    searchAliases: ['dinosaur', 'dinosaurs', 'dino', 'dinos'],
    photoStory: 'tyrannosaurus-rex',
  },
  {
    id: 'body',
    labelKey: 'body',
    colorToken: 'jewel-body',
    icon: 'Heartbeat',
    speed: false,
    searchAliases: ['body', 'bodies'],
    photoStory: 'your-brain',
  },
  {
    id: 'earth',
    labelKey: 'earth',
    colorToken: 'jewel-earth',
    icon: 'Leaf',
    speed: false,
    searchAliases: ['earth', 'nature'],
    photoStory: 'lightning',
  },
  {
    id: 'machines',
    labelKey: 'machines',
    colorToken: 'jewel-machines',
    icon: 'Gear',
    speed: false,
    searchAliases: ['machine', 'machines', 'invention', 'inventions'],
    photoStory: 'rockets',
  },
  {
    id: 'world',
    labelKey: 'world',
    colorToken: 'jewel-world',
    icon: 'Globe',
    speed: false,
    searchAliases: ['world', 'countries', 'country'],
    photoStory: 'kids-life-japan',
  },
] as const satisfies readonly ShelfDefinition[];

export type ShelfId = (typeof SHELVES)[number]['id'];

/** Shelf ids in display order. */
export const SHELF_IDS: readonly ShelfId[] = SHELVES.map((shelf) => shelf.id);

/** Look up one shelf's settings by id. */
export function shelfById(id: string): ShelfDefinition | undefined {
  for (const shelf of SHELVES) {
    if (shelf.id === id) return shelf;
  }
  return undefined;
}

/** The `All subjects` chip borrows the Dinosaurs jewel, as it always has. */
const ALL_CATEGORY_COLOR_TOKEN = 'jewel-dino';

export type ShelfColorStyle = CSSProperties & {
  '--cat-light': string;
  '--cat-dark': string;
  '--cat-lip': string;
};

/**
 * T-SCALE3b: inline shelf color variables for a shelf chip, card, trail card,
 * reader eyebrow or next badge. Colors come from the shelf's token in
 * `tokens.css`, so one CSS rule per part covers every shelf.
 */
export function shelfColorStyle(category: string): ShelfColorStyle {
  const token = shelfById(category)?.colorToken ?? ALL_CATEGORY_COLOR_TOKEN;
  return {
    '--cat-light': `var(--${token}-light)`,
    '--cat-dark': `var(--${token}-dark)`,
    '--cat-lip': `var(--${token}-lip)`,
  };
}

/** Search alias to shelf id map built from the one shelf list. */
export function shelfSearchAliases(
  shelves: readonly {
    id: ShelfId;
    searchAliases: readonly string[];
  }[] = SHELVES,
): Record<string, ShelfId> {
  const aliases: Record<string, ShelfId> = {};
  for (const shelf of shelves) {
    for (const alias of shelf.searchAliases) {
      aliases[alias] = shelf.id;
    }
  }
  return aliases;
}
