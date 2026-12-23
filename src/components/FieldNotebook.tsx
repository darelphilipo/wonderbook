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
  removeNotebookPage,
  saveNotebookPage,
  type SavedNotebookPage,
  type SaveNotebookPageResult,
} from '../storage/notebookPages';
import { loadNotebookCards } from '../storage/cards';
import {
  compactPage,
  PAPERS,
  readPage,
  writePage,
  type WriteResult,
} from '../storage/notebookDraft';
import { FactCardForm } from './FactCardForm';
import { MyEntries } from './MyEntries';
import { NotebookActions } from './NotebookActions';
import { NotebookSavedNotice } from './NotebookSavedNotice';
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
const SAVED_NOTICE_MS = 6000;

const ERASER_WIDTH = 26;

type SaveState = 'saved' | 'saving' | 'error' | 'full';

/** T-FIX47: a blocked or full storage is never shown as saved. */
function saveStateForWrite(result: WriteResult): SaveState {
  return result === 'ok' ? 'saved' : 'error';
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
  /** T-FIX59: true while a celebration card is on screen, so the saved note waits. */
  celebrationOpen?: boolean;
  /** T-FIX59: tells App when the kid is touching the drawing canvas. */
  onDrawingChange?: (drawing: boolean) => void;
};

export function FieldNotebook({
  onProgressChange,
  celebrationOpen = false,
  onDrawingChange,
}: FieldNotebookProps) {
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
  const savedNoticePendingRef = useRef(false);
  const celebrationOpenRef = useRef(celebrationOpen);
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
    savedNoticePendingRef.current = false;
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
      savedNoticeTimerRef.current = null;
    }
    setSavedNotice(false);
  }, []);

  /** Start the full 6 seconds again for the saved note. */
  const armSavedNoticeTimer = useCallback(() => {
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
    }
    savedNoticeTimerRef.current = window.setTimeout(() => {
      savedNoticeTimerRef.current = null;
      savedNoticePendingRef.current = false;
      setSavedNotice(false);
    }, SAVED_NOTICE_MS);
  }, []);

  /** T-POLISH13: tell the kid where the drawing went, then let it fade away. */
  const showSavedNotice = useCallback(() => {
    savedNoticePendingRef.current = true;
    // T-FIX59: the First Drawing card takes the same phone spot, so the saved
    // note waits and then gets its full 6 seconds after the card closes.
    if (celebrationOpenRef.current) {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
      setSavedNotice(false);
      return;
    }
    setSavedNotice(true);
    armSavedNoticeTimer();
  }, [armSavedNoticeTimer]);

  // T-FIX59: pause the saved note while a celebration card is open and start
  // its full time again once the card closes.
  useEffect(() => {
    celebrationOpenRef.current = celebrationOpen;
    if (celebrationOpen) {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
      setSavedNotice(false);
      return;
    }
    if (savedNoticePendingRef.current) {
      setSavedNotice(true);
      armSavedNoticeTimer();
    }
  }, [celebrationOpen, armSavedNoticeTimer]);

  useEffect(
    () => () => {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
    },
    [],
  );

  // T-FIX59: leaving the Notebook always clears the active drawing flag.
  useEffect(
    () => () => {
      onDrawingChange?.(false);
    },
    [onDrawingChange],
  );

  const closeCard = useCallback(() => setCardOpen(false), []);
  const closeEntries = useCallback(() => setEntriesOpen(false), []);

  const closeStamps = useCallback(() => setStampsOpen(false), []);

  /** Drop a queued autosave so the next write starts from a clean slate. */
  const clearPendingSave = useCallback(() => {
    pendingSaveRef.current = false;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const flushPendingSave = useCallback((updateState: boolean) => {
    const hadPending = pendingSaveRef.current;
    clearPendingSave();
    if (!hadPending) return;
    const result = writePage(pageRef.current);
    if (updateState) setSaveState(saveStateForWrite(result));
  }, [clearPendingSave]);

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
      setSaveState(saveStateForWrite(result));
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
    }).then(({ page: saved }) => {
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
    onDrawingChange?.(true);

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
    onDrawingChange?.(false);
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

  /** Save what is on the canvas as its own page; New page and Keep drawing share this. */
  const saveCurrentPage = useCallback(async (): Promise<SaveNotebookPageResult> => {
    const current = pageRef.current;
    if (current.strokes.length === 0) return { page: null, full: false };
    if (size.width <= 0 || size.height <= 0) return { page: null, full: false };
    const thumbnail = makeThumbnail(current, size.width, size.height);
    const snapshot = compactPage(current);
    return saveNotebookPage({
      paper: snapshot.paper,
      strokes: snapshot.strokes,
      thumbnail,
    });
  }, [size.height, size.width]);

  const startNewPage = () => {
    if (savingPageRef.current) return;
    playSound('tap');
    void hapticTap();
    if (pageRef.current.strokes.length === 0) return;
    if (size.width <= 0 || size.height <= 0) return;
    savingPageRef.current = true;
    setSaveState('saving');
    void saveCurrentPage().then((result) => {
      savingPageRef.current = false;
      if (!result.page) {
        setSaveState(result.full ? 'full' : 'error');
        return;
      }
      clearPendingSave();
      setPage((prev) => ({ paper: prev.paper, strokes: [] }));
      setSaveState('saved');
      showSavedNotice();
      onProgressChange?.();
    });
  };

  /**
   * T-FIX47: Keep drawing never loses a picture. First the canvas is saved as
   * its own page, then the picked drawing becomes the current page, then the
   * picked page leaves My saves only when no Fact Card uses its picture.
   * A failed save changes nothing and keeps the viewer open.
   */
  const keepDrawing = useCallback(
    async (saved: SavedNotebookPage): Promise<boolean> => {
      if (savingPageRef.current) return false;
      savingPageRef.current = true;
      setSaveState('saving');
      try {
        let savedCurrent = false;
        if (pageRef.current.strokes.length > 0) {
          const copyOfCurrent = await saveCurrentPage();
          if (!copyOfCurrent.page) {
            setSaveState(copyOfCurrent.full ? 'full' : 'error');
            return false;
          }
          savedCurrent = true;
        }

        const result = writePage({
          paper: saved.paper,
          strokes: saved.strokes,
        });
        if (result !== 'ok') {
          setSaveState('error');
          return false;
        }
        clearPendingSave();

        // A card that uses this picture keeps its saved copy, so the kid works
        // on a copy instead of losing the card's picture.
        const usedByCard = loadNotebookCards().some(
          (card) => card.pageId === saved.id,
        );
        if (!usedByCard) await removeNotebookPage(saved.id);

        setPage({ paper: saved.paper, strokes: saved.strokes });
        setSaveState('saved');
        setEntriesOpen(false);
        if (savedCurrent) onProgressChange?.();
        return true;
      } finally {
        savingPageRef.current = false;
      }
    },
    [clearPendingSave, onProgressChange, saveCurrentPage],
  );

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
  const saveCardDrawing = async (): Promise<{
    pageId?: string;
    full?: boolean;
    failed?: boolean;
  }> => {
    const current = pageRef.current;
    if (
      !cardPreview ||
      current.strokes.length === 0 ||
      size.width <= 0 ||
      size.height <= 0
    ) {
      return {};
    }
    const snapshot = compactPage(current);
    const result = await saveNotebookPage({
      paper: snapshot.paper,
      strokes: snapshot.strokes,
      thumbnail: cardPreview,
    });
    if (result.page) return { pageId: result.page.id };
    return result.full ? { full: true } : { failed: true };
  };

  const handleCardSaved = () => {
    setCardSaved(true);
    setCardPreview('');
    onProgressChange?.();
  };

  const statusText =
    saveState === 'error'
      ? copy.notebook.saveFailed
      : saveState === 'full'
        ? copy.notebook.savesFull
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
        <div className="notebook__side">
          <NotebookTools
            tool={tool}
            color={color}
            paper={page.paper}
            onPickColor={pickColor}
            onPickTool={pickTool}
            onPickPaper={pickPaper}
          />
          <NotebookActions
            strokeCount={strokeCount}
            onUndo={undo}
            onNewPage={startNewPage}
            onOpenCard={openCard}
            onOpenStamps={openStamps}
            onOpenEntries={openEntries}
          />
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
          {savedNotice && <NotebookSavedNotice onOpen={openEntries} />}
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
            ? {
                src: cardPreview,
                alt: copy.notebook.cardPictureAlt,
                paper: page.paper,
              }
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
