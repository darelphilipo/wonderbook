/**
 * Store rules (T12a). Plain data and functions, no React and no store plugin.
 *
 * Support purchases unlock nothing and may be bought again. An extra is bought
 * once and stays unlocked on this device.
 */
export type ProductKind = 'support' | 'extra';

export type Product = {
  id: string;
  kind: ProductKind;
};

/** A reader needs this many finished stories before the support card shows. */
export const SUPPORT_CARD_STORIES = 10;

export const PRODUCTS: readonly Product[] = [
  { id: 'support_small', kind: 'support' },
  { id: 'support_medium', kind: 'support' },
  { id: 'support_large', kind: 'support' },
];

/** True for everything that no `extra` product names, or that is owned. */
export function isUnlocked(name: string, owned: readonly string[]): boolean {
  const product = PRODUCTS.find((item) => item.id === name);
  if (!product || product.kind !== 'extra') return true;
  return owned.includes(name);
}
