import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  hasMigratedCurrentPage,
  markCurrentPageMigrated,
  removeNotebookPage,
  saveNotebookPage,
  type NotebookItem,
  type NotebookStamp,
  type SavedNotebookPage,
  type SaveNotebookPageResult,
} from '../storage/notebookPages';
import { loadNotebookCards } from '../storage/cards';
import { compactPage, readPage, writePage, type WriteResult } from '../storage/notebookDraft';
import { FactCardForm } from './FactCardForm';
import { MyEntries } from './MyEntries';
import { NotebookBoard, type NotebookSaveState } from './NotebookBoard';
import { NotebookClearDialog } from './NotebookClearDialog';
import { NotebookColorPicker } from './NotebookColorPicker';
import { NotebookStampPicker } from './NotebookStampPicker';
import { BRUSHES, COLORS, type Tool } from './NotebookTools';
import { useNotebookCanvas } from '../hooks/useNotebookCanvas';
import { useNotebookCard } from '../hooks/useNotebookCard';
import { useSavedNotice } from '../hooks/useSavedNotice';
import {
  drawStroke,
  addToPage,
  makeThumbnail,
  preloadPagePictures,
  SKETCH_INK,
  stampAtPoint,
  type Page,
  type Point,
  type Stroke,
} from './notebookCanvas';
import {
  clearLiveInk,
  extendLiveInk,
  startLiveInk,
} from './notebookLiveInk';

/** Wait until the finger lifts and pauses before writing the page. */
const SAVE_DELAY_MS = 350;

const ERASER_WIDTH = 26;

type SaveState = NotebookSaveState;

/** T-FIX47: a blocked or full storage is never shown as saved. */
function saveStateForWrite(result: WriteResult): SaveState {
  return result === 'ok' ? 'saved' : 'error';
}

/**
 * T9c-1: The Field Notebook drawing page. One autosaved current page with
 * eight colors, a light sketch pencil, three brush sizes, an eraser and four
 * paper tones. "New page" saves the drawing to the local IndexedDB page list and
 * hands over a blank page, so nothing is ever erased by accident.
 */
type FieldNotebookProps = {
  /** T-FIX64: tells App the lazy Notebook has really appeared. */
  onReady?: () => void;
  /** T-FIX26: called right after a drawing or fact card is saved. */
  onProgressChange?: () => void;
  /** T-FIX59: true while a celebration card is on screen, so the saved note waits. */
  celebrationOpen?: boolean;
  /** T-FIX59: tells App when the kid is touching the drawing canvas. */
  onDrawingChange?: (drawing: boolean) => void;
};

export function FieldNotebook({
  onReady,
  onProgressChange,
  celebrationOpen = false,
  onDrawingChange,
}: FieldNotebookProps) {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  const [page, setPage] = useState<Page>(readPage);
  const [tool, setTool] = useState<Tool>('medium');
  const [color, setColor] = useState<string>(COLORS[0].value);
  const [extraColor, setExtraColor] = useState<string | null>(null);
  const [colorsOpen, setColorsOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  /** The page Clear wiped. Undo brings it back; memory only, like Redo. */
  const [cleared, setCleared] = useState<Page | null>(null);
  const [redoStack, setRedoStack] = useState<NotebookItem[]>([]);
  const [pagesMigrated, setPagesMigrated] = useState(hasMigratedCurrentPage);
  const [entriesOpen, setEntriesOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [stampsOpen, setStampsOpen] = useState(false);
  const [stampSize, setStampSize] = useState<NotebookStamp['size']>('medium');
  const [pickedStamp, setPickedStamp] = useState<string | null>(null);

  const { savedNotice, showSavedNotice, clearSavedNotice } =
    useSavedNotice(celebrationOpen);
  const { canvasRef, size, drawLive } = useNotebookCanvas(page);

  const lastBrushRef = useRef<'thin' | 'medium' | 'thick'>('medium');
  const draftRef = useRef<Stroke | null>(null);
  /** T-INK1: page pixels under the live stroke, so smooth redraws never double. */
  const liveInkRef = useRef<HTMLCanvasElement | null>(null);
  /** The one finger or pen that is drawing. Others are ignored until it lifts. */
  const drawingPointerRef = useRef<{ id: number; type: string } | null>(null);
  const firstSaveRef = useRef(true);
  const pageRef = useRef(page);
  pageRef.current = page;
  const pendingSaveRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const migratingRef = useRef(false);
  const savingPageRef = useRef(false);

  const {
    cardOpen,
    cardSaved,
    cardPreview,
    closeCard,
    resetCard,
    openCard,
    saveCardDrawing,
    findCardDrawing,
    handleCardSaved,
  } = useNotebookCard({
    pageRef,
    width: size.width,
    height: size.height,
    onProgressChange,
  });

  // T-FIX59: leaving the Notebook always clears the active drawing flag.
  useEffect(
    () => () => {
      onDrawingChange?.(false);
    },
    [onDrawingChange],
  );

  const closeEntries = useCallback(() => setEntriesOpen(false), []);
  const closeStamps = useCallback(() => setStampsOpen(false), []);
  const closeColors = useCallback(() => setColorsOpen(false), []);
  const closeClear = useCallback(() => setClearOpen(false), []);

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
          shape: snapshot.shape,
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

  /** Save the line being drawn, painted once with the same curve. */
  const commitDraft = () => {
    onDrawingChange?.(false);
    const draft = draftRef.current;
    const live = liveInkRef.current;
    draftRef.current = null;
    liveInkRef.current = null;
    drawingPointerRef.current = null;
    if (!draft) return;
    if (live) {
      drawLive((ctx) => {
        clearLiveInk(ctx, live, draft, size.width, size.height);
      });
    }
    setRedoStack([]);
    setPage((prev) => addToPage(prev, draft, size.width, size.height));
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (size.width === 0 || size.height === 0) return;

    // A palm or a second finger never joins or cuts off the line being drawn.
    // A new first touch means the old one ended without telling us.
    const drawing = drawingPointerRef.current;
    if (drawing && drawing.id !== event.pointerId) {
      if (!event.isPrimary || drawing.type !== event.pointerType) return;
    }
    // Paint that line now, before the new one copies the page under it.
    if (draftRef.current) flushSync(commitDraft);

    // The kid is drawing now, so the saved note gets off the paper.
    clearSavedNotice();

    const point = pointFromEvent(event);
    if (tool === 'fill') {
      // T-FIX67: a fill tap is a canvas interaction too, so a card on screen
      // dismisses the same way a brush stroke does.
      onDrawingChange?.(true);
      onDrawingChange?.(false);
      playSound('tap');
      void hapticTap();
      const fillStroke: Stroke = {
        color,
        width: 1,
        erase: false,
        fill: true,
        points: [point],
      };
      setRedoStack([]);
      setPage((prev) => addToPage(prev, fillStroke, size.width, size.height));
      return;
    }

    if (tool === 'stamp') {
      if (!pickedStamp) return;
      onDrawingChange?.(true);
      onDrawingChange?.(false);
      playSound('tap');
      void hapticTap();
      const stamp = stampAtPoint(
        pickedStamp,
        stampSize,
        point,
        size.width,
        size.height,
      );
      setRedoStack([]);
      setPage((prev) => addToPage(prev, stamp, size.width, size.height));
      return;
    }

    const canvas = event.currentTarget;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Older WebViews may skip capture; drawing still follows pointer moves.
    }

    liveInkRef.current = startLiveInk(canvas);
    drawingPointerRef.current = { id: event.pointerId, type: event.pointerType };

    const stroke: Stroke = {
      ...activeStroke(),
      smooth: true,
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
    if (!draft || event.pointerId !== drawingPointerRef.current?.id) return;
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

    drawLive((ctx) => {
      extendLiveInk(
        ctx,
        liveInkRef.current,
        draft,
        size.width,
        size.height,
        page.paper,
      );
    });
  };

  const finishStroke = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ) => {
    if (event.pointerId !== drawingPointerRef.current?.id) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture was never taken; nothing to release.
    }
    commitDraft();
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

  const openColors = () => {
    playSound('tap');
    void hapticTap();
    setColorsOpen(true);
  };

  const pickMoreColor = (value: string) => {
    setExtraColor(value);
    pickColor(value);
    setColorsOpen(false);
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
    if (page.paper !== value) setRedoStack([]);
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

  const askClear = () => {
    if (page.strokes.length === 0) return;
    playSound('tap');
    void hapticTap();
    setClearOpen(true);
  };

  const clearDrawing = () => {
    playSound('tap');
    void hapticTap();
    setClearOpen(false);
    setCleared(page);
    setRedoStack([]);
    setPage({ paper: page.paper, strokes: [] });
  };

  const undo = () => {
    if (page.strokes.length === 0 && !cleared) return;
    playSound('tap');
    void hapticTap();
    if (page.strokes.length === 0 && cleared) {
      setRedoStack([]);
      setPage({ ...cleared, paper: page.paper });
      setCleared(null);
      return;
    }
    const removed = page.strokes[page.strokes.length - 1];
    setRedoStack((prev) => [...prev, removed]);
    setPage((prev) => ({ ...prev, strokes: prev.strokes.slice(0, -1) }));
  };

  /** T-INK4: bring back the last undone stroke; memory only, never saved. */
  const redo = () => {
    if (redoStack.length === 0) return;
    playSound('tap');
    void hapticTap();
    const restored = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setPage((prev) => addToPage(prev, restored, size.width, size.height));
  };

  /** Save what is on the canvas as its own page; New page and Keep drawing share this. */
  const saveCurrentPage = useCallback(async (): Promise<
    SaveNotebookPageResult & { reused?: boolean }
  > => {
    const current = pageRef.current;
    if (current.strokes.length === 0) return { page: null, full: false };
    if (size.width <= 0 || size.height <= 0) return { page: null, full: false };
    // A Fact card may have saved this very drawing already.
    const already = await findCardDrawing();
    if (already) return { page: already, full: false, reused: true };
    await preloadPagePictures(current);
    const thumbnail = makeThumbnail(current, size.width, size.height);
    const snapshot = compactPage(current);
    return saveNotebookPage({
      paper: snapshot.paper,
      strokes: snapshot.strokes,
      shape: snapshot.shape,
      thumbnail,
    });
  }, [findCardDrawing, size.height, size.width]);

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
      setRedoStack([]);
      setCleared(null);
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
          // A page a card made is not ours to take away again.
          copyOfCurrentId = copyOfCurrent.reused
            ? null
            : copyOfCurrent.page.id;
          savedCurrent = true;
        }

        const result = writePage({
          paper: saved.paper,
          strokes: saved.strokes,
          shape: saved.shape,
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

        setRedoStack([]);
        setCleared(null);
        setPage({
          paper: saved.paper,
          strokes: saved.strokes,
          shape: saved.shape,
        });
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

  const openEntries = () => {
    playSound('tap');
    void hapticTap();
    clearSavedNotice();
    resetCard();
    setEntriesOpen(true);
  };

  const strokeCount = page.strokes.length;

  return (
    <div
      className="notebook"
      data-notebook
      data-notebook-migrated={pagesMigrated ? 'true' : 'false'}
    >
      <NotebookBoard
        page={page}
        tool={tool}
        color={color}
        extraColor={extraColor}
        canUndo={strokeCount > 0 || cleared !== null}
        pickedStamp={pickedStamp}
        saveState={saveState}
        savedNotice={savedNotice}
        canvasRef={canvasRef}
        onPickColor={pickColor}
        onPickTool={pickTool}
        onPickBrush={() => pickTool(lastBrushRef.current)}
        onPickPaper={pickPaper}
        onOpenStamps={openStamps}
        onOpenColors={openColors}
        onClear={askClear}
        onUndo={undo}
        onRedo={redo}
        redoCount={redoStack.length}
        onNewPage={startNewPage}
        onOpenCard={openCard}
        onOpenEntries={openEntries}
        onOpenSaved={openEntries}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerFinish={finishStroke}
      />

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

      {colorsOpen && (
        <NotebookColorPicker
          color={color}
          onPickColor={pickMoreColor}
          onClose={closeColors}
        />
      )}

      {clearOpen && (
        <NotebookClearDialog onClear={clearDrawing} onClose={closeClear} />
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
