import { useEffect } from 'react';
import { playSound } from '../platform/sound';

/**
 * Rex, the WonderBook field-guide mascot (T-MASCOT1a).
 *
 * The four transparent 319x319 WebP poses ship inside the bundle, so Rex
 * appears with the radio off. Rex is purely decorative: every pose is
 * `alt=""` + `aria-hidden`, and a single 350ms pop-in settles into a still
 * picture so nothing loops while a kid reads. `prefers-reduced-motion` turns
 * the pop-in off entirely, including its quiet rex-pop earcon (T-SOUND1b).
 */
export const REX_POSES = [
  'teaching',
  'peeking',
  'magnifying',
  'celebrating',
  'thinking',
] as const;

export type RexPose = (typeof REX_POSES)[number];

type RexMascotProps = {
  pose: RexPose;
  /** Extra layout class for the placement (for example `rex--facts`). */
  className?: string;
};

export function RexMascot({ pose, className }: RexMascotProps) {
  const src = `${import.meta.env.BASE_URL}media/mascot/rex-${pose}.webp`;

  useEffect(() => {
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduceMotion) playSound('rex-pop');
  }, []);

  return (
    <img
      className={className ? `rex rex--${pose} ${className}` : `rex rex--${pose}`}
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      width="319"
      height="319"
      decoding="async"
      data-rex-pose={pose}
    />
  );
}
