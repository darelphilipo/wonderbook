/**
 * Local collectible Fact Cards made in the Field Notebook (T9b).
 *
 * Stored under a versioned key with defensive parsing so corrupt or older
 * WebView storage keeps every valid card and never blocks a fresh start.
 * T4 will migrate this same record into SQLite without wiping saved cards.
 */
import { getItem, setItem } from './localStore';
export const NOTEBOOK_CARDS_KEY = 'wonderbook.cards.v1';

/** T-FIX48: a kid's whole card collection stays; new cards wait at the cap. */
export const MAX_NOTEBOOK_CARDS = 300;

export const CARD_STAT_MIN = 1;
export const CARD_STAT_MAX = 5;

export type NotebookCard = {
  id: string;
  title: string;
  /** T-FIX36: missing for cards from shelves with no Speed picker. */
  speed?: number;
  size: number;
  habitat: string;
  funFact: string;
  createdAt: number;
  /** T9c-2: optional saved drawing page id used as the card picture. */
  pageId?: string;
  /** T9c-3b: optional bundled story photo file used as the card picture. */
  photo?: string;
};

export type NotebookCardDraft = {
  title: string;
  speed?: number;
  size: number;
  habitat: string;
  funFact: string;
  pageId?: string;
  photo?: string;
};

type CardStore = {
  version: 1;
  cards: NotebookCard[];
};

let cardSequence = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function clampStat(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 3;
  return Math.min(
    CARD_STAT_MAX,
    Math.max(CARD_STAT_MIN, Math.round(value)),
  );
}

/** T-FIX36: keep a missing speed missing instead of making up a 3. */
function optionalSpeed(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return clampStat(value);
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, maxLength)
    : '';
}

/** Only a plain bundled photo file name is allowed, never a path or URL. */
function cleanPhoto(value: unknown): string {
  if (typeof value !== 'string') return '';
  const file = value.trim();
  if (file.length > 120) return '';
  return /^[A-Za-z0-9_-]+\.(webp|jpg|jpeg|png)$/i.test(file) ? file : '';
}

function normalizeCard(value: unknown): NotebookCard | null {
  if (!isRecord(value)) return null;
  const id = cleanText(value.id, 80);
  const title = cleanText(value.title, 40);
  if (!id || !title) return null;
  const createdAt =
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    value.createdAt > 0
      ? value.createdAt
      : Date.now();
  const pageId = cleanText(value.pageId, 80);
  const photo = cleanPhoto(value.photo);
  const speed = optionalSpeed(value.speed);
  return {
    id,
    title,
    ...(speed !== undefined ? { speed } : {}),
    size: clampStat(value.size),
    habitat: cleanText(value.habitat, 60),
    funFact: cleanText(value.funFact, 180),
    createdAt,
    ...(pageId ? { pageId } : {}),
    ...(photo ? { photo } : {}),
  };
}

/** Read valid locally saved cards; a corrupt value falls back to an empty list. */
export function loadNotebookCards(): NotebookCard[] {
  try {
    const raw = getItem(NOTEBOOK_CARDS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    // Accept both the current `{ version, cards }` shape and a bare list so
    // a future store migration never throws away a family's saved cards.
    const list = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && Array.isArray(parsed.cards)
        ? parsed.cards
        : [];
    return list
      .map(normalizeCard)
      .filter((card): card is NotebookCard => card !== null);
  } catch {
    return [];
  }
}

/** Returns false when the WebView blocks storage, so the card form can say so. */
export function saveNotebookCards(cards: NotebookCard[]): boolean {
  const clean = cards
    .map(normalizeCard)
    .filter((card): card is NotebookCard => card !== null);
  const store: CardStore = { version: 1, cards: clean };
  try {
    setItem(NOTEBOOK_CARDS_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

/** Build a clean card record from the kid's form fields (no storage write). */
export function createNotebookCard(draft: NotebookCardDraft): NotebookCard {
  const now = Date.now();
  cardSequence += 1;
  const pageId = cleanText(draft.pageId, 80);
  const photo = cleanPhoto(draft.photo);
  const speed = optionalSpeed(draft.speed);
  return {
    id: `card-${now.toString(36)}-${cardSequence.toString(36)}`,
    title: cleanText(draft.title, 40),
    ...(speed !== undefined ? { speed } : {}),
    size: clampStat(draft.size),
    habitat: cleanText(draft.habitat, 60),
    funFact: cleanText(draft.funFact, 180),
    createdAt: now,
    ...(pageId ? { pageId } : {}),
    ...(photo ? { photo } : {}),
  };
}

/**
 * Append one new card to the local store, keeping older saved cards intact.
 * T-FIX48: when the list is full the new card is refused, never swapped in.
 */
export function addNotebookCard(draft: NotebookCardDraft): {
  cards: NotebookCard[];
  saved: boolean;
  full?: boolean;
} {
  const existing = loadNotebookCards();
  const card = createNotebookCard(draft);
  if (!card.title) return { cards: existing, saved: false };
  if (existing.length >= MAX_NOTEBOOK_CARDS) {
    return { cards: existing, saved: false, full: true };
  }
  const next = [...existing, card];
  return { cards: next, saved: saveNotebookCards(next) };
}

/** Remove one card by id; callers confirm first so a kid never loses a card. */
export function removeNotebookCard(id: string): {
  cards: NotebookCard[];
  saved: boolean;
} {
  const existing = loadNotebookCards();
  const next = existing.filter((card) => card.id !== id);
  if (next.length === existing.length) {
    return { cards: existing, saved: true };
  }
  return { cards: next, saved: saveNotebookCards(next) };
}

/**
 * T-FIX41b: a drawing was deleted by the kid, so cards that used it lose their
 * page link and show their plain look instead of pointing at a missing page.
 */
export function clearCardPageLink(pageId: string): {
  cards: NotebookCard[];
  saved: boolean;
} {
  const existing = loadNotebookCards();
  let changed = false;
  const next = existing.map((card) => {
    if (card.pageId !== pageId) return card;
    changed = true;
    const copy = { ...card };
    delete copy.pageId;
    return copy;
  });
  if (!changed) return { cards: existing, saved: true };
  return { cards: next, saved: saveNotebookCards(next) };
}
