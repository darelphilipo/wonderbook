/**
 * T-ARCH8: the reader's Aa text-size tool, moved out of ArticleReader without
 * changing copy, markup or behavior.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { TextAa } from '@phosphor-icons/react';
import { READER_FONT_SCALES } from '../content/explore';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';

type ReaderSizeControlProps = {
  scaleIndex: number;
  onScaleChange: (next: number) => void;
};

export function ReaderSizeControl({
  scaleIndex,
  onScaleChange,
}: ReaderSizeControlProps) {
  const [sizeOpen, setSizeOpen] = useState(false);
  const sizeRef = useRef<HTMLDivElement>(null);
  const sizeToggleRef = useRef<HTMLButtonElement>(null);

  // T-FIX25: Back closes only the text-size panel and returns focus to Aa.
  // Tapping Aa, tapping outside or Escape sets `sizeOpen` false through the
  // same entry, so the hook trims its history step instead of stacking one.
  const closeSizeFromBack = useCallback(() => {
    setSizeOpen(false);
    window.requestAnimationFrame(() => sizeToggleRef.current?.focus());
  }, []);
  useOverlayHistory(sizeOpen, closeSizeFromBack);

  useEffect(() => {
    if (!sizeOpen) return;
    const isOutside = (event: Event) =>
      event.target instanceof Node && !sizeRef.current?.contains(event.target);
    // A tap outside only closes the panel. It never also presses the button
    // under the finger, so one tap never closes the story or opens the quiz.
    const onClick = (event: MouseEvent) => {
      if (!isOutside(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setSizeOpen(false);
    };
    // The browser cancels the touch when the finger starts to scroll.
    const onScrollStart = (event: PointerEvent) => {
      if (isOutside(event)) setSizeOpen(false);
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointercancel', onScrollStart);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointercancel', onScrollStart);
    };
  }, [sizeOpen]);

  const applyScale = (next: number) => {
    playSound('tap');
    void hapticTap();
    onScaleChange(next);
  };

  const lastScale = READER_FONT_SCALES.length - 1;
  const clampedScale = Math.min(Math.max(scaleIndex, 0), lastScale);

  return (
    <div
      className="reader__size"
      ref={sizeRef}
      data-reader-size
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !sizeOpen) return;
        event.stopPropagation();
        setSizeOpen(false);
        sizeToggleRef.current?.focus();
      }}
    >
      <button
        type="button"
        ref={sizeToggleRef}
        className="reader__tool reader__size-toggle"
        data-reader-size-toggle
        aria-expanded={sizeOpen}
        aria-controls="reader-size-popover"
        aria-label={copy.explore.readerTextLabel}
        onClick={() => {
          playSound('tap');
          setSizeOpen((open) => !open);
        }}
      >
        <TextAa weight="bold" aria-hidden="true" focusable="false" />
        <span className="reader__size-label" aria-hidden="true">
          {copy.explore.readerTextBar}
        </span>
      </button>

      {sizeOpen && (
        <div
          id="reader-size-popover"
          className="reader__size-pop"
          data-reader-size-pop
          role="group"
          aria-label={copy.explore.readerTextLabel}
        >
          <button
            type="button"
            className="reader__font-btn"
            data-reader-font="smaller"
            aria-label={copy.explore.readerTextSmaller}
            disabled={clampedScale === 0}
            onClick={() => applyScale(clampedScale - 1)}
          >
            <span aria-hidden="true">A−</span>
          </button>
          <span
            className="reader__font-value"
            data-reader-font-value
            aria-live="polite"
          >
            {format(copy.explore.readerTextStep, {
              step: clampedScale + 1,
              total: READER_FONT_SCALES.length,
            })}
          </span>
          <button
            type="button"
            className="reader__font-btn"
            data-reader-font="larger"
            aria-label={copy.explore.readerTextLarger}
            disabled={clampedScale === lastScale}
            onClick={() => applyScale(clampedScale + 1)}
          >
            <span aria-hidden="true">A+</span>
          </button>
        </div>
      )}
    </div>
  );
}
