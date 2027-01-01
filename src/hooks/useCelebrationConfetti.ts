import { useEffect } from 'react';

/** DESIGN_SYSTEM jewel accents for the one small celebration burst. */
const CONFETTI_TOKENS = [
  '--jewel-explore-light',
  '--jewel-sounds-light',
  '--jewel-top10-light',
  '--jewel-notebook-light',
  '--jewel-dino-light',
  '--jewel-wonders-light',
  '--jewel-brass-light',
] as const;
const CONFETTI_FALLBACKS = [
  '#22c55e',
  '#f97316',
  '#f59e0b',
  '#3b82f6',
  '#14b8a6',
  '#f43f5e',
  '#f4b942',
];
/** T-JOY1: at most 60 pieces, gone well under 2 seconds. */
const CONFETTI_PIECES = 48;
const CONFETTI_LIFETIME_MS = 1600;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function jewelColors(): string[] {
  const styles = getComputedStyle(document.documentElement);
  return CONFETTI_TOKENS.map(
    (token, index) =>
      styles.getPropertyValue(token).trim() || CONFETTI_FALLBACKS[index],
  );
}

/** Cards that had their burst already, so a card shown again stays calm. */
const playedConfetti = new Set<string>();

/** T-FIX67: called on Parents' Corner reset so a fresh start can celebrate again. */
export function resetCelebrationConfetti(): void {
  playedConfetti.clear();
}

/**
 * T-JOY1: one short, calm confetti burst for each new badge or level page.
 * The library loads only when a celebration is actually shown, is skipped for
 * reduced motion, and its canvas never blocks taps and is removed well within
 * 2 seconds. It sits above full-screen overlays.
 */
export function useCelebrationConfetti(celebrationId: string): void {
  useEffect(() => {
    if (playedConfetti.has(celebrationId)) return;
    playedConfetti.add(celebrationId);
    if (prefersReducedMotion()) return;
    let cancelled = false;
    let timer: number | undefined;
    let cleanupCanvas: (() => void) | undefined;

    void import('canvas-confetti')
      .then(({ default: confetti }) => {
        if (cancelled || prefersReducedMotion()) return;
        const canvas = document.createElement('canvas');
        canvas.className = 'confetti-canvas';
        canvas.setAttribute('data-confetti', '');
        canvas.setAttribute('aria-hidden', 'true');
        canvas.style.position = 'fixed';
        canvas.style.inset = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.pointerEvents = 'none';
        canvas.style.zIndex = '70';
        document.body.append(canvas);

        const burst = confetti.create(canvas, {
          resize: true,
          useWorker: false,
          disableForReducedMotion: true,
        });
        const remove = () => {
          if (timer !== undefined) {
            window.clearTimeout(timer);
            timer = undefined;
          }
          burst.reset();
          canvas.remove();
        };
        cleanupCanvas = remove;
        burst({
          particleCount: CONFETTI_PIECES,
          spread: 64,
          startVelocity: 32,
          scalar: 0.85,
          ticks: 75,
          colors: jewelColors(),
          disableForReducedMotion: true,
        });
        timer = window.setTimeout(remove, CONFETTI_LIFETIME_MS);
      })
      .catch(() => {
        // Confetti is a calm extra; a missing chunk never blocks a card.
      });

    return () => {
      cancelled = true;
      cleanupCanvas?.();
    };
  }, [celebrationId]);
}
