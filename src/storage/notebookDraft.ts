/**
 * Current Field Notebook page draft storage.
 *
 * This is the old single-page notebook record kept in localStorage. Saved
 * drawing pages live in IndexedDB (`notebookPages.ts`); the migration copies
 * this draft into the page list. Keeping the read, compact and write helpers
 * here means only `src/storage/` touches browser storage.
 */
import type { NotebookPageData, NotebookPoint } from './notebookPages';

/** Local page key. T4 will move this into SQLite without wiping saved art. */
export const NOTEBOOK_KEY = 'wonderbook.notebook.v1';

/** Saved points are rounded and tiny moves dropped so pages stay small. */
const POINT_DECIMALS = 4;
const MIN_POINT_DISTANCE = 0.002;

export const PAPERS = [
  { id: 'cream', value: '#fffdf7' },
  { id: 'sand', value: '#f7e8c6' },
  { id: 'sky', value: '#e4f0fb' },
  { id: 'mint', value: '#e4f5e9' },
] as const;

export type PaperId = (typeof PAPERS)[number]['id'];

type Point = NotebookPoint;

type Stroke = NotebookPageData['strokes'][number];

function isPoint(value: unknown): value is Point {
  if (!value || typeof value !== 'object') return false;
  const point = value as Record<string, unknown>;
  return (
    typeof point.x === 'number' &&
    Number.isFinite(point.x) &&
    point.x >= 0 &&
    point.x <= 1 &&
    typeof point.y === 'number' &&
    Number.isFinite(point.y) &&
    point.y >= 0 &&
    point.y <= 1
  );
}

function isStroke(value: unknown): value is Stroke {
  if (!value || typeof value !== 'object') return false;
  const stroke = value as Record<string, unknown>;
  return (
    typeof stroke.color === 'string' &&
    typeof stroke.width === 'number' &&
    Number.isFinite(stroke.width) &&
    stroke.width > 0 &&
    stroke.width <= 64 &&
    typeof stroke.erase === 'boolean' &&
    (typeof stroke.fill === 'undefined' || typeof stroke.fill === 'boolean') &&
    Array.isArray(stroke.points) &&
    stroke.points.length > 0 &&
    stroke.points.every(isPoint)
  );
}

/** Read the saved page defensively; a corrupt value falls back to a blank page. */
export function readPage(): NotebookPageData {
  const blank: NotebookPageData = { paper: PAPERS[0].value, strokes: [] };
  try {
    const raw = window.localStorage.getItem(NOTEBOOK_KEY);
    if (!raw) return blank;
    const parsed = JSON.parse(raw) as Partial<NotebookPageData> | null;
    const paper = PAPERS.some((entry) => entry.value === parsed?.paper)
      ? (parsed!.paper as string)
      : blank.paper;
    const strokes = Array.isArray(parsed?.strokes)
      ? parsed!.strokes.filter(isStroke)
      : [];
    return { paper, strokes };
  } catch {
    return blank;
  }
}

function roundPoint(value: number): number {
  const factor = 10 ** POINT_DECIMALS;
  return Math.round(value * factor) / factor;
}

/** Round saved points and drop near-duplicate ones without capping strokes. */
export function compactPage(page: NotebookPageData): NotebookPageData {
  return {
    paper: page.paper,
    strokes: page.strokes.map((stroke) => {
      const points: Point[] = [];
      for (const point of stroke.points) {
        const rounded = { x: roundPoint(point.x), y: roundPoint(point.y) };
        const last = points[points.length - 1];
        if (
          last &&
          Math.hypot(rounded.x - last.x, rounded.y - last.y) <
            MIN_POINT_DISTANCE
        ) {
          continue;
        }
        points.push(rounded);
      }
      return { ...stroke, points };
    }),
  };
}

export type WriteResult = 'ok' | 'full' | 'unavailable';

export function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: string; code?: number };
  return (
    candidate.name === 'QuotaExceededError' ||
    candidate.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    candidate.code === 22 ||
    candidate.code === 1014
  );
}

/** Only a full storage quota should show the save-failed message. */
export function writePage(page: NotebookPageData): WriteResult {
  try {
    window.localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(compactPage(page)));
    return 'ok';
  } catch (error) {
    return isQuotaError(error) ? 'full' : 'unavailable';
  }
}
