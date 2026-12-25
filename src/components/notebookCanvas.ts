/**
 * T-ARCH3a: the Field Notebook drawing engine, kept as plain functions with no
 * React so it can be reasoned about (and tested) on its own. `FieldNotebook`
 * keeps the state, the pointer handlers and the wiring.
 */
import { STARTER_ARTICLES, articleThumbSrc } from '../content/explore';
import {
  isStamp,
  type NotebookItem,
  type NotebookPageData,
  type NotebookPoint,
  type NotebookStamp,
  type NotebookStroke,
} from '../storage/notebookPages';
import { fillRegion } from './floodFill';

export type Point = NotebookPoint;

export type Stroke = NotebookStroke;

export type Page = NotebookPageData;

/** T9c-4b-2: a stamp's width as a share of the page width. */
export const STAMP_WIDTH_RATIO: Record<NotebookStamp['size'], number> = {
  small: 0.16,
  medium: 0.24,
  large: 0.34,
};

/** T-ARCH10: place a stamp at a tap point, kept fully inside the page. */
export function stampAtPoint(
  stampId: string,
  kind: NotebookStamp['size'],
  point: Point,
  pageWidth: number,
  pageHeight: number,
): NotebookStamp {
  const ratio = STAMP_WIDTH_RATIO[kind];
  const halfX = ratio / 2;
  const halfY = (pageWidth * ratio) / (2 * pageHeight);
  const x = halfX >= 0.5 ? 0.5 : Math.min(1 - halfX, Math.max(halfX, point.x));
  const y = halfY >= 0.5 ? 0.5 : Math.min(1 - halfY, Math.max(halfY, point.y));
  return { stamp: stampId, x, y, size: kind };
}

/**
 * T-FIX66: add one item. The first one fixes the page shape, and later ones
 * keep it, so the drawing looks the same after the screen turns.
 */
export function addToPage(
  page: Page,
  item: NotebookItem,
  width: number,
  height: number,
): Page {
  const kept = page.strokes.length > 0 ? page.shape : undefined;
  return {
    ...page,
    shape: kept ?? Math.round((width / height) * 10000) / 10000,
    strokes: [...page.strokes, item],
  };
}

const STORY_BY_ID = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article]),
);

/** One shared picture cache: loaded images, or null for a missing/broken one. */
const stampPictures = new Map<string, Promise<HTMLImageElement | null>>();
const loadedStampPictures = new Map<string, HTMLImageElement | null>();

function loadStampPicture(stampId: string): Promise<HTMLImageElement | null> {
  const cached = stampPictures.get(stampId);
  if (cached) return cached;
  const article = STORY_BY_ID.get(stampId);
  if (!article) {
    const missing = Promise.resolve(null);
    stampPictures.set(stampId, missing);
    loadedStampPictures.set(stampId, null);
    return missing;
  }
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      loadedStampPictures.set(stampId, image);
      resolve(image);
    };
    image.onerror = () => {
      loadedStampPictures.set(stampId, null);
      resolve(null);
    };
    image.src = articleThumbSrc(article);
  });
  stampPictures.set(stampId, promise);
  return promise;
}

function stampIdsFor(page: Page): string[] {
  const ids = new Set<string>();
  for (const item of page.strokes) {
    if (isStamp(item)) ids.add(item.stamp);
  }
  return [...ids];
}

/** Every picture on the page is loaded, failed or gone, so paint may run. */
export function pagePicturesReady(page: Page): boolean {
  return stampIdsFor(page).every((id) => loadedStampPictures.has(id));
}

/**
 * T9c-4b-2: load every stamp picture before painting, so Fill sees the final
 * pixels and a late photo never makes the bucket spill.
 */
export function preloadPagePictures(page: Page): Promise<void> {
  const ids = stampIdsFor(page);
  if (ids.length === 0) return Promise.resolve();
  return Promise.all(ids.map(loadStampPicture)).then(() => undefined);
}

function tokenColor(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

/** The light gray pencil for a first sketch before final lines. */
export const SKETCH_INK = '#a99f91';

export function toPixels(point: Point, width: number, height: number) {
  return { x: point.x * width, y: point.y * height };
}

/**
 * Flood the connected paper region under a normalized point with one color.
 * Runs on the bitmap pixels directly so it works at any device pixel ratio;
 * the T-FIX39 core keeps the walk bounded with a visited list.
 */
function floodFill(
  ctx: CanvasRenderingContext2D,
  point: Point,
  fillColor: string,
): void {
  const { width, height } = ctx.canvas;
  if (width === 0 || height === 0) return;

  let image: ImageData;
  try {
    image = ctx.getImageData(0, 0, width, height);
  } catch {
    return;
  }
  const filled = fillRegion(
    image,
    { x: point.x * (width - 1), y: point.y * (height - 1) },
    fillColor,
  );
  if (filled > 0) ctx.putImageData(image, 0, 0);
}

/**
 * T-INK1: trace a smooth stroke with quadratic curves. Each touch point is a
 * control point and the curve ends at the midpoint to the next point. The path
 * starts on the exact first point and ends on the exact last point. Kept here
 * so the live line and the saved page use the exact same curve.
 */
function traceSmoothStroke(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  points: NotebookPoint[],
): void {
  const first = toPixels(points[0], width, height);
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < points.length - 1; i += 1) {
    const control = toPixels(points[i], width, height);
    const next = toPixels(points[i + 1], width, height);
    ctx.quadraticCurveTo(
      control.x,
      control.y,
      (control.x + next.x) / 2,
      (control.y + next.y) / 2,
    );
  }
  const last = toPixels(points[points.length - 1], width, height);
  ctx.lineTo(last.x, last.y);
}

export function drawStroke(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stroke: Stroke,
  paper: string,
  onFill?: () => void,
): void {
  const { points } = stroke;
  if (points.length === 0) return;

  if (stroke.fill) {
    onFill?.();
    floodFill(ctx, points[0], stroke.color);
    return;
  }

  ctx.strokeStyle = stroke.erase ? paper : stroke.color;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (points.length === 1) {
    const dot = toPixels(points[0], width, height);
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  if (stroke.smooth) {
    traceSmoothStroke(ctx, width, height, points);
  } else {
    const first = toPixels(points[0], width, height);
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < points.length; i += 1) {
      const next = toPixels(points[i], width, height);
      ctx.lineTo(next.x, next.y);
    }
  }
  ctx.stroke();
}

function drawStamp(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stamp: NotebookStamp,
  image: HTMLImageElement | null,
): void {
  if (!image) return;
  const diameter = width * STAMP_WIDTH_RATIO[stamp.size];
  if (diameter <= 0) return;
  const radius = diameter / 2;
  const goldWidth = Math.max(1.5, diameter * 0.028);
  const lightWidth = Math.max(2, diameter * 0.04);
  const photoRadius = Math.max(1, radius - goldWidth - lightWidth);
  // T-FIX66: an older page may open in a flatter shape; keep the whole stamp in.
  const inside = (at: number, length: number) =>
    diameter >= length
      ? length / 2
      : Math.min(length - radius, Math.max(radius, at));
  const cx = inside(stamp.x * width, width);
  const cy = inside(stamp.y * height, height);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (sourceWidth <= 0 || sourceHeight <= 0) return;
  const side = Math.min(sourceWidth, sourceHeight);
  const sx = (sourceWidth - side) / 2;
  const sy = (sourceHeight - side) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, photoRadius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(
    image,
    sx,
    sy,
    side,
    side,
    cx - photoRadius,
    cy - photoRadius,
    photoRadius * 2,
    photoRadius * 2,
  );
  ctx.restore();

  // A light inner ring and a gold line like `.stamps__ring`.
  ctx.save();
  ctx.lineWidth = lightWidth;
  ctx.strokeStyle = tokenColor('--paper-well', '#fffdf7');
  ctx.beginPath();
  ctx.arc(cx, cy, photoRadius + lightWidth / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = goldWidth;
  ctx.strokeStyle = tokenColor('--stamp-ring', '#d99b26');
  ctx.beginPath();
  ctx.arc(cx, cy, radius - goldWidth / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawItem(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  item: NotebookItem,
  paper: string,
  onFill?: () => void,
): void {
  if (isStamp(item)) {
    drawStamp(
      ctx,
      width,
      height,
      item,
      loadedStampPictures.get(item.stamp) ?? null,
    );
    return;
  }
  drawStroke(ctx, width, height, item, paper, onFill);
}

export function paintPage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  page: Page,
  onFill?: () => void,
): void {
  ctx.save();
  ctx.fillStyle = page.paper;
  ctx.fillRect(0, 0, width, height);
  for (const item of page.strokes) {
    drawItem(ctx, width, height, item, page.paper, onFill);
  }
  ctx.restore();
}

export function pixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, 2.5);
}

/** Render a 600px-wide WebP (JPEG fallback) preview of a saved page. */
export function makeThumbnail(page: Page, width: number, height: number): string {
  try {
    const thumbWidth = 600;
    const ratio = width > 0 ? height / width : 0.75;
    const thumbHeight = Math.max(1, Math.round(thumbWidth * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = thumbWidth;
    canvas.height = thumbHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    paintPage(ctx, thumbWidth, thumbHeight, page);
    const webp = canvas.toDataURL('image/webp', 0.82);
    if (webp.startsWith('data:image/webp')) return webp;
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    return '';
  }
}
