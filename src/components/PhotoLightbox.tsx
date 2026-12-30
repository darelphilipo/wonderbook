import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import {
  articlePhotoAlt,
  articlePhotoFile,
  articlePhotoSrc,
  storyPhotoSrc,
  type MorePhoto,
  type StoryIndexEntry,
} from '../content/explore';
import { copy, format } from '../i18n';
import { loadAttribution } from '../content/attribution';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_DISTANCE = 32;
/** Small finger or mouse wobble still counts as a tap, not a pan. */
const TAP_SLOP = 10;
/** A horizontal swipe at 1x changes the photo once it passes this distance. */
const SWIPE_MIN = 48;

type LightboxPhoto = {
  file: string;
  src: string;
  caption: string;
};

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

/**
 * Reads only the bundled local credit list; unknown or bad rows are skipped.
 * Each extra photo has its own attribution row, so match the exact file first.
 * Older main-photo rows without a file still fall back to the article id.
 */
function findCredit(
  data: unknown,
  file: string,
  articleId: string,
  isMain: boolean,
): PhotoCredit | null {
  if (!Array.isArray(data)) return null;
  let fallback: PhotoCredit | null = null;
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const rowFile = typeof row.file === 'string' ? row.file : '';
    const rowArticle = typeof row.article === 'string' ? row.article : '';
    const fileMatches = rowFile === file || rowFile.endsWith(`/${file}`);
    const legacyMain =
      isMain && !rowFile && rowArticle === articleId;
    if (!fileMatches && !legacyMain) continue;
    const author = typeof row.author === 'string' ? row.author.trim() : '';
    const license = typeof row.license === 'string' ? row.license.trim() : '';
    if (!author || !license) continue;
    if (fileMatches) return { author, license };
    fallback = fallback ?? { author, license };
  }
  return fallback;
}

/** Stable data key for a photo file, such as `blue-whale-2`. */
function photoKey(file: string): string {
  return file.replace(/\.[^.]+$/, '');
}

/**
 * Kid-friendly photo zoom lightbox (T5b-2). Tapping the reader photo opens the
 * plate on a black page with a white caption on the dark fade and a reserved
 * caption area below. Kids can double-tap (or double-click) for 2.5x and pinch
 * up to 4x; panning stays inside the photo edges, and every open starts again
 * at 1x. T-PHOTO1b adds the story's extra photos: two 56px round arrows and a
 * swipe at 1x move through the main photo and its extras, each with its own
 * caption, count and credit. The 56px round X and Android/browser Back close
 * only the lightbox, leaving the story underneath. Tapping the black area never
 * closes it, so a pinch cannot drop the photo.
 */
export function PhotoLightbox({
  article,
  morePhotos = [],
  initialIndex = 0,
  onClose,
}: {
  article: StoryIndexEntry;
  morePhotos?: MorePhoto[];
  initialIndex?: number;
  onClose: () => void;
}) {
  const photos: LightboxPhoto[] = [
    {
      file: articlePhotoFile(article),
      src: articlePhotoSrc(article),
      caption: articlePhotoAlt(article),
    },
    ...morePhotos.map((photo) => ({
      file: photo.file,
      src: storyPhotoSrc(photo.file),
      caption: photo.alt,
    })),
  ];
  const [index, setIndex] = useState(() =>
    clamp(Math.round(initialIndex), 0, photos.length - 1),
  );
  const current = photos[index] ?? photos[0];

  const [attribution, setAttribution] = useState<unknown | null>(null);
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

    const loadCredits = async () => {
      try {
        const data = await loadAttribution();
        if (!cancelled) setAttribution(data);
      } catch {
        // Offline-safe: the photo still opens, and Parents' Corner lists all
        // bundled photo credits with full attribution.
      }
    };

    void loadCredits();
    return () => {
      cancelled = true;
    };
  }, []);

  const credit = findCredit(
    attribution,
    current.file,
    article.id,
    index === 0,
  );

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

  /** Moves to another photo in the set and starts it again at 1x. */
  const goToPhoto = (nextIndex: number) => {
    const total = photos.length;
    if (total <= 1) return;
    const next = ((nextIndex % total) + total) % total;
    if (next === index) return;
    playSound('tap');
    setIndex(next);
    commitView({ scale: 1, x: 0, y: 0 });
    pointersRef.current.clear();
    pinchRef.current = null;
    dragRef.current = null;
    multiTouchRef.current = false;
    lastTapRef.current = null;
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
      !point ||
      !drag ||
      drag.id !== event.pointerId
    ) {
      return;
    }

    if (drag.moved) {
      // T-PHOTO1b: swipe changes photos only at 1x, so panning a zoomed photo
      // and pinch zooming keep working exactly as before.
      if (viewRef.current.scale <= 1.01 && photos.length > 1) {
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (
          Math.abs(dx) >= SWIPE_MIN &&
          Math.abs(dx) > Math.abs(dy) * 1.2
        ) {
          goToPhoto(index + (dx < 0 ? 1 : -1));
        }
      }
      return;
    }

    // Double-tap (touch) and double-click (mouse) both go through pointerup so
    // one gesture can never toggle twice. Two quick taps on the photo toggle
    // the same 2.5x zoom for 6-year-olds who cannot pinch yet.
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
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => handlePointerEnd(event, false)}
          onPointerCancel={(event) => handlePointerEnd(event, true)}
          onDragStart={(event) => event.preventDefault()}
        >
          <img
            ref={imgRef}
            className="lightbox__img"
            src={current.src}
            alt=""
            width="800"
            height="533"
            draggable={false}
            decoding="async"
            data-lightbox-photo={photoKey(current.file)}
            data-lightbox-index={index}
            style={
              {
                transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
              } as CSSProperties
            }
          />
        </button>

        {photos.length > 1 && (
          <div className="lightbox__nav" data-lightbox-nav>
            <button
              type="button"
              className="lightbox__arrow"
              data-lightbox-prev
              aria-label={copy.explore.photoPrevious}
              onClick={() => goToPhoto(index - 1)}
            >
              <CaretLeft
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
            </button>
            <button
              type="button"
              className="lightbox__arrow"
              data-lightbox-next
              aria-label={copy.explore.photoNext}
              onClick={() => goToPhoto(index + 1)}
            >
              <CaretRight
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
            </button>
          </div>
        )}

        <figure className="lightbox__caption" data-lightbox-caption-wrap>
          {photos.length > 1 && (
            <span
              className="lightbox__count"
              data-lightbox-count
              aria-live="polite"
            >
              {format(copy.explore.photoCount, {
                current: index + 1,
                total: photos.length,
              })}
            </span>
          )}
          <figcaption id="photo-lightbox-caption" data-lightbox-caption>
            {current.caption}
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
