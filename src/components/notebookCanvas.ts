/**
 * T-ARCH3a: the Field Notebook drawing engine, kept as plain functions with no
 * React so it can be reasoned about (and tested) on its own. `FieldNotebook`
 * keeps the state, the pointer handlers and the wiring.
 */
import type {
  NotebookPageData,
  NotebookPoint,
  NotebookStroke,
} from '../storage/notebookPages';
import { fillRegion } from './floodFill';

export type Point = NotebookPoint;

export type Stroke = NotebookStroke;

export type Page = NotebookPageData;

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
  const first = toPixels(points[0], width, height);
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < points.length; i += 1) {
    const next = toPixels(points[i], width, height);
    ctx.lineTo(next.x, next.y);
  }
  ctx.stroke();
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
  for (const stroke of page.strokes) {
    drawStroke(ctx, width, height, stroke, page.paper, onFill);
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
