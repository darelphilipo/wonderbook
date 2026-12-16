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
  Eraser,
  Plus,
} from '@phosphor-icons/react';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';

/** Local page key. T4 will move this into SQLite without wiping saved art. */
const NOTEBOOK_KEY = 'wonderbook.notebook.v1';

/** Older lines fall off past this so one saved page stays small and fast. */
const MAX_STROKES = 240;

/** Wait until the finger lifts and pauses before writing the page. */
const SAVE_DELAY_MS = 350;

/** The light gray pencil for a first sketch before final lines. */
const SKETCH_INK = '#a99f91';

const ERASER_WIDTH = 26;

type Point = { x: number; y: number };

type Stroke = {
  color: string;
  width: number;
  erase: boolean;
  points: Point[];
};

type Page = {
  paper: string;
  strokes: Stroke[];
};

type Tool = 'sketch' | 'thin' | 'medium' | 'thick' | 'eraser';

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
  id: Exclude<Tool, 'eraser'>;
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
      ? parsed!.strokes.filter(isStroke).slice(-MAX_STROKES)
      : [];
    return { paper, strokes };
  } catch {
    return blank;
  }
}

/** Returns false when the WebView blocks storage, so the page can say so. */
function writePage(page: Page): boolean {
  try {
    window.localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(page));
    return true;
  } catch {
    return false;
  }
}

function toPixels(point: Point, width: number, height: number) {
  return { x: point.x * width, y: point.y * height };
}

function drawStroke(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stroke: Stroke,
  paper: string,
): void {
  const { points } = stroke;
  if (points.length === 0) return;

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
): void {
  ctx.save();
  ctx.fillStyle = page.paper;
  ctx.fillRect(0, 0, width, height);
  for (const stroke of page.strokes) {
    drawStroke(ctx, width, height, stroke, page.paper);
  }
  ctx.restore();
}

function pixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, 2.5);
}

type Size = { width: number; height: number };

/**
 * T9a: The Field Notebook drawing page. One autosaved page with six colors,
 * a light sketch pencil, three brush sizes, an eraser and four paper tones.
 * Everything stays on device under `wonderbook.notebook.v1`. "New card" asks
 * first through a Back-aware dialog so a kid never loses a drawing by accident.
 */
export function FieldNotebook() {
  const [page, setPage] = useState<Page>(readPage);
  const [tool, setTool] = useState<Tool>('medium');
  const [color, setColor] = useState<string>(COLORS[0].value);
  const [newCardOpen, setNewCardOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draftRef = useRef<Stroke | null>(null);
  const firstSaveRef = useRef(true);

  const closeNewCard = useCallback(() => setNewCardOpen(false), []);

  // Autosave after each stroke or paper change, debounced.
  useEffect(() => {
    if (firstSaveRef.current) {
      firstSaveRef.current = false;
      return;
    }
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      setSaveState(writePage(page) ? 'saved' : 'error');
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [page]);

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

  // Repaint the whole page whenever the strokes, paper or canvas size change.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;

    const ratio = pixelRatio();
    const pixelWidth = Math.round(size.width * ratio);
    const pixelHeight = Math.round(size.height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintPage(ctx, size.width, size.height, page);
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

    const canvas = event.currentTarget;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Older WebViews may skip capture; drawing still follows pointer moves.
    }

    const stroke: Stroke = {
      ...activeStroke(),
      points: [pointFromEvent(event)],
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
      strokes: [...prev.strokes, draft].slice(-MAX_STROKES),
    }));
  };

  const pickColor = (value: string) => {
    playSound('tap');
    void hapticTap();
    setColor(value);
    // A color pick while erasing or sketching switches back to a brush.
    if (tool === 'eraser' || tool === 'sketch') setTool('medium');
  };

  const pickTool = (next: Tool) => {
    playSound('tap');
    void hapticTap();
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

  const startNewCard = () => {
    playSound('tap');
    void hapticTap();
    setPage((prev) => ({ ...prev, strokes: [] }));
    setNewCardOpen(false);
  };

  const openNewCard = () => {
    playSound('tap');
    void hapticTap();
    setNewCardOpen(true);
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

  return (
    <div className="notebook" data-notebook>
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
          </div>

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
              aria-haspopup="dialog"
              onClick={openNewCard}
            >
              <Plus weight="bold" aria-hidden="true" focusable="false" />
              <span>{copy.notebook.newCard}</span>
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
        </div>
      </div>

      <p
        className="notebook__status"
        role="status"
        data-notebook-status={saveState}
      >
        {statusText}
      </p>

      {newCardOpen && (
        <Modal
          variant="dialog"
          labelledBy="notebook-new-title"
          describedBy="notebook-new-body"
          onClose={closeNewCard}
        >
          <h2 className="overlay__title" id="notebook-new-title">
            {copy.notebook.confirmTitle}
          </h2>
          <p className="overlay__body" id="notebook-new-body">
            {copy.notebook.confirmBody}
          </p>
          <div className="notebook__confirm">
            <button
              type="button"
              className="wb-btn wb-btn--gold notebook__confirm-btn"
              data-notebook-confirm-keep
              onClick={closeNewCard}
            >
              {copy.notebook.confirmKeep}
            </button>
            <button
              type="button"
              className="wb-btn wb-btn--ghost notebook__confirm-btn"
              data-notebook-confirm-start
              onClick={startNewCard}
            >
              {copy.notebook.confirmStart}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
