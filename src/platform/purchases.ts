/**
 * Store adapter (T12a + T12b).
 *
 * The Google Play plugin is dynamic-imported only when Parents' Corner asks
 * for prices or buys support, never at app start. On the website and in tests
 * no plugin is loaded and the support card stays hidden. Nothing in this file
 * throws.
 */
import { Capacitor } from '@capacitor/core';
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

type NativePurchasesModule = typeof import('@capgo/native-purchases');

let nativeModule: Promise<NativePurchasesModule | null> | null = null;

/** The pretend store tests put in before the page loads (dev and test only). */
function fakeStore(): FakeStore | null {
  if (!import.meta.env.DEV) return null;
  try {
    return (globalThis as FakeStoreWindow).__wonderbookStore ?? null;
  } catch {
    return null;
  }
}

function isAndroidDevice(): boolean {
  try {
    return Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

function loadNative(): Promise<NativePurchasesModule | null> {
  if (!nativeModule) {
    nativeModule = import('@capgo/native-purchases').catch(() => null);
  }
  return nativeModule;
}

/** The real store module in the Android app only, loaded on first use. */
async function nativeStore(): Promise<NativePurchasesModule | null> {
  if (fakeStore() || !isAndroidDevice()) return null;
  const module = await loadNative();
  if (!module) return null;
  try {
    if (!Capacitor.isPluginAvailable('NativePurchases')) return null;
  } catch {
    return null;
  }
  return module;
}

function errorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

/**
 * Finish any support purchase left over from before, such as a consume that
 * was lost when the app closed. Consumable products must be consumed so a
 * family can support again.
 */
async function finishSupportPurchases(
  module: NativePurchasesModule,
): Promise<void> {
  try {
    const { transactions } =
      await module.NativePurchases.getUnfinishedTransactions();
    for (const transaction of transactions) {
      const isSupport = PRODUCTS.some(
        (product) =>
          product.id === transaction.productIdentifier &&
          product.kind === 'support',
      );
      const token = transaction.purchaseToken || transaction.transactionId;
      if (!isSupport || !token) continue;
      try {
        await module.NativePurchases.consumePurchase({
          purchaseToken: token,
        });
      } catch {
        // One leftover purchase must never block the rest of the card.
      }
    }
  } catch {
    // Offline or billing unavailable: the card simply stays hidden.
  }
}

function fakePrices(store: FakeStore): StorePrice[] {
  if (typeof store.prices !== 'object' || !store.prices) return [];
  const prices: StorePrice[] = [];
  for (const product of PRODUCTS) {
    const price = store.prices[product.id];
    if (typeof price === 'string' && price.trim()) {
      prices.push({ id: product.id, price });
    }
  }
  return prices;
}

/** Price text exactly as the store gives it, for each product it sells. */
export async function loadPrices(): Promise<StorePrice[]> {
  const store = fakeStore();
  if (store) return fakePrices(store);

  const module = await nativeStore();
  if (!module) return [];

  await finishSupportPurchases(module);
  try {
    const { products } = await module.NativePurchases.getProducts({
      productIdentifiers: PRODUCTS.map((product) => product.id),
      productType: module.PURCHASE_TYPE.INAPP,
    });
    const prices: StorePrice[] = [];
    for (const product of PRODUCTS) {
      const match = products.find((item) => item.identifier === product.id);
      const price = match?.priceString;
      if (typeof price === 'string' && price.trim()) {
        prices.push({ id: product.id, price });
      }
    }
    return prices;
  } catch {
    return [];
  }
}

/** Buy one product and answer what happened; never throws. */
export async function buy(id: string): Promise<BuyResult> {
  const store = fakeStore();
  if (store) {
    if (typeof store.buy !== 'function') return 'failed';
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

  const module = await nativeStore();
  if (!module) return 'failed';
  try {
    const transaction = await module.NativePurchases.purchaseProduct({
      productIdentifier: id,
      productType: module.PURCHASE_TYPE.INAPP,
      isConsumable: true,
    });
    if (transaction.purchaseState === '0') return 'waiting';
    if (
      transaction.productIdentifier &&
      transaction.productIdentifier !== id
    ) {
      return 'failed';
    }
    return 'bought';
  } catch (error) {
    const code = errorCode(error);
    if (code === 'USER_CANCELED') return 'cancelled';
    if (code === 'PURCHASE_PENDING') return 'waiting';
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
