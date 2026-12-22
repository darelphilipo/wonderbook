/**
 * One shelf list for Explore, badges and progress (T-SCALE3a).
 *
 * Adding a shelf is one entry here plus its `src/i18n/en.json` labels and
 * jewel color token. Everything else reads this list, so the ids and order
 * stay in one place.
 */
import type { CSSProperties } from 'react';

export type ShelfIcon = 'PawPrint' | 'Planet' | 'Bank' | 'Footprints';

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
};

export const SHELVES = [
  {
    id: 'animals',
    labelKey: 'animals',
    colorToken: 'jewel-explore',
    icon: 'PawPrint',
    speed: true,
    searchAliases: ['animal', 'animals'],
  },
  {
    id: 'space',
    labelKey: 'space',
    colorToken: 'jewel-notebook',
    icon: 'Planet',
    speed: false,
    searchAliases: ['space'],
  },
  {
    id: 'history',
    labelKey: 'history',
    colorToken: 'jewel-wonders',
    icon: 'Bank',
    speed: false,
    searchAliases: ['history'],
  },
  {
    id: 'dinosaurs',
    labelKey: 'dinosaurs',
    colorToken: 'jewel-dino',
    icon: 'Footprints',
    speed: true,
    searchAliases: ['dinosaur', 'dinosaurs', 'dino', 'dinos'],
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
export function shelfSearchAliases(): Record<string, ShelfId> {
  const aliases: Record<string, ShelfId> = {};
  for (const shelf of SHELVES) {
    for (const alias of shelf.searchAliases) {
      aliases[alias] = shelf.id;
    }
  }
  return aliases;
}
