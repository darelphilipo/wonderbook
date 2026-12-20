/**
 * T-FIX39: the Field Notebook fill bucket core, kept free of canvas APIs so it
 * can be tested with a plain pixel buffer.
 *
 * The fill walks connected pixels that are close to the tapped color. A
 * `visited` list marks a pixel the moment it is queued, so a fill color that
 * is itself close to the tapped color can never push the same pixel back into
 * the queue again. Without it, two close blues or the soft edge of a line made
 * the queue overflow: a 900x1200 canvas ran millions of loop steps, paused for
 * most of a second and filled almost nothing.
 */

/** A pixel buffer shaped like `ImageData`, so a plain object works in tests. */
export type FillImage = {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
};

/** A point in image pixels (not normalized). */
export type FillPoint = { x: number; y: number };

/** How far a pixel may sit from the tapped color and still be filled. */
export const FILL_TOLERANCE = 32;

/** A tapped color this close to the fill color is already filled. */
const SAME_COLOR_TOLERANCE = 3;

/** Parse a `#rrggbb` color into RGB channels for the bucket flood fill. */
export function hexToRgb(value: string): [number, number, number] | null {
  const match = /^#([\da-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const hex = match[1];
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

/**
 * Flood the connected region under `point` with `fillColor`.
 * Returns how many pixels were painted, or 0 when nothing changed.
 */
export function fillRegion(
  image: FillImage,
  point: FillPoint,
  fillColor: string,
): number {
  const { data, width, height } = image;
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return 0;
  const rgb = hexToRgb(fillColor);
  if (!rgb) return 0;
  const [fillR, fillG, fillB] = rgb;
  const x = Math.min(width - 1, Math.max(0, Math.round(point.x)));
  const y = Math.min(height - 1, Math.max(0, Math.round(point.y)));

  const startIndex = y * width + x;
  const startOffset = startIndex * 4;
  const targetR = data[startOffset];
  const targetG = data[startOffset + 1];
  const targetB = data[startOffset + 2];
  const targetA = data[startOffset + 3];
  if (
    Math.abs(targetR - fillR) <= SAME_COLOR_TOLERANCE &&
    Math.abs(targetG - fillG) <= SAME_COLOR_TOLERANCE &&
    Math.abs(targetB - fillB) <= SAME_COLOR_TOLERANCE &&
    targetA === 255
  ) {
    return 0;
  }

  // A small tolerance catches soft antialias edges without crossing a line.
  const matches = (offset: number): boolean =>
    Math.abs(data[offset] - targetR) <= FILL_TOLERANCE &&
    Math.abs(data[offset + 1] - targetG) <= FILL_TOLERANCE &&
    Math.abs(data[offset + 2] - targetB) <= FILL_TOLERANCE &&
    Math.abs(data[offset + 3] - targetA) <= FILL_TOLERANCE;

  const paint = (offset: number) => {
    data[offset] = fillR;
    data[offset + 1] = fillG;
    data[offset + 2] = fillB;
    data[offset + 3] = 255;
  };

  // One mark per pixel, set when the pixel joins the queue, so every pixel is
  // queued at most once even when the fill color still matches the target.
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  visited[startIndex] = 1;
  paint(startOffset);
  queue[tail] = startIndex;
  tail += 1;
  let filled = 1;

  const visit = (neighbor: number) => {
    if (visited[neighbor]) return;
    visited[neighbor] = 1;
    const offset = neighbor * 4;
    if (!matches(offset)) return;
    paint(offset);
    queue[tail] = neighbor;
    tail += 1;
    filled += 1;
  };

  while (head < tail) {
    const index = queue[head];
    head += 1;
    const px = index % width;
    const py = (index - px) / width;

    if (px > 0) visit(index - 1);
    if (px < width - 1) visit(index + 1);
    if (py > 0) visit(index - width);
    if (py < height - 1) visit(index + width);
  }

  return filled;
}
