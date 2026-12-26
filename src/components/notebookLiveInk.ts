/**
 * The line under the finger, kept fast on slow phones. A hidden canvas keeps
 * the page as it was before the stroke. Each move paints only the small box
 * around the newest piece, so a long scribble stays quick. It draws the same
 * curve as the saved stroke, so only the soft edge pixels can differ on lift.
 */
import { drawStroke, pixelRatio, type Stroke } from './notebookCanvas';

/** Keep the page as it is before a stroke starts. Null still draws, plainly. */
export function startLiveInk(
  canvas: HTMLCanvasElement,
): HTMLCanvasElement | null {
  if (canvas.width === 0 || canvas.height === 0) return null;
  const clean = document.createElement('canvas');
  clean.width = canvas.width;
  clean.height = canvas.height;
  const ctx = clean.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(canvas, 0, 0);
  return clean;
}

/** Put the clean page back around some points, then draw inside that box only. */
function repaintAround(
  ctx: CanvasRenderingContext2D,
  clean: HTMLCanvasElement,
  points: Stroke['points'],
  stroke: Stroke,
  width: number,
  height: number,
  draw?: () => void,
): void {
  const canvas = ctx.canvas;
  if (clean.width !== canvas.width || clean.height !== canvas.height) {
    draw?.();
    return;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  const ratio = pixelRatio();
  const pad = stroke.width / 2 + 2;
  // Whole pixels, so the edge of the box never blurs.
  const x = Math.max(0, Math.floor((minX * width - pad) * ratio));
  const y = Math.max(0, Math.floor((minY * height - pad) * ratio));
  const w = Math.min(canvas.width, Math.ceil((maxX * width + pad) * ratio)) - x;
  const h =
    Math.min(canvas.height, Math.ceil((maxY * height + pad) * ratio)) - y;
  if (w <= 0 || h <= 0) return;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(clean, x, y, w, h, x, y, w, h);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw?.();
  ctx.restore();
}

/** Draw the newest piece of a stroke, right up to the finger. */
export function extendLiveInk(
  ctx: CanvasRenderingContext2D,
  clean: HTMLCanvasElement | null,
  stroke: Stroke,
  width: number,
  height: number,
  paper: string,
): void {
  const draw = () => drawStroke(ctx, width, height, stroke, paper);
  if (!clean) {
    draw();
    return;
  }
  // The last 3 points cover the old tip, the new curve and the new tip.
  const newest = stroke.points.slice(-3);
  repaintAround(ctx, clean, newest, stroke, width, height, draw);
}

/** Take the live line away, so the saved stroke is painted once. */
export function clearLiveInk(
  ctx: CanvasRenderingContext2D,
  clean: HTMLCanvasElement,
  stroke: Stroke,
  width: number,
  height: number,
): void {
  repaintAround(ctx, clean, stroke.points, stroke, width, height);
}
