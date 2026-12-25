import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  drawItem,
  pagePicturesReady,
  paintPage,
  pixelRatio,
  preloadPagePictures,
  type Page,
} from '../components/notebookCanvas';
import type { NotebookItem } from '../storage/notebookPages';

type Size = { width: number; height: number };

/**
 * T9c-4b-1: the Field Notebook canvas bitmap, its size tracking and the paint
 * pass. When one stroke was added at the end, draw just that stroke on top so
 * earlier fills do not run again (T-FIX42).
 */
export function useNotebookCanvas(page: Page) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  /** T-FIX42: what the canvas shows now, so one added stroke draws on top. */
  const paintedRef = useRef<{
    width: number;
    height: number;
    pixelWidth: number;
    pixelHeight: number;
    paper: string;
    strokes: NotebookItem[];
  } | null>(null);
  const fullPaintCountRef = useRef(0);
  const fillRunCountRef = useRef(0);

  // Track the CSS box so the bitmap stays sharp on every screen size.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const measure = () => {
      const rect = canvas.getBoundingClientRect();
      // T-FIX66: whole pixels, so a page that keeps its shape paints the same
      // picture before and after a reload.
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      setSize((prev) =>
        Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
          ? prev
          : { width, height },
      );
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Repaint the whole page when the paper or canvas size changes, Undo or a
  // saved page loads; when one stroke was added at the end, draw just that
  // stroke on top so earlier fills do not run again (T-FIX42).
  // T-INK1: layout effect paints before the browser shows the frame, so the
  // committed stroke never blinks after its live preview is cleared.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;
    let cancelled = false;

    const paint = () => {
      if (cancelled) return;
      const ratio = pixelRatio();
      const pixelWidth = Math.round(size.width * ratio);
      const pixelHeight = Math.round(size.height * ratio);
      const resized = canvas.width !== pixelWidth || canvas.height !== pixelHeight;
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      const previous = paintedRef.current;
      const onlyAddedOne =
        !resized &&
        previous !== null &&
        previous.width === size.width &&
        previous.height === size.height &&
        previous.pixelWidth === pixelWidth &&
        previous.pixelHeight === pixelHeight &&
        previous.paper === page.paper &&
        page.strokes.length === previous.strokes.length + 1 &&
        previous.strokes.every((stroke, index) => page.strokes[index] === stroke);

      const countFill = () => {
        fillRunCountRef.current += 1;
      };

      if (onlyAddedOne) {
        drawItem(
          ctx,
          size.width,
          size.height,
          page.strokes[page.strokes.length - 1],
          page.paper,
          countFill,
        );
      } else {
        fullPaintCountRef.current += 1;
        paintPage(ctx, size.width, size.height, page, countFill);
      }

      paintedRef.current = {
        width: size.width,
        height: size.height,
        pixelWidth,
        pixelHeight,
        paper: page.paper,
        strokes: page.strokes,
      };
      canvas.dataset.notebookPaints = String(fullPaintCountRef.current);
      canvas.dataset.notebookFills = String(fillRunCountRef.current);
    };

    // T9c-4b-2: load every stamp photo before one paint pass, and drop an
    // old paint if the page or size changed while pictures were loading.
    if (pagePicturesReady(page)) {
      paint();
      return;
    }
    void preloadPagePictures(page).then(paint);
    return () => {
      cancelled = true;
    };
  }, [page, size]);

  const drawLive = useCallback((draw: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const ratio = pixelRatio();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(ctx);
  }, []);

  return { canvasRef, size, drawLive };
}
