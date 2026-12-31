/**
 * T-ARCH10: the Field Notebook Fact Card preview and picture save. Moved out
 * of `FieldNotebook` so the screen stays under 600 lines, with the same
 * behavior and handlers.
 */
import { useCallback, useRef, useState, type RefObject } from 'react';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  loadNotebookPages,
  saveNotebookPage,
  type SavedNotebookPage,
} from '../storage/notebookPages';
import { compactPage } from '../storage/notebookDraft';
import {
  makeThumbnail,
  pagePicturesReady,
  preloadPagePictures,
  type Page,
} from '../components/notebookCanvas';

type NotebookCardParams = {
  pageRef: RefObject<Page>;
  width: number;
  height: number;
  onProgressChange?: () => void;
};

export function useNotebookCard({
  pageRef,
  width,
  height,
  onProgressChange,
}: NotebookCardParams) {
  const [cardOpen, setCardOpen] = useState(false);
  const [cardSaved, setCardSaved] = useState(false);
  const [cardPreview, setCardPreview] = useState('');
  // The drawing a card saved last. New page uses it while nothing changed.
  const savedRef = useRef<{ page: Page; id: string } | null>(null);

  const closeCard = useCallback(() => setCardOpen(false), []);
  const resetCard = useCallback(() => setCardSaved(false), []);

  const openCard = () => {
    playSound('tap');
    void hapticTap();
    const current = pageRef.current;
    const hasDrawing = current.strokes.length > 0;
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
      width <= 0 ||
      height <= 0
    ) {
      return {};
    }
    const snapshot = compactPage(current);
    const result = await saveNotebookPage({
      paper: snapshot.paper,
      strokes: snapshot.strokes,
      shape: snapshot.shape,
      thumbnail: cardPreview,
    });
    if (result.page) {
      savedRef.current = { page: current, id: result.page.id };
      return { pageId: result.page.id };
    }
    return result.full ? { full: true } : { failed: true };
  };

  /** The saved page of the canvas as it is now, if a card already made one. */
  const findCardDrawing = useCallback(async (): Promise<
    SavedNotebookPage | undefined
  > => {
    const saved = savedRef.current;
    if (!saved || saved.page !== pageRef.current) return undefined;
    // The kid may have deleted it in My saves since then.
    const { pages } = await loadNotebookPages();
    return pages.find((page) => page.id === saved.id);
  }, [pageRef]);

  const handleCardSaved = () => {
    setCardSaved(true);
    setCardPreview('');
    onProgressChange?.();
  };

  return {
    cardOpen,
    cardSaved,
    cardPreview,
    closeCard,
    resetCard,
    openCard,
    saveCardDrawing,
    findCardDrawing,
    handleCardSaved,
  };
}
