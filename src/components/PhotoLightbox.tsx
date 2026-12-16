import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  articlePhotoAlt,
  articlePhotoSrc,
  type ExploreArticle,
} from '../content/explore';
import { copy, format } from '../i18n';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_DISTANCE = 32;
/** Small finger or mouse wobble still counts as a tap, not a pan. */
const TAP_SLOP = 10;

const ARTICLES_CREDITS_URL = `${import.meta.env.BASE_URL}media/articles/attribution.json`;

type View = {
  scale: number;
  x: number;
  y: number;
};

type Point = {
  x: number;
  y: number;
};

type PinchStart = {
  distance: number;
  scale: number;
  x: number;
  y: number;
  /** Start midpoint relative to the stage center. */
  anchorX: number;
  anchorY: number;
};

type DragStart = {
  id: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  moved: boolean;
};

type PhotoCredit = {
  author: string;
  license: string;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Reads only the bundled local credit list; unknown or bad rows are skipped. */
function findCredit(data: unknown, article: ExploreArticle): PhotoCredit | null {
  if (!Array.isArray(data)) return null;
  const photoFile = article.photo ?? `${article.id}.webp`;
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const file = typeof row.file === 'string' ? row.file : '';
    const id = typeof row.article === 'string' ? row.article : '';
    const matchesArticle =
      id === article.id ||
      file === photoFile ||
      file.endsWith(`/${photoFile}`);
    if (!matchesArticle) continue;
    const author = typeof row.author === 'string' ? row.author.trim() : '';
    const license = typeof row.license === 'string' ? row.license.trim() : '';
    if (!author || !license) continue;
    return { author, license };
  }
  return null;
}

/**
 * Kid-friendly photo zoom lightbox (T5b-2). Tapping the reader photo opens the
 * plate on a dark stage with a solid parchment caption strip below. Kids can
 * double-tap (or double-click) for 2.5x and pinch up to 4x; panning stays
 * inside the photo edges, and every open starts again at 1x. The 56px X and
 * Android/browser Back close only the lightbox, leaving the story underneath.
 * Tapping the dark area never closes it, so a pinch cannot drop the photo.
 */
export function PhotoLightbox({
  article,
  onClose,
}: {
  article: ExploreArticle;
  onClose: () => void;
}) {
  const caption = articlePhotoAlt(article);
  const photoSrc = articlePhotoSrc(article);

  const [credit, setCredit] = useState<PhotoCredit | null>(null);
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });

  const viewRef = useRef(view);
  const stageRef = useRef<HTMLButtonElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const pointersRef = useRef(new Map<number, Point>());
  const pinchRef = useRef<PinchStart | null>(null);
  const dragRef = useRef<DragStart | null>(null);
  const multiTouchRef = useRef(false);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadCredit = async () => {
      try {
        const response = await fetch(ARTICLES_CREDITS_URL);
        if (!response.ok) return;
        const data: unknown = await response.json();
        const match = findCredit(data, article);
        if (!cancelled && match) setCredit(match);
      } catch {
        // Offline-safe: the photo still opens, and Parents' Corner lists all
        // bundled photo credits with full attribution.
      }
    };

    void loadCredit();
    return () => {
      cancelled = true;
    };
  }, [article]);

  const clampView = (scale: number, x: number, y: number): View => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img) return { scale, x, y };
    const maxX = Math.max(0, (img.offsetWidth * scale - stage.clientWidth) / 2);
    const maxY = Math.max(
      0,
      (img.offsetHeight * scale - stage.clientHeight) / 2,
    );
    return {
      scale,
      x: clamp(x, -maxX, maxX),
      y: clamp(y, -maxY, maxY),
    };
  };

  const commitView = (next: View) => {
    viewRef.current = next;
    setView(next);
  };

  /** Double-tap toggles between 1x and 2.5x, keeping the tapped spot in view. */
  const toggleZoom = (clientX?: number, clientY?: number) => {
    const current = viewRef.current;
    if (current.scale > 1.01) {
      commitView(clampView(1, 0, 0));
      return;
    }

    let x = 0;
    let y = 0;
    const stage = stageRef.current;
    if (stage && clientX !== undefined && clientY !== undefined) {
      const rect = stage.getBoundingClientRect();
      const px = clientX - (rect.left + rect.width / 2);
      const py = clientY - (rect.top + rect.height / 2);
      x = -px * (DOUBLE_TAP_SCALE - 1);
      y = -py * (DOUBLE_TAP_SCALE - 1);
    }
    commitView(clampView(DOUBLE_TAP_SCALE, x, y));
  };

  const startPinch = () => {
    const points = Array.from(pointersRef.current.values());
    const stage = stageRef.current;
    if (points.length < 2 || !stage) {
      pinchRef.current = null;
      return;
    }
    const [a, b] = points;
    const rect = stage.getBoundingClientRect();
    const current = viewRef.current;
    pinchRef.current = {
      distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      scale: current.scale,
      x: current.x,
      y: current.y,
      anchorX: (a.x + b.x) / 2 - (rect.left + rect.width / 2),
      anchorY: (a.y + b.y) / 2 - (rect.top + rect.height / 2),
    };
  };

  const updatePinch = () => {
    const pinch = pinchRef.current;
    const stage = stageRef.current;
    const points = Array.from(pointersRef.current.values());
    if (!pinch || !stage || points.length < 2) return;
    const [a, b] = points;
    const rect = stage.getBoundingClientRect();
    const midX = (a.x + b.x) / 2 - (rect.left + rect.width / 2);
    const midY = (a.y + b.y) / 2 - (rect.top + rect.height / 2);
    const distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    const nextScale = clamp(
      pinch.scale * (distance / pinch.distance),
      1,
      MAX_SCALE,
    );
    // Keep the content point that started under the fingers under the fingers.
    const contentX = (pinch.anchorX - pinch.x) / pinch.scale;
    const contentY = (pinch.anchorY - pinch.y) / pinch.scale;
    commitView(
      clampView(
        nextScale,
        midX - contentX * nextScale,
        midY - contentY * nextScale,
      ),
    );
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 2) {
      multiTouchRef.current = true;
      lastTapRef.current = null;
      dragRef.current = null;
      startPinch();
      return;
    }

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: viewRef.current.x,
        originY: viewRef.current.y,
        moved: false,
      };
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const point = pointersRef.current.get(event.pointerId);
    if (!point) return;
    point.x = event.clientX;
    point.y = event.clientY;

    if (pointersRef.current.size >= 2) {
      if (!pinchRef.current) startPinch();
      updatePinch();
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > TAP_SLOP) drag.moved = true;
    if (viewRef.current.scale > 1.01) {
      commitView(
        clampView(viewRef.current.scale, drag.originX + dx, drag.originY + dy),
      );
    }
  };

  const handlePointerEnd = (
    event: ReactPointerEvent<HTMLButtonElement>,
    cancelled: boolean,
  ) => {
    const active = pointersRef.current;
    const point = active.get(event.pointerId);
    active.delete(event.pointerId);

    if (active.size === 1) {
      // One finger lifted from a pinch: keep the other finger panning smoothly.
      pinchRef.current = null;
      const [remainingId, remaining] = Array.from(active.entries())[0];
      dragRef.current = {
        id: remainingId,
        startX: remaining.x,
        startY: remaining.y,
        originX: viewRef.current.x,
        originY: viewRef.current.y,
        moved: true,
      };
      return;
    }

    if (active.size > 1) {
      startPinch();
      return;
    }

    const wasMultiTouch = multiTouchRef.current;
    const drag = dragRef.current;
    multiTouchRef.current = false;
    pinchRef.current = null;
    dragRef.current = null;

    if (
      cancelled ||
      wasMultiTouch ||
      event.type !== 'pointerup' ||
      event.pointerType === 'mouse' ||
      !point ||
      !drag ||
      drag.id !== event.pointerId ||
      drag.moved
    ) {
      return;
    }

    // Touch double-tap: 6-year-olds often cannot pinch yet, so two quick taps
    // on the photo toggle the same 2.5x zoom as a double-click.
    const now = Date.now();
    const last = lastTapRef.current;
    if (
      last &&
      now - last.time <= DOUBLE_TAP_MS &&
      Math.hypot(point.x - last.x, point.y - last.y) <= DOUBLE_TAP_DISTANCE
    ) {
      lastTapRef.current = null;
      toggleZoom(event.clientX, event.clientY);
      playSound('tap');
      return;
    }
    lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
  };

  const handleDoubleClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    toggleZoom(event.clientX, event.clientY);
    playSound('tap');
  };

  return (
    <Modal
      variant="fullscreen"
      labelledBy="photo-lightbox-caption"
      onClose={onClose}
      panelClassName="overlay__panel--lightbox"
      barClassName="lightbox__bar"
    >
      <div className="lightbox" data-photo-lightbox>
        <button
          type="button"
          ref={stageRef}
          className="lightbox__stage"
          data-lightbox-stage
          data-lightbox-scale={view.scale.toFixed(2)}
          aria-label={copy.explore.photoZoomToggle}
          onClick={(event) => {
            // Keyboard Enter/Space fires a click with detail 0. Pointer taps
            // are handled by the pointer gestures above so one tap never zooms.
            if (event.detail !== 0) return;
            toggleZoom();
            playSound('tap');
          }}
          onDoubleClick={handleDoubleClick}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => handlePointerEnd(event, false)}
          onPointerCancel={(event) => handlePointerEnd(event, true)}
          onDragStart={(event) => event.preventDefault()}
        >
          <img
            ref={imgRef}
            className="lightbox__img"
            src={photoSrc}
            alt=""
            width="800"
            height="533"
            draggable={false}
            decoding="async"
            data-lightbox-photo={article.id}
            style={
              {
                transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
              } as CSSProperties
            }
          />
        </button>

        <figure className="lightbox__caption" data-lightbox-caption-wrap>
          <figcaption id="photo-lightbox-caption" data-lightbox-caption>
            {caption}
          </figcaption>
          <p className="lightbox__hint" data-lightbox-hint>
            {copy.explore.photoZoomHint}
          </p>
          {credit && (
            <p className="lightbox__credit" data-lightbox-credit>
              {format(copy.explore.photoCredit, {
                author: credit.author,
                license: credit.license,
              })}
            </p>
          )}
        </figure>
      </div>
    </Modal>
  );
}
