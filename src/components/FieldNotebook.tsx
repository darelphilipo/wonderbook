import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  hasMigratedCurrentPage,
  markCurrentPageMigrated,
  saveNotebookPage,
  type SavedNotebookPage,
} from '../storage/notebookPages';
import {
  compactPage,
  PAPERS,
  readPage,
  writePage,
} from '../storage/notebookDraft';
import { FactCardForm } from './FactCardForm';
import { MyEntries } from './MyEntries';
import { NotebookStamps } from './NotebookStamps';
import {
  BRUSHES,
  COLORS,
  NotebookTools,
  type Tool,
} from './NotebookTools';
import {
  drawStroke,
  makeThumbnail,
  paintPage,
  pixelRatio,
  SKETCH_INK,
  toPixels,
  type Page,
  type Point,
  type Stroke,
} from './notebookCanvas';

/** Wait until the finger lifts and pauses before writing the page. */
const SAVE_DELAY_MS = 350;

/** T-POLISH13: how long the "Saved to My saves" note stays near the canvas. */
const SAVED_NOTICE_MS = 4000;

const ERASER_WIDTH = 26;

type SaveState = 'saved' | 'saving' | 'error';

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
  const [cardPreview, setCardPreview] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [savedNotice, setSavedNotice] = useState(false);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastBrushRef = useRef<'thin' | 'medium' | 'thick'>('medium');
  const draftRef = useRef<Stroke | null>(null);
  const firstSaveRef = useRef(true);
  const pageRef = useRef(page);
  pageRef.current = page;
  const pendingSaveRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const migratingRef = useRef(false);
  const savingPageRef = useRef(false);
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

  const closeCard = useCallback(() => setCardOpen(false), []);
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

  /** T9c-2: save the drawing as a notebook page for the card's picture. */
  const saveCardDrawing = async (): Promise<string | undefined> => {
    const current = pageRef.current;
    if (
      !cardPreview ||
      current.strokes.length === 0 ||
      size.width <= 0 ||
      size.height <= 0
    ) {
      return undefined;
    }
    const snapshot = compactPage(current);
    const savedPage = await saveNotebookPage({
      paper: snapshot.paper,
      strokes: snapshot.strokes,
      thumbnail: cardPreview,
    });
    return savedPage?.id;
  };

  const handleCardSaved = () => {
    setCardSaved(true);
    setCardPreview('');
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
        <NotebookTools
          tool={tool}
          color={color}
          paper={page.paper}
          strokeCount={strokeCount}
          onPickColor={pickColor}
          onPickTool={pickTool}
          onPickPaper={pickPaper}
          onUndo={undo}
          onNewPage={startNewPage}
          onOpenCard={openCard}
          onOpenStamps={openStamps}
          onOpenEntries={openEntries}
        />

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

      <FactCardForm
        variant="notebook"
        open={cardOpen}
        photo={
          cardPreview && strokeCount > 0
            ? { src: cardPreview, alt: copy.notebook.cardPictureAlt }
            : undefined
        }
        saveDrawing={saveCardDrawing}
        saved={cardSaved}
        onClose={closeCard}
        onSaved={handleCardSaved}
      />

      {entriesOpen && (
        <MyEntries onClose={closeEntries} onKeepDrawing={keepDrawing} />
      )}

      {stampsOpen && <NotebookStamps onClose={closeStamps} />}
    </div>
  );
}
