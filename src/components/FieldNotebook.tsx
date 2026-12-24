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
  type NotebookStamp,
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
import { NotebookStampPicker } from './NotebookStampPicker';
import {
  BRUSHES,
  COLORS,
  NotebookTools,
  type Tool,
} from './NotebookTools';
import { useNotebookCanvas } from '../hooks/useNotebookCanvas';
import { useSavedNotice } from '../hooks/useSavedNotice';
import {
  drawStroke,
  makeThumbnail,
  pagePicturesReady,
  preloadPagePictures,
  SKETCH_INK,
  STAMP_WIDTH_RATIO,
  toPixels,
  type Page,
  type Point,
  type Stroke,
} from './notebookCanvas';

/** Wait until the finger lifts and pauses before writing the page. */
const SAVE_DELAY_MS = 350;

const ERASER_WIDTH = 26;

type SaveState = 'saved' | 'saving' | 'error' | 'full';

/** T-FIX47: a blocked or full storage is never shown as saved. */
function saveStateForWrite(result: WriteResult): SaveState {
  return result === 'ok' ? 'saved' : 'error';
}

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
  const [cardSaved, setCardSaved] = useState(false);
  const [cardPreview, setCardPreview] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [stampsOpen, setStampsOpen] = useState(false);
  const [stampSize, setStampSize] = useState<NotebookStamp['size']>('medium');
  const [pickedStamp, setPickedStamp] = useState<string | null>(null);

  const { savedNotice, showSavedNotice, clearSavedNotice } =
    useSavedNotice(celebrationOpen);
  const { canvasRef, size, drawLive } = useNotebookCanvas(page);

  const lastBrushRef = useRef<'thin' | 'medium' | 'thick'>('medium');
  const draftRef = useRef<Stroke | null>(null);
  const firstSaveRef = useRef(true);
  const pageRef = useRef(page);
  pageRef.current = page;
  const pendingSaveRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const migratingRef = useRef(false);
  const savingPageRef = useRef(false);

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
    const width = size.width;
    const height = size.height;
    void preloadPagePictures(current)
      .then(() => {
        const thumbnail = makeThumbnail(current, width, height);
        const snapshot = compactPage(current);
        return saveNotebookPage({
          paper: snapshot.paper,
          strokes: snapshot.strokes,
          thumbnail,
        });
      })
      .then(({ page: saved }) => {
        if (saved) {
          markCurrentPageMigrated();
          setPagesMigrated(true);
        } else {
          migratingRef.current = false;
        }
      });
  }, [pagesMigrated, size.height, size.width]);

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

    if (tool === 'stamp') {
      if (!pickedStamp) return;
      playSound('tap');
      void hapticTap();
      const ratio = STAMP_WIDTH_RATIO[stampSize];
      const halfX = ratio / 2;
      const halfY = (size.width * ratio) / (2 * size.height);
      const x =
        halfX >= 0.5 ? 0.5 : Math.min(1 - halfX, Math.max(halfX, point.x));
      const y =
        halfY >= 0.5 ? 0.5 : Math.min(1 - halfY, Math.max(halfY, point.y));
      const stamp: NotebookStamp = {
        stamp: pickedStamp,
        x,
        y,
        size: stampSize,
      };
      setPage((prev) => ({
        ...prev,
        strokes: [...prev.strokes, stamp],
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
    // A color pick while erasing, sketching or stamping goes back to the last brush.
    if (tool === 'eraser' || tool === 'sketch' || tool === 'stamp') {
      setTool(lastBrushRef.current);
    }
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

  const openStamps = () => {
    playSound('tap');
    void hapticTap();
    setStampsOpen(true);
  };

  const pickStampSize = (next: NotebookStamp['size']) => {
    playSound('tap');
    void hapticTap();
    setStampSize(next);
  };

  const pickStamp = (stampId: string) => {
    playSound('tap');
    void hapticTap();
    setPickedStamp(stampId);
    setStampsOpen(false);
    setTool('stamp');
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
    await preloadPagePictures(current);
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
        let copyOfCurrentId: string | null = null;
        if (pageRef.current.strokes.length > 0) {
          const copyOfCurrent = await saveCurrentPage();
          if (!copyOfCurrent.page) {
            setSaveState(copyOfCurrent.full ? 'full' : 'error');
            return false;
          }
          copyOfCurrentId = copyOfCurrent.page.id;
          savedCurrent = true;
        }

        const result = writePage({
          paper: saved.paper,
          strokes: saved.strokes,
        });
        if (result !== 'ok') {
          // T-FIX63: a failed save removes the copy just made so retries leave
          // no extra drawings behind.
          if (copyOfCurrentId) await removeNotebookPage(copyOfCurrentId);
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
    const width = size.width;
    const height = size.height;
    const show = (preview: string) => {
      setCardPreview(preview);
      setCardSaved(false);
      setCardOpen(true);
    };
    if (!hasDrawing || width <= 0 || height <= 0) {
      show('');
      return;
    }
    // T9c-4b-2: stamp pictures load before the card picture is made.
    if (pagePicturesReady(current)) {
      show(makeThumbnail(current, width, height));
      return;
    }
    void preloadPagePictures(current).then(() => {
      show(makeThumbnail(current, width, height));
    });
  };

  const openEntries = () => {
    playSound('tap');
    void hapticTap();
    clearSavedNotice();
    setCardSaved(false);
    setEntriesOpen(true);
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
          : tool === 'stamp'
            ? copy.notebook.stampHint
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
            pickedStamp={pickedStamp}
            onPickColor={pickColor}
            onPickTool={pickTool}
            onPickPaper={pickPaper}
            onOpenStamps={openStamps}
          />
          <NotebookActions
            strokeCount={strokeCount}
            onUndo={undo}
            onNewPage={startNewPage}
            onOpenCard={openCard}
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
        <p
          className="notebook__status"
          role="status"
          data-notebook-status={saveState}
        >
          {statusText}
        </p>
      </div>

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

      {stampsOpen && (
        <NotebookStampPicker
          size={stampSize}
          pickedStamp={pickedStamp}
          onPickSize={pickStampSize}
          onPickStamp={pickStamp}
          onClose={closeStamps}
        />
      )}
    </div>
  );
}
