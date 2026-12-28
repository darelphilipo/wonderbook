import { photoFocusStyle } from '../content/articleText';
import {
  articlePhotoSrc,
  articleThumbSrc,
  type StoryIndexEntry,
} from '../content/explore';

type RingPhotoProps = {
  /** The story whose real photo fills the circle. */
  photo: StoryIndexEntry;
  /** Outer circle size in px. */
  size: number;
  /** How much is done, from 0 to 1. */
  done: number;
  /**
   * The part of the circle a kid can see when the rest is off the screen, in
   * degrees clockwise from the top. The yellow only runs along this part, so it
   * grows with every story. Leave it out when the whole circle shows.
   */
  seenArc?: { from: number; sweep: number };
  className?: string;
};

/**
 * T-NEW7b: a round real story photo with a yellow progress ring on a pale
 * track. It is decoration only (`aria-hidden`) because the words beside it
 * say the same count. With nothing done only the track shows, never a dot.
 */
export function RingPhoto({
  photo,
  size,
  done,
  seenArc,
  className,
}: RingPhotoProps) {
  const clamped = Number.isFinite(done) ? Math.min(1, Math.max(0, done)) : 0;
  // All done is always the full circle.
  const arc = seenArc && clamped < 1 ? seenArc : { from: 0, sweep: 360 };
  return (
    <div
      className={`ring-photo${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      data-ring-photo
      data-ring-done={clamped}
      aria-hidden="true"
    >
      <img
        className="ring-photo__img"
        src={articleThumbSrc(photo)}
        srcSet={`${articleThumbSrc(photo)} 400w, ${articlePhotoSrc(photo)} 800w`}
        sizes={`${size}px`}
        alt=""
        width="400"
        height="267"
        decoding="async"
        style={photoFocusStyle(photo)}
      />
      <svg
        className="ring-photo__ring"
        viewBox="0 0 100 100"
        focusable="false"
        aria-hidden="true"
      >
        <circle className="ring-photo__track" cx="50" cy="50" r="47.5" />
        {clamped > 0 && (
          <circle
            className="ring-photo__done"
            cx="50"
            cy="50"
            r="47.5"
            pathLength="100"
            strokeDasharray={`${(clamped * arc.sweep) / 3.6} 100`}
            transform={`rotate(${arc.from - 90} 50 50)`}
          />
        )}
      </svg>
    </div>
  );
}
