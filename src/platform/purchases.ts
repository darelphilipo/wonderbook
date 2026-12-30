/**
 * Store adapter (T12a).
 *
 * T12a has no store plugin yet, so the app finds no store and the support card
 * stays hidden. T12b connects Google Play here. Nothing in this file throws.
 */
import { PRODUCTS } from '../content/store';

export type BuyResult = 'bought' | 'cancelled' | 'waiting' | 'failed';

export type StorePrice = {
  id: string;
  price: string;
};

type FakeStore = {
  prices?: Record<string, string>;
  buy?: (id: string) => BuyResult | Promise<BuyResult>;
  restore?: () => string[] | Promise<string[]>;
};

type FakeStoreWindow = typeof globalThis & {
  __wonderbookStore?: FakeStore;
};

/** The pretend store tests put in before the page loads (dev and test only). */
function fakeStore(): FakeStore | null {
  if (!import.meta.env.DEV) return null;
  try {
    return (globalThis as FakeStoreWindow).__wonderbookStore ?? null;
  } catch {
    return null;
  }
}

/** Price text exactly as the store gives it, for each product it sells. */
export async function loadPrices(): Promise<StorePrice[]> {
  const store = fakeStore();
  if (!store || typeof store.prices !== 'object' || !store.prices) return [];
  const prices: StorePrice[] = [];
  for (const product of PRODUCTS) {
    const price = store.prices[product.id];
    if (typeof price === 'string' && price.trim()) {
      prices.push({ id: product.id, price });
    }
  }
  return prices;
}

/** Buy one product and answer what happened; never throws. */
export async function buy(id: string): Promise<BuyResult> {
  const store = fakeStore();
  if (!store || typeof store.buy !== 'function') return 'failed';
  try {
    const result = await store.buy(id);
    if (
      result === 'bought' ||
      result === 'cancelled' ||
      result === 'waiting' ||
      result === 'failed'
    ) {
      return result;
    }
    return 'failed';
  } catch {
    return 'failed';
  }
}

/** Owned extra product ids kept by the store; never throws. */
export async function restore(): Promise<string[]> {
  const store = fakeStore();
  if (!store || typeof store.restore !== 'function') return [];
  try {
    const owned = await store.restore();
    return Array.isArray(owned)
      ? owned.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}
