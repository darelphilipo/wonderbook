import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useBarTint } from '../hooks/barTint';

/**
 * T-NEW21b: under 900px the header is gone. On the pale-page tabs a thin
 * fixed strip in the page color covers the clock area when cards scroll
 * under it. It takes the same repaint tint as every other fixed bar.
 */
export function PhoneTopStrip({
  tone = 'canvas',
  color,
}: {
  tone?: 'canvas' | 'sounds' | 'shelf';
  /** The page's own top color, for `shelf`. */
  color?: string;
}) {
  const tint = useBarTint();
  return (
    <div
      className="phone-top-strip"
      aria-hidden="true"
      data-repaint={tint}
      data-tone={tone}
      style={color ? ({ '--strip-color': color } as CSSProperties) : undefined}
    />
  );
}

/** A tablet shelf page's strip: outside `main`, so it can cover the rail. */
export function ShelfTopStrip({ color }: { color: string }) {
  return createPortal(<PhoneTopStrip tone="shelf" color={color} />, document.body);
}
