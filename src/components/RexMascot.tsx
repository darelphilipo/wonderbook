import { useEffect } from 'react';
import { playSound } from '../platform/sound';

/**
 * The WonderBook mascot: a red panda explorer. The code still says Rex, the
 * name of the green dinosaur it took over from. Kids never see a name.
 *
 * The transparent 560x560 WebP poses ship inside the bundle, so the mascot
 * appears with the radio off. Rex is purely decorative: every pose is
 * `alt=""` + `aria-hidden`, and a single 350ms pop-in settles into a still
 * picture so nothing loops while a kid reads. `prefers-reduced-motion` turns
 * the pop-in off entirely, including its quiet rex-pop earcon (T-SOUND1b).
 */
export const REX_POSES = [
  'peeking',
  'magnifying',
  'celebrating',
  'thinking',
  'sleepy',
  'oops',
  'waving',
  'listening',
  'drawing',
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
      width="560"
      height="560"
      decoding="async"
      data-rex-pose={pose}
    />
  );
}
