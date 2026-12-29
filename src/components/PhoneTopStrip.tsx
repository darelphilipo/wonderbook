import { useBarTint } from '../hooks/barTint';

/**
 * T-NEW21b: under 900px the header is gone. On the pale-page tabs a thin
 * fixed strip in the page color covers the clock area when cards scroll
 * under it. It takes the same repaint tint as every other fixed bar.
 */
export function PhoneTopStrip({ tone = 'canvas' }: { tone?: 'canvas' | 'sounds' }) {
  const tint = useBarTint();
  return (
    <div
      className="phone-top-strip"
      aria-hidden="true"
      data-repaint={tint}
      data-tone={tone}
    />
  );
}
