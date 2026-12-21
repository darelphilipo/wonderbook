import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowCounterClockwise,
  Books,
  Eraser,
  NotePencil,
  PaintBucket,
  Plus,
  Stamp,
} from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { addNotebookCard, CARD_STAT_MAX, CARD_STAT_MIN } from '../storage/cards';
import {
  hasMigratedCurrentPage,
  markCurrentPageMigrated,
  saveNotebookPage,
  type NotebookPageData,
  type NotebookPoint,
  type NotebookStroke,
  type SavedNotebookPage,
} from '../storage/notebookPages';
import { fillRegion } from './floodFill';
import { Modal } from './Modal';
import { MyEntries } from './MyEntries';
import { NotebookStamps } from './NotebookStamps';

/** Local page key. T4 will move this into SQLite without wiping saved art. */
const NOTEBOOK_KEY = 'wonderbook.notebook.v1';

/** Wait until the finger lifts and pauses before writing the page. */
const SAVE_DELAY_MS = 350;

/** T-POLISH13: how long the "Saved to My saves" note stays near the canvas. */
const SAVED_NOTICE_MS = 4000;

/** Saved points are rounded and tiny moves dropped so pages stay small. */
const POINT_DECIMALS = 4;
const MIN_POINT_DISTANCE = 0.002;

/** The light gray pencil for a first sketch before final lines. */
const SKETCH_INK = '#a99f91';

const ERASER_WIDTH = 26;

type Point = NotebookPoint;

type Stroke = NotebookStroke;

type Page = NotebookPageData;

type Tool = 'sketch' | 'thin' | 'medium' | 'thick' | 'eraser' | 'fill';

/** One tap on a stat bar picks 1 to 5. */
const STAT_LEVELS = Array.from(
  { length: CARD_STAT_MAX - CARD_STAT_MIN + 1 },
  (_unused, index) => CARD_STAT_MIN + index,
);

type SaveState = 'saved' | 'saving' | 'error';

const COLORS = [
  { id: 'charcoal', value: '#2b2118' },
  { id: 'red', value: '#c81d3a' },
  { id: 'blue', value: '#1d4ed8' },
  { id: 'green', value: '#15803d' },
  { id: 'orange', value: '#d9531e' },
  { id: 'purple', value: '#6d28d9' },
] as const;

type ColorId = (typeof COLORS)[number]['id'];

const PAPERS = [
  { id: 'cream', value: '#fffdf7' },
  { id: 'sand', value: '#f7e8c6' },
  { id: 'sky', value: '#e4f0fb' },
  { id: 'mint', value: '#e4f5e9' },
] as const;

type PaperId = (typeof PAPERS)[number]['id'];

const BRUSHES: ReadonlyArray<{
  id: Exclude<Tool, 'eraser' | 'fill'>;
  width: number;
  label: string;
}> = [
  { id: 'sketch', width: 2.5, label: copy.notebook.brushSketch },
  { id: 'thin', width: 5, label: copy.notebook.brushThin },
  { id: 'medium', width: 11, label: copy.notebook.brushMedium },
  { id: 'thick', width: 20, label: copy.notebook.brushThick },
];

const PAPER_LABELS: Record<PaperId, string> = {
  cream: copy.notebook.paperCream,
  sand: copy.notebook.paperSand,
  sky: copy.notebook.paperSky,
  mint: copy.notebook.paperMint,
};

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
function readPage(): Page {
  const blank: Page = { paper: PAPERS[0].value, strokes: [] };
  try {
    const raw = window.localStorage.getItem(NOTEBOOK_KEY);
    if (!raw) return blank;
    const parsed = JSON.parse(raw) as Partial<Page> | null;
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
function compactPage(page: Page): Page {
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

type WriteResult = 'ok' | 'full' | 'unavailable';

function isQuotaError(error: unknown): boolean {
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
function writePage(page: Page): WriteResult {
  try {
    window.localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(compactPage(page)));
    return 'ok';
  } catch (error) {
    return isQuotaError(error) ? 'full' : 'unavailable';
  }
}

function toPixels(point: Point, width: number, height: number) {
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

function drawStroke(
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

function paintPage(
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

function pixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, 2.5);
}

/** Render a 600px-wide WebP (JPEG fallback) preview of a saved page. */
function makeThumbnail(page: Page, width: number, height: number): string {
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

type Size = { width: number; height: number };

/**
 * T9c-1: The Field Notebook drawing page. One autosaved current page with six
 * colors, a light sketch pencil, three brush sizes, an eraser and four paper
 * tones. "New page" saves the drawing to the local IndexedDB page list and
 * hands over a blank page, so nothing is ever erased by accident.
 */
type FieldNotebookProps = {
  /** T-FIX26: called right after a drawing or fact card is saved. */
  onProgressChange?: () => void;
};

export function FieldNotebook({ onProgressChange }: FieldNotebookProps) {
  const [page, setPage] = useState<Page>(readPage);
  const [tool, setTool] = useState<Tool>('medium');
  const [color, setColor] = useState<string>(COLORS[0].value);
  const [pagesMigrated, setPagesMigrated] = useState(hasMigratedCurrentPage);
  const [cardOpen, setCardOpen] = useState(false);
  const [entriesOpen, setEntriesOpen] = useState(false);
  const [stampsOpen, setStampsOpen] = useState(false);
  const [cardSaved, setCardSaved] = useState(false);
  const [cardError, setCardError] = useState(false);
  const [cardName, setCardName] = useState('');
  const [cardSpeed, setCardSpeed] = useState(3);
  const [cardSize, setCardSize] = useState(3);
  const [cardHabitat, setCardHabitat] = useState('');
  const [cardFact, setCardFact] = useState('');
  const [cardPreview, setCardPreview] = useState('');
  const [useDrawing, setUseDrawing] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [savedNotice, setSavedNotice] = useState(false);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardSavedRef = useRef<HTMLParagraphElement | null>(null);
  const lastBrushRef = useRef<'thin' | 'medium' | 'thick'>('medium');
  const draftRef = useRef<Stroke | null>(null);
  const firstSaveRef = useRef(true);
  const pageRef = useRef(page);
  pageRef.current = page;
  const pendingSaveRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const migratingRef = useRef(false);
  const savingPageRef = useRef(false);
  const savingCardRef = useRef(false);
  const savedNoticeTimerRef = useRef<number | null>(null);
  /** T-FIX42: what the canvas shows now, so one added stroke draws on top. */
  const paintedRef = useRef<{
    width: number;
    height: number;
    pixelWidth: number;
    pixelHeight: number;
    paper: string;
    strokes: Stroke[];
  } | null>(null);
  const fullPaintCountRef = useRef(0);
  const fillRunCountRef = useRef(0);

  /** Hide the "Saved to My saves" note and drop its timer. */
  const clearSavedNotice = useCallback(() => {
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
      savedNoticeTimerRef.current = null;
    }
    setSavedNotice(false);
  }, []);

  /** T-POLISH13: tell the kid where the drawing went, then let it fade away. */
  const showSavedNotice = useCallback(() => {
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
    }
    setSavedNotice(true);
    savedNoticeTimerRef.current = window.setTimeout(() => {
      savedNoticeTimerRef.current = null;
      setSavedNotice(false);
    }, SAVED_NOTICE_MS);
  }, []);

  useEffect(
    () => () => {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
    },
    [],
  );

  /** T-FIX37a: bring the "Card saved." line into view after the form closes. */
  useEffect(() => {
    if (!cardSaved) return;
    // Wait one frame so the closed dialog has handed scrolling back to the page.
    const frame = window.requestAnimationFrame(() => {
      cardSavedRef.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [cardSaved]);

  const closeCard = useCallback(() => {
    setCardError(false);
    setCardOpen(false);
  }, []);
  const closeEntries = useCallback(() => setEntriesOpen(false), []);

  const closeStamps = useCallback(() => setStampsOpen(false), []);

  const flushPendingSave = useCallback((updateState: boolean) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!pendingSaveRef.current) return;
    pendingSaveRef.current = false;
    const result = writePage(pageRef.current);
    if (updateState) {
      setSaveState(result === 'full' ? 'error' : 'saved');
    }
  }, []);

  // Autosave after each stroke or paper change, debounced.
  useEffect(() => {
    if (firstSaveRef.current) {
      firstSaveRef.current = false;
      return;
    }
    pendingSaveRef.current = true;
    setSaveState('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      pendingSaveRef.current = false;
      const result = writePage(page);
      setSaveState(result === 'full' ? 'error' : 'saved');
    }, SAVE_DELAY_MS);
  }, [page]);

  // Never lose a stroke drawn just before switching tabs or hiding the app.
  useEffect(() => {
    const handlePageHide = () => flushPendingSave(true);
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingSave(true);
    };
    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      flushPendingSave(false);
    };
  }, [flushPendingSave]);

  // Track the CSS box so the bitmap stays sharp on every screen size.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const measure = () => {
      const rect = canvas.getBoundingClientRect();
      setSize((prev) =>
        Math.abs(prev.width - rect.width) < 1 &&
        Math.abs(prev.height - rect.height) < 1
          ? prev
          : { width: rect.width, height: rect.height },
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
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;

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
      drawStroke(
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
  }, [page, size]);

  // First run copies the old autosaved page into the saved pages list once.
  useEffect(() => {
    if (pagesMigrated || migratingRef.current) return;
    if (size.width <= 0 || size.height <= 0) return;
    migratingRef.current = true;
    const current = pageRef.current;
    if (current.strokes.length === 0) {
      markCurrentPageMigrated();
      setPagesMigrated(true);
      return;
    }
    const thumbnail = makeThumbnail(current, size.width, size.height);
    const snapshot = compactPage(current);
    void saveNotebookPage({
      paper: snapshot.paper,
      strokes: snapshot.strokes,
      thumbnail,
    }).then((saved) => {
      if (saved) {
        markCurrentPageMigrated();
        setPagesMigrated(true);
      } else {
        migratingRef.current = false;
      }
    });
  }, [pagesMigrated, size.height, size.width]);

  const drawLive = useCallback((draw: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const ratio = pixelRatio();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(ctx);
  }, []);

  const activeStroke = (): Pick<Stroke, 'color' | 'width' | 'erase'> => {
    if (tool === 'eraser') {
      return { color: color, width: ERASER_WIDTH, erase: true };
    }
    const brush = BRUSHES.find((entry) => entry.id === tool) ?? BRUSHES[2];
    return {
      color: tool === 'sketch' ? SKETCH_INK : color,
      width: brush.width,
      erase: false,
    };
  };


  const pointFromEvent = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.width === 0 ? 0 : (event.clientX - rect.left) / rect.width;
    const y = rect.height === 0 ? 0 : (event.clientY - rect.top) / rect.height;
    return {
      x: Math.min(1, Math.max(0, x)),
      y: Math.min(1, Math.max(0, y)),
    };
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (size.width === 0 || size.height === 0) return;

    const point = pointFromEvent(event);
    if (tool === 'fill') {
      playSound('tap');
      void hapticTap();
      const fillStroke: Stroke = {
        color,
        width: 1,
        erase: false,
        fill: true,
        points: [point],
      };
      setPage((prev) => ({
        ...prev,
        strokes: [...prev.strokes, fillStroke],
      }));
      return;
    }

    const canvas = event.currentTarget;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Older WebViews may skip capture; drawing still follows pointer moves.
    }

    const stroke: Stroke = {
      ...activeStroke(),
      points: [point],
    };
    draftRef.current = stroke;

    // Show the first dot right away so a tap leaves a mark.
    drawLive((ctx) => {
      drawStroke(
        ctx,
        size.width,
        size.height,
        stroke,
        page.paper,
      );
    });
  };

  const handlePointerMove = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ) => {
    const draft = draftRef.current;
    if (!draft) return;
    const next = pointFromEvent(event);
    const prev = draft.points[draft.points.length - 1];
    if (
      prev &&
      Math.abs(prev.x - next.x) < 0.0008 &&
      Math.abs(prev.y - next.y) < 0.0008
    ) {
      return;
    }
    draft.points.push(next);

    // Draw just the new segment for smooth, low-cost live ink.
    drawLive((ctx) => {
      ctx.strokeStyle = draft.erase ? page.paper : draft.color;
      ctx.lineWidth = draft.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const from = toPixels(prev, size.width, size.height);
      const to = toPixels(next, size.width, size.height);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    });
  };

  const finishStroke = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ) => {
    const draft = draftRef.current;
    if (!draft) return;
    draftRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture was never taken; nothing to release.
    }
    setPage((prev) => ({
      ...prev,
      strokes: [...prev.strokes, draft],
    }));
  };

  const pickColor = (value: string) => {
    playSound('tap');
    void hapticTap();
    setColor(value);
    // A color pick while erasing or sketching goes back to the last brush size.
    if (tool === 'eraser' || tool === 'sketch') setTool(lastBrushRef.current);
  };

  const pickTool = (next: Tool) => {
    playSound('tap');
    void hapticTap();
    if (next === 'thin' || next === 'medium' || next === 'thick') {
      lastBrushRef.current = next;
    }
    setTool(next);
  };

  const pickPaper = (value: string) => {
    playSound('tap');
    void hapticTap();
    setPage((prev) => (prev.paper === value ? prev : { ...prev, paper: value }));
  };

  const undo = () => {
    if (page.strokes.length === 0) return;
    playSound('tap');
    void hapticTap();
    setPage((prev) => ({ ...prev, strokes: prev.strokes.slice(0, -1) }));
  };

  const startNewPage = () => {
    if (savingPageRef.current) return;
    playSound('tap');
    void hapticTap();
    const current = pageRef.current;
    if (current.strokes.length === 0) return;
    if (size.width <= 0 || size.height <= 0) return;
    savingPageRef.current = true;
    setSaveState('saving');
    const thumbnail = makeThumbnail(current, size.width, size.height);
    const snapshot = compactPage(current);
    void saveNotebookPage({
      paper: snapshot.paper,
      strokes: snapshot.strokes,
      thumbnail,
    }).then((saved) => {
      savingPageRef.current = false;
      if (!saved) {
        setSaveState('error');
        return;
      }
      pendingSaveRef.current = false;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setPage((prev) => ({ paper: prev.paper, strokes: [] }));
      setSaveState('saved');
      showSavedNotice();
      onProgressChange?.();
    });
  };

  const keepDrawing = useCallback((saved: SavedNotebookPage) => {
    pendingSaveRef.current = false;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setEntriesOpen(false);
    setSaveState('saving');
    setPage({ paper: saved.paper, strokes: saved.strokes });
  }, []);

  const openCard = () => {
    playSound('tap');
    void hapticTap();
    const current = pageRef.current;
    const hasDrawing = current.strokes.length > 0;
    const preview =
      hasDrawing && size.width > 0 && size.height > 0
        ? makeThumbnail(current, size.width, size.height)
        : '';
    setCardPreview(preview);
    setUseDrawing(preview !== '');
    setCardError(false);
    setCardSaved(false);
    setCardOpen(true);
  };

  const openEntries = () => {
    playSound('tap');
    void hapticTap();
    clearSavedNotice();
    setCardSaved(false);
    setEntriesOpen(true);
  };

  const openStamps = () => {
    playSound('tap');
    void hapticTap();
    setCardSaved(false);
    setStampsOpen(true);
  };

  const saveCard = async () => {
    if (!cardName.trim() || !cardFact.trim() || savingCardRef.current) return;
    savingCardRef.current = true;
    setCardError(false);
    const current = pageRef.current;
    let pageId: string | undefined;
    if (
      useDrawing &&
      cardPreview &&
      current.strokes.length > 0 &&
      size.width > 0 &&
      size.height > 0
    ) {
      const snapshot = compactPage(current);
      const savedPage = await saveNotebookPage({
        paper: snapshot.paper,
        strokes: snapshot.strokes,
        thumbnail: cardPreview,
      });
      if (savedPage) pageId = savedPage.id;
    }
    const { saved } = addNotebookCard({
      title: cardName,
      speed: cardSpeed,
      size: cardSize,
      habitat: cardHabitat,
      funFact: cardFact,
      pageId,
    });
    savingCardRef.current = false;
    playSound(saved ? 'favorite-on' : 'tap');
    void hapticTap();
    if (!saved) {
      setCardError(true);
      return;
    }
    setCardError(false);
    setCardSaved(true);
    setCardName('');
    setCardSpeed(3);
    setCardSize(3);
    setCardHabitat('');
    setCardFact('');
    setCardPreview('');
    setUseDrawing(false);
    setCardOpen(false);
    onProgressChange?.();
  };

  const statusText =
    saveState === 'error'
      ? copy.notebook.saveFailed
      : saveState === 'saving'
        ? copy.notebook.saving
        : copy.notebook.saved;

  const strokeCount = page.strokes.length;
  const currentPaperId =
    PAPERS.find((entry) => entry.value === page.paper)?.id ?? 'cream';
  const canSaveCard = Boolean(cardName.trim() && cardFact.trim());
  const cardSaveHint = canSaveCard
    ? ''
    : !cardName.trim() && !cardFact.trim()
      ? copy.notebook.cardMissingBoth
      : !cardName.trim()
        ? copy.notebook.cardMissingName
        : copy.notebook.cardMissingFact;

  return (
    <div
      className="notebook"
      data-notebook
      data-notebook-migrated={pagesMigrated ? 'true' : 'false'}
    >
      <div
        className="notebook__board"
        data-notebook-board
        data-notebook-strokes={strokeCount}
        data-notebook-paper={currentPaperId}
      >
        <div
          className="notebook__rail"
          role="group"
          aria-label={copy.notebook.toolsLabel}
          data-notebook-tools
        >
          <div className="notebook__field">
            <span className="notebook__label">{copy.notebook.groupColor}</span>
            <div
              className="notebook__group"
              role="group"
              aria-label={copy.notebook.colorsLabel}
              data-notebook-colors
            >
              {COLORS.map((entry) => {
                const isActive =
                  tool !== 'eraser' &&
                  tool !== 'sketch' &&
                  color === entry.value;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className="notebook__swatch wb-btn wb-btn--ghost"
                    style={{ '--swatch': entry.value } as CSSProperties}
                    data-notebook-color={entry.id}
                    aria-pressed={isActive}
                    aria-label={copy.notebook.colors[entry.id as ColorId]}
                    onClick={() => pickColor(entry.value)}
                  >
                    <span className="notebook__swatch-dot" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="notebook__field">
            <span className="notebook__label">{copy.notebook.groupSize}</span>
            <div
              className="notebook__group"
              role="group"
              aria-label={copy.notebook.brushesLabel}
              data-notebook-brushes
            >
              {BRUSHES.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="notebook__tool wb-btn wb-btn--ghost"
                  data-notebook-brush={entry.id}
                  aria-pressed={tool === entry.id}
                  aria-label={entry.label}
                  onClick={() => pickTool(entry.id)}
                >
                  <span
                    className="notebook__brush-dot"
                    style={{
                      width: Math.max(4, Math.min(22, entry.width)),
                      height: Math.max(4, Math.min(22, entry.width)),
                      background:
                        entry.id === 'sketch' ? SKETCH_INK : color,
                    }}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="notebook__field">
            <span className="notebook__label">{copy.notebook.groupTools}</span>
            <div
              className="notebook__group"
              role="group"
              aria-label={copy.notebook.groupTools}
              data-notebook-tool-group
            >
              <button
                type="button"
                className="notebook__tool wb-btn wb-btn--ghost"
                data-notebook-brush="eraser"
                aria-pressed={tool === 'eraser'}
                aria-label={copy.notebook.eraser}
                onClick={() => pickTool('eraser')}
              >
                <Eraser weight="duotone" aria-hidden="true" focusable="false" />
              </button>
              <button
                type="button"
                className="notebook__tool wb-btn wb-btn--ghost"
                data-notebook-brush="fill"
                data-notebook-fill
                aria-pressed={tool === 'fill'}
                aria-label={copy.notebook.fillBucket}
                onClick={() => pickTool('fill')}
              >
                <PaintBucket
                  weight="duotone"
                  aria-hidden="true"
                  focusable="false"
                />
              </button>
            </div>
          </div>

          <div className="notebook__field">
            <span className="notebook__label">{copy.notebook.groupPaper}</span>
            <div
              className="notebook__group"
              role="group"
              aria-label={copy.notebook.paperLabel}
              data-notebook-papers
            >
              {PAPERS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="notebook__swatch notebook__swatch--paper wb-btn wb-btn--ghost"
                  style={{ '--swatch': entry.value } as CSSProperties}
                  data-notebook-paper-swatch={entry.id}
                  aria-pressed={page.paper === entry.value}
                  aria-label={PAPER_LABELS[entry.id]}
                  onClick={() => pickPaper(entry.value)}
                >
                  <span className="notebook__swatch-dot" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          <div className="notebook__group notebook__group--actions">
            <button
              type="button"
              className="wb-btn wb-btn--ghost notebook__action"
              data-notebook-undo
              disabled={strokeCount === 0}
              onClick={undo}
            >
              <ArrowCounterClockwise
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.notebook.undo}</span>
            </button>
            <button
              type="button"
              className="wb-btn wb-btn--ghost notebook__action"
              data-notebook-new
              onClick={startNewPage}
            >
              <Plus weight="bold" aria-hidden="true" focusable="false" />
              <span>{copy.notebook.newPage}</span>
            </button>
            <button
              type="button"
              className="wb-btn wb-btn--ghost notebook__action"
              data-notebook-card-open
              aria-haspopup="dialog"
              onClick={openCard}
            >
              <NotePencil
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.notebook.factCard}</span>
            </button>
            <button
              type="button"
              className="wb-btn wb-btn--ghost notebook__action"
              data-notebook-stamps
              aria-haspopup="dialog"
              onClick={openStamps}
            >
              <Stamp weight="bold" aria-hidden="true" focusable="false" />
              <span>{copy.notebook.stamps}</span>
            </button>
            <button
              type="button"
              className="wb-btn wb-btn--ghost notebook__action"
              data-notebook-entries
              aria-haspopup="dialog"
              onClick={openEntries}
            >
              <Books
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.notebook.entries}</span>
            </button>
          </div>
        </div>

        <div
          className="notebook__stage"
          style={{ '--paper': page.paper } as CSSProperties}
        >
          <canvas
            ref={canvasRef}
            className="notebook__canvas"
            data-notebook-canvas
            role="img"
            aria-label={copy.notebook.canvasLabel}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
          />
          {strokeCount === 0 && (
            <p className="notebook__hint" data-notebook-hint>
              {copy.notebook.emptyHint}
            </p>
          )}
          {savedNotice && (
            <div
              className="notebook__saved"
              role="status"
              data-notebook-saved-notice
            >
              <span className="notebook__saved-text">
                {copy.notebook.savedToSaves}
              </span>
              <button
                type="button"
                className="wb-btn wb-btn--gold notebook__saved-open"
                data-notebook-saved-open
                onClick={openEntries}
              >
                {copy.notebook.savedOpen}
              </button>
            </div>
          )}
        </div>
      </div>

      <p
        className="notebook__status"
        role="status"
        data-notebook-status={saveState}
      >
        {statusText}
      </p>

      {cardSaved && (
        <p
          ref={cardSavedRef}
          className="notebook__card-saved"
          role="status"
          data-notebook-card-status="saved"
        >
          {copy.notebook.cardSaved}
        </p>
      )}

      {cardOpen && (
        <Modal
          variant="dialog"
          panelClassName="overlay__panel--sheet"
          labelledBy="notebook-card-title"
          onClose={closeCard}
        >
          <div className="overlay__sheet-body" data-notebook-card-body>
          <h2 className="overlay__title" id="notebook-card-title">
            {copy.notebook.cardTitle}
          </h2>
          <form
            className="notebook__card-form"
            data-notebook-card-form
            onSubmit={(event) => {
              event.preventDefault();
              void saveCard();
            }}
          >
            {cardError && (
              <p
                className="notebook__card-error"
                role="alert"
                data-notebook-card-error
              >
                {copy.notebook.cardSaveFailed}
              </p>
            )}

            {cardPreview && strokeCount > 0 && (
              <div className="notebook__card-picture" data-notebook-card-picture>
                <span className="notebook__field-label">
                  {copy.notebook.cardPictureLabel}
                </span>
                <img
                  className="notebook__card-preview"
                  data-notebook-card-preview
                  data-enabled={useDrawing}
                  src={cardPreview}
                  alt={copy.notebook.cardPictureAlt}
                />
                <button
                  type="button"
                  role="switch"
                  aria-checked={useDrawing}
                  className="notebook__switch"
                  data-notebook-card-use-drawing
                  onClick={() => {
                    playSound('tap');
                    void hapticTap();
                    setUseDrawing((value) => !value);
                  }}
                >
                  <span className="notebook__switch-track" aria-hidden="true">
                    <span className="notebook__switch-thumb" />
                  </span>
                  <span>{copy.notebook.cardUseDrawing}</span>
                </button>
              </div>
            )}

            <label className="notebook__field">
              <span className="notebook__field-label">
                {copy.notebook.cardNameLabel}
              </span>
              <input
                className="notebook__input"
                data-notebook-card-name
                type="text"
                autoComplete="off"
                maxLength={40}
                placeholder={copy.notebook.cardNamePlaceholder}
                value={cardName}
                onChange={(event) => setCardName(event.target.value)}
                required
              />
            </label>

            <fieldset className="notebook__stat">
              <legend className="notebook__field-label">
                {copy.notebook.cardSpeed}
              </legend>
              <div
                className="notebook__stat-bar"
                role="group"
                aria-label={copy.notebook.cardSpeed}
              >
                {STAT_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className="notebook__stat-pip"
                    data-notebook-speed={level}
                    data-filled={level <= cardSpeed}
                    aria-pressed={cardSpeed === level}
                    aria-label={format(copy.notebook.cardStatLevel, {
                      stat: copy.notebook.cardSpeed,
                      level,
                    })}
                    onClick={() => {
                      playSound('tap');
                      void hapticTap();
                      setCardSpeed(level);
                    }}
                  >
                    <span className="notebook__stat-mark" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="notebook__stat">
              <legend className="notebook__field-label">
                {copy.notebook.cardSize}
              </legend>
              <div
                className="notebook__stat-bar"
                role="group"
                aria-label={copy.notebook.cardSize}
              >
                {STAT_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className="notebook__stat-pip"
                    data-notebook-size={level}
                    data-filled={level <= cardSize}
                    aria-pressed={cardSize === level}
                    aria-label={format(copy.notebook.cardStatLevel, {
                      stat: copy.notebook.cardSize,
                      level,
                    })}
                    onClick={() => {
                      playSound('tap');
                      void hapticTap();
                      setCardSize(level);
                    }}
                  >
                    <span className="notebook__stat-mark" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="notebook__field">
              <span className="notebook__field-label">
                {copy.notebook.cardHabitatLabel}
              </span>
              <input
                className="notebook__input"
                data-notebook-card-habitat
                type="text"
                autoComplete="off"
                maxLength={60}
                placeholder={copy.notebook.cardHabitatPlaceholder}
                value={cardHabitat}
                onChange={(event) => setCardHabitat(event.target.value)}
              />
            </label>

            <label className="notebook__field">
              <span className="notebook__field-label">
                {copy.notebook.cardFactLabel}
              </span>
              <textarea
                className="notebook__input notebook__input--fact"
                data-notebook-card-fact
                rows={2}
                maxLength={180}
                placeholder={copy.notebook.cardFactPlaceholder}
                value={cardFact}
                onChange={(event) => setCardFact(event.target.value)}
              />
            </label>

            <div className="notebook__confirm">
              <button
                type="submit"
                className="wb-btn wb-btn--gold notebook__confirm-btn"
                data-notebook-card-save
                disabled={!canSaveCard}
              >
                {copy.notebook.cardSave}
              </button>
              {!canSaveCard && (
                <p
                  className="notebook__field-hint"
                  data-notebook-card-hint
                  aria-live="polite"
                >
                  {cardSaveHint}
                </p>
              )}
              <button
                type="button"
                className="wb-btn wb-btn--ghost notebook__confirm-btn"
                data-notebook-card-cancel
                onClick={closeCard}
              >
                {copy.notebook.cardCancel}
              </button>
            </div>
          </form>
          </div>
        </Modal>
      )}

      {entriesOpen && (
        <MyEntries onClose={closeEntries} onKeepDrawing={keepDrawing} />
      )}

      {stampsOpen && <NotebookStamps onClose={closeStamps} />}
    </div>
  );
}
